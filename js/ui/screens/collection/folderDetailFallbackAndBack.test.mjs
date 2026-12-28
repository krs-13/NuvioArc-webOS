import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const stripModule = (source) =>
  source
    .replace(/^import [\s\S]*?from\s+["'][^"']+["'];\r?\n/gm, "")
    .replace(/^export \* from\s+["'][^"']+["'];\r?\n/gm, "")
    .replace(/^export /gm, "");

const [helper01Source, helper02Source, methods01Source] = await Promise.all(
  [
    "./folderDetailScreenHelpers-01-tmdb-api-url.js",
    "./folderDetailScreenHelpers-02-build-fallback-streaming-sources.js",
    "./folderDetailScreenMethods-01-get-route-state-key.js"
  ].map(async (relPath) => stripModule(await readFile(new URL(relPath, import.meta.url), "utf8")))
);

function loadFallbackHelpers({ fetchTmdbJson = async () => null, tmdbApiKey = "test-key" } = {}) {
  const factory = new Function(
    "Environment",
    "toTraktImageUrl",
    "addonRepository",
    "catalogRepository",
    "TmdbSettingsStore",
    "catalogSkipStep",
    "catalogSupportsExtra",
    "TMDB_API_KEY",
    "fetchTmdbJson",
    "fetch",
    `${helper01Source}\n${helper02Source}\nreturn { buildFallbackStreamingSources, resolveFallbackFolderSources };`
  );
  return factory(
    { isBackEvent: () => false },
    (value) => value,
    { canonicalizeUrl: (url) => url, getInstalledAddons: async () => [] },
    { getCatalog: async () => ({ status: "success", data: { items: [] } }) },
    { get: () => ({ language: "pt-BR" }) },
    () => 100,
    () => true,
    tmdbApiKey,
    fetchTmdbJson,
    async () => {
      throw new Error("unexpected raw fetch");
    }
  );
}

test("buildFallbackStreamingSources matches EN and PT-BR genre and theme presets", () => {
  const { buildFallbackStreamingSources } = loadFallbackHelpers();

  const genreSources = buildFallbackStreamingSources({ title: "Ficção Científica" });
  assert.equal(genreSources.length, 2);
  assert.equal(genreSources[0].filters.withGenres, "878");
  assert.equal(genreSources[1].filters.withGenres, "10765");

  const themeEn = buildFallbackStreamingSources({ title: "Time Travel" });
  assert.equal(themeEn.length, 2);
  assert.equal(themeEn[0].filters.withKeywords, "4379");

  const themePt = buildFallbackStreamingSources({ title: "Pós-Apocalíptico" });
  assert.equal(themePt.length, 2);
  assert.equal(themePt[0].filters.withKeywords, "4458");

  const themeDiacritic = buildFallbackStreamingSources({ title: "Espionagem" });
  assert.equal(themeDiacritic.length, 2);
  assert.equal(themeDiacritic[0].filters.withKeywords, "470");
});

test("resolveFallbackFolderSources falls back to TMDB keyword search for unknown themes", async () => {
  const requestedUrls = [];
  const { resolveFallbackFolderSources } = loadFallbackHelpers({
    fetchTmdbJson: async (url) => {
      requestedUrls.push(url);
      return {
        results: [
          { id: 101, name: "submarine" },
          { id: 202, name: "deep sea" },
          { id: 303, name: "ocean" },
          { id: 404, name: "ignored" }
        ]
      };
    }
  });

  const sources = await resolveFallbackFolderSources({ title: "Submarino" });
  assert.equal(requestedUrls.length, 1);
  assert.match(requestedUrls[0], /\/search\/keyword\?/);
  assert.equal(sources.length, 2);
  assert.equal(sources[0].mediaType, "MOVIE");
  assert.equal(sources[1].mediaType, "TV");
  assert.equal(sources[0].filters.withKeywords, "101|202|303");
});

test("FolderDetailScreen captureRouteState + hydrateFromRouteState preserves fallback tabs on Back", async () => {
  let keywordCalls = 0;
  const collection = {
    id: "genres",
    title: "Genres",
    viewMode: "TABBED_GRID",
    showAllTab: true,
    folders: [{ id: "action", title: "Action", sources: [] }]
  };
  const api = new Function(
    "internals",
    "document",
    "HTMLElement",
    "setTimeout",
    "clearTimeout",
    `${methods01Source}\nreturn createFolderDetailScreenMethods01();`
  )(
    {
      Router: { getCurrent: () => "folderDetail" },
      ScreenUtils: { show() {} },
      addonRepository: { getInstalledAddons: async () => [] },
      watchedItemsRepository: { getAll: async () => [] },
      watchedTitleStateRepository: {
        getTitleWatchedItems: async (_items, { baseWatchedItems = [] } = {}) => baseWatchedItems
      },
      CollectionsStore: { get: () => [collection] },
      LayoutPreferences: { get: () => ({ homeLayout: "classic" }) },
      HomeScreen: { ensureDelegatedEventsBound() {} },
      escapeHtml: (value) => String(value ?? ""),
      normalizeCollectionFolderItem: (folder) => ({ id: folder.id, name: folder.title }),
      buildWatchedTitleIdSet: () => new Set(),
      renderLoadingIndicator: () => "",
      I18n: { t: (key) => key },
      FOLDER_SOURCE_RENDER_BATCH_MS: 10,
      buildFolderHeroSeed: (folder) => ({ id: `seed:${folder.id}`, name: folder.title }),
      buildFallbackStreamingSources: () => [],
      resolveFallbackFolderSources: async () => {
        keywordCalls += 1;
        return [];
      },
      roundRobinMerge: (lists) => lists.flat(),
      buildAddonTabLabel: () => "Addon",
      buildTmdbTabLabel: (source) => source.title || "TMDB",
      buildTraktTabLabel: () => "Trakt",
      buildFolderSourceKey: (_source, index) => `tmdb:${index}`
    },
    {
      activeElement: null,
      getElementById: () => ({ innerHTML: "", querySelector: () => null })
    },
    class MockHTMLElement {},
    setTimeout,
    clearTimeout
  );

  const original = Object.assign(Object.create(api), {
    params: { collectionId: "genres", folderId: "action" },
    useHomeFollowLayout: false,
    selectedTabIndex: 1,
    lastFocusedKey: "item:tt123_0",
    tabStates: { 1: { scrollTop: 200, focusKey: "item:tt123_0" } },
    _usedFallbackSources: true,
    tabs: [
      {
        key: "all",
        label: "All",
        isAllTab: true,
        items: [{ id: "tt123", type: "movie", name: "Action Hero" }],
        hasMore: false,
        page: 1,
        loading: false
      },
      {
        key: "tmdb:100:movies",
        label: "Action Movies",
        source: { provider: "tmdb", tmdbSourceType: "DISCOVER", mediaType: "MOVIE" },
        items: [{ id: "tt123", type: "movie", name: "Action Hero" }],
        hasMore: true,
        page: 1,
        loading: false
      }
    ],
    rememberTabState() {},
    container: { contains: () => false, querySelector: () => null }
  });

  const snapshot = original.captureRouteState();
  assert.equal(snapshot.usedFallbackSources, true);

  const loadedTabCalls = [];
  const restoredScreen = Object.assign(Object.create(api), {
    render() {},
    async loadTab(index) {
      loadedTabCalls.push(index);
    }
  });

  await restoredScreen.mount(
    { collectionId: "genres", folderId: "action" },
    { isBackNavigation: true, previousRoute: "detail", restoredState: snapshot }
  );
  for (let i = 0; i < 6; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  assert.equal(keywordCalls, 0, "restoring cached fallback tabs should not re-query TMDB");
  assert.equal(restoredScreen._usedFallbackSources, true);
  assert.equal(restoredScreen.tabs.length, 2);
  assert.equal(restoredScreen.tabs[1].key, "tmdb:100:movies");
  assert.equal(restoredScreen.tabs[1].items[0].id, "tt123");
  assert.deepEqual(loadedTabCalls, []);
});
