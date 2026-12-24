import { TMDB_API_KEY } from "../../config.js";
import { TmdbSettingsStore } from "../../data/local/tmdbSettingsStore.js";
import { LocalStore } from "../storage/localStore.js";
import { fetchTmdbJson } from "../tmdb/tmdbService.js";
import { watchProgressRepository } from "../../data/repository/watchProgressRepository.js";
import { savedLibraryRepository } from "../../data/repository/savedLibraryRepository.js";
import {
  DEFAULT_SCOUT_FILTERS,
  SCOUT_AWARDS,
  SCOUT_COUCH,
  SCOUT_COUNTRIES,
  SCOUT_DECADES,
  SCOUT_MOODS,
  SCOUT_RUNTIMES,
  findPreset
} from "./scoutPresets.js";

const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_POSTER_BASE = "https://image.tmdb.org/t/p/w342";
const TMDB_BACKDROP_BASE = "https://image.tmdb.org/t/p/w1280";
const DAILY_PICKS_KEY = "scout_daily_picks_v1";
const DAILY_PICKS_TTL_MS = 24 * 60 * 60 * 1000;

let cachedAwardsData = null;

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
  return "en-US";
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

export function sliceAwardIds(awardEntry = null, { wonOnly = true, limit = 16, mediaType = "movie" } = {}) {
  if (!awardEntry || typeof awardEntry !== "object") return [];
  const isSeries = mediaType === "series" || mediaType === "tv";
  const bucket = isSeries ? "tv" : "movie";
  const won = Array.isArray(awardEntry?.won?.[bucket]) ? awardEntry.won[bucket] : [];
  const nominated = !wonOnly && Array.isArray(awardEntry?.nominated?.[bucket])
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
  for (const candidate of candidates) {
    if (!candidate || !candidate.id) continue;
    if (excludeIds.has(String(candidate.id)) || excludeIds.has(String(candidate.tmdbId))) continue;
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

async function loadAwardsJson() {
  if (cachedAwardsData) return cachedAwardsData;
  const response = await fetch("assets/data/scout_awards.json");
  if (!response.ok) return null;
  const data = await response.json();
  cachedAwardsData = data?.awards || {};
  return cachedAwardsData;
}

export async function loadScoutAwards(awardKey, { mediaType = "movie", wonOnly = true, limit = 16, signal = null } = {}) {
  const apiKey = resolveTmdbApiKey();
  if (!apiKey) return [];
  const awards = await loadAwardsJson().catch(() => null);
  const entry = awards?.[awardKey];
  if (!entry) return [];

  const targetType = mediaType === "series" && entry?.won?.tv?.length ? "series" : entry?.won?.movie?.length ? "movie" : "series";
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
  if (merged.award && merged.award !== "none") {
    const preset = findPreset(SCOUT_AWARDS, merged.award);
    const items = await loadScoutAwards(preset.id, {
      mediaType: merged.mediaType,
      wonOnly: true,
      limit: 18,
      signal
    });
    return { items, title: preset.label };
  }

  const apiKey = resolveTmdbApiKey();
  if (!apiKey) {
    return { items: [], title: "TMDB API key required", needsTmdbKey: true };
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
  return { items: allItems.slice(0, 30), title: "Scout Picks" };
}

function collectSeedItems() {
  const seeds = [];
  const seen = new Set();
  const push = (entry) => {
    const rawId = String(entry?.contentId || entry?.id || entry?.tmdbId || "").trim();
    const tmdbMatch = rawId.match(/^(?:tmdb:)?(\d+)$/);
    if (!tmdbMatch) return;
    const tmdbId = tmdbMatch[1];
    if (seen.has(tmdbId)) return;
    seen.add(tmdbId);
    const type = ["series", "tv", "show"].includes(String(entry?.contentType || entry?.type || "").toLowerCase())
      ? "series"
      : "movie";
    seeds.push({
      id: `tmdb:${tmdbId}`,
      tmdbId,
      type,
      name: String(entry?.name || entry?.title || "").trim()
    });
  };

  try {
    const progress = watchProgressRepository.getAll?.() || [];
    (Array.isArray(progress) ? progress : []).slice(0, 10).forEach(push);
  } catch (_) {
    // ignore
  }
  try {
    const saved = savedLibraryRepository.getAll?.() || [];
    (Array.isArray(saved) ? saved : []).slice(0, 10).forEach(push);
  } catch (_) {
    // ignore
  }
  return seeds.slice(0, 4);
}

export async function getDailyScoutPicks({ forceRefresh = false, signal = null } = {}) {
  const now = Date.now();
  if (!forceRefresh) {
    try {
      const cached = LocalStore.get(DAILY_PICKS_KEY, null);
      if (cached && cached.builtAt && now - cached.builtAt < DAILY_PICKS_TTL_MS && Array.isArray(cached.shelves)) {
        return cached;
      }
    } catch (_) {
      // ignore
    }
  }

  const apiKey = resolveTmdbApiKey();
  if (!apiKey) {
    return { builtAt: now, shelves: [], needsTmdbKey: true };
  }

  const lang = encodeURIComponent(resolveTmdbLanguage());
  const seeds = collectSeedItems();
  const excludeIds = new Set(seeds.flatMap((s) => [s.id, s.tmdbId]));
  const shelves = [];
  const allCandidates = [];

  for (const seed of seeds.slice(0, 2)) {
    const endpoint = seed.type === "series" ? "tv" : "movie";
    const url = `${TMDB_BASE_URL}/${endpoint}/${seed.tmdbId}/recommendations?api_key=${encodeURIComponent(apiKey)}&language=${lang}&page=1`;
    const json = await fetchTmdbJson(url, { signal }).catch(() => null);
    const items = (Array.isArray(json?.results) ? json.results : [])
      .map((raw) => normalizeTmdbItem(raw, seed.type))
      .filter(Boolean)
      .slice(0, 18);
    if (items.length) {
      allCandidates.push(...items);
      if (seed.name) {
        shelves.push({
          id: `because_${seed.tmdbId}`,
          title: `Because you watched ${seed.name}`,
          items
        });
      }
    }
  }

  const pickedForYou = rankScoutRecommendations(allCandidates, excludeIds, 20);
  if (pickedForYou.length) {
    shelves.unshift({
      id: "picked_for_you",
      title: "Picked for you",
      items: pickedForYou
    });
  }

  const gemsUrl = `${TMDB_BASE_URL}/discover/movie?api_key=${encodeURIComponent(apiKey)}&language=${lang}&sort_by=vote_average.desc&vote_average.gte=7.2&vote_count.gte=150&vote_count.lte=1500&include_adult=false&page=1`;
  const gemsJson = await fetchTmdbJson(gemsUrl, { signal }).catch(() => null);
  const hiddenGems = (Array.isArray(gemsJson?.results) ? gemsJson.results : [])
    .map((raw) => normalizeTmdbItem(raw, "movie"))
    .filter(Boolean)
    .slice(0, 20);
  if (hiddenGems.length) {
    shelves.push({
      id: "hidden_gems",
      title: "Hidden gems",
      items: hiddenGems
    });
  }

  const result = { builtAt: now, shelves };
  try {
    LocalStore.set(DAILY_PICKS_KEY, result);
  } catch (_) {
    // ignore
  }
  return result;
}
