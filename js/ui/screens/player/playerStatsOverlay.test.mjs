import test from "node:test";
import assert from "node:assert/strict";
import { buildPlayerStatsSnapshot, renderPlayerStatsMarkup } from "./playerStatsOverlay.js";

test("buildPlayerStatsSnapshot sanitizes URL and extracts key metrics", () => {
  const snapshot = buildPlayerStatsSnapshot({
    video: {
      videoWidth: 3840,
      videoHeight: 2160,
      playbackRate: 1.0,
      buffered: {
        length: 1,
        start: () => 0,
        end: () => 42.5
      }
    },
    getCurrentStreamCandidate: () => ({
      name: "Movie 2160p Dolby Vision",
      addonName: "Torrentio",
      behaviorHints: { videoSize: 20 * 1024 * 1024 * 1024 }
    }),
    getPlaybackCurrentSeconds: () => 30,
    getPlaybackDurationSeconds: () => 7200,
    isWebOsNativePlaybackActive: () => true,
    isHdrPlaybackActive: () => true,
    activePlaybackUrl: "https://cdn.example.com/secret/movie.mkv?token=SUPERSECRET"
  });

  assert.equal(snapshot.resolution, "3840x2160");
  assert.equal(snapshot.engine, "webOS Native");
  assert.equal(snapshot.hdr, "HDR / DV");
  assert.equal(snapshot.buffer, "12.5s");
  assert.equal(snapshot.addon, "Torrentio");
  assert.equal(snapshot.host, "cdn.example.com");

  const markup = renderPlayerStatsMarkup(snapshot);
  assert.ok(markup.includes("3840x2160"));
  assert.ok(!markup.includes("SUPERSECRET"));
});
