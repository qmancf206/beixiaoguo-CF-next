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

const $ = (id) => document.getElementById(id);

function safeHost(raw) {
  try { return new URL(raw).hostname; } catch { return "地址无效"; }
}

function escapeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function resultCard({ title, state, summary, details = [] }) {
  const article = document.createElement("article");
  article.className = "result-card";
  const head = document.createElement("div");
  head.className = "result-head";
  const heading = document.createElement("strong");
  heading.textContent = title;
  const badge = document.createElement("span");
  badge.className = "badge " + (state === "ok" ? "good" : state === "bad" ? "bad" : "neutral");
  badge.textContent = state === "ok" ? "可读取" : state === "bad" ? "未通过/待排查" : "信息";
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

function timedFetch(url, options, milliseconds = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), milliseconds);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

async function readAtMost(response, maxBytes) {
  if (!response.body) return 0;
  const reader = response.body.getReader();
  let count = 0;
  try {
    while (count < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      count += value?.byteLength || 0;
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
    // Intentional read-only GET with an invalid probe signature.
    // Browser will perform real CORS preflight if required; no device is registered/reset.
    const response = await timedFetch(url.href, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      redirect: "follow",
      headers,
    });
    const readBytes = await readAtMost(response, 8192);
    const elapsed = Math.round(performance.now() - started);
    return {
      title: target.label,
      state: "ok",
      summary: "浏览器已读取到 HTTP 响应。此探测使用无效签名，不代表真实 SDK 请求成功；即使 HTTP 状态为 4xx，也可能说明 CORS 阶段已经通过。",
      details: [
        ["Host", target.origin.replace(/^https:\/\//, "")],
        ["HTTP 状态", String(response.status)],
        ["耗时", elapsed + " ms"],
        ["读取响应字节", String(readBytes) + "（最多 8 KiB）"],
        ["Content-Type", response.headers.get("content-type") || "未暴露/无此头"],
      ],
    };
  } catch (error) {
    return {
      title: target.label,
      state: "bad",
      summary: describeFetchFailure(error),
      details: [
        ["Host", target.origin.replace(/^https:\/\//, "")],
        ["耗时", Math.round(performance.now() - started) + " ms"],
        ["错误类型", error?.name || "Error"],
      ],
    };
  }
}

async function runApiProbe() {
  const button = $("run-api");
  const container = $("api-results");
  button.disabled = true;
  showPending(container, "正在逐个测试两个只读 API 路由……");
  const outcomes = await Promise.all(API_TARGETS.map(probeApi));
  container.replaceChildren(...outcomes.map(resultCard));
  button.disabled = false;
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
  showPending(container, "正在请求 bytes=0-1023；不会保存 URL……");
  const started = performance.now();
  let response;
  try {
    response = await timedFetch(url.href, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      redirect: "follow",
      headers: { "Range": "bytes=0-1023" },
    }, 12000);

    const elapsed = Math.round(performance.now() - started);
    const host = url.hostname;
    const contentRange = response.headers.get("content-range");
    const contentType = response.headers.get("content-type") || "未暴露/无此头";
    let bytesRead = 0;
    let summary;
    let state = "bad";

    if (response.status === 206) {
      bytesRead = await readAtMost(response, 2048);
      summary = bytesRead > 0
        ? "浏览器可读取 206 Range 响应正文。还需核对正文长度/Content-Range，并用真实 CENC 播放链路验证。"
        : "取得 206 响应，但没有读取到正文；仍需排查媒体响应。";
      state = bytesRead > 0 ? "ok" : "bad";
    } else {
      // Never read an unexpected full 200 response: cancel it as soon as headers arrive.
      await response.body?.cancel("probe does not download a whole video").catch(() => {});
      summary = response.status === 200
        ? "浏览器能读取响应头，但上游忽略了 Range 并返回 200；已取消响应体，没有下载整集。需要评估该源是否支持按范围播放。"
        : "浏览器能读取 HTTP 响应，但状态并非 206。可能 URL 已过期、上游要求其他请求头，或该资源不支持 Range。";
    }

    const display = resultCard({
      title: "媒体 Range 探测",
      state,
      summary,
      details: [
        ["Host", host],
        ["HTTP 状态", String(response.status)],
        ["耗时", elapsed + " ms"],
        ["读取字节", String(bytesRead)],
        ["Content-Range", contentRange || "未暴露/无此头"],
        ["Content-Type", contentType],
      ],
    });
    container.replaceChildren(display);
  } catch (error) {
    container.replaceChildren(resultCard({
      title: "媒体 Range 探测",
      state: "bad",
      summary: describeFetchFailure(error),
      details: [
        ["Host", url.hostname],
        ["耗时", Math.round(performance.now() - started) + " ms"],
        ["错误类型", error?.name || "Error"],
      ],
    }));
  } finally {
    button.disabled = false;
    // Keep the source URL only in the textarea until the user clears it; never log/persist it.
  }
}

$("run-api").addEventListener("click", runApiProbe);
$("run-media").addEventListener("click", runMediaProbe);
$("clear-media").addEventListener("click", () => {
  $("media-url").value = "";
  showPending($("media-result"), "已清空地址。");
  $("media-url").focus();
});
