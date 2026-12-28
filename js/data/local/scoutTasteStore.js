import { createProfileScopedStore } from "./profileScopedStore.js";

const KEY = "scoutTaste_v1";

export const SCOUT_AI_PROVIDERS = Object.freeze(["gemini", "openai", "groq", "custom"]);

export const SCOUT_AI_DEFAULT_MODELS = Object.freeze({
  gemini: "gemini-2.0-flash",
  openai: "gpt-4o-mini",
  groq: "llama-3.3-70b-versatile",
  custom: "gpt-4o-mini"
});

export function normalizeScoutTasteState(value = {}) {
  const source = value && typeof value === "object" ? value : {};
  const ratings = {};
  if (source.ratings && typeof source.ratings === "object") {
    Object.entries(source.ratings).forEach(([id, entry]) => {
      if (!entry || typeof entry !== "object") return;
      const rating = String(entry.rating || "").toLowerCase();
      if (!["love", "like", "dislike"].includes(rating)) return;
      const key = String(id || entry.id || "").trim();
      if (!key) return;
      ratings[key] = {
        id: key,
        tmdbId: String(entry.tmdbId || "").trim(),
        type: String(entry.type || "movie").toLowerCase() === "series" ? "series" : "movie",
        name: String(entry.name || "").trim(),
        rating,
        updatedAt: Number(entry.updatedAt || 0) || Date.now()
      };
    });
  }
  const mixShows = Array.isArray(source.mixShows)
    ? source.mixShows
        .filter((s) => s && (s.tmdbId || s.id))
        .map((s) => ({
          id: String(s.id || `tmdb:${s.tmdbId}`).trim(),
          tmdbId: String(s.tmdbId || String(s.id || "").replace(/^tmdb:/i, "")).trim(),
          name: String(s.name || "").trim(),
          poster: String(s.poster || "").trim()
        }))
    : [];
  const rawAi = source.aiConfig && typeof source.aiConfig === "object" ? source.aiConfig : {};
  const providerRaw = String(rawAi.provider || "gemini").trim().toLowerCase();
  const provider = SCOUT_AI_PROVIDERS.includes(providerRaw) ? providerRaw : "gemini";
  return {
    ratings,
    mixShows,
    aiConfig: {
      provider,
      apiKey: String(rawAi.apiKey || "").trim(),
      model: String(rawAi.model || "").trim(),
      endpoint: String(rawAi.endpoint || "").trim()
    }
  };
}

const store = createProfileScopedStore({
  key: KEY,
  normalize: normalizeScoutTasteState
});

function itemRatingKey(itemOrId) {
  if (!itemOrId) return "";
  if (typeof itemOrId === "string") return itemOrId.trim();
  const rawId = String(itemOrId.id || "").trim();
  if (rawId) return rawId;
  const tmdbId = String(itemOrId.tmdbId || "").trim();
  return tmdbId ? `tmdb:${tmdbId}` : "";
}

export const ScoutTasteStore = {
  get() {
    return store.get();
  },

  snapshot() {
    return normalizeScoutTasteState(store.get());
  },

  getRating(itemOrId) {
    const key = itemRatingKey(itemOrId);
    if (!key) return null;
    const state = this.snapshot();
    return state.ratings[key]?.rating || null;
  },

  setRating(item, rating) {
    const key = itemRatingKey(item);
    const normalizedRating = String(rating || "").toLowerCase();
    if (!key || !["love", "like", "dislike"].includes(normalizedRating)) {
      return this.snapshot();
    }
    const state = this.snapshot();
    const tmdbId =
      typeof item === "object" && item
        ? String(item.tmdbId || key.replace(/^tmdb:/i, "")).trim()
        : key.replace(/^tmdb:/i, "");
    const nextRatings = {
      ...state.ratings,
      [key]: {
        id: key,
        tmdbId: /^\d+$/.test(tmdbId) ? tmdbId : "",
        type:
          typeof item === "object" && String(item?.type || "").toLowerCase() === "series"
            ? "series"
            : "movie",
        name: typeof item === "object" ? String(item?.name || "").trim() : "",
        rating: normalizedRating,
        updatedAt: Date.now()
      }
    };
    const next = { ...state, ratings: nextRatings };
    store.set(next);
    return normalizeScoutTasteState(next);
  },

  removeRating(itemOrId) {
    const key = itemRatingKey(itemOrId);
    if (!key) return this.snapshot();
    const state = this.snapshot();
    const nextRatings = { ...state.ratings };
    delete nextRatings[key];
    const next = { ...state, ratings: nextRatings };
    store.set(next);
    return normalizeScoutTasteState(next);
  },

  getLovedItems() {
    const state = this.snapshot();
    return Object.values(state.ratings)
      .filter((entry) => entry.rating === "love" || entry.rating === "like")
      .sort((a, b) => {
        if (a.rating !== b.rating) return a.rating === "love" ? -1 : 1;
        return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
      });
  },

  getDislikedIds() {
    const state = this.snapshot();
    const ids = new Set();
    Object.values(state.ratings).forEach((entry) => {
      if (entry.rating === "dislike") {
        ids.add(entry.id);
        if (entry.tmdbId) ids.add(entry.tmdbId);
      }
    });
    return ids;
  },

  getMixShows() {
    return this.snapshot().mixShows;
  },

  toggleMixShow(item) {
    const key = itemRatingKey(item);
    if (!key) return this.snapshot();
    const state = this.snapshot();
    const exists = state.mixShows.some((s) => s.id === key);
    const nextMixShows = exists
      ? state.mixShows.filter((s) => s.id !== key)
      : [
          ...state.mixShows,
          {
            id: key,
            tmdbId: String(item?.tmdbId || key.replace(/^tmdb:/i, "")).trim(),
            name: String(item?.name || "").trim(),
            poster: String(item?.poster || "").trim()
          }
        ];
    const next = { ...state, mixShows: nextMixShows };
    store.set(next);
    return normalizeScoutTasteState(next);
  },

  getAiConfig() {
    return this.snapshot().aiConfig;
  },

  setAiConfig(partial = {}) {
    const state = this.snapshot();
    const next = {
      ...state,
      aiConfig: {
        ...state.aiConfig,
        ...(partial && typeof partial === "object" ? partial : {})
      }
    };
    const normalized = normalizeScoutTasteState(next);
    store.set(normalized);
    return normalized.aiConfig;
  }
};
