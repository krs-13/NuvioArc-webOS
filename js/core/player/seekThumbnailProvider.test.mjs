import assert from "node:assert/strict";
import test from "node:test";
import {
  extractBifFrame,
  findWebVttCue,
  formatThumbnailTime,
  parseBifIndex,
  parseWebVttThumbnails,
  resolveTrickplayTile
} from "./seekThumbnailProvider.js";

test("parseWebVttThumbnails parses #xywh sprite cues and resolves relative URLs", () => {
  const vtt = [
    "WEBVTT",
    "",
    "00:00:00.000 --> 00:00:10.000",
    "sprites/sheet0.jpg#xywh=0,0,160,90",
    "",
    "00:00:10.000 --> 00:00:20.000",
    "sprites/sheet0.jpg#xywh=160,0,160,90"
  ].join("\n");

  const cues = parseWebVttThumbnails(vtt, "https://cdn.example.com/movie/thumbs.vtt");
  assert.equal(cues.length, 2);
  assert.equal(cues[0].url, "https://cdn.example.com/movie/sprites/sheet0.jpg");
  assert.equal(cues[1].x, 160);
  assert.equal(cues[1].width, 160);

  const match = findWebVttCue(cues, 15000);
  assert.equal(match.startMs, 10000);
  assert.equal(match.x, 160);
});

test("resolveTrickplayTile calculates sheet index and tile offsets", () => {
  const tile = resolveTrickplayTile(
    {
      baseUrl: "https://jellyfin.local",
      itemId: "abc123",
      mediaSourceId: "ms1",
      width: 320,
      height: 180,
      tileWidth: 10,
      tileHeight: 10,
      thumbnailCount: 250,
      intervalMs: 10000,
      apiKey: "tok"
    },
    1025000 // frame 102 -> sheet 1, index 2 (col 2, row 0)
  );
  assert.equal(tile.frameIndex, 102);
  assert.equal(tile.sheetIndex, 1);
  assert.equal(tile.col, 2);
  assert.equal(tile.row, 0);
  assert.equal(tile.x, 640);
  assert.equal(tile.y, 0);
  assert.ok(tile.url.includes("/Videos/abc123/Trickplay/320/1.jpg"));
});

test("parseBifIndex and extractBifFrame read synthetic BIF binary buffer", () => {
  const magic = [0x89, 0x42, 0x49, 0x46, 0x0d, 0x0a, 0x1a, 0x0a];
  const frame0 = new Uint8Array([0xff, 0xd8, 0x01, 0x02]);
  const frame1 = new Uint8Array([0xff, 0xd8, 0x03, 0x04, 0x05]);
  const headerSize = 64;
  const indexSize = 3 * 8; // 2 frames + terminator
  const dataOffset0 = headerSize + indexSize;
  const dataOffset1 = dataOffset0 + frame0.length;
  const totalSize = dataOffset1 + frame1.length;

  const buffer = new ArrayBuffer(totalSize);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  magic.forEach((b, i) => view.setUint8(i, b));
  view.setUint32(8, 0, true); // version
  view.setUint32(12, 2, true); // count
  view.setUint32(16, 1000, true); // multiplier (ms)

  // index entries
  view.setUint32(64, 0, true);
  view.setUint32(68, dataOffset0, true);
  view.setUint32(72, 10, true);
  view.setUint32(76, dataOffset1, true);
  view.setUint32(80, 0xffffffff, true);
  view.setUint32(84, totalSize, true);

  bytes.set(frame0, dataOffset0);
  bytes.set(frame1, dataOffset1);

  const index = parseBifIndex(buffer);
  assert.equal(index.entries.length, 2);
  assert.deepEqual(Array.from(extractBifFrame(buffer, index, 5000)), Array.from(frame0));
  assert.deepEqual(Array.from(extractBifFrame(buffer, index, 12000)), Array.from(frame1));
});

test("formatThumbnailTime formats MM:SS and H:MM:SS", () => {
  assert.equal(formatThumbnailTime(65000), "01:05");
  assert.equal(formatThumbnailTime(3723000), "1:02:03");
});
