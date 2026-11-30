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
const DIRECT_DEBUG_KEY = "bxg-next-direct-debug-v1";
const DIRECT_DEBUG_LIMIT = 300;
let directDebugEvents = [];
try {
  const saved = JSON.parse(sessionStorage.getItem(DIRECT_DEBUG_KEY) || "[]");
  if (Array.isArray(saved)) directDebugEvents = saved.slice(-DIRECT_DEBUG_LIMIT);
} catch {}

function debugWrite(level, event, detail = {}) {
  const entry = { time: new Date().toISOString(), level, event, detail };
  directDebugEvents.push(entry);
  if (directDebugEvents.length > DIRECT_DEBUG_LIMIT) directDebugEvents.splice(0, directDebugEvents.length - DIRECT_DEBUG_LIMIT);
  try { sessionStorage.setItem(DIRECT_DEBUG_KEY, JSON.stringify(directDebugEvents)); } catch {}
  const count = $("#direct-debug-count");
  if (count) count.textContent = String(directDebugEvents.length);
  const dialog = $("#direct-debug-dialog");
  if (dialog && dialog.open) renderDirectDebug();
}

function mediaDiagnostics(video) {
  let mediaTarget = "";
  try {
    const url = new URL(video.currentSrc || video.src || "", location.href);
    mediaTarget = url.origin + url.pathname;
  } catch {}
  return {
    mediaTarget, networkState: video.networkState, readyState: video.readyState,
    paused: video.paused, ended: video.ended, currentTime: Number.isFinite(video.currentTime) ? Math.round(video.currentTime * 100) / 100 : null,
    duration: Number.isFinite(video.duration) ? Math.round(video.duration * 100) / 100 : null,
    videoWidth: video.videoWidth, videoHeight: video.videoHeight,
    errorCode: video.error ? video.error.code : 0,
    errorMessage: video.error ? String(video.error.message || "") : ""
  };
}

function directCapabilities() {
  const video = document.createElement("video");
  return {
    secureContext: !!globalThis.isSecureContext,
    online: navigator.onLine,
    wasm: typeof WebAssembly === "object",
    indexedDB: typeof indexedDB !== "undefined",
    fetch: typeof fetch === "function",
    mediaSource: typeof MediaSource !== "undefined",
    eme: typeof navigator.requestMediaKeySystemAccess === "function",
    h264: video.canPlayType('video/mp4; codecs="avc1.42E01E"'),
    hevc: video.canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"'),
    userAgent: navigator.userAgent,
    language: navigator.language,
    platform: navigator.platform || "",
    viewport: window.innerWidth + "x" + window.innerHeight
  };
}

function renderDirectDebug() {
  const output = $("#direct-debug-output");
  const count = $("#direct-debug-count");
  if (count) count.textContent = String(directDebugEvents.length);
  const summary = $("#direct-debug-summary");
  if (summary) summary.textContent =
    "全直连试验 · " + directDebugEvents.length + " 条事件 · " +
    (navigator.onLine ? "网络在线" : "浏览器离线") + " · " +
    (globalThis.isSecureContext ? "安全上下文" : "非安全上下文") +
    " · IndexedDB " + (typeof indexedDB !== "undefined" ? "可用" : "不可用") +
    " · EME " + (typeof navigator.requestMediaKeySystemAccess === "function" ? "可用" : "不可用");
  if (output) {
    output.textContent = directDebugEvents.map((item) =>
      item.time + " [" + String(item.level || "debug").toUpperCase() + "] " +
      item.event + " " + JSON.stringify(item.detail || {})
    ).join("\n") || "还没有事件。打开推荐、搜索或选择分集后，真实浏览器传输事件会显示在这里。";
    output.scrollTop = output.scrollHeight;
  }
}

function directDebugBundle() {
  return {
    app: "贝小果 Next",
    version: "0.1.26",
    connectionMode: "full-direct",
    capturedAt: new Date().toISOString(),
    page: { origin: location.origin, path: location.pathname },
    capabilities: directCapabilities(),
    eventCount: directDebugEvents.length,
    events: directDebugEvents
  };
}

async function copyDirectDebugBundle() {
  const text = JSON.stringify(directDebugBundle(), null, 2);
  try {
    await navigator.clipboard.writeText(text);
    showStatus("全直连 DEBUG 诊断包已复制到剪贴板。", "success");
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    try {
      if (document.execCommand("copy")) showStatus("全直连 DEBUG 诊断包已复制到剪贴板。", "success");
      else showStatus("复制失败；请打开 DEBUG 并手动复制日志。", "error");
    } catch { showStatus("复制失败；请打开 DEBUG 并手动复制日志。", "error"); }
    field.remove();
  }
}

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
    debugWrite("info", "sdk.runtime.initialize", { version: "0.1.26", connectionMode: "full-direct" });
    apiPromise = createOpenHongguoClient({
      onEvent: (event) => debugWrite(event.level || "debug", event.event || "transport.event", event.detail || {})
    });
  }
  try {
    const api = await apiPromise;
    debugWrite("info", "sdk.runtime.ready", { capabilities: directCapabilities() });
    showStatus("全直连 SDK 已就绪；下方内容请求会由当前浏览器直接访问上游。", "success");
    return api;
  } catch (error) {
    apiPromise = null;
    debugWrite("error", "sdk.runtime.failed", { message: error.message || String(error), stack: String(error.stack || "").split("\n").slice(0, 6).join(" | ") });
    showStatus(error.message || "SDK 初始化失败。", "error");
    throw error;
  }
}

async function callSDK(method, args) {
  const api = await getSDK();
  showStatus("正在读取内容…");
  const startedAt = Date.now();
  debugWrite("info", "sdk.call.start", { method, argumentCount: (args || []).length });
  try {
    const result = await api.call(method, args || []);
    debugWrite("info", "sdk.call.success", {
      method, durationMs: Date.now() - startedAt,
      resultType: Array.isArray(result) ? "array" : typeof result,
      itemCount: result && Array.isArray(result.items) ? result.items.length : undefined
    });
    return result;
  } catch (error) {
    debugWrite("error", "sdk.call.failed", {
      method, durationMs: Date.now() - startedAt,
      message: error.message || String(error),
      stack: String(error.stack || "").split("\n").slice(0, 6).join(" | ")
    });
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
    for (const eventName of ["loadstart", "loadedmetadata", "loadeddata", "canplay", "playing", "waiting", "stalled", "suspend", "emptied", "ended", "error"]) {
      video.addEventListener(eventName, () => {
        const level = ["waiting", "stalled", "error"].includes(eventName) ? "warn" : "info";
        debugWrite(level, "player.media." + eventName, mediaDiagnostics(video));
      });
    }
    video.addEventListener("encrypted", (event) => {
      debugWrite("info", "player.media.encrypted", {
        initDataType: event.initDataType || "", initDataBytes: event.initData ? event.initData.byteLength : 0,
        ...mediaDiagnostics(video)
      });
    });
    video.addEventListener("bxg-playback-error", (event) => {
      debugWrite("error", "player.media.protected-error", { message: String(event.detail || "unknown"), ...mediaDiagnostics(video) });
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

$("#direct-debug-button").addEventListener("click", () => {
  const dialog = $("#direct-debug-dialog");
  renderDirectDebug();
  if (!dialog.open) dialog.showModal();
});
$("#direct-debug-close").addEventListener("click", () => $("#direct-debug-dialog").close());
$("#direct-debug-refresh").addEventListener("click", renderDirectDebug);
$("#direct-debug-copy").addEventListener("click", () => { void copyDirectDebugBundle(); });
$("#direct-debug-clear").addEventListener("click", () => {
  directDebugEvents = [];
  try { sessionStorage.removeItem(DIRECT_DEBUG_KEY); } catch {}
  debugWrite("info", "debug.cleared", { note: "已清空当前标签页的浏览器直连事件。" });
});
$("#direct-mode-select").value = "full-direct";
$("#direct-mode-apply").addEventListener("click", () => {
  if ($("#direct-mode-select").value === "edge-hybrid") {
    debugWrite("info", "connection.mode.switch", { from: "full-direct", to: "edge-hybrid" });
    location.href = "/";
  } else {
    debugWrite("info", "connection.mode.refresh", { mode: "full-direct" });
    location.reload();
  }
});
window.addEventListener("error", (event) => {
  debugWrite("error", "window.error", {
    message: event.message || "Unknown script error",
    source: event.filename ? new URL(event.filename, location.href).pathname : "",
    line: event.lineno || 0,
    column: event.colno || 0
  });
});
window.addEventListener("unhandledrejection", (event) => {
  const reason = event.reason;
  debugWrite("error", "window.unhandledrejection", {
    message: reason && reason.message ? reason.message : String(reason),
    stack: String(reason && reason.stack || "").split("\n").slice(0, 6).join(" | ")
  });
});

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
debugWrite("info", "app.start", {
  version: "0.1.26", connectionMode: "full-direct",
  page: location.pathname, capabilities: directCapabilities()
});
