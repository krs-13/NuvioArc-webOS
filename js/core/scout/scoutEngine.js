import { TMDB_API_KEY } from "../../config.js";
import { TmdbSettingsStore } from "../../data/local/tmdbSettingsStore.js";
import { LocalStore } from "../storage/localStore.js";
import { TmdbService, fetchTmdbJson } from "../tmdb/tmdbService.js";
import { ProfileManager } from "../profile/profileManager.js";
import { WatchProgressStore } from "../../data/local/watchProgressStore.js";
import { WatchedItemsStore } from "../../data/local/watchedItemsStore.js";
import { SavedLibraryStore } from "../../data/local/savedLibraryStore.js";
import { ScoutTasteStore } from "../../data/local/scoutTasteStore.js";
import { I18n } from "../../i18n/index.js";
import {
  DEFAULT_SCOUT_FILTERS,
  SCOUT_AWARDS,
  SCOUT_COUCH,
  SCOUT_COUNTRIES,
  SCOUT_DECADES,
  SCOUT_MOODS,
  SCOUT_RUNTIMES,
  findPreset,
  isPortugueseLocale,
  scoutLabel
} from "./scoutPresets.js";

const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_POSTER_BASE = "https://image.tmdb.org/t/p/w342";
const TMDB_BACKDROP_BASE = "https://image.tmdb.org/t/p/w780";
const DAILY_PICKS_KEY = "scout_daily_picks_v2";
const DAILY_PICKS_TTL_MS = 24 * 60 * 60 * 1000;

let cachedAwardsData = null;

function activeProfileId() {
  try {
    return String(ProfileManager.getActiveProfileId?.() || "1");
  } catch (_) {
    return "1";
  }
}

function resolveTmdbApiKey() {
  try {
    const settings = TmdbSettingsStore.get?.() || {};
    const custom = String(settings.apiKey || settings.tmdbApiKey || "").trim();
    if (custom) return custom;
  } catch (_) {
    // ignore storage errors in unit test contexts
  }
  return String(TMDB_API_KEY || "").trim();
}

function resolveTmdbLanguage() {
  try {
    const settings = TmdbSettingsStore.get?.() || {};
    const lang = String(settings.language || "").trim();
    if (lang) return lang;
  } catch (_) {
    // ignore
  }
  try {
    const appLang = String(I18n.getLanguage?.() || "").trim();
    if (appLang) return appLang.toLowerCase().startsWith("pt") ? "pt-BR" : appLang;
  } catch (_) {
    // ignore
  }
  return isPortugueseLocale() ? "pt-BR" : "en-US";
}

function usePortuguese() {
  try {
    return isPortugueseLocale(I18n.getLanguage?.() || resolveTmdbLanguage());
  } catch (_) {
    return isPortugueseLocale();
  }
}

function normalizeTmdbItem(item = {}, mediaType = "movie") {
  const isSeries = mediaType === "series" || mediaType === "tv" || item.media_type === "tv";
  const type = isSeries ? "series" : "movie";
  const idNum = Number(item.id || item.tmdbId);
  if (!Number.isFinite(idNum) || idNum <= 0) return null;
  const posterPath = item.poster_path || "";
  const backdropPath = item.backdrop_path || posterPath;
  const rawDate = String(item.release_date || item.first_air_date || "").trim();
  const year = rawDate ? rawDate.slice(0, 4) : "";
  const rating = Number(item.vote_average);
  return {
    id: `tmdb:${idNum}`,
    tmdbId: String(idNum),
    type,
    apiType: type,
    name: String(item.title || item.name || item.original_title || item.original_name || "").trim(),
    overview: String(item.overview || "").trim(),
    description: String(item.overview || "").trim(),
    poster: posterPath ? `${TMDB_POSTER_BASE}${posterPath}` : "",
    background: backdropPath ? `${TMDB_BACKDROP_BASE}${backdropPath}` : "",
    backdrop: backdropPath ? `${TMDB_BACKDROP_BASE}${backdropPath}` : "",
    releaseInfo: year,
    imdbRating: Number.isFinite(rating) && rating > 0 ? rating.toFixed(1) : "",
    voteCount: Number(item.vote_count || 0)
  };
}

export function buildScoutDiscoverParams(filters = {}, mediaType = "movie", page = 1) {
  const merged = { ...DEFAULT_SCOUT_FILTERS, ...(filters || {}) };
  const isSeries = mediaType === "series" || mediaType === "tv";
  const mood = findPreset(SCOUT_MOODS, merged.mood);
  const runtime = findPreset(SCOUT_RUNTIMES, merged.runtime);
  const couch = findPreset(SCOUT_COUCH, merged.couch);
  const decade = findPreset(SCOUT_DECADES, merged.decade);
  const country = findPreset(SCOUT_COUNTRIES, merged.country);

  const params = new URLSearchParams();
  params.set("page", String(Math.max(1, Number(page) || 1)));
  params.set("include_adult", "false");
  params.set("sort_by", mood.sortBy || "popularity.desc");

  const minVotes = Math.max(50, Number(mood.minVotes || 100));
  params.set("vote_count.gte", String(minVotes));
  if (mood.minRating) {
    params.set("vote_average.gte", String(mood.minRating));
  }

  const withGenres = new Set(isSeries ? mood.tvGenres || [] : mood.movieGenres || []);
  const couchGenres = isSeries ? couch.tvGenres || [] : couch.movieGenres || [];
  couchGenres.forEach((g) => withGenres.add(g));
  if (withGenres.size) {
    params.set("with_genres", Array.from(withGenres).join(","));
  }

  const withoutGenres = new Set(mood.withoutGenres || []);
  (couch.withoutGenres || []).forEach((g) => withoutGenres.add(g));
  if (withoutGenres.size) {
    params.set("without_genres", Array.from(withoutGenres).join(","));
  }

  if (runtime.min != null) {
    params.set("with_runtime.gte", String(runtime.min));
  }
  if (runtime.max != null) {
    params.set("with_runtime.lte", String(runtime.max));
  }

  if (couch.certificationCountry) {
    params.set("certification_country", couch.certificationCountry);
    params.set(
      "certification.lte",
      isSeries ? couch.certificationLteTv || "TV-PG" : couch.certificationLteMovie || "PG"
    );
  }

  if (decade.gte) {
    params.set(isSeries ? "first_air_date.gte" : "primary_release_date.gte", decade.gte);
  }
  if (decade.lte) {
    params.set(isSeries ? "first_air_date.lte" : "primary_release_date.lte", decade.lte);
  }

  if (country.country) {
    params.set("with_origin_country", country.country);
  }
  if (country.language) {
    params.set("with_original_language", country.language);
  }

  return params;
}

export function sliceAwardIds(
  awardEntry = null,
  { wonOnly = true, limit = 16, mediaType = "movie" } = {}
) {
  if (!awardEntry || typeof awardEntry !== "object") return [];
  const isSeries = mediaType === "series" || mediaType === "tv";
  const bucket = isSeries ? "tv" : "movie";
  const won = Array.isArray(awardEntry?.won?.[bucket]) ? awardEntry.won[bucket] : [];
  const nominated =
    !wonOnly && Array.isArray(awardEntry?.nominated?.[bucket])
      ? awardEntry.nominated[bucket]
      : [];
  const seen = new Set();
  const out = [];
  for (const id of [...won, ...nominated]) {
    const num = Number(id);
    if (!Number.isFinite(num) || num <= 0 || seen.has(num)) continue;
    seen.add(num);
    out.push(num);
    if (out.length >= limit) break;
  }
  return out;
}

export function rankScoutRecommendations(candidates = [], excludeIds = new Set(), limit = 20) {
  const scores = new Map();
  const itemsById = new Map();
  let disliked = new Set();
  try {
    disliked = ScoutTasteStore.getDislikedIds?.() || new Set();
  } catch (_) {
    disliked = new Set();
  }
  for (const candidate of candidates) {
    if (!candidate || !candidate.id) continue;
    const cid = String(candidate.id);
    const tid = String(candidate.tmdbId || "");
    if (excludeIds.has(cid) || (tid && excludeIds.has(tid))) continue;
    if (disliked.has(cid) || (tid && disliked.has(tid))) continue;
    const prev = scores.get(candidate.id) || 0;
    const ratingBoost = Number(candidate.imdbRating || 0) * 0.15;
    scores.set(candidate.id, prev + 1 + ratingBoost);
    if (!itemsById.has(candidate.id)) {
      itemsById.set(candidate.id, candidate);
    }
  }
  return Array.from(itemsById.values())
    .sort((a, b) => (scores.get(b.id) || 0) - (scores.get(a.id) || 0))
    .slice(0, limit);
}

export function extractScoutHistorySeeds({
  progressItems = [],
  watchedItems = [],
  savedItems = [],
  limit = 14
} = {}) {
  const sortedProgress = (Array.isArray(progressItems) ? progressItems : [])
    .slice()
    .sort((a, b) => Number(b?.updatedAt || 0) - Number(a?.updatedAt || 0));
  const sortedWatched = (Array.isArray(watchedItems) ? watchedItems : [])
    .slice()
    .sort((a, b) => Number(b?.watchedAt || 0) - Number(a?.watchedAt || 0));
  const sortedSaved = (Array.isArray(savedItems) ? savedItems : [])
    .slice()
    .sort((a, b) => Number(b?.updatedAt || 0) - Number(a?.updatedAt || 0));

  const seen = new Set();
  const seeds = [];

  const pushEntry = (entry, source) => {
    if (!entry || typeof entry !== "object") return;
    const rawContentId = String(entry.contentId || entry.itemId || entry.id || "").trim();
    const baseContentId = rawContentId.split(":")[0];
    const tmdbRaw = String(entry.tmdbId || "").trim();
    const imdbRaw = String(entry.imdbId || "").trim();

    let tmdbId = "";
    let imdbId = "";

    if (/^\d+$/.test(tmdbRaw)) {
      tmdbId = tmdbRaw;
    } else if (/^tmdb:\d+$/i.test(rawContentId)) {
      tmdbId = rawContentId.replace(/^tmdb:/i, "").split(":")[0];
    } else if (/^\d+$/.test(baseContentId)) {
      tmdbId = baseContentId;
    }

    if (/^tt\d+$/i.test(imdbRaw)) {
      imdbId = imdbRaw.toLowerCase();
    } else if (/^tt\d+$/i.test(baseContentId)) {
      imdbId = baseContentId.toLowerCase();
    }

    if (!tmdbId && !imdbId) return;
    const key = tmdbId ? `tmdb:${tmdbId}` : `imdb:${imdbId}`;
    if (seen.has(key)) return;
    seen.add(key);

    const rawType = String(entry.contentType || entry.type || entry.itemType || "").toLowerCase();
    const type = ["series", "tv", "show", "anime"].includes(rawType) ? "series" : "movie";
    const name = String(entry.title || entry.name || "").trim();
    const timestamp = Number(entry.updatedAt || entry.watchedAt || 0) || 0;

    seeds.push({
      id: tmdbId ? `tmdb:${tmdbId}` : imdbId,
      tmdbId,
      imdbId,
      type,
      name,
      source,
      timestamp
    });
  };

  sortedProgress.forEach((entry) => pushEntry(entry, "progress"));
  sortedWatched.forEach((entry) => pushEntry(entry, "watched"));
  sortedSaved.forEach((entry) => pushEntry(entry, "saved"));

  return seeds.slice(0, Math.max(1, Number(limit) || 14));
}

async function resolveSeedToTmdbItem(seed, apiKey, lang, signal) {
  let tmdbId = seed.tmdbId;
  if (!tmdbId && seed.imdbId) {
    tmdbId = await TmdbService.ensureTmdbId(seed.imdbId, seed.type, {
      requireEnabled: false,
      signal
    }).catch(() => null);
  }
  if (!tmdbId) return null;

  const endpoint = seed.type === "series" ? "tv" : "movie";
  const url = `${TMDB_BASE_URL}/${endpoint}/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(apiKey)}&language=${encodeURIComponent(lang)}`;
  const json = await fetchTmdbJson(url, { signal }).catch(() => null);
  if (!json) return null;
  const item = normalizeTmdbItem(json, seed.type);
  if (!item) return null;
  return { ...item, _seedSource: seed.source };
}

export function clearDailyScoutPicksCache(profileId = null) {
  try {
    const pid = profileId || activeProfileId();
    LocalStore.remove(`${DAILY_PICKS_KEY}_${pid}`);
  } catch (_) {
    // ignore
  }
}

async function loadAwardsJson() {
  if (cachedAwardsData) return cachedAwardsData;
  const response = await fetch("assets/data/scout_awards.json");
  if (!response.ok) return null;
  const data = await response.json();
  cachedAwardsData = data?.awards || {};
  return cachedAwardsData;
}

export async function loadScoutAwards(
  awardKey,
  { mediaType = "movie", wonOnly = true, limit = 16, signal = null } = {}
) {
  const apiKey = resolveTmdbApiKey();
  if (!apiKey) return [];
  const awards = await loadAwardsJson().catch(() => null);
  const entry = awards?.[awardKey];
  if (!entry) return [];

  const targetType =
    mediaType === "series" && entry?.won?.tv?.length
      ? "series"
      : entry?.won?.movie?.length
        ? "movie"
        : "series";
  const ids = sliceAwardIds(entry, { wonOnly, limit, mediaType: targetType });
  if (!ids.length) return [];

  const lang = encodeURIComponent(resolveTmdbLanguage());
  const endpoint = targetType === "series" ? "tv" : "movie";
  const results = await Promise.all(
    ids.map(async (tmdbId) => {
      const url = `${TMDB_BASE_URL}/${endpoint}/${tmdbId}?api_key=${encodeURIComponent(apiKey)}&language=${lang}`;
      const json = await fetchTmdbJson(url, { signal }).catch(() => null);
      return json ? normalizeTmdbItem(json, targetType) : null;
    })
  );
  return results.filter(Boolean);
}

export async function queryScoutTitles(filters = {}, { page = 1, signal = null } = {}) {
  const merged = { ...DEFAULT_SCOUT_FILTERS, ...(filters || {}) };
  const pt = usePortuguese();
  if (merged.award && merged.award !== "none") {
    const preset = findPreset(SCOUT_AWARDS, merged.award);
    const items = await loadScoutAwards(preset.id, {
      mediaType: merged.mediaType,
      wonOnly: true,
      limit: 18,
      signal
    });
    return { items, title: scoutLabel(preset, pt) };
  }

  const apiKey = resolveTmdbApiKey();
  if (!apiKey) {
    return {
      items: [],
      title: pt ? "Chave da API TMDB necessária" : "TMDB API key required",
      needsTmdbKey: true
    };
  }

  const lang = resolveTmdbLanguage();
  const typesToFetch = merged.mediaType === "all" ? ["movie", "series"] : [merged.mediaType];
  const allItems = [];

  await Promise.all(
    typesToFetch.map(async (type) => {
      const endpoint = type === "series" ? "tv" : "movie";
      const params = buildScoutDiscoverParams(merged, type, page);
      params.set("api_key", apiKey);
      params.set("language", lang);
      const url = `${TMDB_BASE_URL}/discover/${endpoint}?${params.toString()}`;
      const json = await fetchTmdbJson(url, { signal }).catch(() => null);
      const rows = Array.isArray(json?.results) ? json.results : [];
      rows.forEach((raw) => {
        const normalized = normalizeTmdbItem(raw, type);
        if (normalized) allItems.push(normalized);
      });
    })
  );

  allItems.sort((a, b) => Number(b.imdbRating || 0) - Number(a.imdbRating || 0));
  let disliked = new Set();
  try {
    disliked = ScoutTasteStore.getDislikedIds?.() || new Set();
  } catch (_) {
    disliked = new Set();
  }
  const filteredItems = disliked.size
    ? allItems.filter((item) => !disliked.has(String(item.id)) && !disliked.has(String(item.tmdbId)))
    : allItems;
  return { items: filteredItems.slice(0, 30), title: pt ? "Explorar no Scout" : "Explore with Scout" };
}

function readProfileSeeds() {
  const profileId = activeProfileId();
  let progressItems = [];
  let watchedItems = [];
  let savedItems = [];
  let lovedItems = [];
  try {
    lovedItems = ScoutTasteStore.getLovedItems?.() || [];
  } catch (_) {
    lovedItems = [];
  }
  try {
    progressItems = WatchProgressStore.listForProfile?.(profileId) || [];
  } catch (_) {
    progressItems = [];
  }
  try {
    watchedItems = WatchedItemsStore.listForProfile?.(profileId) || [];
  } catch (_) {
    watchedItems = [];
  }
  try {
    savedItems = SavedLibraryStore.listForProfile?.(profileId) || [];
  } catch (_) {
    savedItems = [];
  }
  return {
    profileId,
    seeds: extractScoutHistorySeeds({
      progressItems: [...lovedItems, ...progressItems],
      watchedItems,
      savedItems,
      limit: 8
    })
  };
}

export async function getDailyScoutPicks({ forceRefresh = false, signal = null } = {}) {
  const now = Date.now();
  const pt = usePortuguese();
  const { profileId, seeds } = readProfileSeeds();
  const seedSignature = seeds
    .slice(0, 6)
    .map((s) => s.id)
    .join(",");
  const cacheKey = `${DAILY_PICKS_KEY}_${profileId}`;

  if (!forceRefresh) {
    try {
      const cached = LocalStore.get(cacheKey, null);
      if (
        cached &&
        cached.builtAt &&
        now - cached.builtAt < DAILY_PICKS_TTL_MS &&
        cached.seedSignature === seedSignature &&
        Array.isArray(cached.shelves)
      ) {
        return cached;
      }
    } catch (_) {
      // ignore
    }
  }

  const apiKey = resolveTmdbApiKey();
  if (!apiKey) {
    return { builtAt: now, seedSignature, shelves: [], needsTmdbKey: true };
  }

  const lang = resolveTmdbLanguage();
  const resolvedItems = (
    await Promise.all(seeds.map((seed) => resolveSeedToTmdbItem(seed, apiKey, lang, signal)))
  ).filter(Boolean);

  const recentWatchedItems = resolvedItems
    .filter((item) => item._seedSource === "progress" || item._seedSource === "watched")
    .slice(0, 12);

  const excludeIds = new Set(resolvedItems.flatMap((s) => [s.id, s.tmdbId]));
  const shelves = [];
  const allCandidates = [];

  for (const seedItem of resolvedItems.slice(0, 2)) {
    const endpoint = seedItem.type === "series" ? "tv" : "movie";
    const url = `${TMDB_BASE_URL}/${endpoint}/${encodeURIComponent(seedItem.tmdbId)}/recommendations?api_key=${encodeURIComponent(apiKey)}&language=${encodeURIComponent(lang)}&page=1`;
    const json = await fetchTmdbJson(url, { signal }).catch(() => null);
    const items = (Array.isArray(json?.results) ? json.results : [])
      .map((raw) => normalizeTmdbItem(raw, seedItem.type))
      .filter(Boolean)
      .slice(0, 18);
    if (items.length) {
      allCandidates.push(...items);
      if (seedItem.name) {
        shelves.push({
          id: `because_${seedItem.tmdbId}`,
          title: pt
            ? `Porque você assistiu ${seedItem.name}`
            : `Because you watched ${seedItem.name}`,
          items
        });
      }
    }
  }

  const pickedForYou = rankScoutRecommendations(allCandidates, excludeIds, 20);
  if (pickedForYou.length) {
    shelves.unshift({
      id: "picked_for_you",
      title: pt ? "Escolhidos para você" : "Picked for you",
      items: pickedForYou
    });
  }

  if (recentWatchedItems.length) {
    shelves.unshift({
      id: "recently_watched",
      title: pt ? "Recentemente assistidos" : "Recently watched",
      items: recentWatchedItems
    });
  }

  const gemsUrl = `${TMDB_BASE_URL}/discover/movie?api_key=${encodeURIComponent(apiKey)}&language=${encodeURIComponent(lang)}&sort_by=vote_average.desc&vote_average.gte=7.2&vote_count.gte=150&vote_count.lte=1500&include_adult=false&page=1`;
  const gemsJson = await fetchTmdbJson(gemsUrl, { signal }).catch(() => null);
  const hiddenGems = (Array.isArray(gemsJson?.results) ? gemsJson.results : [])
    .map((raw) => normalizeTmdbItem(raw, "movie"))
    .filter(Boolean)
    .slice(0, 20);
  if (hiddenGems.length) {
    shelves.push({
      id: "hidden_gems",
      title: pt ? "Joias escondidas" : "Hidden gems",
      items: hiddenGems
    });
  }

  const result = { builtAt: now, seedSignature, shelves };
  try {
    LocalStore.set(cacheKey, result);
  } catch (_) {
    // ignore
  }
  return result;
}
