import test from "node:test";
import assert from "node:assert/strict";

const memoryStorage = new Map();
globalThis.localStorage = {
  getItem: (key) => (memoryStorage.has(key) ? memoryStorage.get(key) : null),
  setItem: (key, value) => memoryStorage.set(String(key), String(value)),
  removeItem: (key) => memoryStorage.delete(String(key)),
  clear: () => memoryStorage.clear()
};

const { AddonHealthStore, computeAddonHealthStatus } = await import("./addonHealthStore.js");

test("computeAddonHealthStatus marks ok, slow, and down correctly", () => {
  assert.equal(computeAddonHealthStatus({ ok: true, latencyMs: 500, consecutiveFailures: 0 }), "ok");
  assert.equal(
    computeAddonHealthStatus({
      ok: true,
      latencyMs: AddonHealthStore.SLOW_THRESHOLD_MS + 100,
      consecutiveFailures: 0
    }),
    "slow"
  );
  assert.equal(computeAddonHealthStatus({ ok: false, latencyMs: 1200, consecutiveFailures: 1 }), "down");
});

test("AddonHealthStore records and retrieves per-addon metrics", () => {
  AddonHealthStore.clear();
  AddonHealthStore.record("Torrentio", { ok: true, latencyMs: 420 });
  const okEntry = AddonHealthStore.get("torrentio");
  assert.equal(okEntry.status, "ok");
  assert.equal(okEntry.lastLatencyMs, 420);
  assert.equal(okEntry.consecutiveFailures, 0);

  AddonHealthStore.record("Torrentio", { ok: false, latencyMs: 15000, error: "timeout" });
  const downEntry = AddonHealthStore.get("Torrentio");
  assert.equal(downEntry.status, "down");
  assert.equal(downEntry.consecutiveFailures, 1);

  AddonHealthStore.clear();
});
