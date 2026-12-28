import test from "node:test";
import assert from "node:assert/strict";

const memoryStorage = new Map();
globalThis.localStorage = {
  getItem: (key) => (memoryStorage.has(key) ? memoryStorage.get(key) : null),
  setItem: (key, value) => memoryStorage.set(String(key), String(value)),
  removeItem: (key) => memoryStorage.delete(String(key)),
  clear: () => memoryStorage.clear()
};

const { ScoutTasteStore, normalizeScoutTasteState } = await import("./scoutTasteStore.js");

test("normalizeScoutTasteState validates ratings, mixShows, and aiConfig", () => {
  const normalized = normalizeScoutTasteState({
    ratings: {
      "tmdb:1": { id: "tmdb:1", tmdbId: "1", type: "movie", name: "Inception", rating: "love" },
      "tmdb:2": { id: "tmdb:2", tmdbId: "2", type: "movie", name: "Bad", rating: "invalid" }
    },
    mixShows: [{ id: "tmdb:10", tmdbId: "10", name: "The Office" }],
    aiConfig: { provider: "groq", apiKey: "gsk_test" }
  });
  assert.equal(Object.keys(normalized.ratings).length, 1);
  assert.equal(normalized.ratings["tmdb:1"].rating, "love");
  assert.equal(normalized.mixShows.length, 1);
  assert.equal(normalized.aiConfig.provider, "groq");
  assert.equal(normalized.aiConfig.apiKey, "gsk_test");
});

test("ScoutTasteStore manages ratings and mix shows", () => {
  ScoutTasteStore.setRating({ id: "tmdb:100", tmdbId: "100", type: "movie", name: "Heat" }, "love");
  ScoutTasteStore.setRating({ id: "tmdb:200", tmdbId: "200", type: "movie", name: "Nope" }, "dislike");
  assert.equal(ScoutTasteStore.getRating("tmdb:100"), "love");
  assert.ok(ScoutTasteStore.getDislikedIds().has("tmdb:200"));
  assert.ok(ScoutTasteStore.getLovedItems().some((item) => item.id === "tmdb:100"));

  ScoutTasteStore.toggleMixShow({ id: "tmdb:300", tmdbId: "300", name: "Friends" });
  assert.equal(ScoutTasteStore.getMixShows().some((s) => s.id === "tmdb:300"), true);
  ScoutTasteStore.toggleMixShow({ id: "tmdb:300", tmdbId: "300", name: "Friends" });
  assert.equal(ScoutTasteStore.getMixShows().some((s) => s.id === "tmdb:300"), false);

  ScoutTasteStore.removeRating("tmdb:100");
  ScoutTasteStore.removeRating("tmdb:200");
});
