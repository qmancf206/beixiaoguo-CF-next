export const MAX_EDGE_PREFETCH_COUNT = 6;
export const MAX_EDGE_MEDIA_WARM_COUNT = 3;

function boundedInteger(value, fallback, maximum) {
  const number = Number(value);
  return Number.isFinite(number)
    ? Math.min(maximum, Math.max(0, Math.trunc(number)))
    : fallback;
}

export function normalizePlaybackPrefetchOptions(payload) {
  const rawIds = Array.isArray(payload?.episodeIds) ? payload.episodeIds : [];
  const uniqueIds = [...new Set(rawIds.map((value) => String(value || "").trim())
    .filter((value) => value && value.length <= 128))];
  const edgePrefetchCount = boundedInteger(payload?.edgePrefetchCount, uniqueIds.length, MAX_EDGE_PREFETCH_COUNT);
  const episodeIds = uniqueIds.slice(0, edgePrefetchCount);
  const mediaWarmCount = Math.min(
    episodeIds.length,
    boundedInteger(payload?.mediaWarmCount, 0, MAX_EDGE_MEDIA_WARM_COUNT)
  );
  return { episodeIds, edgePrefetchCount, mediaWarmCount };
}
