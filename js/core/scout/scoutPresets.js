export function isPortugueseLocale(lang = "") {
  const raw = String(lang || globalThis?.navigator?.language || "")
    .trim()
    .toLowerCase();
  return raw.startsWith("pt");
}

export function scoutLabel(preset, pt = false) {
  if (!preset) return "";
  if (pt && preset.labelPt) return preset.labelPt;
  return preset.label || "";
}

export const SCOUT_MEDIA_TYPES = Object.freeze([
  { id: "movie", label: "Movies", labelPt: "Filmes" },
  { id: "series", label: "Series", labelPt: "Séries" },
  { id: "all", label: "All", labelPt: "Todos" }
]);

export const SCOUT_MOODS = Object.freeze([
  {
    id: "any",
    label: "Any mood",
    labelPt: "Qualquer humor",
    movieGenres: [],
    tvGenres: [],
    sortBy: "popularity.desc"
  },
  {
    id: "light",
    label: "Light & Fun",
    labelPt: "Leve e divertido",
    movieGenres: [35],
    tvGenres: [35],
    withoutGenres: [27, 53],
    sortBy: "vote_average.desc",
    minVotes: 200
  },
  {
    id: "thrill",
    label: "Edge of Your Seat",
    labelPt: "Tensão e ação",
    movieGenres: [53, 28],
    tvGenres: [10759, 9648],
    sortBy: "vote_average.desc",
    minVotes: 300
  },
  {
    id: "mind",
    label: "Mind-Bending",
    labelPt: "Ficção / Cabeça",
    movieGenres: [878, 9648],
    tvGenres: [10765, 9648],
    sortBy: "vote_average.desc",
    minVotes: 250
  },
  {
    id: "heart",
    label: "Heartfelt",
    labelPt: "Emocionante",
    movieGenres: [18, 10749],
    tvGenres: [18],
    sortBy: "vote_average.desc",
    minVotes: 250
  },
  {
    id: "cozy",
    label: "Cozy",
    labelPt: "Aconchegante",
    movieGenres: [10751, 16, 35],
    tvGenres: [10751, 16, 35],
    withoutGenres: [27, 80, 10752],
    sortBy: "vote_average.desc",
    minVotes: 150
  },
  {
    id: "dark",
    label: "Dark & Gritty",
    labelPt: "Sombrio",
    movieGenres: [80, 27, 53],
    tvGenres: [80, 9648],
    sortBy: "vote_average.desc",
    minVotes: 250
  },
  {
    id: "epic",
    label: "Epic Adventure",
    labelPt: "Épico e aventura",
    movieGenres: [12, 14, 36],
    tvGenres: [10759, 10765],
    sortBy: "vote_average.desc",
    minVotes: 300
  },
  {
    id: "feelgood",
    label: "Feel-Good",
    labelPt: "Alto astral",
    movieGenres: [35, 10751, 10402],
    tvGenres: [35, 10751],
    withoutGenres: [27, 53, 10752],
    minRating: 7.0,
    minVotes: 200,
    sortBy: "vote_average.desc"
  }
]);

export const SCOUT_RUNTIMES = Object.freeze([
  { id: "any", label: "Any length", labelPt: "Qualquer duração", min: null, max: null },
  { id: "quick", label: "≤ 95 min", labelPt: "≤ 95 min", min: null, max: 95 },
  { id: "standard", label: "95–130 min", labelPt: "95–130 min", min: 95, max: 130 },
  { id: "epic", label: "≥ 130 min", labelPt: "≥ 130 min", min: 130, max: null }
]);

export const SCOUT_COUCH = Object.freeze([
  { id: "any", label: "Anyone", labelPt: "Qualquer um" },
  { id: "solo", label: "Solo", labelPt: "Sozinho" },
  {
    id: "date",
    label: "Date Night",
    labelPt: "Casal",
    movieGenres: [10749, 35, 18],
    tvGenres: [35, 18]
  },
  {
    id: "family",
    label: "Family",
    labelPt: "Família",
    certificationCountry: "US",
    certificationLteMovie: "PG",
    certificationLteTv: "TV-PG",
    withoutGenres: [27, 53, 80, 10752]
  },
  {
    id: "friends",
    label: "Friends",
    labelPt: "Amigos",
    movieGenres: [35, 28, 12],
    tvGenres: [35, 10759]
  }
]);

export const SCOUT_DECADES = Object.freeze([
  { id: "any", label: "Any era", labelPt: "Qualquer época", gte: "", lte: "" },
  { id: "2020s", label: "2020s", labelPt: "Anos 2020", gte: "2020-01-01", lte: "2029-12-31" },
  { id: "2010s", label: "2010s", labelPt: "Anos 2010", gte: "2010-01-01", lte: "2019-12-31" },
  { id: "2000s", label: "2000s", labelPt: "Anos 2000", gte: "2000-01-01", lte: "2009-12-31" },
  { id: "1990s", label: "1990s", labelPt: "Anos 90", gte: "1990-01-01", lte: "1999-12-31" },
  { id: "1980s", label: "1980s", labelPt: "Anos 80", gte: "1980-01-01", lte: "1989-12-31" },
  { id: "classics", label: "Classics", labelPt: "Clássicos", gte: "", lte: "1979-12-31" }
]);

export const SCOUT_COUNTRIES = Object.freeze([
  { id: "any", label: "Any country", labelPt: "Qualquer país", country: "", language: "" },
  { id: "BR", label: "Brazil", labelPt: "Brasil", country: "BR", language: "pt" },
  { id: "US", label: "USA", labelPt: "EUA", country: "US", language: "en" },
  { id: "GB", label: "UK", labelPt: "Reino Unido", country: "GB", language: "en" },
  { id: "JP", label: "Japan", labelPt: "Japão", country: "JP", language: "ja" },
  { id: "KR", label: "South Korea", labelPt: "Coreia do Sul", country: "KR", language: "ko" },
  { id: "FR", label: "France", labelPt: "França", country: "FR", language: "fr" },
  { id: "ES", label: "Spain", labelPt: "Espanha", country: "ES", language: "es" },
  { id: "IT", label: "Italy", labelPt: "Itália", country: "IT", language: "it" },
  { id: "DE", label: "Germany", labelPt: "Alemanha", country: "DE", language: "de" },
  { id: "IN", label: "India", labelPt: "Índia", country: "IN", language: "hi" }
]);

export const SCOUT_AWARDS = Object.freeze([
  { id: "none", label: "All titles", labelPt: "Todos os prêmios" },
  { id: "oscar_best_picture", label: "Oscar Best Picture", labelPt: "Oscar Melhor Filme" },
  { id: "palme_dor", label: "Palme d'Or", labelPt: "Palma de Ouro" },
  { id: "golden_lion", label: "Golden Lion", labelPt: "Leão de Ouro" },
  { id: "bafta_best_film", label: "BAFTA Best Film", labelPt: "BAFTA Melhor Filme" },
  { id: "golden_globe_drama", label: "Golden Globe Drama", labelPt: "Globo de Ouro Drama" },
  { id: "golden_globe_comedy", label: "Golden Globe Comedy", labelPt: "Globo de Ouro Comédia" },
  { id: "emmy_drama", label: "Emmy Drama", labelPt: "Emmy Drama" },
  { id: "emmy_comedy", label: "Emmy Comedy", labelPt: "Emmy Comédia" },
  { id: "criterion_collection", label: "Criterion Collection", labelPt: "Coleção Criterion" }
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
