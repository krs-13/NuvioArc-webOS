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

const THEME_FALLBACK_PRESETS = new Map([
  ["cyberpunk", { title: "Cyberpunk", withKeywords: "12190" }],
  ["time travel", { title: "Time Travel", withKeywords: "4379" }],
  ["viagem no tempo", { title: "Viagem no Tempo", withKeywords: "4379" }],
  ["space", { title: "Space", withKeywords: "9882" }],
  ["espaco", { title: "Espaço", withKeywords: "9882" }],
  ["superhero", { title: "Superhero", withKeywords: "9715" }],
  ["super-heroi", { title: "Super-Herói", withKeywords: "9715" }],
  ["super heroi", { title: "Super-Herói", withKeywords: "9715" }],
  ["post-apocalyptic", { title: "Post-Apocalyptic", withKeywords: "4458" }],
  ["pos-apocaliptico", { title: "Pós-Apocalíptico", withKeywords: "4458" }],
  ["apocalypse", { title: "Apocalypse", withKeywords: "12339|4458" }],
  ["apocalipse", { title: "Apocalipse", withKeywords: "12339|4458" }],
  ["heist", { title: "Heist", withKeywords: "10051" }],
  ["assalto", { title: "Assalto", withKeywords: "10051" }],
  ["roubo", { title: "Roubo", withKeywords: "10051" }],
  ["zombie", { title: "Zombie", withKeywords: "12377" }],
  ["zombies", { title: "Zombies", withKeywords: "12377" }],
  ["zumbi", { title: "Zumbi", withKeywords: "12377" }],
  ["zumbis", { title: "Zumbis", withKeywords: "12377" }],
  ["survival", { title: "Survival", withKeywords: "10349" }],
  ["sobrevivencia", { title: "Sobrevivência", withKeywords: "10349" }],
  ["dystopia", { title: "Dystopia", withKeywords: "4565" }],
  ["distopia", { title: "Distopia", withKeywords: "4565" }],
  ["spy", { title: "Spy", withKeywords: "470" }],
  ["espionagem", { title: "Espionagem", withKeywords: "470" }],
  ["vampire", { title: "Vampire", withKeywords: "3133" }],
  ["vampiro", { title: "Vampiro", withKeywords: "3133" }],
  ["vampiros", { title: "Vampiros", withKeywords: "3133" }],
  ["noir", { title: "Noir", withKeywords: "207268|9717" }],
  ["neo-noir", { title: "Neo-Noir", withKeywords: "207268" }],
  ["revenge", { title: "Revenge", withKeywords: "9748" }],
  ["vinganca", { title: "Vingança", withKeywords: "9748" }],
  ["psychological", { title: "Psychological", withKeywords: "12565" }],
  ["psicologico", { title: "Psicológico", withKeywords: "12565" }],
  ["coming of age", { title: "Coming of Age", withKeywords: "10683" }],
  ["true story", { title: "True Story", withKeywords: "9672" }],
  ["baseado em fatos reais", { title: "Baseado em Fatos Reais", withKeywords: "9672" }],
  ["martial arts", { title: "Martial Arts", withKeywords: "779" }],
  ["artes marciais", { title: "Artes Marciais", withKeywords: "779" }],
  ["monster", { title: "Monster", withKeywords: "1299" }],
  ["monstro", { title: "Monstro", withKeywords: "1299" }],
  ["monstros", { title: "Monstros", withKeywords: "1299" }],
  ["alien", { title: "Alien", withKeywords: "9951" }],
  ["aliens", { title: "Aliens", withKeywords: "9951" }],
  ["alienigena", { title: "Alienígena", withKeywords: "9951" }],
  ["supernatural", { title: "Supernatural", withKeywords: "6152" }],
  ["sobrenatural", { title: "Sobrenatural", withKeywords: "6152" }],
  ["magic", { title: "Magic", withKeywords: "2343" }],
  ["magia", { title: "Magia", withKeywords: "2343" }],
  ["medieval", { title: "Medieval", withKeywords: "1405|41172" }],
  ["samurai", { title: "Samurai", withKeywords: "1462" }],
  ["mafia", { title: "Mafia", withKeywords: "10391" }],
  ["prison", { title: "Prison", withKeywords: "378" }],
  ["prisao", { title: "Prisão", withKeywords: "378" }],
  ["mind-bending", { title: "Mind-Bending", withKeywords: "4379|1566" }],
  ["feel good", { title: "Feel Good", movieGenre: "35", tvGenre: "35", withKeywords: "179430" }],
  ["dark", { title: "Dark", movieGenre: "53", tvGenre: "9648", withKeywords: "10714" }],
  ["sombrio", { title: "Sombrio", movieGenre: "53", tvGenre: "9648", withKeywords: "10714" }],
  ["sports", { title: "Sports", withKeywords: "6075" }],
  ["esportes", { title: "Esportes", withKeywords: "6075" }],
  ["disaster", { title: "Disaster", withKeywords: "10617|12339" }],
  ["desastre", { title: "Desastre", withKeywords: "10617|12339" }],
  ["conspiracy", { title: "Conspiracy", withKeywords: "10410" }],
  ["conspiracao", { title: "Conspiração", withKeywords: "10410" }],
  ["artificial intelligence", { title: "Artificial Intelligence", withKeywords: "310" }],
  ["inteligencia artificial", { title: "Inteligência Artificial", withKeywords: "310" }],
  ["ai", { title: "AI", withKeywords: "310" }],
  ["robot", { title: "Robot", withKeywords: "14544" }],
  ["robo", { title: "Robô", withKeywords: "14544" }],
  ["robos", { title: "Robôs", withKeywords: "14544" }],
  ["multiverse", { title: "Multiverse", withKeywords: "9826|209714" }],
  ["multiverso", { title: "Multiverso", withKeywords: "9826|209714" }],
  ["ghost", { title: "Ghost", withKeywords: "162846" }],
  ["fantasma", { title: "Fantasma", withKeywords: "162846" }],
  ["fantasmas", { title: "Fantasmas", withKeywords: "162846" }],
  ["witch", { title: "Witch", withKeywords: "616" }],
  ["bruxa", { title: "Bruxa", withKeywords: "616" }],
  ["bruxas", { title: "Bruxas", withKeywords: "616" }],
  ["dragon", { title: "Dragon", withKeywords: "12554" }],
  ["dragao", { title: "Dragão", withKeywords: "12554" }],
  ["dragoes", { title: "Dragões", withKeywords: "12554" }],
  ["pirate", { title: "Pirate", withKeywords: "12988" }],
  ["pirata", { title: "Pirata", withKeywords: "12988" }],
  ["piratas", { title: "Piratas", withKeywords: "12988" }],
  ["serial killer", { title: "Serial Killer", withKeywords: "10714" }],
  ["christmas", { title: "Christmas", withKeywords: "207317" }],
  ["natal", { title: "Natal", withKeywords: "207317" }],
  ["halloween", { title: "Halloween", withKeywords: "3335" }],
  ["slasher", { title: "Slasher", withKeywords: "12339|15127" }],
  ["werewolf", { title: "Werewolf", withKeywords: "12564" }],
  ["lobisomem", { title: "Lobisomem", withKeywords: "12564" }],
  ["road trip", { title: "Road Trip", withKeywords: "7312" }],
  ["high school", { title: "High School", withKeywords: "6270" }],
  ["escola", { title: "Escola", withKeywords: "6270" }],
  ["medical", { title: "Medical", withKeywords: "11612" }],
  ["medico", { title: "Médico", withKeywords: "11612" }],
  ["courtroom", { title: "Courtroom", withKeywords: "10909" }],
  ["tribunal", { title: "Tribunal", withKeywords: "10909" }],
  ["cyber", { title: "Cyber", withKeywords: "2157|12190" }],
  ["hacker", { title: "Hacker", withKeywords: "2157" }],
  ["biopic", { title: "Biopic", withKeywords: "5565" }],
  ["biografia", { title: "Biografia", withKeywords: "5565" }],
  ["musical", { title: "Musical", movieGenre: "10402", tvGenre: "10402" }],
  ["lgbtq", { title: "LGBTQ+", withKeywords: "158718" }],
  ["lgbtq+", { title: "LGBTQ+", withKeywords: "158718" }],
  ["kids", { title: "Kids", movieGenre: "10751", tvGenre: "10762" }],
  ["infantil", { title: "Infantil", movieGenre: "10751", tvGenre: "10762" }],
  ["bollywood", { title: "Bollywood", withOriginalLanguage: "hi" }],
  ["k-drama", { title: "K-Drama", withOriginalLanguage: "ko" }],
  ["kdrama", { title: "K-Drama", withOriginalLanguage: "ko" }],
  ["korean", { title: "Korean", withOriginalLanguage: "ko" }],
  ["coreano", { title: "Coreano", withOriginalLanguage: "ko" }]
]);

function stripDiacritics(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function lookupPreset(map, key) {
  return map.get(key) || map.get(stripDiacritics(key)) || null;
}

function buildDiscoverSourcesFromPreset(preset) {
  const movieFilters = {};
  const tvFilters = {};
  if (preset.movieGenre) {
    movieFilters.withGenres = preset.movieGenre;
  }
  if (preset.tvGenre) {
    tvFilters.withGenres = preset.tvGenre;
  }
  if (preset.withKeywords) {
    movieFilters.withKeywords = preset.withKeywords;
    tvFilters.withKeywords = preset.withKeywords;
  }
  if (preset.withOriginalLanguage) {
    movieFilters.withOriginalLanguage = preset.withOriginalLanguage;
    tvFilters.withOriginalLanguage = preset.withOriginalLanguage;
  }
  return [
    {
      provider: "tmdb",
      tmdbSourceType: "DISCOVER",
      title: `${preset.title} Movies`,
      mediaType: "MOVIE",
      sortBy: "popularity.desc",
      filters: movieFilters
    },
    {
      provider: "tmdb",
      tmdbSourceType: "DISCOVER",
      title: `${preset.title} Series`,
      mediaType: "TV",
      sortBy: "popularity.desc",
      filters: tvFilters
    }
  ];
}

export function buildFallbackStreamingSources(folder = {}) {
  const key = normalizePresetKey(folder.title || folder.name || "");
  const preset = lookupPreset(STREAMING_NETWORK_PRESETS, key);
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
  const genrePreset = lookupPreset(GENRE_FALLBACK_PRESETS, key);
  if (genrePreset) {
    return buildDiscoverSourcesFromPreset(genrePreset);
  }
  const themePreset = lookupPreset(THEME_FALLBACK_PRESETS, key);
  if (themePreset) {
    return buildDiscoverSourcesFromPreset(themePreset);
  }
  return [];
}

export async function resolveFallbackFolderSources(folder = {}) {
  const presetSources = buildFallbackStreamingSources(folder);
  if (presetSources.length) {
    return presetSources;
  }
  const title = firstNonEmpty(folder.title, folder.name);
  const apiKey = getTmdbApiKey();
  if (!title || !apiKey) {
    return [];
  }
  try {
    const url = `https://api.themoviedb.org/3/search/keyword?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(title)}`;
    const { payload } = await fetchJson(url);
    const keywordIds = (Array.isArray(payload?.results) ? payload.results : [])
      .slice(0, 3)
      .map((entry) => entry?.id)
      .filter(Boolean);
    if (!keywordIds.length) {
      return [];
    }
    return buildDiscoverSourcesFromPreset({
      title,
      withKeywords: keywordIds.join("|")
    });
  } catch (_) {
    return [];
  }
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
