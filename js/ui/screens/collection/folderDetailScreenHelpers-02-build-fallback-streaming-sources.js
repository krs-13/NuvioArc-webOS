import { addonRepository } from "../../../data/repository/addonRepository.js";

import { catalogRepository } from "../../../data/repository/catalogRepository.js";

import { TmdbSettingsStore } from "../../../data/local/tmdbSettingsStore.js";

import { catalogSkipStep, catalogSupportsExtra } from "../../../core/addons/homeCatalogs.js";

import { TMDB_API_KEY } from "../../../config.js";
import { fetchTmdbJson } from "../../../core/tmdb/tmdbService.js";

import {
  normalizePresetKey,
  STREAMING_NETWORK_PRESETS,
  firstNonEmpty,
  normalizeItem
} from "./folderDetailScreenHelpers-01-tmdb-api-url.js";

const GENRE_FALLBACK_PRESETS = new Map([
  ["action", { title: "Action", movieGenre: "28", tvGenre: "10759" }],
  ["ação", { title: "Ação", movieGenre: "28", tvGenre: "10759" }],
  ["acao", { title: "Ação", movieGenre: "28", tvGenre: "10759" }],
  ["animation", { title: "Animation", movieGenre: "16", tvGenre: "16" }],
  ["animação", { title: "Animação", movieGenre: "16", tvGenre: "16" }],
  ["animacao", { title: "Animação", movieGenre: "16", tvGenre: "16" }],
  ["anime", { title: "Anime", movieGenre: "16", tvGenre: "16", withOriginalLanguage: "ja" }],
  ["comedy", { title: "Comedy", movieGenre: "35", tvGenre: "35" }],
  ["comédia", { title: "Comédia", movieGenre: "35", tvGenre: "35" }],
  ["comedia", { title: "Comédia", movieGenre: "35", tvGenre: "35" }],
  ["crime", { title: "Crime", movieGenre: "80", tvGenre: "80" }],
  ["documentary", { title: "Documentary", movieGenre: "99", tvGenre: "99" }],
  ["documentário", { title: "Documentário", movieGenre: "99", tvGenre: "99" }],
  ["documentario", { title: "Documentário", movieGenre: "99", tvGenre: "99" }],
  ["drama", { title: "Drama", movieGenre: "18", tvGenre: "18" }],
  ["horror", { title: "Horror", movieGenre: "27", tvGenre: "9648" }],
  ["terror", { title: "Terror", movieGenre: "27", tvGenre: "9648" }],
  ["thriller", { title: "Thriller", movieGenre: "53", tvGenre: "9648" }],
  ["suspense", { title: "Suspense", movieGenre: "53", tvGenre: "9648" }],
  ["sci-fi", { title: "Sci-Fi", movieGenre: "878", tvGenre: "10765" }],
  ["science fiction", { title: "Science Fiction", movieGenre: "878", tvGenre: "10765" }],
  ["ficção científica", { title: "Ficção Científica", movieGenre: "878", tvGenre: "10765" }],
  ["fantasy", { title: "Fantasy", movieGenre: "14", tvGenre: "10765" }],
  ["fantasia", { title: "Fantasia", movieGenre: "14", tvGenre: "10765" }],
  ["romance", { title: "Romance", movieGenre: "10749", tvGenre: "18" }],
  ["family", { title: "Family", movieGenre: "10751", tvGenre: "10751" }],
  ["família", { title: "Família", movieGenre: "10751", tvGenre: "10751" }],
  ["familia", { title: "Família", movieGenre: "10751", tvGenre: "10751" }],
  ["adventure", { title: "Adventure", movieGenre: "12", tvGenre: "10759" }],
  ["aventura", { title: "Aventura", movieGenre: "12", tvGenre: "10759" }],
  ["mystery", { title: "Mystery", movieGenre: "9648", tvGenre: "9648" }],
  ["mistério", { title: "Mistério", movieGenre: "9648", tvGenre: "9648" }],
  ["misterio", { title: "Mistério", movieGenre: "9648", tvGenre: "9648" }],
  ["history", { title: "History", movieGenre: "36", tvGenre: "18" }],
  ["história", { title: "História", movieGenre: "36", tvGenre: "18" }],
  ["historia", { title: "História", movieGenre: "36", tvGenre: "18" }],
  ["war", { title: "War", movieGenre: "10752", tvGenre: "10768" }],
  ["guerra", { title: "Guerra", movieGenre: "10752", tvGenre: "10768" }],
  ["western", { title: "Western", movieGenre: "37", tvGenre: "37" }],
  ["faroeste", { title: "Faroeste", movieGenre: "37", tvGenre: "37" }],
  ["music", { title: "Music", movieGenre: "10402", tvGenre: "10402" }],
  ["música", { title: "Música", movieGenre: "10402", tvGenre: "10402" }],
  ["musica", { title: "Música", movieGenre: "10402", tvGenre: "10402" }]
]);

export function buildFallbackStreamingSources(folder = {}) {
  const key = normalizePresetKey(folder.title || folder.name || "");
  const preset = STREAMING_NETWORK_PRESETS.get(key);
  if (preset?.tmdbId) {
    return [
      {
        provider: "tmdb",
        tmdbSourceType: "NETWORK",
        title: `${preset.title} Popular`,
        tmdbId: preset.tmdbId,
        mediaType: "TV",
        sortBy: "popularity.desc",
        filters: {}
      },
      {
        provider: "tmdb",
        tmdbSourceType: "NETWORK",
        title: `${preset.title} Recent`,
        tmdbId: preset.tmdbId,
        mediaType: "TV",
        sortBy: "first_air_date.desc",
        filters: {}
      }
    ];
  }
  const genrePreset = GENRE_FALLBACK_PRESETS.get(key);
  if (!genrePreset) {
    return [];
  }
  const movieFilters = { withGenres: genrePreset.movieGenre };
  const tvFilters = { withGenres: genrePreset.tvGenre };
  if (genrePreset.withOriginalLanguage) {
    movieFilters.withOriginalLanguage = genrePreset.withOriginalLanguage;
    tvFilters.withOriginalLanguage = genrePreset.withOriginalLanguage;
  }
  return [
    {
      provider: "tmdb",
      tmdbSourceType: "DISCOVER",
      title: `${genrePreset.title} Movies`,
      mediaType: "MOVIE",
      sortBy: "popularity.desc",
      filters: movieFilters
    },
    {
      provider: "tmdb",
      tmdbSourceType: "DISCOVER",
      title: `${genrePreset.title} Series`,
      mediaType: "TV",
      sortBy: "popularity.desc",
      filters: tvFilters
    }
  ];
}

export function groupNodesByOffsetTop(nodes = []) {
  const grouped = [];
  nodes.forEach((node) => {
    const top = Math.round(node.offsetTop);
    const bucket = grouped.find((entry) => Math.abs(entry.top - top) <= 6);
    if (bucket) {
      bucket.nodes.push(node);
      return;
    }
    grouped.push({ top, nodes: [node] });
  });
  grouped.sort((left, right) => left.top - right.top);
  return grouped.map((entry) => entry.nodes);
}

export function roundRobinMerge(lists = []) {
  const result = [];
  const seen = new Set();
  const maxSize = lists.reduce((max, list) => Math.max(max, Array.isArray(list) ? list.length : 0), 0);
  for (let index = 0; index < maxSize; index += 1) {
    lists.forEach((list) => {
      const item = list?.[index];
      const key = `${item?.type || item?.apiType || "movie"}:${item?.id || ""}`;
      if (!item?.id || seen.has(key)) {
        return;
      }
      seen.add(key);
      result.push(item);
    });
  }
  return result;
}

export function buildAddonTabLabel(source = {}, addons = []) {
  const addon = findAddonForSource(source, addons);
  const catalog =
    addon?.catalogs?.find(
      (entry) => String(entry?.id || "") === String(source.catalogId || "") && String(entry?.apiType || "") === String(source.type || "")
    ) || null;
  const baseName = firstNonEmpty(catalog?.name, source.catalogName, source.title, source.catalogId || source.type || "Catalog");
  return source.genre ? `${baseName} · ${source.genre}` : baseName;
}

export function sameAddonUrl(left = "", right = "") {
  const leftUrl = String(left || "").trim();
  const rightUrl = String(right || "").trim();
  if (!leftUrl || !rightUrl) {
    return false;
  }
  return addonRepository.canonicalizeUrl(leftUrl) === addonRepository.canonicalizeUrl(rightUrl);
}

export function findAddonForSource(source = {}, addons = []) {
  return (
    addons.find((entry) => String(entry?.id || "") === String(source.addonId || "")) ||
    addons.find((entry) => sameAddonUrl(entry?.baseUrl, source.addonBaseUrl)) ||
    null
  );
}

export function buildTmdbTabLabel(source = {}) {
  return firstNonEmpty(source.title, source.tmdbSourceType || "TMDB");
}

export function buildTraktTabLabel(source = {}) {
  return firstNonEmpty(source.title, `List ${source.traktListId || ""}`);
}

export function stableSourceValue(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => stableSourceValue(entry));
  }
  if (value && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((accumulator, key) => {
        accumulator[key] = stableSourceValue(value[key]);
        return accumulator;
      }, {});
  }
  return value ?? null;
}

export function buildFolderSourceKey(source = {}, index = 0) {
  const provider = String(source.provider || "addon").toLowerCase();
  const signature = {
    provider,
    index,
    addonId: source.addonId || "",
    catalogId: source.catalogId || "",
    type: source.type || source.apiType || "",
    genre: source.genre || "",
    tmdbSourceType: source.tmdbSourceType || "",
    tmdbId: source.tmdbId ?? "",
    mediaType: source.mediaType || "",
    title: source.title || "",
    sortBy: source.sortBy || "",
    filters: stableSourceValue(source.filters || {})
  };
  return `${provider}:${index}:${JSON.stringify(stableSourceValue(signature))}`;
}

export async function fetchJson(url, options = {}) {
  if (String(url || "").startsWith("https://api.themoviedb.org/")) {
    const payload = await fetchTmdbJson(url, { signal: options?.signal || null }).catch(() => null);
    if (payload) {
      return { response: { ok: true }, payload };
    }
  }
  const response = await fetch(url, options);
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(String(payload?.message || payload?.error || response.statusText || "Request failed"));
  }
  return { response, payload };
}

export async function fetchAddonSourceItems(source = {}, page = 1, skipOverride = null) {
  const addons = await addonRepository.getInstalledAddons();
  let effectiveAddon = findAddonForSource(source, addons);
  const extraArgs = source.genre ? { genre: source.genre } : {};
  const sourceCatalogId = String(source.catalogId || "");
  const sourceCatalogIdBase = sourceCatalogId.split(",")[0].trim();
  const sourceTypeValue = String(source.type || source.apiType || "");
  const findCatalog = (candidateAddon, allowBaseId = false) => {
    const catalogs = candidateAddon?.catalogs || [];
    return (
      catalogs.find((entry) => String(entry?.id || "") === sourceCatalogId && String(entry?.apiType || "") === sourceTypeValue) ||
      (allowBaseId && sourceCatalogIdBase && sourceCatalogIdBase !== sourceCatalogId
        ? catalogs.find((entry) => String(entry?.id || "") === sourceCatalogIdBase && String(entry?.apiType || "") === sourceTypeValue)
        : null)
    );
  };
  let catalog = findCatalog(effectiveAddon, true) || null;
  if (!catalog) {
    for (const candidate of addons) {
      const match = findCatalog(candidate);
      if (match) {
        effectiveAddon = candidate;
        catalog = match;
        break;
      }
    }
  }
  const addonBaseUrl = firstNonEmpty(effectiveAddon?.baseUrl, source.addonBaseUrl);
  if (!addonBaseUrl) {
    throw new Error("Addon not found");
  }
  const supportsSkip = catalogSupportsExtra(catalog, "skip");
  const skipStep = catalogSkipStep(catalog);
  const requestedSkip = skipOverride == null ? Number.NaN : Number(skipOverride);
  const skip = Number.isFinite(requestedSkip) ? Math.max(0, Math.trunc(requestedSkip)) : Math.max(0, (page - 1) * skipStep);
  const result = await catalogRepository.getCatalog({
    addonBaseUrl,
    addonId: firstNonEmpty(effectiveAddon?.id, source.addonId, addonBaseUrl),
    addonName: firstNonEmpty(effectiveAddon?.displayName, effectiveAddon?.name, source.addonName, "Addon"),
    catalogId: source.catalogId,
    catalogName: buildAddonTabLabel(source, addons),
    type: source.type,
    skip,
    skipStep,
    extraArgs,
    supportsSkip
  });
  if (result?.status !== "success") {
    throw new Error(String(result?.message || "Could not load catalog"));
  }
  const reportedNextSkip = Number(result.data?.nextSkip);
  const items = (result.data?.items || []).map((item) => normalizeItem(item, source.type)).filter((item) => item.id);
  return {
    items,
    hasMore: Boolean(result.data?.hasMore),
    supportsSkip: Boolean(result.data?.supportsSkip),
    skipStep: Number(result.data?.skipStep || skipStep),
    page,
    nextSkip: Number.isFinite(reportedNextSkip) ? Math.max(0, Math.trunc(reportedNextSkip)) : skip + items.length
  };
}

// Collection sources follow the collection editor, which uses the bundled key
// regardless of the optional TMDB enrichment toggle.
export function getTmdbApiKey() {
  return String(TMDB_API_KEY || "").trim();
}

export function getTmdbLanguage() {
  return String(TmdbSettingsStore.get().language || "en-US").trim() || "en-US";
}
