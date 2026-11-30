import { createOpenHongguoClient } from "./openhongguo-runtime.js";
import { listFavorites, isFavorite, toggleFavorite, listHistory, recordHistory, clearHistory } from "./local-data.js";
import { startClearKeyPlayback, startDirectPlayback } from "./clear-key.js";

const $ = (selector) => document.querySelector(selector);
const statusNode = $("#app-status");
const cardHost = $("#catalog-results");
const detailHost = $("#detail-view");
const shelfHost = $("#shelf-view");
const videoHost = $("#player-panel");
let apiPromise;
let activeSeries = null;
let activeStreamCleanup = null;
let currentView = "discover";

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[ch]);
}

function safeURL(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function showStatus(message, type = "info") {
  statusNode.textContent = message;
  statusNode.dataset.kind = type;
}

async function getSDK() {
  if (!apiPromise) {
    showStatus("正在初始化浏览器本地 SDK…");
    apiPromise = createOpenHongguoClient();
  }
  try {
    const api = await apiPromise;
    showStatus("客户端已就绪；读取内容时才会访问匿名上游。", "success");
    return api;
  } catch (error) {
    apiPromise = null;
    showStatus(error.message || "SDK 初始化失败。", "error");
    throw error;
  }
}

async function callSDK(method, args) {
  const api = await getSDK();
  showStatus("正在读取内容…");
  try {
    return await api.call(method, args || []);
  } catch (error) {
    showStatus(error.message || "读取失败。", "error");
    throw error;
  }
}

function seriesCard(item) {
  const cover = safeURL(item.cover_url);
  const favorite = isFavorite(item.id);
  return '<article class="series-card" data-series-card="' + escapeHtml(item.id) + '">' +
    '<button class="cover-button" type="button" data-open-series="' + escapeHtml(item.id) + '" aria-label="打开 ' + escapeHtml(item.title) + '">' +
    (cover ? '<img loading="lazy" src="' + escapeHtml(cover) + '" alt="">' : '<span class="cover-placeholder">果</span>') +
    '</button><div class="series-copy"><button class="series-title" type="button" data-open-series="' + escapeHtml(item.id) + '">' + escapeHtml(item.title) + '</button>' +
    '<p>' + escapeHtml(item.description || "短剧") + '</p><div class="card-bottom"><span class="muted">' +
    escapeHtml(item.episode_count ? item.episode_count + " 集" : "短剧") + '</span>' +
    '<button class="icon-action" type="button" data-favorite="' + escapeHtml(item.id) + '">' + (favorite ? "♥ 已收藏" : "＋ 收藏") + '</button></div></div></article>';
}

function renderSeries(items, host = cardHost) {
  if (!Array.isArray(items) || items.length === 0) {
    host.innerHTML = '<div class="empty-state">暂时没有可显示的内容。</div>';
    return;
  }
  host.innerHTML = '<div class="series-grid">' + items.map(seriesCard).join("") + '</div>';
}

function itemFromSeries(series) {
  return {
    id: String(series.id || ""),
    title: String(series.title || ""),
    description: String(series.description || ""),
    cover_url: String(series.cover_url || ""),
    episode_count: Number(series.episode_count || 0),
  };
}

function showView(name) {
  currentView = name;
  document.querySelectorAll("[data-view]").forEach((node) => {
    node.classList.toggle("active", node.dataset.view === name);
    node.setAttribute("aria-current", node.dataset.view === name ? "page" : "false");
  });
  $("#discover-view").hidden = name !== "discover";
  $("#search-view").hidden = name !== "search";
  $("#library-view").hidden = name !== "library";
  detailHost.hidden = true;
  videoHost.hidden = true;
  if (name === "library") renderShelf();
}

function refreshCount() {
  $("#favorite-count").textContent = String(listFavorites().length);
}

async function loadDiscover() {
  showView("discover");
  cardHost.innerHTML = '<div class="loading">正在加载推荐…</div>';
  try {
    const page = await callSDK("discover", [{}]);
    renderSeries(page.items || []);
    showStatus("推荐已加载。收藏与播放记录只保存在本机浏览器。", "success");
  } catch {
    cardHost.innerHTML = '<div class="empty-state">推荐暂时无法加载。请检查网络后重试。</div>';
  }
}

async function searchSeries(query) {
  const q = String(query || "").trim();
  if (!q) {
    showStatus("先输入短剧名称或关键词。", "error");
    return;
  }
  showView("search");
  $("#search-results").innerHTML = '<div class="loading">正在搜索「' + escapeHtml(q) + '」…</div>';
  try {
    const page = await callSDK("search", [q, { pageSize: 20 }]);
    renderSeries(page.items || [], $("#search-results"));
    showStatus("搜索完成。", "success");
  } catch {
    $("#search-results").innerHTML = '<div class="empty-state">搜索未完成。可能是上游接口暂不可读、网络失败或匿名请求被限制。</div>';
  }
}

async function openSeries(id) {
  if (!id) return;
  detailHost.hidden = false;
  videoHost.hidden = true;
  detailHost.innerHTML = '<div class="loading">正在加载短剧详情和分集…</div>';
  try {
    const detail = await callSDK("getSeries", [String(id)]);
    const page = await callSDK("listEpisodes", [String(id), {}]);
    activeSeries = itemFromSeries(detail);
    const cover = safeURL(detail.cover_url);
    const episodes = Array.isArray(page.items) ? page.items : [];
    detailHost.innerHTML =
      '<div class="detail-heading">' +
      (cover ? '<img src="' + escapeHtml(cover) + '" alt="" class="detail-cover">' : '<div class="detail-cover cover-placeholder">果</div>') +
      '<div class="detail-copy"><p class="eyebrow">短剧详情</p><h2>' + escapeHtml(detail.title) + '</h2>' +
      '<p>' + escapeHtml(detail.description || "") + '</p><p class="muted">' + escapeHtml(detail.episode_count || episodes.length) + ' 集</p>' +
      '<button class="primary-button" type="button" data-favorite="' + escapeHtml(detail.id) + '">' +
      (isFavorite(detail.id) ? "♥ 已收藏" : "＋ 加入收藏") + '</button></div></div>' +
      '<div class="episode-heading"><h3>分集</h3><span class="muted">' + episodes.length + ' 集</span></div>' +
      '<div class="episode-list">' + episodes.map((episode) =>
        '<button type="button" class="episode-row" data-play-episode="' + escapeHtml(episode.id) + '" ' +
        (!episode.playable ? 'data-unplayable="true" ' : '') + '><span class="episode-number">' +
        escapeHtml(episode.number || "·") + '</span><span class="episode-name">' +
        escapeHtml(episode.title || ("第 " + (episode.number || "") + " 集")) +
        '</span><span class="episode-arrow">' + (episode.playable ? "播放 ›" : "暂不可播") + '</span></button>'
      ).join("") + '</div>';
    detailHost.hidden = false;
    detailHost.scrollIntoView({ behavior: "smooth", block: "start" });
    showStatus("详情已加载。选择一集后才会请求播放模型。", "success");
  } catch {
    detailHost.innerHTML = '<div class="empty-state">详情或分集读取失败，暂时无法继续。</div>';
  }
}

function chooseStream(streams) {
  const candidates = (Array.isArray(streams) ? streams : []).filter((stream) => safeURL(stream.url));
  const height = (stream) => Number(stream.height || String(stream.definition || "").match(/^\d+/)?.[0] || 0);
  candidates.sort((a, b) => height(b) - height(a));
  return candidates[0] || null;
}

async function stopCurrentPlayback() {
  if (activeStreamCleanup) {
    try { await activeStreamCleanup(); } catch {}
  }
  activeStreamCleanup = null;
  const video = $("#video-element");
  if (video) {
    video.removeAttribute("src");
    video.load();
  }
}

async function playEpisode(episodeId) {
  if (!activeSeries) {
    showStatus("请先打开一部短剧。", "error");
    return;
  }
  const selectedButton = document.querySelector('[data-play-episode="' + CSS.escape(String(episodeId)) + '"]');
  const episode = selectedButton ? {
    id: String(episodeId),
    number: Number(selectedButton.querySelector(".episode-number")?.textContent || 0),
    title: selectedButton.querySelector(".episode-name")?.textContent || "",
  } : { id: String(episodeId), number: 0, title: "" };
  videoHost.hidden = false;
  videoHost.innerHTML = '<div class="loading">正在解析播放模型…</div>';
  try {
    const result = await callSDK("resolvePlayback", [String(episodeId)]);
    const playback = result && result.playback;
    const stream = chooseStream(playback && playback.streams);
    if (!playback || !stream) throw new Error("播放模型没有可用媒体地址。");
    await stopCurrentPlayback();
    videoHost.innerHTML = '<div class="player-title"><div><p class="eyebrow">正在播放</p><h2>' +
      escapeHtml(activeSeries.title) + '</h2><p>' + escapeHtml(episode.title || ("第 " + episode.number + " 集")) +
      '</p></div><button type="button" class="icon-action" id="close-player">关闭</button></div>' +
      '<video id="video-element" controls playsinline preload="metadata"></video>' +
      '<div id="player-message" class="player-message">正在连接媒体源…</div>' +
      '<div class="stream-meta">' + escapeHtml(stream.definition || stream.quality || "默认画质") + ' · ' +
      escapeHtml(stream.codec || "视频") + (playback.protected ? " · CENC 加密" : "") + '</div>';
    const video = $("#video-element");
    video.addEventListener("bxg-playback-error", (event) => {
      const message = $("#player-message");
      if (message) message.textContent = "受保护视频初始化失败：" + String(event.detail || "未知错误");
    });
    if (playback.protected) {
      if (!result.contentKey || !result.contentKey.key) throw new Error("这集受保护，但 SDK 未能取得可用内容密钥。");
      activeStreamCleanup = await startClearKeyPlayback(video, { stream, keyHex: result.contentKey.key });
      $("#player-message").textContent = "已向浏览器交付媒体；正在尝试本地 ClearKey 解密与播放。";
    } else {
      activeStreamCleanup = await startDirectPlayback(video, stream);
      $("#player-message").textContent = "媒体直连已开始；播放进度取决于当前浏览器与编码支持。";
    }
    recordHistory(activeSeries, episode);
    refreshCount();
    showStatus("播放流程已启动。实际解码结果以视频画面和播放状态为准。", "success");
  } catch (error) {
    videoHost.innerHTML = '<div class="empty-state"><strong>暂时无法播放</strong><p>' +
      escapeHtml(error.message || "播放流程失败。") + '</p><p class="muted">浏览器跨域、媒体编码、匿名接口限制和 CENC 支持需要分别判断。</p></div>';
    showStatus(error.message || "播放失败。", "error");
  }
}

function renderShelf() {
  const favorites = listFavorites();
  const history = listHistory();
  shelfHost.innerHTML =
    '<div class="shelf-section"><div class="shelf-section-head"><h2>我的收藏</h2><span>' + favorites.length + ' 部</span></div>' +
    (favorites.length ? '<div class="series-grid">' + favorites.map(seriesCard).join("") + '</div>' : '<p class="muted">收藏会保存在当前浏览器。</p>') +
    '</div><div class="shelf-section"><div class="shelf-section-head"><h2>最近播放</h2><button type="button" class="text-button" id="clear-history">清空记录</button></div>' +
    (history.length ? '<div class="history-list">' + history.map((item) =>
      '<button type="button" class="history-row" data-open-series="' + escapeHtml(item.series_id) + '">' +
      (safeURL(item.cover_url) ? '<img src="' + escapeHtml(safeURL(item.cover_url)) + '" alt="">' : '<span class="history-placeholder">果</span>') +
      '<span><strong>' + escapeHtml(item.title) + '</strong><small>' +
      escapeHtml(item.episode_title || ("第 " + item.episode_number + " 集")) +
      '</small></span><span class="episode-arrow">继续 ›</span></button>'
    ).join("") + '</div>' : '<p class="muted">开始播放后，这里会记录最近观看的分集。</p>') +
    '</div><p class="local-note">收藏、历史与匿名设备状态均保存在本机浏览器；本站没有账户登录或自建用户数据库。清除浏览器网站数据会删除这些本地内容。</p>';
  const clear = $("#clear-history");
  if (clear) clear.addEventListener("click", () => { clearHistory(); renderShelf(); });
}

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.view));
});
$("#load-discover").addEventListener("click", () => { void loadDiscover(); });
$("#search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  void searchSeries($("#search-input").value);
});

document.addEventListener("click", (event) => {
  const favoriteButton = event.target.closest("[data-favorite]");
  if (favoriteButton) {
    const id = favoriteButton.dataset.favorite;
    const card = favoriteButton.closest("[data-series-card]");
    let item = activeSeries && String(activeSeries.id) === String(id) ? activeSeries : null;
    if (!item && card) {
      const title = card.querySelector(".series-title")?.textContent || "";
      const image = card.querySelector("img");
      const subtitle = card.querySelector(".series-copy p")?.textContent || "";
      const countText = card.querySelector(".card-bottom .muted")?.textContent || "";
      item = { id, title, cover_url: image ? image.src : "", description: subtitle, episode_count: Number(countText.match(/\d+/)?.[0] || 0) };
    }
    if (item) {
      toggleFavorite(item);
      refreshCount();
      favoriteButton.textContent = isFavorite(id) ? "♥ 已收藏" : "＋ 收藏";
      if (currentView === "library") renderShelf();
    }
    return;
  }
  const opener = event.target.closest("[data-open-series]");
  if (opener) { void openSeries(opener.dataset.openSeries); return; }
  const play = event.target.closest("[data-play-episode]");
  if (play) {
    if (play.dataset.unplayable) { showStatus("该分集被上游标记为暂不可播。", "error"); return; }
    void playEpisode(play.dataset.playEpisode);
    return;
  }
  if (event.target.closest("#close-player")) {
    void stopCurrentPlayback();
    videoHost.hidden = true;
  }
});

refreshCount();
showView("discover");
renderSeries([]);
