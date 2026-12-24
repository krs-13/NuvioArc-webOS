import assert from "node:assert/strict";
import test from "node:test";
import {
  buildScoutDiscoverParams,
  extractScoutHistorySeeds,
  rankScoutRecommendations,
  sliceAwardIds
} from "./scoutEngine.js";

test("buildScoutDiscoverParams combines mood, runtime, couch, decade, and country filters", () => {
  const params = buildScoutDiscoverParams(
    {
      mediaType: "movie",
      mood: "cozy",
      runtime: "quick",
      couch: "family",
      decade: "1990s",
      country: "JP"
    },
    "movie",
    2
  );
  assert.equal(params.get("page"), "2");
  assert.equal(params.get("with_runtime.lte"), "95");
  assert.equal(params.get("certification_country"), "US");
  assert.equal(params.get("certification.lte"), "PG");
  assert.equal(params.get("primary_release_date.gte"), "1990-01-01");
  assert.equal(params.get("primary_release_date.lte"), "1999-12-31");
  assert.equal(params.get("with_origin_country"), "JP");
  assert.equal(params.get("with_original_language"), "ja");
  assert.ok(params.get("with_genres").includes("10751"));
});

test("buildScoutDiscoverParams uses TV date and certification params for series", () => {
  const params = buildScoutDiscoverParams(
    {
      mediaType: "series",
      couch: "family",
      decade: "2020s"
    },
    "series",
    1
  );
  assert.equal(params.get("certification.lte"), "TV-PG");
  assert.equal(params.get("first_air_date.gte"), "2020-01-01");
  assert.equal(params.get("first_air_date.lte"), "2029-12-31");
});

test("rankScoutRecommendations deduplicates, excludes watched seeds, and ranks higher overlap first", () => {
  const items = rankScoutRecommendations(
    [
      { id: "tmdb:1", tmdbId: "1", imdbRating: "8.0" },
      { id: "tmdb:2", tmdbId: "2", imdbRating: "7.2" },
      { id: "tmdb:2", tmdbId: "2", imdbRating: "7.2" },
      { id: "tmdb:3", tmdbId: "3", imdbRating: "9.0" }
    ],
    new Set(["tmdb:3"]),
    10
  );
  assert.deepEqual(
    items.map((item) => item.id),
    ["tmdb:2", "tmdb:1"]
  );
});

test("extractScoutHistorySeeds extracts and deduplicates IMDb and TMDB entries sorted by recency", () => {
  const seeds = extractScoutHistorySeeds({
    progressItems: [
      { contentId: "tt15239678", contentType: "movie", title: "Dune: Part Two", updatedAt: 200 },
      { contentId: "tt0944947:1:1", contentType: "series", title: "Game of Thrones", updatedAt: 100 }
    ],
    watchedItems: [
      { contentId: "tt15239678", contentType: "movie", watchedAt: 150 },
      { contentId: "tmdb:157336", contentType: "movie", title: "Interstellar", watchedAt: 300 }
    ],
    savedItems: [{ contentId: "tmdb:603", contentType: "movie", title: "The Matrix", updatedAt: 50 }]
  });
  assert.deepEqual(
    seeds.map((s) => `${s.source}:${s.id}`),
    ["progress:tt15239678", "progress:tt0944947", "watched:tmdb:157336", "saved:tmdb:603"]
  );
});

test("sliceAwardIds returns unique IDs limited to requested count", () => {
  const ids = sliceAwardIds(
    {
      won: { movie: [101, 102, 102, 103], tv: [] },
      nominated: { movie: [201, 202], tv: [] }
    },
    { wonOnly: false, limit: 4, mediaType: "movie" }
  );
  assert.deepEqual(ids, [101, 102, 103, 201]);
});
