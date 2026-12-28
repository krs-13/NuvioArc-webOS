import { escapeHtml } from "../home/homeUtils.js";

function sanitizeHost(rawUrl) {
  const value = String(rawUrl || "").trim();
  if (!value) return "—";
  try {
    const parsed = new URL(value);
    return parsed.hostname || "—";
  } catch (_) {
    return "—";
  }
}

function formatSizeMbOrGb(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return "—";
  const gb = num / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  const mb = num / (1024 * 1024);
  return `${Math.round(mb)} MB`;
}

function computeBufferAheadSeconds(video, currentSeconds) {
  if (!video || !video.buffered || typeof video.buffered.length !== "number") {
    return null;
  }
  const t = Number(currentSeconds) || 0;
  for (let i = 0; i < video.buffered.length; i += 1) {
    const start = video.buffered.start(i);
    const end = video.buffered.end(i);
    if (t >= start - 0.5 && t <= end + 0.5) {
      return Math.max(0, end - t);
    }
  }
  return null;
}

export function buildPlayerStatsSnapshot(player = {}) {
  const video = player?.video || player?.videoEl || null;
  const candidate = player?.getCurrentStreamCandidate?.() || null;
  const width = Number(video?.videoWidth || player?.webOsVideoWidth || 0);
  const height = Number(video?.videoHeight || player?.webOsVideoHeight || 0);
  const resolution = width > 0 && height > 0 ? `${width}x${height}` : "—";
  const currentSec = Number(player?.getPlaybackCurrentSeconds?.() ?? video?.currentTime ?? 0);
  const durationSec = Number(player?.getPlaybackDurationSeconds?.() ?? video?.duration ?? 0);
  const bufferAhead = computeBufferAheadSeconds(video, currentSec);
  const engine = player?.isWebOsNativePlaybackActive?.()
    ? "webOS Native"
    : player?.hlsInstance
      ? "HLS.js"
      : player?.dashInstance
        ? "DASH"
        : "HTML5";
  const sizeBytes = Number(candidate?.behaviorHints?.videoSize ?? candidate?.sizeBytes ?? candidate?.size ?? 0);
  const estMbps =
    sizeBytes > 0 && durationSec > 60
      ? ((sizeBytes * 8) / (durationSec * 1_000_000)).toFixed(1)
      : candidate?.arcEstimatedMbps
        ? Number(candidate.arcEstimatedMbps).toFixed(1)
        : "";
  const hdrLabel = player?.isHdrPlaybackActive?.()
    ? "HDR / DV"
    : /\b(?:dolby[ ._-]?vision|dovi|dv)\b/i.test(String(candidate?.name || ""))
      ? "Dolby Vision"
      : /\bhdr10\+?\b/i.test(String(candidate?.name || ""))
        ? "HDR10"
        : "SDR";
  const audioLabel = String(
    player?.selectedAudioTrackLabel ||
      player?.currentAudioTrack?.label ||
      player?.currentAudioTrack?.language ||
      "—"
  ).trim();
  const speed = Number(player?.getPlaybackSpeed?.() ?? video?.playbackRate ?? 1);

  return {
    resolution,
    hdr: hdrLabel,
    engine,
    audio: audioLabel || "—",
    buffer: bufferAhead != null ? `${bufferAhead.toFixed(1)}s` : "—",
    speed: `${speed.toFixed(2)}x`,
    size: formatSizeMbOrGb(sizeBytes),
    bitrate: estMbps ? `~${estMbps} Mbps` : "—",
    addon: String(candidate?.addonName || "—").trim() || "—",
    host: sanitizeHost(player?.activePlaybackUrl || candidate?.url || "")
  };
}

export function renderPlayerStatsMarkup(snapshot = {}) {
  const rows = [
    ["Resolution", snapshot.resolution],
    ["Dynamic Range", snapshot.hdr],
    ["Engine", snapshot.engine],
    ["Audio", snapshot.audio],
    ["Buffer Ahead", snapshot.buffer],
    ["Speed", snapshot.speed],
    ["File Size", snapshot.size],
    ["Est. Bitrate", snapshot.bitrate],
    ["Add-on", snapshot.addon],
    ["Host", snapshot.host]
  ];
  return `
    <div class="player-stats-title">Nuvio Arc • Stats</div>
    ${rows
      .map(
        ([label, value]) => `
        <div class="player-stats-row">
          <span class="player-stats-label">${escapeHtml(label)}</span>
          <span class="player-stats-value">${escapeHtml(String(value ?? "—"))}</span>
        </div>`
      )
      .join("")}
  `;
}
