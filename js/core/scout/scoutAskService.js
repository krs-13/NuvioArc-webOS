import { TMDB_API_KEY } from "../../config.js";
import { TmdbSettingsStore } from "../../data/local/tmdbSettingsStore.js";
import { SCOUT_AI_DEFAULT_MODELS } from "../../data/local/scoutTasteStore.js";
import { fetchTmdbJson } from "../tmdb/tmdbService.js";

const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_POSTER_BASE = "https://image.tmdb.org/t/p/w342";
const TMDB_BACKDROP_BASE = "https://image.tmdb.org/t/p/w780";

function resolveTmdbApiKey() {
  try {
    const settings = TmdbSettingsStore.get?.() || {};
    const custom = String(settings.apiKey || settings.tmdbApiKey || "").trim();
    if (custom) return custom;
  } catch (_) {
    // ignore
  }
  return String(TMDB_API_KEY || "").trim();
}

export function extractJsonArrayFromAiText(text = "") {
  const raw = String(text || "").trim();
  if (!raw) return [];
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  const start = candidate.indexOf("[");
  const end = candidate.lastIndexOf("]");
  if (start < 0 || end <= start) return [];
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function buildSystemPrompt(language = "en-US") {
  const pt = String(language || "").toLowerCase().startsWith("pt");
  return pt
    ? 'Você é o Scout, um curador de cinema e séries. Responda APENAS com um array JSON válido de 8 a 12 títulos reais no formato: [{"title":"Nome","year":2020,"type":"movie"|"tv","reason":"motivo curto em português"}]. Sem texto extra.'
    : 'You are Scout, a film and TV curator. Reply ONLY with a valid JSON array of 8 to 12 real titles in the format: [{"title":"Name","year":2020,"type":"movie"|"tv","reason":"short plain reason"}]. No extra text.';
}

async function callAiProvider({ prompt, aiConfig, tasteSummary, language, signal }) {
  const provider = String(aiConfig?.provider || "gemini").toLowerCase();
  const apiKey = String(aiConfig?.apiKey || "").trim();
  if (!apiKey) {
    throw new Error("Configure an AI API key in Settings → Nuvio Arc → Scout Ask AI.");
  }
  const model =
    String(aiConfig?.model || "").trim() ||
    SCOUT_AI_DEFAULT_MODELS[provider] ||
    SCOUT_AI_DEFAULT_MODELS.gemini;
  const systemPrompt = buildSystemPrompt(language);
  const userContent = tasteSummary
    ? `User taste notes: ${tasteSummary}\nRequest: ${prompt}`
    : String(prompt || "");

  if (provider === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userContent }] }],
        generationConfig: { temperature: 0.5 }
      })
    });
    if (!response.ok) {
      throw new Error(`Gemini error (${response.status})`);
    }
    const data = await response.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  }

  const endpoint =
    provider === "groq"
      ? "https://api.groq.com/openai/v1/chat/completions"
      : provider === "custom" && aiConfig?.endpoint
        ? String(aiConfig.endpoint).trim()
        : "https://api.openai.com/v1/chat/completions";

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    signal,
    body: JSON.stringify({
      model,
      temperature: 0.5,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent }
      ]
    })
  });
  if (!response.ok) {
    throw new Error(`AI provider error (${response.status})`);
  }
  const data = await response.json();
  return data?.choices?.[0]?.message?.content || "";
}

async function resolveSuggestionToTmdb(suggestion, apiKey, language, signal) {
  const title = String(suggestion?.title || "").trim();
  if (!title) return null;
  const url = `${TMDB_BASE_URL}/search/multi?api_key=${encodeURIComponent(apiKey)}&language=${encodeURIComponent(language)}&query=${encodeURIComponent(title)}&include_adult=false`;
  const json = await fetchTmdbJson(url, { signal }).catch(() => null);
  const results = Array.isArray(json?.results) ? json.results : [];
  const wantedType = String(suggestion?.type || "").toLowerCase() === "tv" ? "tv" : "movie";
  const wantedYear = Number(suggestion?.year || 0);
  const match =
    results.find((r) => {
      if (r.media_type !== "movie" && r.media_type !== "tv") return false;
      if (wantedYear) {
        const y = Number(String(r.release_date || r.first_air_date || "").slice(0, 4));
        if (Math.abs(y - wantedYear) <= 1 && r.media_type === wantedType) return true;
      }
      return false;
    }) ||
    results.find((r) => r.media_type === wantedType) ||
    results.find((r) => r.media_type === "movie" || r.media_type === "tv");
  if (!match) return null;
  const isSeries = match.media_type === "tv";
  const rating = Number(match.vote_average);
  return {
    id: `tmdb:${match.id}`,
    tmdbId: String(match.id),
    type: isSeries ? "series" : "movie",
    apiType: isSeries ? "series" : "movie",
    name: String(match.title || match.name || title).trim(),
    overview: String(match.overview || "").trim(),
    description: String(match.overview || "").trim(),
    poster: match.poster_path ? `${TMDB_POSTER_BASE}${match.poster_path}` : "",
    background: match.backdrop_path
      ? `${TMDB_BACKDROP_BASE}${match.backdrop_path}`
      : match.poster_path
        ? `${TMDB_BACKDROP_BASE}${match.poster_path}`
        : "",
    backdrop: match.backdrop_path ? `${TMDB_BACKDROP_BASE}${match.backdrop_path}` : "",
    releaseInfo: String(match.release_date || match.first_air_date || "").slice(0, 4),
    imdbRating: Number.isFinite(rating) && rating > 0 ? rating.toFixed(1) : "",
    scoutReason: String(suggestion?.reason || "").trim()
  };
}

export async function askScoutAi(
  prompt,
  { aiConfig = {}, tasteSummary = "", language = "en-US", signal = null } = {}
) {
  const tmdbKey = resolveTmdbApiKey();
  if (!tmdbKey) {
    throw new Error("TMDB API key is required to verify Scout Ask results.");
  }
  const text = await callAiProvider({ prompt, aiConfig, tasteSummary, language, signal });
  const suggestions = extractJsonArrayFromAiText(text).slice(0, 12);
  if (!suggestions.length) {
    return [];
  }
  const resolved = await Promise.all(
    suggestions.map((s) => resolveSuggestionToTmdb(s, tmdbKey, language, signal))
  );
  const seen = new Set();
  return resolved.filter((item) => {
    if (!item || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}
