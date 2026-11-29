import { makeSanitizedReport } from "./report.js?v=0.0.2"

const API_TARGETS = [
  {
    id: "primary",
    label: "主匿名 API",
    origin: "https://api5-normal-sinfonlinea.fqnovel.com",
    path: "/reading/bookapi/search/cue/v1/",
  },
  {
    id: "playback-fallback",
    label: "播放 video_tab 备用 API",
    origin: "https://api5-normal-sinfonlineb.fqnovel.com",
    path: "/novel/player/multi_video_model/v1/",
  },
];

const HEVC_CODEC = 'video/mp4; codecs="hvc1.1.6.L93.B0"';
const HEV1_CODEC = 'video/mp4; codecs="hev1.1.6.L93.B0"';
const HEVC_WITH_AUDIO = 'video/mp4; codecs="hvc1.1.6.L93.B0,mp4a.40.2"';
const AAC_AUDIO = 'audio/mp4; codecs="mp4a.40.2"';
const $ = (id) => document.getElementById(id);

const last = {
  apiResults: [],
  mediaResult: null,
  capabilities: null,
};

function resultCard({ title, state, summary, details = [] }) {
  const article = document.createElement("article");
  article.className = "result-card";
  const head = document.createElement("div");
  head.className = "result-head";
  const heading = document.createElement("strong");
  heading.textContent = title;
  const badge = document.createElement("span");
  badge.className = "badge " + (state === "ok" ? "good" : state === "bad" ? "bad" : "neutral");
  badge.textContent = state === "ok" ? "初步可用" : state === "bad" ? "未通过/待排查" : "检测信息";
  head.append(heading, badge);
  const text = document.createElement("p");
  text.textContent = summary;
  article.append(head, text);
  if (details.length) {
    const list = document.createElement("dl");
    for (const [label, value] of details) {
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = label;
      dd.textContent = value;
      list.append(dt, dd);
    }
    article.append(list);
  }
  return article;
}

function showPending(container, text) {
  container.replaceChildren();
  const item = document.createElement("div");
  item.className = "empty";
  item.textContent = text;
  container.append(item);
}

async function withTimedFetch(url, options, milliseconds, consumeResponse) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), milliseconds);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    // Keep the timer active while reading the response body, not only until headers arrive.
    return await consumeResponse(response);
  } finally {
    clearTimeout(timer);
  }
}

async function readAtMost(response, maxBytes) {
  if (!response.body) return 0;
  const reader = response.body.getReader();
  let count = 0;
  try {
    while (count < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      count += Math.min(value?.byteLength || 0, Math.max(0, maxBytes - count));
      if (count >= maxBytes) {
        await reader.cancel("probe body limit reached").catch(() => {});
        break;
      }
    }
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  return count;
}

function describeFetchFailure(error) {
  if (error?.name === "AbortError") return "请求超时。请检查 Network；本次探测未能判断是上游响应慢还是连接受阻。";
  return "浏览器未能向 JavaScript 暴露响应。可能原因包括 CORS/preflight、DNS、TLS、连接失败或跨域重定向；请查看开发者工具 Network，不能仅凭此错误确定根因。";
}

function safeContentHeader(response, name) {
  // Headers.get() only returns headers exposed to this browser context.
  return response.headers.get(name) || null;
}

async function probeApi(target) {
  const url = new URL(target.path, target.origin);
  url.searchParams.set("count", "1");
  url.searchParams.set("user_is_login", "0");
  url.searchParams.set("__bxg_direct_probe", String(Date.now()));

  const now = Date.now();
  const headers = {
    "Accept": "application/json, text/plain, */*",
    "x-xs-from-web": "0",
    "x-reading-request": now + "-1",
    "x-vc-bdturing-sdk-version": "4.0.3.cn",
    "x-khronos": "0",
    "x-gorgon": "probe",
    "x-argus": "probe",
    "x-helios": "probe",
    "x-medusa": "probe",
  };
  const started = performance.now();
  try {
    return await withTimedFetch(url.href, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      redirect: "follow",
      headers,
    }, 12000, async (response) => {
      const readBytes = await readAtMost(response, 8192);
      const elapsed = Math.round(performance.now() - started);
      const report = {
        id: target.id,
        label: target.label,
        host: new URL(target.origin).hostname,
        status: response.status,
        elapsedMs: elapsed,
        responseBytes: readBytes,
        contentType: safeContentHeader(response, "content-type"),
        errorType: null,
        readable: true,
      };
      return {
        title: target.label,
        state: "ok",
        summary: "浏览器已读取到 HTTP 响应。探测使用 GET 和无效签名，不能代表真实 SDK 的 POST/gzip 请求成功；即使 HTTP 4xx，也可能说明这次 GET 的 CORS 检查通过。",
        details: [
          ["Host", report.host],
          ["探测方法", "GET + 无效自定义头"],
          ["HTTP 状态", String(response.status)],
          ["耗时", elapsed + " ms"],
          ["读取响应字节", String(readBytes) + "（最多 8 KiB）"],
          ["Content-Type", report.contentType || "未暴露/无此头"],
          ["真实 SDK POST/gzip", "未验证"],
        ],
        report,
      };
    });
  } catch (error) {
    const report = {
      id: target.id,
      label: target.label,
      host: new URL(target.origin).hostname,
      status: null,
      elapsedMs: Math.round(performance.now() - started),
      responseBytes: null,
      contentType: null,
      errorType: error?.name || "Error",
      readable: false,
    };
    return {
      title: target.label,
      state: "bad",
      summary: describeFetchFailure(error),
      details: [
        ["Host", report.host],
        ["探测方法", "GET + 无效自定义头"],
        ["耗时", report.elapsedMs + " ms"],
        ["错误类型", report.errorType],
        ["真实 SDK POST/gzip", "未验证"],
      ],
      report,
    };
  }
}

async function runApiProbe() {
  const button = $("run-api");
  const container = $("api-results");
  button.disabled = true;
  showPending(container, "正在逐个测试两个只读 API 路由……");
  try {
    const outcomes = await Promise.all(API_TARGETS.map(probeApi));
    last.apiResults = outcomes.map((item) => item.report);
    container.replaceChildren(...outcomes.map(resultCard));
    updateExportButton();
  } finally {
    button.disabled = false;
  }
}

function describeMediaHttpStatus(status) {
  if (status === 401) return "上游返回 HTTP 401，拒绝当前请求；可能涉及鉴权或签名，但单凭状态码无法确定原因。";
  if (status === 403) return "上游返回 HTTP 403，拒绝当前请求。本次探测已匹配旧版 CF 媒体代理使用的 Accept，并设置 no-referrer；若仍被拒绝，仍可能是签名时效、CDN 访问策略或其他请求差异，不能直接判定该源不支持 Range。";
  if (status === 404) return "上游返回 HTTP 404，资源或路径未找到/不可用；单凭状态码无法确定是否与签名时效有关。";
  if (status === 416) return "上游返回 HTTP 416，服务器拒绝当前字节区间；需要进一步确认源站的 Range 行为。";
  if (status === 429) return "上游返回 HTTP 429，请求频率可能受限；请避免短时间内反复探测。";
  if (status >= 500) return "上游返回 HTTP " + status + " 服务端错误；暂时无法判断是短暂故障还是该源不可用。";
  return "浏览器能读取 HTTP 响应（HTTP " + status + "），但不是 206 Partial Content；具体原因待进一步验证。";
}

async function runMediaProbe() {
  const button = $("run-media");
  const container = $("media-result");
  const raw = $("media-url").value.trim();
  let url;
  try {
    url = new URL(raw);
    if (url.protocol !== "https:") throw new Error("只允许 HTTPS 地址");
    if (url.username || url.password) throw new Error("URL 不得包含用户名或密码");
    if (!url.hostname || ["localhost", "127.0.0.1", "::1"].includes(url.hostname)) throw new Error("不是可用的上游地址");
  } catch (error) {
    showPending(container, error.message || "请输入有效的 HTTPS 上游视频 URL。");
    return;
  }

  button.disabled = true;
  showPending(container, "正在请求 1 KiB Range；使用旧版代理的 Accept，且不发送 Referer……");
  const started = performance.now();
  try {
    const outcome = await withTimedFetch(url.href, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      redirect: "follow",
      referrerPolicy: "no-referrer",
      headers: {
        "Range": "bytes=0-1023",
        "Accept": "video/mp4,application/octet-stream;q=0.9,*/*;q=0.1",
      },
    }, 12000, async (response) => {
      const elapsed = Math.round(performance.now() - started);
      const finalHost = (() => {
        try { return new URL(response.url).hostname; } catch { return null; }
      })();
      const redirected = Boolean(response.redirected);
      const headers = {
        contentRange: safeContentHeader(response, "content-range"),
        contentLength: safeContentHeader(response, "content-length"),
        acceptRanges: safeContentHeader(response, "accept-ranges"),
        contentType: safeContentHeader(response, "content-type"),
      };
      let bytesRead = 0;
      let summary;
      let state = "bad";
      let outcomeKind = "unexpected-status";

      if (response.status === 206) {
        bytesRead = await readAtMost(response, 1024);
        const rangeMismatch = Boolean(headers.contentRange) &&
          !/^bytes\s+0-1023\/\d+$/i.test(headers.contentRange);
        if (rangeMismatch) {
          summary = "上游返回 206，但可读取的 Content-Range 与请求的 bytes=0-1023 不一致；不能将其判为有效的 1 KiB Range。";
          state = "bad";
          outcomeKind = "range-content-range-mismatch";
        } else {
          summary = bytesRead > 0
            ? "浏览器可读取 206 Range 响应正文。若 Content-Range 未暴露，仍无法独立核验实际区间；这也不代表 CENC 解密或播放器已经可用。"
            : "取得 206 响应，但没有读取到正文；仍需排查媒体响应。";
          state = bytesRead > 0 ? "ok" : "bad";
          outcomeKind = bytesRead > 0 ? "range-body-readable" : "range-empty-body";
        }
      } else {
        // Never read a full 200 response or an error body; do not download media.
        await response.body?.cancel("probe only needs status and exposed headers").catch(() => {});
        summary = response.status === 200
          ? "浏览器能读取响应头，但上游忽略 Range 并返回 200；已取消响应体，没有主动读取整集。需评估此源是否支持按范围播放。"
          : describeMediaHttpStatus(response.status);
        outcomeKind = response.status === 200
          ? "range-ignored-200-body-cancelled"
          : response.status === 403 ? "upstream-forbidden-403"
          : response.status === 401 ? "upstream-unauthorized-401"
          : response.status === 404 ? "upstream-not-found-404"
          : response.status === 416 ? "upstream-range-rejected-416"
          : response.status === 429 ? "upstream-rate-limited-429"
          : "unexpected-status";
      }

      const report = {
        host: url.hostname,
        finalHost,
        redirected,
        requestProfile: "range+edge-accept-no-referrer",
        status: response.status,
        elapsedMs: elapsed,
        bytesRead,
        contentRange: headers.contentRange,
        contentLength: headers.contentLength,
        acceptRanges: headers.acceptRanges,
        contentType: headers.contentType,
        bodyReadable: response.status === 206 && bytesRead > 0 && outcomeKind !== "range-content-range-mismatch",
        outcome: outcomeKind,
        errorType: null,
      };
      return {
        state,
        summary,
        report,
        details: [
          ["请求 Host", report.host],
          ["最终响应 Host", report.finalHost || "未能读取"],
          ["是否重定向", report.redirected ? "是" : "否"],
          ["请求条件", "Range + 旧版代理 Accept；no-referrer"],
          ["Range", "bytes=0-1023"],
          ["HTTP 状态", String(response.status)],
          ["耗时", elapsed + " ms"],
          ["读取字节", String(bytesRead)],
          ["Content-Range", headers.contentRange || "未暴露/无此头"],
          ["Content-Length", headers.contentLength || "未暴露/无此头"],
          ["Accept-Ranges", headers.acceptRanges || "未暴露/无此头"],
          ["Content-Type", headers.contentType || "未暴露/无此头"],
        ],
      };
    });

    last.mediaResult = outcome.report;
    container.replaceChildren(resultCard({
      title: "媒体 Range 探测",
      state: outcome.state,
      summary: outcome.summary,
      details: outcome.details,
    }));
    updateExportButton();
  } catch (error) {
    last.mediaResult = {
      host: url.hostname,
      finalHost: null,
      redirected: false,
      requestProfile: "range+edge-accept-no-referrer",
      status: null,
      elapsedMs: Math.round(performance.now() - started),
      bytesRead: null,
      contentRange: null,
      contentLength: null,
      acceptRanges: null,
      contentType: null,
      bodyReadable: false,
      outcome: "fetch-failed",
      errorType: error?.name || "Error",
    };
    container.replaceChildren(resultCard({
      title: "媒体 Range 探测",
      state: "bad",
      summary: describeFetchFailure(error),
      details: [
        ["请求 Host", url.hostname],
        ["最终响应 Host", "没有可读响应"],
        ["请求条件", "Range + 旧版代理 Accept；no-referrer"],
        ["Range", "bytes=0-1023"],
        ["耗时", last.mediaResult.elapsedMs + " ms"],
        ["错误类型", last.mediaResult.errorType],
      ],
    }));
    updateExportButton();
  } finally {
    button.disabled = false;
    // The complete source URL stays only in the textarea until the user clears it.
    // It is never sent to the export builder or logged.
  }
}

async function testWebCryptoAesCtr() {
  if (!globalThis.crypto?.subtle) return false;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new Uint8Array(16),
      { name: "AES-CTR" },
      false,
      ["encrypt"],
    );
    await crypto.subtle.encrypt(
      { name: "AES-CTR", counter: new Uint8Array(16), length: 64 },
      key,
      new Uint8Array(16),
    );
    return true;
  } catch {
    return false;
  }
}

async function testMediaCapabilities() {
  if (!navigator.mediaCapabilities?.decodingInfo) {
    return { apiAvailable: false, supported: null, smooth: null, powerEfficient: null, errorType: null };
  }
  try {
    const info = await navigator.mediaCapabilities.decodingInfo({
      type: "file",
      video: {
        contentType: HEVC_CODEC,
        width: 1280,
        height: 720,
        bitrate: 2500000,
        framerate: 30,
      },
      audio: {
        contentType: AAC_AUDIO,
        channels: "2",
        bitrate: 128000,
        samplerate: 48000,
      },
    });
    return {
      apiAvailable: true,
      supported: Boolean(info.supported),
      smooth: Boolean(info.smooth),
      powerEfficient: Boolean(info.powerEfficient),
      errorType: null,
    };
  } catch (error) {
    return { apiAvailable: true, supported: null, smooth: null, powerEfficient: null, errorType: error?.name || "Error" };
  }
}

async function runCapabilityProbe() {
  const button = $("run-capabilities");
  const container = $("capability-results");
  button.disabled = true;
  showPending(container, "正在检查当前浏览器 API 能力……");
  try {
    const video = document.createElement("video");
    const mediaSource = globalThis.MediaSource;
    const managedMediaSource = globalThis.ManagedMediaSource;
    const webCryptoAesCtr = await testWebCryptoAesCtr();
    const mediaCapabilities = await testMediaCapabilities();
    const result = {
      secureContext: Boolean(globalThis.isSecureContext),
      mediaSource: typeof mediaSource !== "undefined",
      managedMediaSource: typeof managedMediaSource !== "undefined",
      mseHvc1: typeof mediaSource?.isTypeSupported === "function" ? mediaSource.isTypeSupported(HEVC_WITH_AUDIO) : false,
      mseHev1: typeof mediaSource?.isTypeSupported === "function" ? mediaSource.isTypeSupported(HEV1_CODEC) : false,
      mmsHvc1: typeof managedMediaSource?.isTypeSupported === "function" ? managedMediaSource.isTypeSupported(HEVC_WITH_AUDIO) : false,
      progressiveHevc: video.canPlayType(HEVC_WITH_AUDIO) || "未报告支持",
      webCryptoAesCtr,
      opfs: typeof navigator.storage?.getDirectory === "function",
      serviceWorker: "serviceWorker" in navigator,
      mediaCapabilities,
    };
    last.capabilities = result;
    const details = [
      ["安全上下文 HTTPS/localhost", result.secureContext ? "是" : "否"],
      ["MediaSource (MSE)", result.mediaSource ? "可用" : "不可用"],
      ["ManagedMediaSource (MMS)", result.managedMediaSource ? "可用" : "不可用"],
      ["MSE 示例 hvc1 + AAC", result.mseHvc1 ? "支持声明" : "未声明支持"],
      ["MSE 示例 hev1", result.mseHev1 ? "支持声明" : "未声明支持"],
      ["MMS 示例 hvc1 + AAC", result.mmsHvc1 ? "支持声明" : "未声明支持"],
      ["原生 video 示例 HEVC", result.progressiveHevc],
      ["WebCrypto AES-CTR 实际调用", result.webCryptoAesCtr ? "成功" : "不可用/失败"],
      ["OPFS API", result.opfs ? "存在" : "不存在"],
      ["Service Worker API", result.serviceWorker ? "存在" : "不存在"],
      ["MediaCapabilities 示例 supported", result.mediaCapabilities.supported === null ? "未知" : String(result.mediaCapabilities.supported)],
      ["MediaCapabilities 示例 smooth", result.mediaCapabilities.smooth === null ? "未知" : String(result.mediaCapabilities.smooth)],
      ["MediaCapabilities 示例 powerEfficient", result.mediaCapabilities.powerEfficient === null ? "未知" : String(result.mediaCapabilities.powerEfficient)],
    ];
    container.replaceChildren(resultCard({
      title: "当前浏览器能力快照",
      state: "neutral",
      summary: "结果仅针对当前浏览器、示例 HEVC/AAC codec 声明及公开 API；不能证明实际红果片源可解密、可转封装或可播放。",
      details,
    }));
    updateExportButton();
  } catch (error) {
    last.capabilities = null;
    showPending(container, "能力检测未能完成：" + (error?.name || "未知错误") + "。可重新尝试；实际片源兼容性仍需实测。");
    updateExportButton();
  } finally {
    button.disabled = false;
  }
}

function updateExportButton() {
  $("export-report").disabled = !last.apiResults.length && !last.mediaResult && !last.capabilities;
}

function exportSanitizedReport() {
  const report = makeSanitizedReport({
    generatedAt: new Date().toISOString(),
    pageOrigin: location.origin,
    userAgent: navigator.userAgent,
    apiResults: last.apiResults,
    mediaResult: last.mediaResult,
    capabilities: last.capabilities,
  });
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  link.href = objectUrl;
  link.download = "bxg-direct-diagnostic-" + stamp + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

$("run-api").addEventListener("click", runApiProbe);
$("run-media").addEventListener("click", runMediaProbe);
$("clear-media").addEventListener("click", () => {
  $("media-url").value = "";
  showPending($("media-result"), "已清空地址。");
  $("media-url").focus();
});
$("run-capabilities").addEventListener("click", runCapabilityProbe);
$("export-report").addEventListener("click", exportSanitizedReport);
