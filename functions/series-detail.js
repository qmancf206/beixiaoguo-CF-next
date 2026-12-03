// Mirrors the native Android/iOS series-detail flow: one series lookup followed by episodes.
export async function loadSeriesDetail(callClient, session, trace, seriesId, onAnonymousEpisodesLimited) {
  const series = await callClient(session, "getSeries", trace, seriesId);
  if (!series) return { series: null, episodes: [] };

  let episodes = [];
  try {
    const page = await callClient(session, "listEpisodes", trace, seriesId, { cursor: "", pageSize: 100 });
    episodes = Array.isArray(page?.items) ? page.items : [];
  } catch (error) {
    if (String(error?.code || "").toUpperCase() !== "ANONYMOUS_LIMITED") throw error;
    if (typeof onAnonymousEpisodesLimited === "function") onAnonymousEpisodesLimited(error);
  }

  return { series, episodes };
}
