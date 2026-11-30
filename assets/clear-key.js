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
  const encrypted = async (event) => {
    if (disposed) return;
    const session = mediaKeys.createSession("temporary");
    sessions.add(session);
    session.addEventListener("message", (messageEvent) => {
      if (disposed) return;
      Promise.resolve().then(async () => {
        const license=buildClearKeyResponse(messageEvent.message,keyHex);
        await session.update(license);
      }).catch((error)=>video.dispatchEvent(new CustomEvent("bxg-playback-error",{
        detail:String(error&&error.message?error.message:error)
      })));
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
