import { LocalStore } from "../../core/storage/localStore.js";

const STORAGE_KEY = "arcAddonHealth_v1";
const SLOW_THRESHOLD_MS = 6000;
const MAX_ENTRIES = 60;

function normalizeKey(name) {
  return String(name || "")
    .trim()
    .toLowerCase();
}

function loadMap() {
  try {
    const raw = LocalStore.get(STORAGE_KEY, null);
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      return raw;
    }
  } catch (_) {
    // ignore storage errors
  }
  return {};
}

function saveMap(map) {
  try {
    const entries = Object.entries(map || {});
    if (entries.length > MAX_ENTRIES) {
      entries.sort((a, b) => Number(b[1]?.updatedAt || 0) - Number(a[1]?.updatedAt || 0));
      const trimmed = {};
      entries.slice(0, MAX_ENTRIES).forEach(([k, v]) => {
        trimmed[k] = v;
      });
      LocalStore.set(STORAGE_KEY, trimmed);
      return;
    }
    LocalStore.set(STORAGE_KEY, map);
  } catch (_) {
    // ignore storage errors
  }
}

export function computeAddonHealthStatus({ ok, latencyMs = 0, consecutiveFailures = 0 } = {}) {
  if (!ok) {
    return consecutiveFailures >= 1 ? "down" : "slow";
  }
  if (Number(latencyMs) >= SLOW_THRESHOLD_MS) {
    return "slow";
  }
  return "ok";
}

export const AddonHealthStore = {
  SLOW_THRESHOLD_MS,

  record(name, { ok = true, latencyMs = 0, error = "" } = {}) {
    const key = normalizeKey(name);
    if (!key) return null;
    const map = loadMap();
    const prev = map[key] || { consecutiveFailures: 0 };
    const nextFailures = ok ? 0 : Number(prev.consecutiveFailures || 0) + 1;
    const safeLatency = Math.max(0, Math.round(Number(latencyMs) || 0));
    const entry = {
      name: String(name || "").trim(),
      status: computeAddonHealthStatus({ ok, latencyMs: safeLatency, consecutiveFailures: nextFailures }),
      lastLatencyMs: safeLatency,
      consecutiveFailures: nextFailures,
      lastError: ok ? "" : String(error || "").slice(0, 120),
      updatedAt: Date.now()
    };
    map[key] = entry;
    saveMap(map);
    return entry;
  },

  get(name) {
    const key = normalizeKey(name);
    if (!key) return null;
    const map = loadMap();
    return map[key] || null;
  },

  getAll() {
    return loadMap();
  },

  clear() {
    try {
      LocalStore.remove(STORAGE_KEY);
    } catch (_) {
      // ignore
    }
  }
};
