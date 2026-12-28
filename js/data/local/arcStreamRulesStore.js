import { createProfileScopedStore } from "./profileScopedStore.js";

const KEY = "arcStreamRules";

export const ARC_VIEWING_STYLES = Object.freeze([
  "CUSTOM",
  "RECOMMENDED",
  "HOME_CINEMA",
  "STREAMING_4K",
  "HD_1080",
  "DATA_SAVER",
  "QUICK_START",
  "ANIME"
]);

export const ARC_LIST_SORTS = Object.freeze([
  "SOURCE_ORDER",
  "BEST_MATCH",
  "RESOLUTION_THEN_SIZE",
  "QUICKEST"
]);

export const ARC_SPEED_LIMIT_PRESETS = Object.freeze([0, 25, 50, 100, 200, 500, 1000]);

export const ARC_STYLE_LABELS = Object.freeze({
  CUSTOM: "Custom",
  RECOMMENDED: "Recommended",
  HOME_CINEMA: "Home Cinema",
  STREAMING_4K: "4K Stream",
  HD_1080: "1080p HD",
  DATA_SAVER: "Data Saver",
  QUICK_START: "Quick Start",
  ANIME: "Anime"
});

export const ARC_SORT_LABELS = Object.freeze({
  SOURCE_ORDER: "Source Order",
  BEST_MATCH: "Best Match",
  RESOLUTION_THEN_SIZE: "Res + Size",
  QUICKEST: "Quickest"
});

export const DEFAULT_ARC_STREAM_RULES = Object.freeze({
  style: "CUSTOM",
  listSort: "SOURCE_ORDER",
  speedLimitMbps: 0,
  stayWithinSpeed: true,
  hideLowQualityGroups: false,
  hideUpscales: false,
  boostTrustedGroups: true,
  requireAtmos: false,
  continueWatchingAlwaysPickStream: true
});

function normalizeChoice(value, allowed, fallback) {
  const normalized = String(value || "")
    .trim()
    .toUpperCase();
  return allowed.includes(normalized) ? normalized : fallback;
}

function normalizeSpeedLimit(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return 0;
  }
  return Math.round(num);
}

export function normalizeArcStreamRules(value = {}) {
  const source = value && typeof value === "object" ? value : {};
  const style = normalizeChoice(source.style, ARC_VIEWING_STYLES, "CUSTOM");
  const styledDefaultHide = style !== "CUSTOM";
  return {
    style,
    listSort: normalizeChoice(source.listSort, ARC_LIST_SORTS, "SOURCE_ORDER"),
    speedLimitMbps: normalizeSpeedLimit(source.speedLimitMbps),
    stayWithinSpeed: source.stayWithinSpeed !== false,
    hideLowQualityGroups:
      typeof source.hideLowQualityGroups === "boolean"
        ? source.hideLowQualityGroups
        : styledDefaultHide,
    hideUpscales:
      typeof source.hideUpscales === "boolean" ? source.hideUpscales : styledDefaultHide,
    boostTrustedGroups: source.boostTrustedGroups !== false,
    requireAtmos: Boolean(source.requireAtmos),
    continueWatchingAlwaysPickStream: source.continueWatchingAlwaysPickStream !== false
  };
}

const store = createProfileScopedStore({
  key: KEY,
  normalize: normalizeArcStreamRules
});

function cycleValue(values, current) {
  const idx = values.indexOf(current);
  if (idx < 0) return values[0];
  return values[(idx + 1) % values.length];
}

export const ArcStreamRulesStore = {
  getForProfile(profileId) {
    return store.getForProfile(profileId);
  },

  get() {
    return store.get();
  },

  snapshot() {
    return normalizeArcStreamRules(store.get());
  },

  setForProfile(profileId, partial, options = {}) {
    return store.setForProfile(profileId, partial, options);
  },

  set(partial, options = {}) {
    return store.set(partial, options);
  },

  reset(options = {}) {
    return store.set({ ...DEFAULT_ARC_STREAM_RULES }, options);
  },

  cycleStyle() {
    const current = this.snapshot();
    const nextStyle = cycleValue(ARC_VIEWING_STYLES, current.style);
    const hideByDefault = nextStyle !== "CUSTOM";
    const next = {
      ...current,
      style: nextStyle,
      listSort: nextStyle === "CUSTOM" ? current.listSort : "BEST_MATCH",
      hideLowQualityGroups: hideByDefault,
      hideUpscales: hideByDefault
    };
    store.set(next);
    return normalizeArcStreamRules(next);
  },

  cycleSort() {
    const current = this.snapshot();
    const nextSort = cycleValue(ARC_LIST_SORTS, current.listSort);
    store.set({ ...current, listSort: nextSort });
    return normalizeArcStreamRules({ ...current, listSort: nextSort });
  },

  cycleSpeedLimit() {
    const current = this.snapshot();
    const nextSpeed = cycleValue(ARC_SPEED_LIMIT_PRESETS, current.speedLimitMbps);
    store.set({ ...current, speedLimitMbps: nextSpeed });
    return normalizeArcStreamRules({ ...current, speedLimitMbps: nextSpeed });
  },

  toggleLowQualityFilter() {
    const current = this.snapshot();
    const nextVal = !current.hideLowQualityGroups;
    store.set({ ...current, hideLowQualityGroups: nextVal });
    return normalizeArcStreamRules({ ...current, hideLowQualityGroups: nextVal });
  },

  toggleAtmosFilter() {
    const current = this.snapshot();
    const nextVal = !current.requireAtmos;
    store.set({ ...current, requireAtmos: nextVal });
    return normalizeArcStreamRules({ ...current, requireAtmos: nextVal });
  }
};
