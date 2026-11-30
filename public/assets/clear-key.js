function bytesToBase64URL(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function buildClearKeyResponse(message, keyHex) {
  if (typeof keyHex !== "string" || !/^[0-9a-fA-F]{32}$/.test(keyHex)) {
    throw new TypeError("CENC key must be 16 bytes in hexadecimal form.");
  }
  let request;
  try {
    const text = typeof message === "string" ? message : new TextDecoder().decode(message);
    request = JSON.parse(text);
  } catch {
    throw new Error("浏览器的 ClearKey 请求不是有效 JSON。");
  }
  if (!request || !Array.isArray(request.kids) || request.kids.length === 0) {
    throw new Error("浏览器没有提供可用的 CENC KID。");
  }
  const key = new Uint8Array(keyHex.match(/../g).map((part) => parseInt(part, 16)));
  const keys = request.kids.map((kid) => ({ kty: "oct", kid: String(kid), k: bytesToBase64URL(key) }));
  return new TextEncoder().encode(JSON.stringify({ keys, type: "temporary" }));
}

export async function probeDirectMediaCors(mediaURL, options = {}) {
  const target = new URL(mediaURL);
  if (target.protocol !== "https:" || target.username || target.password) return {corsAccessible:false,failureClass:"unsafe-url"};
  const fetchImpl = typeof options.fetchImpl === "function" ? options.fetchImpl : fetch;
  const requestedTimeout = Number(options.timeoutMs);
  const timeoutMs = Number.isFinite(requestedTimeout) ? Math.min(8000,Math.max(500,requestedTimeout)) : 3500;
  const controller = new AbortController();
  let timer = null;
  try {
    timer = setTimeout(() => controller.abort(),timeoutMs);
    const response = await fetchImpl(target.href,{
      method:"GET",mode:"cors",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",
      headers:{Range:"bytes=0-0"},signal:controller.signal
    });
    let responseHost = target.hostname;
    try { responseHost = new URL(response.url || target.href).hostname; } catch {}
    const httpFailureClass = response.status === 403 ? "upstream-forbidden"
      : response.status >= 400 ? "upstream-http-error"
      : response.status >= 200 && response.status < 300 ? "http-ok" : "unexpected-http-status";
    const result = {
      corsAccessible:true,httpStatus:response.status,httpFailureClass,responseHost,
      referrerPolicy:"no-referrer",responseType:String(response.type||""),
      contentType:response.headers&&response.headers.get?String(response.headers.get("content-type")||""):"",
      rangeHonored:response.status===206
    };
    controller.abort();
    try { if(response.body&&typeof response.body.cancel==="function") await response.body.cancel(); } catch {}
    return result;
  } catch(error) {
    return {corsAccessible:false,
      failureClass:error&&error.name==="AbortError"?"timeout-or-aborted":error&&error.name==="TypeError"?"cors-or-network-failure":"probe-failed",
      errorName:String(error&&error.name||"Error")};
  } finally {
    if(timer!==null)clearTimeout(timer);
    controller.abort();
  }
}

export async function startClearKeyPlayback(video, options) {
  const stream = options && options.stream;
  const keyHex = options && options.keyHex;
  if (!video || !stream || !stream.url) throw new TypeError("播放元素或媒体地址缺失。");
  if (typeof navigator === "undefined" || typeof navigator.requestMediaKeySystemAccess !== "function") {
    throw new Error("当前浏览器不支持 EME，无法播放受保护的视频。");
  }
  const access = await navigator.requestMediaKeySystemAccess("org.w3.clearkey", [{
    initDataTypes: ["cenc"], sessionTypes: ["temporary"],
  }]);
  const mediaKeys = await access.createMediaKeys();
  await video.setMediaKeys(mediaKeys);
  const sessions = new Set();
  let disposed = false;
  const report = (detail) => { try { if (typeof options.onDiagnostic === "function") options.onDiagnostic(detail); } catch {} };
  const encrypted = async (event) => {
    if (disposed) return;
    report({type:"encrypted",initDataType:String(event.initDataType||""),initDataBytes:event.initData?event.initData.byteLength:0});
    const session = mediaKeys.createSession("temporary");
    sessions.add(session);
    session.addEventListener("message", (messageEvent) => {
      if (disposed) return;
      Promise.resolve().then(async () => {
        const license=buildClearKeyResponse(messageEvent.message,keyHex);
        await session.update(license);
      }).catch((error)=>{
        report({type:"license-error",errorName:String(error&&error.name||"Error")});
        video.dispatchEvent(new CustomEvent("bxg-playback-error",{
          detail:String(error&&error.message?error.message:error)
        }));
      });
    });
    await session.generateRequest(event.initDataType, event.initData);
  };
  const onEncrypted = (event) => {
    encrypted(event).catch((error) => {
      video.dispatchEvent(new CustomEvent("bxg-playback-error", {
        detail: String(error && error.message ? error.message : error),
      }));
    });
  };
  video.addEventListener("encrypted", onEncrypted);
  video.crossOrigin = "anonymous";
  video.referrerPolicy = "no-referrer";
  video.src = stream.url;
  video.load();
  if(options.playOnStart!==false)await video.play();
  return async () => {
    disposed = true;
    video.removeEventListener("encrypted", onEncrypted);
    for (const session of sessions) { try { await session.close(); } catch {} }
    sessions.clear();
    try { await video.setMediaKeys(null); } catch {}
    video.pause();
    video.removeAttribute("src");
    video.load();
  };
}

export async function startDirectPlayback(video, stream) {
  if (!video || !stream || !stream.url) throw new TypeError("播放元素或媒体地址缺失。");
  video.crossOrigin = "anonymous";
  video.src = stream.url;
  video.load();
  await video.play();
  return async () => {
    video.pause();
    video.removeAttribute("src");
    video.load();
  };
}
