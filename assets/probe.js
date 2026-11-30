import { makeSanitizedReport } from "./report.js?v=0.0.5"
import { MEDIA_RANGE_BYTES, getMediaRange, formatMediaRange, validateRangeHeaders, classifyMediaRangeResponse } from "./media-range.js?v=0.0.5"
import { selfTestCencRuntime } from "./cenc-runtime.js?v=0.0.5"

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
const MAX_MEDIA_RESULTS = 100;
const MAX_BATCH_SAMPLES = 5;
let isBatchRunning = false;

const last = {
  apiResults: [],
  mediaResults: [],
  capabilities: null,
  cencRuntimeResult: null,
  batchRun: null,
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
  badge.textContent = state === "ok" ? "初步可用" : state === "bad" ? "未通过/待排查" : state === "partial" ? "正文可读·区间待核" : "检测信息";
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

function describeMediaOutcome(report) {
  if (report.outcome === "range-verified") return "HTTP 206；Content-Range 与所选区间吻合，且浏览器读取到完整 1 KiB 正文。此结果仍不代表 CENC 解密或播放器已经可用。";
  if (report.outcome === "range-body-readable-unverified") return "HTTP 206；浏览器读取到完整 1 KiB 正文，但 Content-Range 未暴露，无法独立确认上游实际返回的偏移。";
  if (report.outcome === "range-content-range-mismatch" || report.outcome === "range-content-range-invalid") return "HTTP 206，但 Content-Range 与所选区间不吻合或格式异常；已取消响应体，不能判为 Range 成功。";
  if (report.outcome === "range-content-length-mismatch") return "HTTP 206，但 Content-Length 与请求区间长度不符；已取消响应体，不能判为 Range 成功。";
  if (report.outcome === "range-empty-body") return "取得 HTTP 206，但没有读取到响应正文。";
  if (report.outcome === "range-short-body") return "取得 HTTP 206，但读取到的正文少于所请求的 1 KiB。";
  if (report.outcome === "range-ignored-200-body-cancelled") return "上游忽略 Range 并返回 200；已取消响应体，没有主动读取整集。";
  if (report.outcome === "fetch-failed") return describeFetchFailure({ name: report.errorType });
  return report.status === null ? "浏览器未能读取响应。" : describeMediaHttpStatus(report.status);
}

function renderMediaHistory(container) {
  if (!last.mediaResults.length) {
    showPending(container, "等待手动测试。每次点击只发起一个 1 KiB Range 请求。");
    return;
  }
  const verified = last.mediaResults.filter((item) => item.rangeVerified).length;
  const readableUnverified = last.mediaResults.filter((item) => item.bodyReadable && !item.rangeVerified).length;
  const failed = last.mediaResults.length - verified - readableUnverified;
  const samples = new Set(last.mediaResults.map((item) => item.sampleIndex));
  const overallState = failed === 0 && readableUnverified === 0 ? "ok"
    : verified + readableUnverified > 0 ? "partial" : "bad";
  const cards = [resultCard({
    title: "媒体 Range 累计结果",
    state: overallState,
    summary: "已执行 " + last.mediaResults.length + " 次独立的 1 KiB Range 请求，覆盖 " + samples.size + " 个样本编号。单项按钮每次只请求一个区间；综合诊断会串行执行多个独立请求，不会下载整集。",
    details: [
      ["精确区间通过", String(verified)],
      ["正文可读、区间待核", String(readableUnverified)],
      ["未通过/无响应", String(failed)],
      ["样本编号", [...samples].sort((a, b) => a - b).join("、") || "无"],
    ],
  })];
  last.mediaResults.forEach((report, index) => {
    const details = [
      ["请求 Host", report.host],
      ["最终响应 Host", report.finalHost || "未能读取"],
      ["是否重定向", report.redirected ? "是" : "否"],
      ["Range", report.requestedRange],
      ["HTTP 状态", report.status === null ? "无可读响应" : String(report.status)],
      ["耗时", report.elapsedMs === null ? "未知" : report.elapsedMs + " ms"],
      ["读取字节", report.bytesRead === null ? "未知" : String(report.bytesRead)],
      ["Content-Range", report.contentRange || "未暴露/无此头"],
      ["Content-Length", report.contentLength || "未暴露/无此头"],
      ["Accept-Ranges", report.acceptRanges || "未暴露/无此头"],
      ["Content-Type", report.contentType || "未暴露/无此头"],
    ];
    cards.push(resultCard({
      title: "第 " + (index + 1) + " 次 · 样本 " + report.sampleIndex + " · " + report.requestedRange,
      state: report.rangeVerified ? "ok" : report.bodyReadable ? "partial" : "bad",
      summary: describeMediaOutcome(report),
      details,
    }));
  });
  container.replaceChildren(...cards);
}

async function runMediaProbe() {
  const button = $("run-media");
  const container = $("media-result");
  const raw = $("media-url").value.trim();
  const range = getMediaRange($("media-range").value);
  const sampleIndex = Number($("media-sample").value);
  let url;
  try {
    if (!raw) throw new Error("请先粘贴一条当前有效的媒体 URL。");
    url = new URL(raw);
    if (url.protocol !== "https:") throw new Error("只允许 HTTPS 地址");
    if (url.username || url.password) throw new Error("URL 不得包含用户名或密码");
    if (!url.hostname || ["localhost", "127.0.0.1", "::1"].includes(url.hostname)) throw new Error("不是可用的上游地址");
    if (!range) throw new Error("请选择有效的 Range 区间。");
    if (!Number.isInteger(sampleIndex) || sampleIndex < 1 || sampleIndex > 5) throw new Error("样本编号必须在 1～5 之间。");
    if (last.mediaResults.length >= MAX_MEDIA_RESULTS) throw new Error("当前页面已累计过多探测记录，请先导出报告并清空记录后再继续。");
  } catch (error) {
    showPending(container, error.message || "请输入有效的 HTTPS 上游视频 URL。");
    return;
  }

  button.disabled = true;
  showPending(container, "正在测试样本 " + sampleIndex + " 的 " + formatMediaRange(range) + "；本次只发送一个 1 KiB Range 请求……");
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
        "Range": formatMediaRange(range),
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
      let classification;
      if (response.status === 206) {
        const headerCheck = validateRangeHeaders({ range, contentRange: headers.contentRange, contentLength: headers.contentLength });
        if (!headerCheck.valid) {
          await response.body?.cancel("range headers do not match the requested interval").catch(() => {});
          classification = classifyMediaRangeResponse({
            status: response.status, range, contentRange: headers.contentRange,
            contentLength: headers.contentLength, bytesRead: 0,
          });
        } else {
          bytesRead = await readAtMost(response, MEDIA_RANGE_BYTES);
          classification = classifyMediaRangeResponse({
            status: response.status, range, contentRange: headers.contentRange,
            contentLength: headers.contentLength, bytesRead,
          });
        }
      } else {
        // Never read a full 200 response or an error body; do not download media.
        await response.body?.cancel("probe only needs status and exposed headers").catch(() => {});
        classification = {
          state: "bad",
          bodyReadable: false,
          rangeVerified: false,
          outcome: response.status === 200
            ? "range-ignored-200-body-cancelled"
            : response.status === 403 ? "upstream-forbidden-403"
            : response.status === 401 ? "upstream-unauthorized-401"
            : response.status === 404 ? "upstream-not-found-404"
            : response.status === 416 ? "upstream-range-rejected-416"
            : response.status === 429 ? "upstream-rate-limited-429"
            : "unexpected-status",
        };
      }
      return {
        report: {
          sampleIndex,
          host: url.hostname,
          finalHost,
          redirected,
          requestProfile: "range+edge-accept-no-referrer",
          rangeStart: range.start,
          rangeEnd: range.end,
          requestedRange: formatMediaRange(range),
          status: response.status,
          elapsedMs: elapsed,
          bytesRead,
          contentRange: headers.contentRange,
          contentLength: headers.contentLength,
          acceptRanges: headers.acceptRanges,
          contentType: headers.contentType,
          bodyReadable: classification.bodyReadable,
          rangeVerified: classification.rangeVerified,
          outcome: classification.outcome,
          errorType: null,
        },
      };
    });
    last.mediaResults.push(outcome.report);
  } catch (error) {
    last.mediaResults.push({
      sampleIndex,
      host: url.hostname,
      finalHost: null,
      redirected: false,
      requestProfile: "range+edge-accept-no-referrer",
      rangeStart: range.start,
      rangeEnd: range.end,
      requestedRange: formatMediaRange(range),
      status: null,
      elapsedMs: Math.round(performance.now() - started),
      bytesRead: null,
      contentRange: null,
      contentLength: null,
      acceptRanges: null,
      contentType: null,
      bodyReadable: false,
      rangeVerified: false,
      outcome: "fetch-failed",
      errorType: error?.name || "Error",
    });
  } finally {
    renderMediaHistory(container);
    updateExportButton();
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

async function runCencRuntimeProbe() {
  const button = $("run-cenc-runtime");
  const container = $("cenc-runtime-results");
  button.disabled = true;
  showPending(container, "正在加载本站的 CENC WASM 与 Go 运行时；不会请求上游媒体……");
  try {
    const result = await selfTestCencRuntime();
    last.cencRuntimeResult = {
      testedAt: new Date().toISOString(),
      runtimeLoaded: Boolean(result.runtimeLoaded),
      apiReady: Boolean(result.apiReady),
      pingPassed: Boolean(result.pingPassed),
      wasmBytes: Number.isFinite(result.wasmBytes) ? result.wasmBytes : null,
      errorType: null,
    };
    container.replaceChildren(resultCard({
      title: "CENC WASM 运行时自检",
      state: result.pingPassed ? "ok" : "bad",
      summary: "本站 CENC WebAssembly 已加载且 API ping " + (result.pingPassed ? "成功" : "失败") + "。本次没有请求媒体 CDN、没有使用内容密钥；这不代表真实 MP4 已解密或可播放。",
      details: [
        ["运行时加载", result.runtimeLoaded ? "成功" : "失败"],
        ["CENC API 就绪", result.apiReady ? "是" : "否"],
        ["Ping", result.pingPassed ? "成功" : "失败"],
        ["WASM 体积", Number(result.wasmBytes || 0).toLocaleString() + " 字节"],
      ],
    }));
  } catch (error) {
    last.cencRuntimeResult = {
      testedAt: new Date().toISOString(),
      runtimeLoaded: false,
      apiReady: false,
      pingPassed: false,
      wasmBytes: null,
      errorType: error?.name || "Error",
    };
    container.replaceChildren(resultCard({
      title: "CENC WASM 运行时自检",
      state: "bad",
      summary: "自检未完成。请确认当前部署包含与页脚版本一致的 cenc.wasm 和 wasm_exec.js，再查看浏览器 Network；此次错误不是上游媒体 Range 结果。",
      details: [
        ["错误类型", last.cencRuntimeResult.errorType],
        ["媒体请求", "未发起"],
        ["内容密钥", "未读取或导出"],
      ],
    }));
  } finally {
    button.disabled = false;
    updateExportButton();
  }
}


function parseBatchMediaUrls() {
  const raw = $("batch-media-urls").value.trim();
  if (!raw) return { urls: [], error: null };
  const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length > MAX_BATCH_SAMPLES) return { urls: [], error: "最多输入 5 条媒体 URL；请删减后重试。" };
  const seen = new Set();
  const urls = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    let url;
    try { url = new URL(line); } catch { return { urls: [], error: "第 " + (index + 1) + " 行不是有效 URL；请修正后再启动，其他测试尚未开始。" }; }
    if (url.protocol !== "https:" || url.username || url.password || !url.hostname ||
        ["localhost", "127.0.0.1", "::1"].includes(url.hostname)) {
      return { urls: [], error: "第 " + (index + 1) + " 行必须是普通 HTTPS 媒体 URL；其他测试尚未开始。" };
    }
    if (seen.has(line)) return { urls: [], error: "检测到重复 URL；请为每个样本提供不同的当前有效地址，避免重复请求。" };
    seen.add(line);
    urls.push(line);
  }
  return { urls, error: null };
}

function setBatchControlsDisabled(disabled) {
  const ids = ["run-all","batch-media-urls","batch-range-mode","run-api","run-media","clear-media","clear-media-results","media-url","media-range","media-sample","run-capabilities","run-cenc-runtime","export-report","export-combined-report"];
  for (const id of ids) { const element = $(id); if (element) element.disabled = disabled; }
}

function renderBatchSummary(run) {
  const container = $("batch-summary-results");
  if (!run) { showPending(container, "尚未运行综合诊断。"); return; }
  const apiReadable = last.apiResults.filter((item) => item.readable).length;
  const rangeLabel = run.rangeMode === "full" ? "全量复测（开头、近端、1 MiB）" : "补齐缺口（仅 1 MiB 远端偏移）";
  const details = [
    ["综合状态", run.status === "completed" ? "所有已执行检查均达到本工具的基础验收条件" : run.status === "interrupted" ? "流程中断，已保留目前可导出的结果" : "已完成采集；存在需要进一步排查的项目"],
    ["媒体样本", String(run.mediaSamplesRequested) + " / " + MAX_BATCH_SAMPLES],
    ["Range 策略", rangeLabel],
    ["Range 请求", String(run.mediaRangeRequestsAttempted) + " 次；精确通过 " + String(run.mediaRangeRequestsVerified) + " 次"],
    ["API 响应可读", String(apiReadable) + " / 2（TypeError 根因需结合 DevTools）"],
    ["浏览器能力", run.capabilitiesCompleted ? "已采集" : "未完成"],
    ["CENC WASM Ping", run.cencPingPassed ? "通过" : "失败/未完成"],
    ["总耗时", Number(run.durationMs || 0).toLocaleString() + " ms"],
  ];
  for (const item of run.failedChecks) details.push(["待排查", item]);
  for (const item of run.skippedChecks) details.push(["跳过", item]);
  container.replaceChildren(resultCard({
    title: run.status === "completed" ? "综合诊断完成" : "综合诊断完成 · 有待排查项",
    state: run.failedChecks.length ? "warning" : "ok",
    summary: "全部任务已集中执行并汇总。页面结果只覆盖当前浏览器可观测能力，不会把 Fetch TypeError 自动解释成 CORS，也不会把 WASM ping 当作真实媒体解密成功。",
    details,
  }));
}

async function runAllDiagnostics() {
  if (isBatchRunning) return;
  const parsed = parseBatchMediaUrls();
  $("batch-validation").textContent = parsed.error || (parsed.urls.length
    ? "已校验 " + parsed.urls.length + " 条 HTTPS 地址；不会把完整地址写入报告。"
    : "未提供媒体 URL：本次仍会运行 API、浏览器能力及 CENC WASM 检查，Range 项将明确标记为跳过。");
  if (parsed.error) return;
  const rangeMode = $("batch-range-mode").value === "full" ? "full" : "gaps";
  const rangeIds = rangeMode === "full" ? ["start", "offset", "deep"] : ["deep"];
  const plannedRequests = parsed.urls.length * rangeIds.length;
  if (last.mediaResults.length + plannedRequests > MAX_MEDIA_RESULTS) {
    $("batch-validation").textContent = "当前页面的历史结果过多，已安全停止本轮，避免截断报告。请先导出报告并清空探测记录。";
    return;
  }

  isBatchRunning = true;
  const startedAt = new Date();
  const startedMs = Date.now();
  const initialMediaCount = last.mediaResults.length;
  last.batchRun = {
    startedAt: startedAt.toISOString(), completedAt: null, durationMs: null, status: "running", rangeMode,
    mediaSamplesRequested: parsed.urls.length, mediaRangeRequestsAttempted: 0, mediaRangeRequestsVerified: 0,
    apiTargetsTested: 2, apiReadableCount: 0, capabilitiesCompleted: false, cencPingPassed: false,
    failedChecks: [], skippedChecks: [],
  };
  $("run-all").textContent = "综合诊断进行中…";
  $("batch-progress").textContent = "开始执行。单项失败不会中断其余独立类别；媒体 URL 会先测，尽量避免签名过期。";
  showPending($("batch-summary-results"), "正在逐项执行综合诊断，请勿关闭或刷新页面……");
  setBatchControlsDisabled(true);

  try {
    if (parsed.urls.length) {
      let completedRangeRequests = 0;
      for (let sampleIndex = 0; sampleIndex < parsed.urls.length; sampleIndex += 1) {
        for (const rangeId of rangeIds) {
          const range = getMediaRange(rangeId);
          $("media-url").value = parsed.urls[sampleIndex];
          $("media-sample").value = String(sampleIndex + 1);
          $("media-range").value = rangeId;
          $("batch-progress").textContent = "媒体 Range " + (completedRangeRequests + 1) + " / " + plannedRequests + "：样本 " + (sampleIndex + 1) + "，" + formatMediaRange(range) + "。每次只读取 1 KiB。";
          const before = last.mediaResults.length;
          await runMediaProbe();
          setBatchControlsDisabled(true);
          if (last.mediaResults.length > before) completedRangeRequests += 1;
          else last.batchRun.failedChecks.push("Range 样本 " + (sampleIndex + 1) + " 的区间没有生成结果");
          if (completedRangeRequests < plannedRequests) await new Promise((resolve) => setTimeout(resolve, 250));
        }
      }
    } else {
      last.batchRun.skippedChecks.push("媒体 Range：未提供当前有效的媒体 URL");
    }
    $("batch-progress").textContent = "正在检查两个只读 API 路由……";
    await runApiProbe(); setBatchControlsDisabled(true);
    $("batch-progress").textContent = "正在采集浏览器媒体与存储能力……";
    await runCapabilityProbe(); setBatchControlsDisabled(true);
    $("batch-progress").textContent = "正在加载本站 CENC WASM 并执行 Ping……";
    await runCencRuntimeProbe(); setBatchControlsDisabled(true);

    const currentMedia = last.mediaResults.slice(initialMediaCount);
    const apiReadable = last.apiResults.filter((item) => item.readable).length;
    last.batchRun.mediaRangeRequestsAttempted = currentMedia.length;
    last.batchRun.mediaRangeRequestsVerified = currentMedia.filter((item) => item.rangeVerified).length;
    last.batchRun.apiReadableCount = apiReadable;
    last.batchRun.capabilitiesCompleted = Boolean(last.capabilities);
    last.batchRun.cencPingPassed = Boolean(last.cencRuntimeResult?.pingPassed);
    if (apiReadable !== 2) last.batchRun.failedChecks.push("API：2 个探测目标中仅 " + apiReadable + " 个响应可读；具体原因仍需 DevTools 证据");
    if (!last.batchRun.capabilitiesCompleted) last.batchRun.failedChecks.push("浏览器能力快照未完成");
    if (!last.batchRun.cencPingPassed) last.batchRun.failedChecks.push("本站 CENC WASM 运行时 Ping 未通过");
    if (parsed.urls.length && (currentMedia.length !== plannedRequests || currentMedia.some((item) => !item.rangeVerified))) {
      last.batchRun.failedChecks.push("媒体 Range：仅 " + last.batchRun.mediaRangeRequestsVerified + " / " + plannedRequests + " 个区间精确通过");
    }
    last.batchRun.status = last.batchRun.failedChecks.length ? "completed_with_findings" : "completed";
  } catch (error) {
    last.batchRun.status = "interrupted";
    last.batchRun.failedChecks.push("综合诊断流程异常（" + (error?.name || "Error") + "）；请导出目前已收集结果");
  } finally {
    const currentMedia = last.mediaResults.slice(initialMediaCount);
    last.batchRun.mediaRangeRequestsAttempted = currentMedia.length;
    last.batchRun.mediaRangeRequestsVerified = currentMedia.filter((item) => item.rangeVerified).length;
    last.batchRun.apiReadableCount = last.apiResults.filter((item) => item.readable).length;
    last.batchRun.capabilitiesCompleted = Boolean(last.capabilities);
    last.batchRun.cencPingPassed = Boolean(last.cencRuntimeResult?.pingPassed);
    last.batchRun.completedAt = new Date().toISOString();
    last.batchRun.durationMs = Date.now() - startedMs;
    if (parsed.urls.length) $("media-url").value = "";
    $("batch-media-urls").value = "";
    isBatchRunning = false;
    $("run-all").textContent = "运行全部诊断";
    renderBatchSummary(last.batchRun);
    $("batch-progress").textContent = "本轮已结束；批量 URL 与活动媒体地址已清空。若浏览器没有自动启动下载，请点击“下载综合报告”。";
    setBatchControlsDisabled(false);
    updateExportButton();
    try { exportSanitizedReport(); } catch { /* The download button remains available as a manual fallback. */ }
  }
}

function updateExportButton() {
  const disabled = !last.apiResults.length && !last.mediaResults.length && !last.capabilities && !last.cencRuntimeResult && !last.batchRun;
  $("export-report").disabled = disabled;
  $("export-combined-report").disabled = disabled;
}

function exportSanitizedReport() {
  const report = makeSanitizedReport({
    generatedAt: new Date().toISOString(),
    pageOrigin: location.origin,
    userAgent: navigator.userAgent,
    apiResults: last.apiResults,
    mediaResults: last.mediaResults,
    capabilities: last.capabilities,
    cencRuntimeResult: last.cencRuntimeResult,
    batchRun: last.batchRun,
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

$("run-all").addEventListener("click", () => { if (!isBatchRunning) void runAllDiagnostics(); });
$("run-api").addEventListener("click", () => { if (!isBatchRunning) void runApiProbe(); });
$("run-media").addEventListener("click", () => { if (!isBatchRunning) void runMediaProbe(); });
$("clear-media").addEventListener("click", () => {
  if (isBatchRunning) return;
  $("media-url").value = "";
  if (last.mediaResults.length) renderMediaHistory($("media-result"));
  else showPending($("media-result"), "已清空地址。");
  $("media-url").focus();
});
$("clear-media-results").addEventListener("click", () => {
  if (isBatchRunning) return;
  last.mediaResults = [];
  showPending($("media-result"), "已清空累计探测记录。");
  updateExportButton();
});
$("run-capabilities").addEventListener("click", () => { if (!isBatchRunning) void runCapabilityProbe(); });
$("run-cenc-runtime").addEventListener("click", () => { if (!isBatchRunning) void runCencRuntimeProbe(); });
$("export-report").addEventListener("click", () => { if (!isBatchRunning) exportSanitizedReport(); });
$("export-combined-report").addEventListener("click", () => { if (!isBatchRunning) exportSanitizedReport(); });
