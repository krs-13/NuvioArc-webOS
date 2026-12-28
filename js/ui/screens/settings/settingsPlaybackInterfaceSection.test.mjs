import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const stripModule = (source) =>
  source
    .replace(/^import [\s\S]*?from\s+["'][^"']+["'];\r?\n/gm, "")
    .replace(/^import\s+["'][^"']+["'];\r?\n/gm, "")
    .replace(/^export /gm, "");

async function loadFunction(fileName, exportName, overrides = {}) {
  const source = stripModule(await readFile(new URL(fileName, import.meta.url), "utf8"));
  const context = vm.createContext({
    internals: overrides.internals || {},
    ...overrides.globals
  });
  context.globalThis = context;
  vm.runInContext(`${source}\nglobalThis.fn = ${exportName};`, context);
  return context.fn;
}

test("Player Interface group carries the same overlays and details as Android TV", async () => {
  const renderBody = await loadFunction(
    "./settingsScreenPlaybackMarkup-03-interface.js",
    "renderPlaybackInterfaceBody",
    { internals: { t: (key) => key } }
  );
  const keys = [];
  const html = renderBody.call(
    {
      renderToggleRow: ({ focusKey }) => {
        keys.push(focusKey);
        return "";
      }
    },
    { player: {} }
  );
  assert.equal(typeof html, "string");
  assert.deepEqual(keys, [
    "playback:loadingOverlay",
    "playback:loadingStatus",
    "playback:pauseOverlay",
    "playback:osdClock",
    "playback:parentalGuide",
    "playback:chapters",
    "playback:chapterTitle"
  ]);
});

test("Playback groups exclude the Player Interface toggles", async () => {
  const renderBody = await loadFunction(
    "./settingsScreenPlaybackMarkup-01-general.js",
    "renderPlaybackGroups",
    {
      internals: {
        t: (key) => key,
        formatHalfStepSettingValue: (value) => String(value),
        labelForOptionId: () => "",
        formatReuseCacheDuration: () => "",
        translateOptionCaption: () => "",
        arePluginsSupported: () => false,
        STREAM_AUTOPLAY_MODE_OPTIONS: [],
        STREAM_AUTOPLAY_SOURCE_OPTIONS: [],
        STREAM_AUTOPLAY_TIMEOUT_OPTIONS: []
      }
    }
  );
  const keys = [];
  renderBody.call(
    {
      renderToggleRow: ({ focusKey }) => {
        keys.push(focusKey);
        return "";
      },
      renderActionRow: ({ focusKey }) => {
        keys.push(focusKey);
        return "";
      },
      renderSectionLabel: () => ""
    },
    { player: {} }
  );
  for (const moved of [
    "playback:loadingOverlay",
    "playback:loadingStatus",
    "playback:pauseOverlay",
    "playback:osdClock",
    "playback:parentalGuide",
    "playback:chapters",
    "playback:chapterTitle"
  ]) {
    assert.ok(!keys.includes(moved), `${moved} must live in the Player Interface group`);
  }
  assert.ok(keys.includes("playback:skipIntro"));
});

test("Player Interface group sits between Skip Segments and Audio", async () => {
  const renderSection = await loadFunction(
    "./settingsScreenPlaybackMarkup-06-section.js",
    "renderPlaybackSectionMarkup",
    {
      internals: {
        t: (key) => key,
        SECTION_META: [{ id: "playback" }],
        TorrentSettingsStore: { get: () => ({}) },
        P2pCacheService: { supportsCacheControls: () => false },
        Platform: {},
        TizenCapabilities: { isP2pUnsupported: () => false }
      },
      globals: {
        renderPlaybackGroups: () => ({ stream: "<stream>", upNext: "<next>", skip: "<skip>" }),
        renderPlaybackInterfaceBody: () => "<interface>",
        renderPlaybackAudioBody: () => "<audio>",
        renderPlaybackSubtitleBody: () => "<subtitles>",
        renderPlaybackP2pBody: () => "<p2p>",
        ArcStreamRulesStore: { snapshot: () => ({ style: "CUSTOM", listSort: "SOURCE_ORDER", speedLimitMbps: 0 }) },
        ARC_SORT_LABELS: { SOURCE_ORDER: "Source Order" },
        ARC_STYLE_LABELS: { CUSTOM: "Custom" }
      }
    }
  );
  const rows = [];
  renderSection.call(
    {
      expandedSections: { playback: {} },
      renderSectionHeader: () => "",
      renderActionRow: () => "",
      renderToggleRow: () => "",
      renderCollapsibleRow: ({ focusKey, bodyHtml }) => {
        rows.push({ focusKey, bodyHtml });
        return "";
      }
    },
    { player: {}, torrent: {} }
  );
  assert.deepEqual(
    rows.map((row) => row.focusKey),
    [
      "playback:toggle:stream",
      "playback:toggle:upNext",
      "playback:toggle:skip",
      "playback:toggle:interface",
      "playback:toggle:audio",
      "playback:toggle:subtitles",
      "playback:toggle:p2p",
      "playback:toggle:arc"
    ]
  );
  assert.deepEqual(
    rows.slice(0, 4).map((row) => row.bodyHtml),
    ["<stream>", "<next>", "<skip>", "<interface>"]
  );
});

test("Layout and Playback render their own headings without changing the navigation labels", async () => {
  const create = await loadFunction(
    "./settingsScreenMethods-01-get-current-rail-scroll-top.js",
    "createSettingsScreenMethods01",
    {
      internals: {
        escapeHtml: String,
        translateSectionCopy: ({ labelKey, subtitleKey }) => ({
          label: labelKey,
          subtitle: subtitleKey
        })
      }
    }
  );
  const screen = create();
  for (const id of ["layout", "playback"]) {
    const section = Object.freeze({ id, labelKey: "nav", subtitleKey: "hint" });
    const html = screen.renderSectionHeader(section);
    assert.ok(html.includes(`>${id}_title</h1>`));
    assert.ok(html.includes(`>${id}_subtitle</p>`));
  }
});

test("discovery links navigate directly to catalog order and collections in advanced mode", async () => {
  for (const { essential, canEditAddons } of [
    { essential: true, canEditAddons: true },
    { essential: false, canEditAddons: false },
    { essential: false, canEditAddons: true }
  ]) {
    const create = await loadFunction(
      "./settingsScreenMethods-07-render-plugins-section.js",
      "createSettingsScreenMethods07",
      {
        internals: {
          SECTION_META: [{ id: "contentDiscovery" }],
          ExperienceModeStore: { isEssential: () => essential },
          addonRepository: { canEdit: () => canEditAddons },
          arePluginsSupported: () => true,
          Router: { navigate: (route) => route },
          t: String,
          escapeHtml: String
        }
      }
    );
    const screen = {
      ...create(),
      actionMap: new Map(),
      renderSectionHeader: () => "",
      renderActionRow: ({ focusKey }) => focusKey
    };
    const html = screen.renderContentDiscoverySection();
    assert.ok(html.indexOf("contentDiscovery:addons") < html.indexOf("contentDiscovery:servers"));
    const showCatalogOrder = !essential && canEditAddons;
    const showCollections = !essential;
    for (const [route, visible] of [
      ["catalogOrder", showCatalogOrder],
      ["collections", showCollections]
    ]) {
      const key = `contentDiscovery:${route}`;
      assert.equal(
        html.includes(key),
        visible,
        `${route} essential=${essential} canEdit=${canEditAddons}`
      );
      assert.equal(
        screen.actionMap.get(key)?.(),
        visible ? route : undefined,
        `${route} essential=${essential} canEdit=${canEditAddons}`
      );
    }
  }
});

test("webOS exposes the Buffer & Network group and shows the configured size", async () => {
  const renderSection = await loadFunction(
    "./settingsScreenPlaybackMarkup-06-section.js",
    "renderPlaybackSectionMarkup",
    {
      internals: {
        t: (key, params, fallback) => fallback || key,
        SECTION_META: [{ id: "playback" }],
        TorrentSettingsStore: { get: () => ({}) },
        P2pCacheService: { supportsCacheControls: () => false },
        Platform: { isWebOS: () => true },
        TizenCapabilities: { isP2pUnsupported: () => false },
        WebOsPlaybackBuffer: { isSupported: () => true },
        DeviceLocalPlayerPreferences: {
          getWebOsPlaybackBufferMb: () => 128,
          isWebOsParallelConnectionsEnabled: () => true,
          getWebOsParallelConnectionCount: () => 4
        }
      },
      globals: {
        renderPlaybackGroups: () => ({ stream: "<stream>", upNext: "<next>", skip: "<skip>" }),
        renderPlaybackInterfaceBody: () => "<interface>",
        renderPlaybackAudioBody: () => "<audio>",
        renderPlaybackSubtitleBody: () => "<subtitles>",
        renderPlaybackP2pBody: () => "<p2p>",
        ArcStreamRulesStore: { snapshot: () => ({ style: "CUSTOM", listSort: "SOURCE_ORDER", speedLimitMbps: 0 }) },
        ARC_SORT_LABELS: { SOURCE_ORDER: "Source Order" },
        ARC_STYLE_LABELS: { CUSTOM: "Custom" }
      }
    }
  );
  const rows = [];
  const actionRows = [];
  const toggleRows = [];
  renderSection.call(
    {
      expandedSections: { playback: { buffer: true } },
      renderToggleRow: (row) => {
        toggleRows.push(row);
        return "";
      },
      renderSectionHeader: () => "",
      renderActionRow: ({ focusKey, title, subtitle, value }) => {
        actionRows.push({ focusKey, title, subtitle, value });
        return `<row data-focus="${focusKey}">${value}</row>`;
      },
      renderCollapsibleRow: ({ focusKey, title, bodyHtml }) => {
        rows.push({ focusKey, title, bodyHtml });
        return "";
      }
    },
    { player: {}, torrent: {} }
  );
  const bufferIndex = rows.findIndex((row) => row.focusKey === "playback:toggle:buffer");
  const p2pIndex = rows.findIndex((row) => row.focusKey === "playback:toggle:p2p");
  assert.ok(bufferIndex >= 0, "buffer group must render on supported webOS");
  assert.ok(bufferIndex < p2pIndex, "buffer group sits before P2P");
  assert.equal(rows[bufferIndex].title, "Buffer & Network");
  assert.ok(rows[bufferIndex].bodyHtml.includes("playback:bufferSize"));
  assert.equal(actionRows[0].focusKey, "playback:bufferSize");
  assert.equal(actionRows[0].value, "128 MB");
  assert.equal(toggleRows[0].focusKey, "playback:parallelConnections");
  assert.equal(toggleRows[0].checked, true);
  assert.equal(actionRows[1].focusKey, "playback:connectionCount");
  assert.equal(actionRows[1].value, "4");
});

test("playback expanded state includes arc and preserves arc: true", async () => {
  const source = (
    await readFile(
      new URL("./settingsScreenHelpers-10-create-default-expanded-state.js", import.meta.url),
      "utf8"
    )
  )
    .replace(/^import [\s\S]*?from\s+["'][^"']+["'];\r?\n/gm, "")
    .replace(/^export /gm, "");
  const { createDefaultExpandedState, normalizeExpandedState } = new Function(
    "LocalStore",
    "SETTINGS_UI_STATE_KEY",
    `${source}\nreturn { createDefaultExpandedState, normalizeExpandedState };`
  )({ get: () => null }, "settingsUiState");

  const defaults = createDefaultExpandedState("playback");
  assert.equal(Object.hasOwn(defaults, "arc"), true);
  assert.equal(defaults.arc, false);
  const normalized = normalizeExpandedState("playback", { arc: true });
  assert.equal(normalized.arc, true);
});

test("Arc playback section renders the continue watching stream picker toggle", async () => {
  const renderSection = await loadFunction(
    "./settingsScreenPlaybackMarkup-06-section.js",
    "renderPlaybackSectionMarkup",
    {
      internals: {
        t: (key, params, fallback) => fallback || key,
        SECTION_META: [{ id: "playback" }],
        TorrentSettingsStore: { get: () => ({}) },
        P2pCacheService: { supportsCacheControls: () => false },
        Platform: { isWebOS: () => true },
        TizenCapabilities: { isP2pUnsupported: () => false },
        WebOsPlaybackBuffer: { isSupported: () => false },
        DeviceLocalPlayerPreferences: {}
      },
      globals: {
        renderPlaybackGroups: () => ({ stream: "", upNext: "", skip: "" }),
        renderPlaybackInterfaceBody: () => "",
        renderPlaybackAudioBody: () => "",
        renderPlaybackSubtitleBody: () => "",
        renderPlaybackP2pBody: () => "",
        ArcStreamRulesStore: {
          snapshot: () => ({
            style: "CUSTOM",
            listSort: "SOURCE_ORDER",
            speedLimitMbps: 0,
            continueWatchingAlwaysPickStream: true
          })
        },
        ARC_SORT_LABELS: { SOURCE_ORDER: "Source Order" },
        ARC_STYLE_LABELS: { CUSTOM: "Custom" }
      }
    }
  );
  const toggles = [];
  renderSection.call(
    {
      expandedSections: { playback: { arc: true } },
      renderToggleRow: (row) => {
        toggles.push(row);
        return "";
      },
      renderSectionHeader: () => "",
      renderActionRow: () => "",
      renderCollapsibleRow: () => ""
    },
    { player: {}, torrent: {} }
  );
  const cwToggle = toggles.find((row) => row.focusKey === "playback:arc:cwPickStream");
  assert.ok(cwToggle);
  assert.equal(cwToggle.checked, true);
});
