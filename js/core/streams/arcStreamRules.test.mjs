import assert from "node:assert/strict";
import test from "node:test";
import { applyArcStreamRules, extractArcStreamTraits } from "./arcStreamRules.js";

test("CUSTOM passthrough preserves exact stream order when no Arc overrides are active", () => {
  const streams = [
    { id: "1", title: "Movie.2024.720p.WEB-DL-BAD" },
    { id: "2", title: "Movie.2024.2160p.REMUX-FraMeSToR" }
  ];
  const result = applyArcStreamRules(streams, {
    style: "CUSTOM",
    listSort: "SOURCE_ORDER",
    speedLimitMbps: 0,
    hideLowQualityGroups: false,
    hideUpscales: false
  });
  assert.deepEqual(
    result.streams.map((s) => s.id),
    ["1", "2"]
  );
  assert.equal(result.hiddenCount, 0);
});

test("HOME_CINEMA ranks 4K remux from trusted group above 1080p compressed encode", () => {
  const streams = [
    { id: "small", title: "Film.2024.1080p.WEB-DL.x265-MeGusta", behaviorHints: { videoSize: 2 * 1024 ** 3 } },
    { id: "remux", title: "Film.2024.2160p.UHD.BluRay.REMUX.DV.TrueHD.Atmos-FraMeSToR", behaviorHints: { videoSize: 55 * 1024 ** 3 } }
  ];
  const result = applyArcStreamRules(streams, {
    style: "HOME_CINEMA",
    listSort: "BEST_MATCH",
    hideLowQualityGroups: false,
    boostTrustedGroups: true
  });
  assert.equal(result.streams[0].id, "remux");
  assert.ok(result.streams[0].arcReasons.some((r) => r.kind === "TRUSTED_GROUP"));
});

test("DATA_SAVER favors smaller efficient 1080p encode over huge 4K remux", () => {
  const streams = [
    { id: "huge", title: "Film.2024.2160p.REMUX.TrueHD-FraMeSToR", behaviorHints: { videoSize: 60 * 1024 ** 3 } },
    { id: "lean", title: "Film.2024.1080p.WEB-DL.x265.HEVC-FLUX", behaviorHints: { videoSize: 2.5 * 1024 ** 3 } }
  ];
  const result = applyArcStreamRules(streams, {
    style: "DATA_SAVER",
    listSort: "BEST_MATCH"
  });
  assert.equal(result.streams[0].id, "lean");
});

test("TRaSH and compressed exclusions honor minimumRemaining = 5 safeguard", () => {
  const streams = [
    { id: "1", title: "Show.S01E01.1080p.WEB-DL-YTS" },
    { id: "2", title: "Show.S01E01.1080p.WEB-DL-MeGusta" },
    { id: "3", title: "Show.S01E01.1080p.WEB-DL-RARBG" },
    { id: "4", title: "Show.S01E01.1080p.WEB-DL-FGT" },
    { id: "5", title: "Show.S01E01.1080p.WEB-DL-aXXo" },
    { id: "6", title: "Show.S01E01.1080p.WEB-DL-FLUX" },
    { id: "7", title: "Show.S01E01.1080p.WEB-DL-NTb" }
  ];
  const result = applyArcStreamRules(streams, {
    style: "RECOMMENDED",
    hideLowQualityGroups: true,
    minimumRemaining: 5
  });
  assert.equal(result.streams.length, 5);
  assert.equal(result.hiddenCount, 2);
  assert.ok(result.streams.some((s) => s.id === "6"));
  assert.ok(result.streams.some((s) => s.id === "7"));
});

test("speedLimitMbps demotes high-bitrate 4K remux below fitting 1080p stream and tags reasons", () => {
  const streams = [
    {
      id: "remux-4k",
      title: "Dune.2021.2160p.REMUX-FraMeSToR",
      behaviorHints: { videoSize: 60 * 1024 ** 3 }
    },
    {
      id: "web-1080",
      title: "Dune.2021.1080p.WEB-DL-FLUX",
      behaviorHints: { videoSize: 8 * 1024 ** 3 }
    }
  ];
  const result = applyArcStreamRules(
    streams,
    {
      style: "HOME_CINEMA",
      listSort: "BEST_MATCH",
      speedLimitMbps: 50,
      stayWithinSpeed: true
    },
    { itemType: "movie", runtimeSeconds: 7200 }
  );
  assert.equal(result.streams[0].id, "web-1080");
  assert.equal(result.streams[1].id, "remux-4k");
  assert.ok(result.streams[0].arcReasons.some((r) => r.kind === "FITS_SPEED"));
  assert.ok(result.streams[1].arcReasons.some((r) => r.kind === "MAY_BUFFER"));
});

test("extractArcStreamTraits detects upscale labels", () => {
  const traits = extractArcStreamTraits({ title: "Classic.1994.2160p.AI.Enhanced.Upscaled-GRP" });
  assert.equal(traits.upscale, true);
  assert.equal(traits.resolution, 2160);
});

test("requireAtmos keeps only Dolby Atmos streams and attaches ATMOS reason", () => {
  const streams = [
    { id: "dts", title: "Film.2024.2160p.BluRay.DTS-HD.MA.5.1-FLUX" },
    { id: "atmos", title: "Film.2024.2160p.WEB-DL.DDP5.1.Atmos-NTb" },
    { id: "truehd", title: "Film.2024.2160p.REMUX.TrueHD.Dolby.Atmos.7.1-FraMeSToR" }
  ];
  const result = applyArcStreamRules(streams, {
    style: "CUSTOM",
    listSort: "SOURCE_ORDER",
    requireAtmos: true
  });
  assert.deepEqual(
    result.streams.map((s) => s.id),
    ["atmos", "truehd"]
  );
  assert.equal(result.hiddenCount, 1);
  assert.ok(result.streams.every((s) => s.arcReasons.some((r) => r.kind === "ATMOS")));
});

test("requireAtmos detects stylized Unicode Atmos labels in AIOStreams format", () => {
  const streams = [
    {
      id: "plain",
      name: "AIOStreams 4K",
      description: "HEVC · 10bit · HDR10\nDD+ · DTS-HD MA # 5.1\n[TB] Library · FRNcR"
    },
    {
      id: "unicode-atmos",
      name: "AIOStreams 4K",
      streamPresentation: {
        subtitle: "𝗔𝘁𝗺𝗼𝘀 · DD+ · DTS-HD MA # 5.1 · 2.0\n[TB] ComeTorz · SUPERSONiC"
      }
    }
  ];
  const result = applyArcStreamRules(streams, {
    style: "CUSTOM",
    listSort: "SOURCE_ORDER",
    requireAtmos: true
  });
  assert.deepEqual(
    result.streams.map((s) => s.id),
    ["unicode-atmos"]
  );
  assert.equal(result.hiddenCount, 1);
  assert.ok(result.streams[0].arcReasons.some((r) => r.kind === "ATMOS"));
});

test("hideLowQualityGroups in CUSTOM filters multi-line YTS, CAM, and 480p down to 1 remaining", () => {
  const streams = [
    { id: "yts", title: "Movie (2024)\n1080p · HEVC\n🛡 [TB] Library · 𝖸𝖳𝖲" },
    { id: "cam", title: "Movie (2024) 1080p HDCAM" },
    { id: "sd", title: "Movie (2024) 480p WEB-DL" },
    { id: "good", title: "Movie (2024)\n2160p · BluRay\n[TB] Library · FRNcR" }
  ];
  const result = applyArcStreamRules(streams, {
    style: "CUSTOM",
    listSort: "SOURCE_ORDER",
    hideLowQualityGroups: true
  });
  assert.deepEqual(
    result.streams.map((s) => s.id),
    ["good"]
  );
  assert.equal(result.hiddenCount, 3);
});
