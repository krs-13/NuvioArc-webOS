import { TMDB_API_KEY } from "../../config.js";
import { TmdbSettingsStore } from "../../data/local/tmdbSettingsStore.js";
import { WatchedItemsStore } from "../../data/local/watchedItemsStore.js";
import { ProfileManager } from "../profile/profileManager.js";
import { fetchTmdbJson } from "../tmdb/tmdbService.js";
import { I18n } from "../../i18n/index.js";

const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_STILL_BASE = "https://image.tmdb.org/t/p/w500";

function resolveTmdbApiKey() {
  try {
    const settings = TmdbSettingsStore.get?.() || {};
    const custom = String(settings.apiKey || settings.tmdbApiKey || "").trim();
    if (custom) return custom;
  } catch (_) {
    // ignore
  }
  return String(TMDB_API_KEY || "").trim();
}

function resolveLanguage() {
  try {
    const appLang = String(I18n.getLanguage?.() || "").trim();
    if (appLang) return appLang.toLowerCase().startsWith("pt") ? "pt-BR" : appLang;
  } catch (_) {
    // ignore
  }
  return "en-US";
}

function buildWatchedEpisodeKeySet() {
  const keys = new Set();
  try {
    const profileId = String(ProfileManager.getActiveProfileId?.() || "1");
    const items = WatchedItemsStore.listForProfile?.(profileId) || [];
    items.forEach((entry) => {
      const season = Number(entry?.season);
      const episode = Number(entry?.episode);
      if (!Number.isFinite(season) || !Number.isFinite(episode)) return;
      const cid = String(entry?.contentId || entry?.id || "").trim();
      const tmdbId = String(entry?.tmdbId || "").trim();
      if (cid) keys.add(`${cid}:${season}:${episode}`);
      if (tmdbId) keys.add(`tmdb:${tmdbId}:${season}:${episode}`);
    });
  } catch (_) {
    // ignore
  }
  return keys;
}

export async function pickRandomMixEpisode(
  mixShows = [],
  { unwatchedOnly = true, signal = null, randomFn = Math.random } = {}
) {
  const shows = (Array.isArray(mixShows) ? mixShows : []).filter(
    (s) => s && /^\d+$/.test(String(s.tmdbId || String(s.id || "").replace(/^tmdb:/i, "")))
  );
  if (!shows.length) {
    return null;
  }
  const apiKey = resolveTmdbApiKey();
  if (!apiKey) {
    throw new Error("TMDB API key is required for Scout Mix.");
  }
  const lang = resolveLanguage();
  const watchedKeys = unwatchedOnly ? buildWatchedEpisodeKeySet() : new Set();

  const shuffledShows = shows
    .slice()
    .sort(() => randomFn() - 0.5);

  for (const show of shuffledShows) {
    if (signal?.aborted) return null;
    const tmdbId = String(show.tmdbId || String(show.id || "").replace(/^tmdb:/i, "")).trim();
    const detailsUrl = `${TMDB_BASE_URL}/tv/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(apiKey)}&language=${encodeURIComponent(lang)}`;
    const details = await fetchTmdbJson(detailsUrl, { signal }).catch(() => null);
    if (!details || !Array.isArray(details.seasons)) continue;

    const validSeasons = details.seasons.filter(
      (s) => Number(s?.season_number) > 0 && Number(s?.episode_count) > 0
    );
    if (!validSeasons.length) continue;

    const shuffledSeasons = validSeasons.slice().sort(() => randomFn() - 0.5);
    for (const season of shuffledSeasons.slice(0, 3)) {
      if (signal?.aborted) return null;
      const seasonNum = Number(season.season_number);
      const seasonUrl = `${TMDB_BASE_URL}/tv/${encodeURIComponent(tmdbId)}/season/${seasonNum}?api_key=${encodeURIComponent(apiKey)}&language=${encodeURIComponent(lang)}`;
      const seasonData = await fetchTmdbJson(seasonUrl, { signal }).catch(() => null);
      const episodes = Array.isArray(seasonData?.episodes) ? seasonData.episodes : [];
      if (!episodes.length) continue;

      const today = new Date().toISOString().slice(0, 10);
      const eligible = episodes.filter((ep) => {
        const epNum = Number(ep?.episode_number);
        if (!Number.isFinite(epNum) || epNum <= 0) return false;
        if (ep?.air_date && ep.air_date > today) return false;
        if (unwatchedOnly && watchedKeys.has(`tmdb:${tmdbId}:${seasonNum}:${epNum}`)) {
          return false;
        }
        return true;
      });
      if (!eligible.length) continue;

      const chosen = eligible[Math.floor(randomFn() * eligible.length) % eligible.length];
      return {
        show: {
          id: `tmdb:${tmdbId}`,
          tmdbId,
          type: "series",
          name: details.name || show.name || "Series",
          poster: show.poster || ""
        },
        season: seasonNum,
        episode: Number(chosen.episode_number),
        episodeTitle: String(chosen.name || "").trim(),
        stillPath: chosen.still_path ? `${TMDB_STILL_BASE}${chosen.still_path}` : ""
      };
    }
  }
  return null;
}
