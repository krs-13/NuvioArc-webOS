const BIF_MAGIC = [0x89, 0x42, 0x49, 0x46, 0x0d, 0x0a, 0x1a, 0x0a];

function parseVttTimestampMs(raw = "") {
  const parts = String(raw || "")
    .trim()
    .replace(",", ".")
    .split(":");
  if (parts.length === 3) {
    const hours = Number(parts[0]) || 0;
    const minutes = Number(parts[1]) || 0;
    const seconds = Number(parts[2]) || 0;
    return Math.round((hours * 3600 + minutes * 60 + seconds) * 1000);
  }
  if (parts.length === 2) {
    const minutes = Number(parts[0]) || 0;
    const seconds = Number(parts[1]) || 0;
    return Math.round((minutes * 60 + seconds) * 1000);
  }
  return 0;
}

function resolveRelativeUrl(rawUrl, baseUrl) {
  const cleaned = String(rawUrl || "").trim();
  if (!cleaned) return "";
  if (/^https?:\/\//i.test(cleaned) || cleaned.startsWith("data:") || cleaned.startsWith("blob:")) {
    return cleaned;
  }
  if (!baseUrl) return cleaned;
  try {
    return new URL(cleaned, baseUrl).href;
  } catch (_) {
    return cleaned;
  }
}

export function formatThumbnailTime(timeMs) {
  const totalSeconds = Math.max(0, Math.floor((Number(timeMs) || 0) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function parseWebVttThumbnails(vttText = "", baseUrl = "") {
  const text = String(vttText || "").replace(/\r\n/g, "\n");
  const blocks = text.split(/\n{2,}/);
  const cues = [];

  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (!lines.length || lines[0].startsWith("WEBVTT") || lines[0].startsWith("NOTE")) {
      continue;
    }

    const timeLineIndex = lines.findIndex((line) => line.includes("-->"));
    if (timeLineIndex < 0 || timeLineIndex >= lines.length - 1) {
      continue;
    }

    const [startRaw, endRaw] = lines[timeLineIndex].split("-->");
    const startMs = parseVttTimestampMs(startRaw);
    const endMs = parseVttTimestampMs(endRaw);
    const payload = lines[timeLineIndex + 1];
    const hashIdx = payload.indexOf("#xywh=");
    const imgPath = hashIdx >= 0 ? payload.slice(0, hashIdx) : payload;
    const url = resolveRelativeUrl(imgPath, baseUrl);
    if (!url) continue;

    let x = 0;
    let y = 0;
    let width = 0;
    let height = 0;
    if (hashIdx >= 0) {
      const coords = payload
        .slice(hashIdx + 6)
        .split(",")
        .map((n) => Number(n.trim()));
      if (coords.length === 4 && coords.every((n) => Number.isFinite(n))) {
        [x, y, width, height] = coords;
      }
    }

    cues.push({ startMs, endMs, url, x, y, width, height });
  }

  return cues.sort((a, b) => a.startMs - b.startMs);
}

export function findWebVttCue(cues = [], timeMs = 0) {
  if (!Array.isArray(cues) || !cues.length) return null;
  const target = Math.max(0, Number(timeMs) || 0);
  let low = 0;
  let high = cues.length - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const cue = cues[mid];
    if (target < cue.startMs) {
      high = mid - 1;
    } else if (target >= cue.endMs && mid < cues.length - 1) {
      low = mid + 1;
    } else {
      return cue;
    }
  }
  return cues[Math.max(0, Math.min(cues.length - 1, low))] || null;
}

export function resolveTrickplayTile(meta = {}, timeMs = 0) {
  const width = Number(meta.width) || 0;
  const height = Number(meta.height) || 0;
  const tileWidth = Number(meta.tileWidth) || 0;
  const tileHeight = Number(meta.tileHeight) || 0;
  const thumbnailCount = Number(meta.thumbnailCount) || 0;
  const intervalMs = Number(meta.intervalMs) || 10000;

  if (!width || !height || !tileWidth || !tileHeight || !thumbnailCount || !intervalMs) {
    return null;
  }

  const perSheet = tileWidth * tileHeight;
  const rawIndex = Math.floor(Math.max(0, Number(timeMs) || 0) / intervalMs);
  const frameIndex = Math.max(0, Math.min(thumbnailCount - 1, rawIndex));
  const sheetIndex = Math.floor(frameIndex / perSheet);
  const offsetInSheet = frameIndex % perSheet;
  const col = offsetInSheet % tileWidth;
  const row = Math.floor(offsetInSheet / tileWidth);

  const baseUrl = String(meta.baseUrl || "").replace(/\/+$/, "");
  const itemId = encodeURIComponent(String(meta.itemId || ""));
  const mediaSourceId = meta.mediaSourceId ? `?mediaSourceId=${encodeURIComponent(String(meta.mediaSourceId))}` : "";
  const apiKeyParam = meta.apiKey
    ? `${mediaSourceId ? "&" : "?"}api_key=${encodeURIComponent(String(meta.apiKey))}`
    : "";
  const url = baseUrl && itemId
    ? `${baseUrl}/Videos/${itemId}/Trickplay/${width}/${sheetIndex}.jpg${mediaSourceId}${apiKeyParam}`
    : "";

  return {
    frameIndex,
    sheetIndex,
    col,
    row,
    x: col * width,
    y: row * height,
    width,
    height,
    sheetWidth: tileWidth * width,
    sheetHeight: tileHeight * height,
    url
  };
}

export function parseBifIndex(arrayBuffer) {
  if (!arrayBuffer || arrayBuffer.byteLength < 64) {
    return null;
  }
  const view = new DataView(arrayBuffer);
  for (let i = 0; i < BIF_MAGIC.length; i += 1) {
    if (view.getUint8(i) !== BIF_MAGIC[i]) {
      return null;
    }
  }

  const version = view.getUint32(8, true);
  const count = view.getUint32(12, true);
  const multiplier = view.getUint32(16, true) || 1000;
  const indexOffset = 64;
  if (arrayBuffer.byteLength < indexOffset + (count + 1) * 8) {
    return null;
  }

  const entries = [];
  for (let i = 0; i < count; i += 1) {
    const pos = indexOffset + i * 8;
    const timestamp = view.getUint32(pos, true);
    const offset = view.getUint32(pos + 4, true);
    const nextOffset = view.getUint32(pos + 12, true);
    if (nextOffset <= offset || nextOffset > arrayBuffer.byteLength) {
      continue;
    }
    entries.push({
      timeMs: timestamp * multiplier,
      offset,
      length: nextOffset - offset
    });
  }

  return { version, multiplier, entries };
}

export function extractBifFrame(arrayBuffer, index, timeMs = 0) {
  const entries = index?.entries;
  if (!arrayBuffer || !Array.isArray(entries) || !entries.length) {
    return null;
  }
  const target = Math.max(0, Number(timeMs) || 0);
  let low = 0;
  let high = entries.length - 1;
  let best = 0;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (entries[mid].timeMs <= target) {
      best = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  const entry = entries[best];
  if (!entry || entry.offset + entry.length > arrayBuffer.byteLength) {
    return null;
  }
  return new Uint8Array(arrayBuffer, entry.offset, entry.length);
}

export function createSeekThumbnailSession(source = null) {
  if (!source || typeof source !== "object") {
    return {
      active: false,
      ready: false,
      async load() {
        return false;
      },
      getPreview() {
        return null;
      },
      destroy() {}
    };
  }

  let vttCues = null;
  let bifBuffer = null;
  let bifIndex = null;
  let ready = false;
  let destroyed = false;
  let lastObjectUrl = "";
  let lastBifKey = -1;

  const revokeLast = () => {
    if (lastObjectUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      try {
        URL.revokeObjectURL(lastObjectUrl);
      } catch (_) {
        // ignore
      }
      lastObjectUrl = "";
    }
  };

  return {
    active: true,
    get ready() {
      return ready;
    },
    async load() {
      if (destroyed) return false;
      try {
        if (source.trickplay) {
          ready = true;
          return true;
        }
        if (source.vttUrl) {
          const response = await fetch(source.vttUrl);
          if (!response.ok || destroyed) return false;
          const text = await response.text();
          vttCues = parseWebVttThumbnails(text, source.vttUrl);
          ready = vttCues.length > 0;
          return ready;
        }
        if (source.bifUrl) {
          const response = await fetch(source.bifUrl);
          if (!response.ok || destroyed) return false;
          const buffer = await response.arrayBuffer();
          if (destroyed) return false;
          const parsed = parseBifIndex(buffer);
          if (!parsed || !parsed.entries.length) return false;
          bifBuffer = buffer;
          bifIndex = parsed;
          ready = true;
          return true;
        }
      } catch (_) {
        return false;
      }
      return false;
    },
    getPreview(timeMs) {
      if (!ready || destroyed) return null;
      if (source.trickplay) {
        const tile = resolveTrickplayTile(source.trickplay, timeMs);
        if (!tile || !tile.url) return null;
        return {
          kind: "sprite",
          url: tile.url,
          x: tile.x,
          y: tile.y,
          width: tile.width,
          height: tile.height,
          sheetWidth: tile.sheetWidth,
          sheetHeight: tile.sheetHeight
        };
      }
      if (vttCues) {
        const cue = findWebVttCue(vttCues, timeMs);
        if (!cue) return null;
        return {
          kind: cue.width > 0 && cue.height > 0 ? "sprite" : "image",
          url: cue.url,
          x: cue.x,
          y: cue.y,
          width: cue.width,
          height: cue.height
        };
      }
      if (bifBuffer && bifIndex) {
        const bucket = Math.floor(Math.max(0, Number(timeMs) || 0) / (bifIndex.multiplier || 1000));
        if (bucket !== lastBifKey || !lastObjectUrl) {
          const bytes = extractBifFrame(bifBuffer, bifIndex, timeMs);
          if (!bytes) return null;
          if (typeof Blob !== "undefined" && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
            revokeLast();
            lastObjectUrl = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
            lastBifKey = bucket;
          } else {
            return null;
          }
        }
        return { kind: "image", url: lastObjectUrl };
      }
      return null;
    },
    destroy() {
      destroyed = true;
      ready = false;
      revokeLast();
      vttCues = null;
      bifBuffer = null;
      bifIndex = null;
    }
  };
}
