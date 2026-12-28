import { sizeBytesFromStreamText } from "../debrid/streamTextSizeParser.js";
import { normalizeMathematicalAlphanumericSymbols } from "./streamDisplayText.js";

export const DEFAULT_SPEED_CEILING = 0.6;
export const DEFAULT_MIN_REMAINING = 5;

const DEFAULT_MOVIE_RUNTIME_SECONDS = 7200;
const DEFAULT_SERIES_RUNTIME_SECONDS = 2700;

const UPSCALE_REGEX = /(?:^|[ ._-])(?:upscaled?|ai[ ._-]?enhanced|ai[ ._-]?upscale)(?:$|[ ._-])/i;

// Ported from Nuvio Arc StreamRankingPresets.kt & TrashReleaseGroups.kt (MIT TRaSH Guides).
const REMUX_TIER_1 = new Set(
  [
    "3l",
    "atelier",
    "bizkit",
    "bluranium",
    "bmf",
    "cinephiles",
    "framestor",
    "piramidhead",
    "pmp",
    "wildcat",
    "zq"
  ]
);
const REMUX_TIER_2 = new Set(["ncmt", "playbd", "sicfoi", "surfinbird", "tepes"]);
const REMUX_TIER_3 = new Set(
  [
    "12gaugeshotgun",
    "decibel",
    "epsilon",
    "hifi",
    "ift",
    "kralimarko",
    "ntb",
    "ptp",
    "sumvision",
    "toa",
    "triton"
  ]
);

const WEB_TIER_1 = new Set(
  [
    "abbie",
    "ajp69",
    "apex",
    "paxa",
    "pexa",
    "xepa",
    "blutonium",
    "byndr",
    "cmrg",
    "crfw",
    "crud",
    "flux",
    "gnome",
    "hone",
    "kings",
    "kitsune",
    "madsky",
    "nosivid",
    "ntb",
    "ntg",
    "rawr",
    "sic",
    "tepes",
    "thefarm",
    "zorosenpai"
  ]
);
const WEB_TIER_2 = new Set(
  [
    "db",
    "flights",
    "miu",
    "monkee",
    "mzabi",
    "phoenix",
    "playweb",
    "sbr",
    "smurf",
    "tommy",
    "xebec",
    "4kbec",
    "cebex"
  ]
);
const WEB_TIER_3 = new Set(
  [
    "bloom",
    "dooky",
    "gnomission",
    "hhweb",
    "ninjacentral",
    "npms",
    "roccat",
    "sigma",
    "slignome",
    "swaglanger"
  ]
);

const BLURAY_TIER_1 = new Set(
  [
    "atelier",
    "bbq",
    "bmf",
    "c0ke",
    "chotab",
    "crisc",
    "ctrlhd",
    "d-z0n3",
    "dariush",
    "decibel",
    "don",
    "ebp",
    "edph",
    "geek",
    "lolhd",
    "mainframe",
    "ncmt",
    "pter",
    "tayto",
    "tdd",
    "tnp",
    "viethd",
    "w4nk3r",
    "zq",
    "zorosenpai"
  ]
);

export const COMPRESSED_GROUPS = new Set([
  "axxo",
  "megusta",
  "msd",
  "mhd",
  "nhd",
  "nsd",
  "yify",
  "yts"
]);

export const TRASH_EXCLUDED_GROUPS = new Set([
  // LQ
  "24xhd",
  "41rgb",
  "4k4u",
  "aoc",
  "aroma",
  "axxo",
  "azaze",
  "barc0de",
  "bauckley",
  "bdc",
  "btm",
  "c1nem4",
  "c4k",
  "cddhd",
  "chaos",
  "cine",
  "cleanup",
  "collective",
  "creative24",
  "crewsade",
  "ctfoh",
  "d3g",
  "ddr",
  "dnl",
  "drx",
  "epic",
  "fangding0",
  "feranki1980",
  "fgt",
  "fmd",
  "frds",
  "fzhd",
  "ghd",
  "gpthd",
  "hdhub4u",
  "hds",
  "hdt",
  "hdtime",
  "hdwing",
  "intenso",
  "iplanet",
  "jennaortegauhd",
  "jennaortega",
  "jff",
  "kingdom",
  "kira",
  "l0sernight",
  "leffe",
  "liber8",
  "ligas",
  "lucy",
  "markii",
  "mesc",
  "mhd",
  "msd",
  "nhanc3",
  "nhd",
  "nikt0",
  "nogroup",
  "nogrp",
  "nsd",
  "oft",
  "pahe.ph",
  "pahe",
  "pahe.in",
  "patomiel",
  "prodji",
  "ptnk",
  "rarbg",
  "rbb",
  "rdn",
  "rifftrax",
  "ru4hd",
  "santi",
  "scene",
  "shd",
  "shieldbearer",
  "stuttershit",
  "sunscreen",
  "syncup",
  "tbs",
  "tekno3d",
  "tiko",
  "visionplushdr-x",
  "visionplushdr1000",
  "visionplushdr",
  "waf",
  "x0r",
  "zeus",
  // Bad dual groups
  "alfahd",
  "bat",
  "blackbit",
  "bnd",
  "c.a.a",
  "c76",
  "cory",
  "cypher",
  "eniahd",
  "extreme",
  "foxx",
  "g4ris",
  "gueira",
  "lcd",
  "mge",
  "mlh",
  "n3g4n",
  "onlymovie",
  "pthome",
  "riper",
  "sigla",
  "tars",
  "tokar86a",
  "turg",
  "tvr",
  "vnlls",
  "wtv",
  "xiquexique",
  "yatogam1",
  "yusukefla",
  "zigzag",
  "znm",
  // Generated Dynamic HDR
  "bitor",
  "depraved",
  "guyzo",
  "br-guyzo",
  "sasukeduck",
  "tarunk9c",
  "vd0n",
  "vector",
  "visionxpert"
]);

const LOW_QUALITY_REGEX = /\b(?:cam|hdcam|ts|telesync|tc|dvdscr|screener|r5|360p|480p|hc[ ._-]?hdrip)\b/i;

function combinedStreamText(stream = {}) {
  const joined = [
    stream?.behaviorHints?.filename,
    stream?.name,
    stream?.title,
    stream?.description,
    stream?.quality,
    stream?.streamPresentation?.title,
    stream?.streamPresentation?.subtitle,
    stream?.streamPresentation?.description,
    stream?.raw?.name,
    stream?.raw?.title,
    stream?.raw?.description
  ]
    .filter(Boolean)
    .join(" ");
  return normalizeMathematicalAlphanumericSymbols(joined);
}

function parseResolution(text, stream = {}) {
  if (/\b(?:2160p|4k|uhd)\b/i.test(text)) return 2160;
  if (/\b1440p\b/i.test(text)) return 1440;
  if (/\b1080p\b/i.test(text)) return 1080;
  if (/\b720p\b/i.test(text)) return 720;
  if (/\b(?:480p|sd)\b/i.test(text)) return 480;
  const qv = Number(stream?.qualityValue);
  if (qv >= 2160) return 2160;
  if (qv >= 1080) return 1080;
  if (qv >= 720) return 720;
  if (qv >= 480) return 480;
  return 0;
}

function parseSource(text) {
  if (/\bremux\b/i.test(text)) return "REMUX";
  if (/\b(?:blu[-. ]?ray|bdrip|brrip|uhd[-. ]?bd)\b/i.test(text)) return "BLURAY";
  if (/\bweb[-. ]?dl\b/i.test(text)) return "WEB_DL";
  if (/\bweb[-. ]?rip\b/i.test(text)) return "WEBRIP";
  if (/\bhdtv\b/i.test(text)) return "HDTV";
  if (/\bdvd(?:rip)?\b/i.test(text)) return "DVD";
  if (/\b(?:cam|ts|telesync|tc|hdcam)\b/i.test(text)) return "CAM";
  return "UNKNOWN";
}

const NON_GROUP_TOKEN_REGEX =
  /^(?:x264|x265|h264|h265|hevc|av1|aac|ac3|eac3|dts|atmos|hdr|hdr10\+?|dv|sdr|1080p|2160p|1440p|720p|480p|360p|web|web-dl|webrip|bluray|remux|proper|repack|10bit|8bit|\d+(?:\.\d+)?[dhm]?)$/i;

function parseReleaseGroup(stream = {}) {
  const candidates = [
    stream?.behaviorHints?.filename,
    stream?.title,
    stream?.name,
    stream?.description
  ].filter(Boolean);

  for (const raw of candidates) {
    const lines = normalizeMathematicalAlphanumericSymbols(String(raw)).split(/\r?\n/);
    for (const line of lines) {
      const cleaned = line.trim().replace(/\.(?:mkv|mp4|avi|mov|m4v|ts|webm)$/i, "");
      if (!cleaned) continue;

      const suffixMatch = cleaned.match(/[·•|]\s*([A-Za-z0-9][A-Za-z0-9._-]{1,24})\s*$/);
      if (suffixMatch) {
        const candidate = suffixMatch[1].replace(/[.)\]]+$/, "");
        if (candidate && !NON_GROUP_TOKEN_REGEX.test(candidate)) {
          return candidate;
        }
      }

      const match = cleaned.match(/-([A-Za-z0-9][A-Za-z0-9._]{0,24})(?:[\s\])]|$)/);
      if (match) {
        const candidate = match[1].replace(/[.)\]]+$/, "");
        if (candidate && !NON_GROUP_TOKEN_REGEX.test(candidate)) {
          return candidate;
        }
      }
    }
  }
  return "";
}

function parseSizeBytes(stream = {}) {
  const hintSize = Number(stream?.behaviorHints?.videoSize ?? stream?.sizeBytes ?? stream?.size);
  if (Number.isFinite(hintSize) && hintSize > 0) {
    return hintSize;
  }
  return sizeBytesFromStreamText(stream) || 0;
}

function isReadyToPlay(stream = {}) {
  const status = String(stream?.debridCacheStatus || "")
    .trim()
    .toLowerCase();
  if (status === "cached" || status === "ready") return true;
  if (status === "uncached" || status === "downloading") return false;
  if (stream?.url && !stream?.infoHash) return true;
  return false;
}

function trustedGroupBoost(source, groupLower) {
  if (!groupLower) return 0;
  if (source === "REMUX") {
    if (REMUX_TIER_1.has(groupLower)) return 300;
    if (REMUX_TIER_2.has(groupLower)) return 200;
    if (REMUX_TIER_3.has(groupLower)) return 100;
  }
  if (source === "WEB_DL" || source === "WEBRIP") {
    if (WEB_TIER_1.has(groupLower)) return 300;
    if (WEB_TIER_2.has(groupLower)) return 200;
    if (WEB_TIER_3.has(groupLower)) return 100;
  }
  if (source === "BLURAY") {
    if (BLURAY_TIER_1.has(groupLower)) return 250;
  }
  return 0;
}

export function extractArcStreamTraits(stream = {}, context = {}) {
  const text = combinedStreamText(stream);
  const resolution = parseResolution(text, stream);
  const source = parseSource(text);
  const group = parseReleaseGroup(stream);
  const groupLower = group.toLowerCase();
  const sizeBytes = parseSizeBytes(stream);
  const sizeGb = sizeBytes > 0 ? sizeBytes / (1024 * 1024 * 1024) : 0;
  const isSeries = ["series", "tv", "anime"].includes(String(context?.itemType || "").toLowerCase());
  const runtimeSeconds =
    Number(context?.runtimeSeconds) > 0
      ? Number(context.runtimeSeconds)
      : isSeries
        ? DEFAULT_SERIES_RUNTIME_SECONDS
        : DEFAULT_MOVIE_RUNTIME_SECONDS;
  const estimatedMbps = sizeBytes > 0 ? (sizeBytes * 8) / (runtimeSeconds * 1_000_000) : 0;
  const hdrDv = /\b(?:dolby[ ._-]?vision|dovi|dv)\b/i.test(text);
  const hdr10 = /\bhdr(?:10\+?)?\b/i.test(text);
  const hasHdr = Boolean(hdrDv || hdr10 || /\b(?:hdr|hdr10\+?|dolby[ ._-]?vision|hlg)\b/i.test(text));
  const hasPortuguese = Boolean(
    /(?:^|[\s._\-[(|/])(?:pt[-_ .]?br|portugu[eê]s|brazilian|dublado|dual[ ._-]?[aá]udio|nacional|ptbr)(?:$|[\s._\-)|/\]])/i.test(
      text
    ) || /🇧🇷|🇵🇹/.test(text)
  );
  const losslessAudio = /\b(?:truehd|dts[ ._-]?hd|atmos|flac|pcm)\b/i.test(text);
  const hasAtmos = /\b(?:dolby[ ._-]?atmos|atmos)\b/i.test(text);
  const efficientCodec = /\b(?:hevc|x265|h\.?265|av1)\b/i.test(text);
  const upscale = UPSCALE_REGEX.test(text);
  const compressedGroup = Boolean(groupLower && COMPRESSED_GROUPS.has(groupLower));
  const trashExcluded = Boolean(groupLower && TRASH_EXCLUDED_GROUPS.has(groupLower));
  const lowQuality =
    compressedGroup ||
    trashExcluded ||
    source === "CAM" ||
    source === "DVD" ||
    (resolution > 0 && resolution <= 480) ||
    LOW_QUALITY_REGEX.test(text);
  const trustedBoost = trustedGroupBoost(source, groupLower);
  const readyToPlay = isReadyToPlay(stream);
  const isCached = Boolean(
    readyToPlay || /⚡|\[(?:rd|ad|tb|pm|ed|dl)\+\]|\bcached\b|\binstant\b/i.test(text)
  );
  const isDualOrMulti = /\b(?:dual|multi)\b/i.test(text);

  return {
    resolution,
    source,
    group,
    groupLower,
    sizeBytes,
    sizeGb,
    estimatedMbps,
    hdrDv,
    hdr10,
    hasHdr,
    hasPortuguese,
    losslessAudio,
    hasAtmos,
    efficientCodec,
    upscale,
    compressedGroup,
    trashExcluded,
    lowQuality,
    trustedBoost,
    readyToPlay,
    isCached,
    isDualOrMulti
  };
}

function scoreStreamByStyle(traits, style, boostTrustedGroups) {
  let score = 0;

  if (boostTrustedGroups && traits.trustedBoost > 0) {
    score += traits.trustedBoost;
  }
  if (traits.compressedGroup) {
    score -= 1000;
  } else if (traits.trashExcluded) {
    score -= 400;
  }
  if (traits.upscale) {
    score -= 500;
  }
  if (traits.readyToPlay) {
    score += 120;
  }

  switch (style) {
    case "HOME_CINEMA":
      if (traits.resolution === 2160) score += 500;
      else if (traits.resolution === 1080) score += 300;
      else if (traits.resolution === 720) score += 100;
      if (traits.source === "REMUX") score += 300;
      else if (traits.source === "BLURAY") score += 200;
      else if (traits.source === "WEB_DL") score += 150;
      if (traits.hdrDv) score += 80;
      if (traits.hdr10) score += 50;
      if (traits.losslessAudio) score += 100;
      break;
    case "STREAMING_4K":
      if (traits.resolution === 2160) score += 500;
      else if (traits.resolution === 1080) score += 250;
      if (traits.source === "WEB_DL") score += 250;
      else if (traits.source === "WEBRIP") score += 180;
      else if (traits.source === "BLURAY") score += 150;
      else if (traits.source === "REMUX") score += 100;
      if (traits.hdrDv || traits.hdr10) score += 60;
      if (traits.efficientCodec) score += 40;
      break;
    case "HD_1080":
      if (traits.resolution === 1080) score += 500;
      else if (traits.resolution === 720) score += 250;
      else if (traits.resolution === 2160) score += 120;
      if (traits.source === "WEB_DL" || traits.source === "BLURAY") score += 180;
      else if (traits.source === "REMUX") score += 120;
      if (traits.efficientCodec) score += 30;
      break;
    case "DATA_SAVER":
      if (traits.resolution === 1080) score += 350;
      else if (traits.resolution === 720) score += 300;
      else if (traits.resolution === 2160) score += 100;
      if (traits.efficientCodec) score += 150;
      if (traits.sizeGb > 0) {
        score += Math.max(0, 120 - traits.sizeGb * 8);
      }
      break;
    case "QUICK_START":
      if (traits.readyToPlay) score += 500;
      if (traits.resolution === 1080) score += 300;
      else if (traits.resolution === 2160) score += 220;
      else if (traits.resolution === 720) score += 200;
      if (traits.sizeGb > 0) {
        score += Math.max(0, 100 - traits.sizeGb * 5);
      }
      break;
    case "ANIME":
      if (traits.resolution === 1080) score += 450;
      else if (traits.resolution === 2160) score += 300;
      if (traits.source === "BLURAY" || traits.source === "WEB_DL") score += 180;
      if (traits.isDualOrMulti) score += 80;
      if (traits.efficientCodec) score += 40;
      break;
    case "RECOMMENDED":
    default:
      if (traits.resolution === 2160) score += 420;
      else if (traits.resolution === 1080) score += 380;
      else if (traits.resolution === 720) score += 180;
      if (traits.source === "REMUX") score += 220;
      else if (traits.source === "BLURAY") score += 200;
      else if (traits.source === "WEB_DL") score += 190;
      else if (traits.source === "WEBRIP") score += 130;
      if (traits.hdrDv) score += 45;
      if (traits.hdr10) score += 30;
      if (traits.losslessAudio) score += 35;
      if (traits.efficientCodec) score += 20;
      break;
  }

  return score;
}

function buildReasons(traits, rules, speedCeilingMbps) {
  const reasons = [];
  if (traits.trustedBoost > 0 && rules.boostTrustedGroups !== false) {
    reasons.push({ kind: "TRUSTED_GROUP", label: "Trusted" });
  }
  if (traits.hasAtmos && rules?.requireAtmos) {
    reasons.push({ kind: "ATMOS", label: "Atmos" });
  }
  if (traits.hasHdr && rules?.requireHdr) {
    reasons.push({ kind: "HDR", label: traits.hdrDv ? "DV" : "HDR" });
  }
  if (traits.hasPortuguese && rules?.requirePortuguese) {
    reasons.push({ kind: "PT_BR", label: "PT-BR" });
  }
  if (traits.isCached && rules?.requireCached) {
    reasons.push({ kind: "CACHED", label: "Cached" });
  }
  if (speedCeilingMbps > 0 && traits.estimatedMbps > 0) {
    if (traits.estimatedMbps > speedCeilingMbps) {
      reasons.push({
        kind: "MAY_BUFFER",
        label: `May buffer (~${Math.round(traits.estimatedMbps)} Mbps)`
      });
    } else {
      reasons.push({ kind: "FITS_SPEED", label: "Fits speed" });
    }
  }
  if (traits.upscale) {
    reasons.push({ kind: "UPSCALE", label: "Upscale" });
  } else if (traits.compressedGroup || traits.trashExcluded) {
    reasons.push({ kind: "LOW_QUALITY_GROUP", label: "LQ group" });
  }
  return reasons;
}

export function applyArcStreamRules(streams = [], rules = {}, context = {}) {
  const list = Array.isArray(streams) ? streams : [];
  if (!list.length) {
    return {
      streams: [],
      hiddenCount: 0,
      stats: { total: 0, shown: 0, trusted: 0, mayBuffer: 0, hiddenLq: 0 }
    };
  }

  const style = String(rules?.style || "CUSTOM")
    .trim()
    .toUpperCase();
  const listSort = String(rules?.listSort || "SOURCE_ORDER")
    .trim()
    .toUpperCase();
  const speedLimitMbps = Number(rules?.speedLimitMbps || 0);
  const speedCeilingMbps =
    speedLimitMbps > 0 ? speedLimitMbps * (Number(rules?.speedCeiling) || DEFAULT_SPEED_CEILING) : 0;
  const stayWithinSpeed = rules?.stayWithinSpeed !== false;
  const hideLowQualityGroups = Boolean(rules?.hideLowQualityGroups);
  const hideUpscales = Boolean(rules?.hideUpscales);
  const boostTrustedGroups = rules?.boostTrustedGroups !== false;
  const requireAtmos = Boolean(rules?.requireAtmos);
  const requireHdr = Boolean(rules?.requireHdr);
  const requirePortuguese = Boolean(rules?.requirePortuguese);
  const requireCached = Boolean(rules?.requireCached);
  const defaultMinRemaining =
    hideLowQualityGroups && style === "CUSTOM" ? 1 : DEFAULT_MIN_REMAINING;
  const minimumRemaining = Math.max(0, Number(rules?.minimumRemaining ?? defaultMinRemaining));

  // Pure CUSTOM passthrough when no Arc overrides are active.
  const isNoop =
    style === "CUSTOM" &&
    listSort === "SOURCE_ORDER" &&
    speedCeilingMbps <= 0 &&
    !hideLowQualityGroups &&
    !hideUpscales &&
    !requireAtmos &&
    !requireHdr &&
    !requirePortuguese &&
    !requireCached;

  if (isNoop) {
    return {
      streams: list,
      hiddenCount: 0,
      stats: { total: list.length, shown: list.length, trusted: 0, mayBuffer: 0, hiddenLq: 0 }
    };
  }

  const entries = list.map((stream, index) => {
    const traits = extractArcStreamTraits(stream, context);
    const score =
      style === "CUSTOM" && listSort === "SOURCE_ORDER"
        ? 0
        : scoreStreamByStyle(traits, style === "CUSTOM" ? "RECOMMENDED" : style, boostTrustedGroups);
    const mayBuffer = Boolean(speedCeilingMbps > 0 && traits.estimatedMbps > speedCeilingMbps);
    const isExcluded =
      (hideLowQualityGroups && traits.lowQuality) ||
      (hideUpscales && traits.upscale);
    const reasons = buildReasons(traits, rules, speedCeilingMbps);

    return {
      stream: {
        ...stream,
        arcReasons: reasons,
        arcEstimatedMbps: traits.estimatedMbps > 0 ? Math.round(traits.estimatedMbps * 10) / 10 : null,
        arcMayBuffer: mayBuffer
      },
      traits,
      score,
      mayBuffer,
      isExcluded,
      index
    };
  });

  // Safeguard: never hide streams below minimumRemaining.
  let active = entries;
  let hiddenCount = 0;
  if (requireAtmos) {
    const atmosOnly = active.filter((entry) => entry.traits.hasAtmos);
    hiddenCount += active.length - atmosOnly.length;
    active = atmosOnly;
  }
  if (requireHdr) {
    const hdrOnly = active.filter((entry) => entry.traits.hasHdr);
    hiddenCount += active.length - hdrOnly.length;
    active = hdrOnly;
  }
  if (requirePortuguese) {
    const ptOnly = active.filter((entry) => entry.traits.hasPortuguese);
    hiddenCount += active.length - ptOnly.length;
    active = ptOnly;
  }
  if (requireCached) {
    const cachedOnly = active.filter((entry) => entry.traits.isCached);
    hiddenCount += active.length - cachedOnly.length;
    active = cachedOnly;
  }
  if (hideLowQualityGroups || hideUpscales) {
    const kept = active.filter((entry) => !entry.isExcluded);
    if (kept.length >= minimumRemaining || active.length <= minimumRemaining) {
      if (kept.length >= minimumRemaining) {
        hiddenCount += active.length - kept.length;
        active = kept;
      }
    } else {
      // Keep non-excluded first, then pad with excluded in original order up to minimumRemaining.
      const excluded = active.filter((entry) => entry.isExcluded);
      const needed = Math.max(0, minimumRemaining - kept.length);
      const padded = [...kept, ...excluded.slice(0, needed)];
      hiddenCount += active.length - padded.length;
      active = padded;
    }
  }

  const sorted = active.slice().sort((left, right) => {
    if (speedCeilingMbps > 0 && stayWithinSpeed && left.mayBuffer !== right.mayBuffer) {
      return left.mayBuffer ? 1 : -1;
    }

    if (listSort === "RESOLUTION_THEN_SIZE") {
      if (right.traits.resolution !== left.traits.resolution) {
        return right.traits.resolution - left.traits.resolution;
      }
      if (left.traits.sizeBytes !== right.traits.sizeBytes) {
        return (right.traits.sizeBytes || 0) - (left.traits.sizeBytes || 0);
      }
      return left.index - right.index;
    }

    if (listSort === "QUICKEST") {
      if (left.traits.readyToPlay !== right.traits.readyToPlay) {
        return left.traits.readyToPlay ? -1 : 1;
      }
      if (left.traits.sizeBytes > 0 && right.traits.sizeBytes > 0 && left.traits.sizeBytes !== right.traits.sizeBytes) {
        return left.traits.sizeBytes - right.traits.sizeBytes;
      }
      return left.index - right.index;
    }

    if (listSort === "BEST_MATCH" || style !== "CUSTOM") {
      if (right.score !== left.score) {
        return right.score - left.score;
      }
      if (right.traits.resolution !== left.traits.resolution) {
        return right.traits.resolution - left.traits.resolution;
      }
      return left.index - right.index;
    }

    return left.index - right.index;
  });

  return {
    streams: sorted.map((entry) => entry.stream),
    hiddenCount,
    stats: {
      total: list.length,
      shown: sorted.length,
      trusted: sorted.filter((entry) => entry.traits.trustedBoost > 0).length,
      mayBuffer: sorted.filter((entry) => entry.mayBuffer).length,
      hiddenLq: hiddenCount
    }
  };
}
