import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = (
  await readFile(new URL("./streamScreenMethods-10-play-stream.js", import.meta.url), "utf8")
)
  .replace(/^import [\s\S]*?from\s+["'][^"']+["'];\r?\n/gm, "")
  .replace(/^export /gm, "");

function createStreamToggleHarness() {
  let requireAtmos = false;
  let toggleCalls = 0;
  let renderCalls = 0;
  const button = {
    dataset: { action: "arcToggleAtmos" },
    closest(selector) {
      return selector === "[data-action]" ? button : null;
    }
  };
  const container = {
    contains: (node) => node === button,
    querySelector: (selector) => (selector === ".focusable.focused" ? button : null)
  };
  const internals = {
    ArcStreamRulesStore: {
      toggleAtmosFilter() {
        toggleCalls += 1;
        requireAtmos = !requireAtmos;
        return { requireAtmos };
      },
      toggleLowQualityFilter() {
        toggleCalls += 1;
      }
    },
    isBackEvent: () => false,
    getDpadDirection: () => null,
    clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
    Router: { back() {} },
    STREAM_DPAD_REPEAT_THROTTLE_MS: 80
  };
  const api = new Function("internals", `${source}\nreturn createStreamScreenMethods10();`)(
    internals
  );
  const screen = Object.assign(Object.create(api), {
    container,
    _filteredStreamsCache: { stale: true },
    renderedMarkup: "<div/>",
    renderedStreamListStable: true,
    streamFocusDomCache: { stale: true },
    onPointerFocus() {
      return true;
    },
    requestRender() {
      renderCalls += 1;
    }
  });
  return {
    screen,
    button,
    getRequireAtmos: () => requireAtmos,
    getToggleCalls: () => toggleCalls,
    getRenderCalls: () => renderCalls
  };
}

test("Enter on arcToggleAtmos calls preventDefault/stopPropagation and ignores duplicate synthetic click", () => {
  const { screen, button, getRequireAtmos, getToggleCalls, getRenderCalls } =
    createStreamToggleHarness();

  let prevented = false;
  let stopped = false;
  screen.onKeyDown({
    keyCode: 13,
    preventDefault() {
      prevented = true;
    },
    stopPropagation() {
      stopped = true;
    }
  });

  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(getRequireAtmos(), true);
  assert.equal(getToggleCalls(), 1);
  assert.equal(getRenderCalls(), 1);
  assert.equal(screen.renderedMarkup, null);
  assert.equal(screen.renderedStreamListStable, false);
  assert.equal(screen.streamFocusDomCache, null);
  assert.equal(screen._filteredStreamsCache, null);

  // Immediate synthetic click right after keydown must not toggle Atmos back off.
  screen.onPointerActivate(button);
  assert.equal(getRequireAtmos(), true);
  assert.equal(getToggleCalls(), 1);
  assert.equal(getRenderCalls(), 1);
});
