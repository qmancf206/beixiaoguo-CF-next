const FAVORITES_KEY = "bxg-next-favorites-v1";
const HISTORY_KEY = "bxg-next-history-v1";
const MAX_FAVORITES = 300;
const MAX_HISTORY = 100;

function storageOrDefault(storage) {
  if (storage) return storage;
  if (!globalThis.localStorage) throw new Error("此浏览器不支持本地存储。");
  return globalThis.localStorage;
}

function readList(storage, key) {
  try {
    const value = JSON.parse(storageOrDefault(storage).getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeList(storage, key, value, limit) {
  storageOrDefault(storage).setItem(key, JSON.stringify(value.slice(0, limit)));
}

function seriesRecord(series) {
  if (!series || !series.id || !series.title) throw new TypeError("短剧资料缺少 ID 或标题。");
  return {
    id: String(series.id),
    title: String(series.title),
    cover_url: String(series.cover_url || ""),
    description: String(series.description || ""),
    episode_count: Number(series.episode_count || 0),
  };
}

export function listFavorites(storage) { return readList(storage, FAVORITES_KEY); }

export function isFavorite(seriesId, storage) {
  return listFavorites(storage).some((item) => item.id === String(seriesId));
}

export function toggleFavorite(series, storage) {
  const item = seriesRecord(series);
  const current = listFavorites(storage);
  const index = current.findIndex((entry) => entry.id === item.id);
  if (index >= 0) current.splice(index, 1);
  else current.unshift(item);
  writeList(storage, FAVORITES_KEY, current, MAX_FAVORITES);
  return { favorite: index < 0, items: current };
}

export function listHistory(storage) { return readList(storage, HISTORY_KEY); }

export function recordHistory(series, episode, storage, now = Date.now()) {
  const item = seriesRecord(series);
  const entry = {
    ...item,
    series_id: item.id,
    episode_id: String(episode && episode.id || ""),
    episode_number: Number(episode && episode.number || 0),
    episode_title: String(episode && episode.title || ""),
    watched_at: Number(now),
  };
  const history = readList(storage, HISTORY_KEY).filter((old) => old.episode_id !== entry.episode_id || !entry.episode_id);
  history.unshift(entry);
  writeList(storage, HISTORY_KEY, history, MAX_HISTORY);
  return history;
}

export function clearHistory(storage) { storageOrDefault(storage).removeItem(HISTORY_KEY); }
export function clearFavorites(storage) { storageOrDefault(storage).removeItem(FAVORITES_KEY); }
