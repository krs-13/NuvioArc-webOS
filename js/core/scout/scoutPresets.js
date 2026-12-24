export const SCOUT_MEDIA_TYPES = Object.freeze([
  { id: "movie", label: "Movies" },
  { id: "series", label: "Series" },
  { id: "all", label: "All" }
]);

export const SCOUT_MOODS = Object.freeze([
  { id: "any", label: "Any mood", movieGenres: [], tvGenres: [], sortBy: "popularity.desc" },
  {
    id: "light",
    label: "Light & Fun",
    movieGenres: [35],
    tvGenres: [35],
    withoutGenres: [27, 53],
    sortBy: "vote_average.desc",
    minVotes: 200
  },
  {
    id: "thrill",
    label: "Edge of Your Seat",
    movieGenres: [53, 28],
    tvGenres: [10759, 9648],
    sortBy: "vote_average.desc",
    minVotes: 300
  },
  {
    id: "mind",
    label: "Mind-Bending",
    movieGenres: [878, 9648],
    tvGenres: [10765, 9648],
    sortBy: "vote_average.desc",
    minVotes: 250
  },
  {
    id: "heart",
    label: "Heartfelt",
    movieGenres: [18, 10749],
    tvGenres: [18],
    sortBy: "vote_average.desc",
    minVotes: 250
  },
  {
    id: "cozy",
    label: "Cozy",
    movieGenres: [10751, 16, 35],
    tvGenres: [10751, 16, 35],
    withoutGenres: [27, 80, 10752],
    sortBy: "vote_average.desc",
    minVotes: 150
  },
  {
    id: "dark",
    label: "Dark & Gritty",
    movieGenres: [80, 27, 53],
    tvGenres: [80, 9648],
    sortBy: "vote_average.desc",
    minVotes: 250
  },
  {
    id: "epic",
    label: "Epic Adventure",
    movieGenres: [12, 14, 36],
    tvGenres: [10759, 10765],
    sortBy: "vote_average.desc",
    minVotes: 300
  },
  {
    id: "feelgood",
    label: "Feel-Good",
    movieGenres: [35, 10751, 10402],
    tvGenres: [35, 10751],
    withoutGenres: [27, 53, 10752],
    minRating: 7.0,
    minVotes: 200,
    sortBy: "vote_average.desc"
  }
]);

export const SCOUT_RUNTIMES = Object.freeze([
  { id: "any", label: "Any length", min: null, max: null },
  { id: "quick", label: "≤ 95 min", min: null, max: 95 },
  { id: "standard", label: "95–130 min", min: 95, max: 130 },
  { id: "epic", label: "≥ 130 min", min: 130, max: null }
]);

export const SCOUT_COUCH = Object.freeze([
  { id: "any", label: "Anyone" },
  { id: "solo", label: "Solo" },
  { id: "date", label: "Date Night", movieGenres: [10749, 35, 18], tvGenres: [35, 18] },
  {
    id: "family",
    label: "Family",
    certificationCountry: "US",
    certificationLteMovie: "PG",
    certificationLteTv: "TV-PG",
    withoutGenres: [27, 53, 80, 10752]
  },
  { id: "friends", label: "Friends", movieGenres: [35, 28, 12], tvGenres: [35, 10759] }
]);

export const SCOUT_DECADES = Object.freeze([
  { id: "any", label: "Any era", gte: "", lte: "" },
  { id: "2020s", label: "2020s", gte: "2020-01-01", lte: "2029-12-31" },
  { id: "2010s", label: "2010s", gte: "2010-01-01", lte: "2019-12-31" },
  { id: "2000s", label: "2000s", gte: "2000-01-01", lte: "2009-12-31" },
  { id: "1990s", label: "1990s", gte: "1990-01-01", lte: "1999-12-31" },
  { id: "1980s", label: "1980s", gte: "1980-01-01", lte: "1989-12-31" },
  { id: "classics", label: "Classics", gte: "", lte: "1979-12-31" }
]);

export const SCOUT_COUNTRIES = Object.freeze([
  { id: "any", label: "Any country", country: "", language: "" },
  { id: "BR", label: "Brazil", country: "BR", language: "pt" },
  { id: "US", label: "USA", country: "US", language: "en" },
  { id: "GB", label: "UK", country: "GB", language: "en" },
  { id: "JP", label: "Japan", country: "JP", language: "ja" },
  { id: "KR", label: "South Korea", country: "KR", language: "ko" },
  { id: "FR", label: "France", country: "FR", language: "fr" },
  { id: "ES", label: "Spain", country: "ES", language: "es" },
  { id: "IT", label: "Italy", country: "IT", language: "it" },
  { id: "DE", label: "Germany", country: "DE", language: "de" },
  { id: "IN", label: "India", country: "IN", language: "hi" }
]);

export const SCOUT_AWARDS = Object.freeze([
  { id: "none", label: "All titles" },
  { id: "oscar_best_picture", label: "Oscar Best Picture" },
  { id: "palme_dor", label: "Palme d'Or" },
  { id: "golden_lion", label: "Golden Lion" },
  { id: "bafta_best_film", label: "BAFTA Best Film" },
  { id: "golden_globe_drama", label: "Golden Globe Drama" },
  { id: "golden_globe_comedy", label: "Golden Globe Comedy" },
  { id: "emmy_drama", label: "Emmy Drama" },
  { id: "emmy_comedy", label: "Emmy Comedy" },
  { id: "criterion_collection", label: "Criterion Collection" }
]);

export const DEFAULT_SCOUT_FILTERS = Object.freeze({
  mediaType: "movie",
  mood: "any",
  runtime: "any",
  couch: "any",
  decade: "any",
  country: "any",
  award: "none"
});

export function findPreset(list, id) {
  return list.find((entry) => entry.id === id) || list[0];
}
