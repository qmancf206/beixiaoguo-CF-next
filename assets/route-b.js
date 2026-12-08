import { probeDirectMediaMetadata } from "./cenc-probe.js?v=0.1.58";
import { watchGoRuntimeExit } from "./wasm-runtime-lifecycle.js";

export const ROUTE_B_LIMITS = Object.freeze({
  maxRequests: 32,
  maxRangeBytes: 4 * 1024 * 1024,
  maxSingleRange: 2 * 1024 * 1024,
  maxMetadataMoovBytes: 2 * 1024 * 1024,
  mediaWindowBytes: 64 * 1024,
  maxMediaWindows: 4
});

let wasmRuntimePromise = null;
let wasmRuntimeGeneration = 0;
let wasmScriptPromise = null;
let diagnosticInFlight = false;

function routeBError(failureClass, message, httpStatus) {
  const error = new Error(message);
  error.routeBFailureClass = failureClass;
  if (Number.isFinite(httpStatus)) error.routeBHttpStatus = httpStatus;
  return error;
}

export function parseContentRange(value) {
  const match = String(value || "").trim().match(/^bytes\s+(\d+)-(\d+)\/(\d+)$/i);
  if (!match) return null;
  const start = Number(match[1]), end = Number(match[2]), total = Number(match[3]);
  if (![start, end, total].every(Number.isSafeInteger) || start < 0 || end < start || total <= end) return null;
  return { start, end, total };
}

function readU32(bytes, offset) {
  if (!bytes || offset < 0 || offset + 4 > bytes.length) return null;
  return (((bytes[offset] << 24) >>> 0) + (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) + bytes[offset + 3]) >>> 0;
}

function readU64(bytes, offset) {
  if (!bytes || offset < 0 || offset + 8 > bytes.length) return null;
  const high = readU32(bytes, offset), low = readU32(bytes, offset + 4);
  const value = (BigInt(high) << 32n) | BigInt(low);
  return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : null;
}

export function parseTopLevelBoxHeader(bytes, offset, totalBytes) {
  if (!bytes || bytes.length < 8 || !Number.isSafeInteger(offset) || offset < 0 ||
      !Number.isSafeInteger(totalBytes) || totalBytes <= offset) return { valid: false, reason: "short-box-header" };
  const size32 = readU32(bytes, 0);
  const type = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  if (!/^[\x20-\x7e]{4}$/.test(type)) return { valid: false, reason: "invalid-box-type" };
  let size = size32, headerBytes = 8;
  if (size32 === 1) {
    if (bytes.length < 16) return { valid: false, reason: "short-extended-size" };
    size = readU64(bytes, 8);
    if (size === null) return { valid: false, reason: "box-size-overflow" };
    headerBytes = 16;
  } else if (size32 === 0) {
    size = totalBytes - offset;
  }
  if (!Number.isSafeInteger(size) || size < headerBytes || size > totalBytes - offset) {
    return { valid: false, reason: "invalid-box-size" };
  }
  return {
    valid: true, type, offset, size, headerBytes,
    payloadOffset: offset + headerBytes, end: offset + size,
    payloadBytes: size - headerBytes
  };
}

export function summarizeMseSupport(MediaSourceCtor, videoCodec, audioCodec) {
  const available = !!(MediaSourceCtor && typeof MediaSourceCtor.isTypeSupported === "function");
  const check = (contentType) => {
    if (!available || !contentType) return null;
    try { return !!MediaSourceCtor.isTypeSupported(contentType); } catch { return false; }
  };
  const videoType = videoCodec ? 'video/mp4; codecs="' + videoCodec + '"' : "";
  const audioType = audioCodec ? 'audio/mp4; codecs="' + audioCodec + '"' : "";
  const combinedType = videoCodec && audioCodec
    ? 'video/mp4; codecs="' + videoCodec + "," + audioCodec + '"' : "";
  return {
    mediaSourceAvailable: available,
    videoCodec: videoCodec || "",
    audioCodec: audioCodec || "",
    videoSupported: check(videoType),
    audioSupported: check(audioType),
    combinedSupported: check(combinedType)
  };
}

function emitSafely(callback, event, level, detail) {
  try { callback({ event, level, detail: detail || {} }); } catch {}
}

async function ensureWasmScript() {
  if (typeof globalThis.Go === "function") return;
  if (!wasmScriptPromise) {
    wasmScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/assets/wasm_exec.js?v=0.1.58";
      script.async = true;
      script.onload = () => typeof globalThis.Go === "function"
        ? resolve()
        : reject(routeBError("wasm-runtime-unavailable", "Go WASM runtime loaded without Go API"));
      script.onerror = () => reject(routeBError("wasm-runtime-load-failed", "Go WASM runtime script failed to load"));
      document.head.appendChild(script);
    }).catch((error) => {
      wasmScriptPromise = null;
      throw error;
    });
  }
  await wasmScriptPromise;
}

async function ensureCencWasm() {
  if (!wasmRuntimePromise) {
    const generation = ++wasmRuntimeGeneration;
    let generationPromise;
    const startupPromise = (async () => {
      await ensureWasmScript();
      const response = await fetch("/assets/cenc-range.wasm?v=0.1.58", {
        method: "GET", mode: "same-origin", credentials: "same-origin", cache: "force-cache", referrerPolicy: "no-referrer"
      });
      if (!response.ok) throw routeBError("cenc-wasm-http-error", "CENC WASM asset request failed", response.status);
      const binary = await response.arrayBuffer();
      if (binary.byteLength < 100000 || binary.byteLength > 12 * 1024 * 1024) throw routeBError("cenc-wasm-size-invalid", "CENC WASM asset size is outside the expected bounds");
      const go = new globalThis.Go();
      let readyTimer = null, resolveReady, rejectReady, readyResolved = false;
      const ready = new Promise((resolve, reject) => {
        resolveReady = resolve; rejectReady = reject;
        readyTimer = setTimeout(() => reject(routeBError("cenc-wasm-ready-timeout", "CENC WASM API readiness timed out")), 10000);
      });
      const readyCallback = () => { readyResolved = true; if (readyTimer !== null) clearTimeout(readyTimer); resolveReady(); };
      try {
        const instantiated = await WebAssembly.instantiate(binary, go.importObject);
        const instance = instantiated instanceof WebAssembly.Instance ? instantiated : instantiated.instance;
        if (!(instance instanceof WebAssembly.Instance)) throw routeBError("cenc-wasm-instantiation-failed", "CENC WASM did not return an instance");
        const running = go.run(instance);
        watchGoRuntimeExit(running, (error) => {
          if (generation !== wasmRuntimeGeneration || wasmRuntimePromise !== generationPromise) return;
          const message = String(error && error.message || error || "Go WebAssembly runtime exited unexpectedly");
          globalThis.__BXG_CENC_RUNTIME_ERROR = message;
          if (globalThis.__BXG_CENC_GO === go) delete globalThis.__BXG_CENC_GO;
          delete globalThis.__BXG_CENC;
          wasmRuntimePromise = null;
          if (!readyResolved) rejectReady(routeBError("cenc-wasm-runtime-exited", "CENC WASM exited before readiness: " + message));
        });
        await ready;
        const api = globalThis.__BXG_CENC;
        if (!api || typeof api.open !== "function" || typeof api.decrypt !== "function" || typeof api.release !== "function" || typeof api.ping !== "function") {
          throw routeBError("cenc-wasm-api-missing", "CENC WASM API is incomplete");
        }
        globalThis.__BXG_CENC_GO = go;
        delete globalThis.__BXG_CENC_RUNTIME_ERROR;
        return api;
      } finally {
        if (readyTimer !== null) clearTimeout(readyTimer);
        if (globalThis.__BXG_CENC_READY_CALLBACK === readyCallback) delete globalThis.__BXG_CENC_READY_CALLBACK;
      }
    })();
    generationPromise = startupPromise.catch((error) => {
      if (generation === wasmRuntimeGeneration && wasmRuntimePromise === generationPromise) wasmRuntimePromise = null;
      throw error;
    });
    wasmRuntimePromise = generationPromise;
  }
  return wasmRuntimePromise;
}

async function readBoundedResponseBody(response, count) {
  if (!response.body || typeof response.body.getReader !== "function") {
    try { await response.body?.cancel(); } catch {}
    throw routeBError("range-stream-unavailable", "Range response streaming is unavailable");
  }
  const reader = response.body.getReader();
  const output = new Uint8Array(count);
  let received = 0;
  try {
    while (received < count) {
      const part = await reader.read();
      if (part.done || !part.value) break;
      const chunk = part.value instanceof Uint8Array ? part.value : new Uint8Array(part.value);
      if (chunk.byteLength > count - received) {
        throw routeBError("range-body-overflow", "Range response body exceeded the requested byte count");
      }
      output.set(chunk, received);
      received += chunk.byteLength;
    }
  } finally {
    try { await reader.cancel(); } catch {}
  }
  if (received !== count) {
    output.fill(0);
    throw routeBError("range-body-truncated", "Range response body did not match Content-Range");
  }
  return output;
}

async function findFirstMdatPayload(fetchRange, totalBytes) {
  let offset = 0;
  for (let index = 0; index < 32 && offset < totalBytes; index++) {
    const count = Math.min(16, totalBytes - offset);
    const bytes = await fetchRange(offset, count);
    const box = parseTopLevelBoxHeader(bytes, offset, totalBytes);
    bytes.fill(0);
    if (!box.valid) throw routeBError("mp4-top-level-box-invalid", "MP4 top-level box header is invalid");
    if (box.type === "mdat") return { payloadOffset: box.payloadOffset, end: box.end, boxOffset: box.offset };
    if (box.end <= offset) throw routeBError("mp4-box-no-progress", "MP4 top-level box traversal did not advance");
    offset = box.end;
  }
  return null;
}


let activeFirstGopURL = "";

function parseWasmJSON(raw, label) {
  try { return typeof raw === "string" ? JSON.parse(raw) : raw; }
  catch { throw routeBError("cenc-wasm-json-invalid", label + " returned invalid JSON"); }
}

function decodeWasmBytes(value, label) {
  if (typeof value !== "string" || !value) throw routeBError("fmp4-segment-empty", label + " is empty");
  let binary;
  try { binary = atob(value); } catch { throw routeBError("fmp4-segment-base64-invalid", label + " is not valid base64"); }
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function waitRouteEvent(target, eventName, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    let timer;
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      target.removeEventListener(eventName, onSuccess);
      if (eventName !== "error") target.removeEventListener("error", onError);
    };
    const onSuccess = (event) => { cleanup(); resolve(event); };
    const onError = () => { cleanup(); reject(routeBError("mse-media-error", "MediaSource or video emitted an error while waiting for " + eventName)); };
    target.addEventListener(eventName, onSuccess, { once: true });
    if (eventName !== "error") target.addEventListener("error", onError, { once: true });
    timer = setTimeout(() => { cleanup(); reject(routeBError("mse-event-timeout", "Timed out waiting for " + eventName)); }, timeoutMs);
  });
}

async function appendFMP4Buffer(buffer, bytes) {
  if (buffer.updating) await waitRouteEvent(buffer, "updateend", 10000);
  await new Promise((resolve, reject) => {
    let timer;
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      buffer.removeEventListener("updateend", onEnd);
      buffer.removeEventListener("error", onError);
    };
    const onEnd = () => { cleanup(); resolve(); };
    const onError = () => { cleanup(); reject(routeBError("mse-sourcebuffer-error", "SourceBuffer rejected an ISO BMFF append")); };
    buffer.addEventListener("updateend", onEnd, { once: true });
    buffer.addEventListener("error", onError, { once: true });
    timer = setTimeout(() => { cleanup(); reject(routeBError("mse-append-timeout", "SourceBuffer append timed out")); }, 15000);
    try { buffer.appendBuffer(bytes); } catch (error) { cleanup(); reject(routeBError("mse-append-rejected", String(error && error.name || "AppendError"))); }
  });
}

async function appendAndPlayFirstGop(video, state, input, emit) {
  if (!state.api || typeof state.api.fmp4Info !== "function" || typeof state.api.buildInitSegments !== "function" || typeof state.api.buildGopSegments !== "function") {
    throw routeBError("cenc-wasm-fmp4-api-missing", "CENC WASM does not expose the B1 fMP4 methods");
  }
  const info = parseWasmJSON(await state.api.fmp4Info(state.layoutId, state.leaseId), "fmp4Info");
  if (!info || !info.videoCodec || !info.audioCodec || !(Number(info.gopCount) > 0)) {
    throw routeBError("fmp4-track-metadata-incomplete", "fMP4 metadata did not identify both tracks and a video GOP");
  }
  emit("playback.cenc.route-b.b1.fmp4-metadata", "info", {
    videoCodec: String(info.videoCodec).slice(0, 80), audioCodec: String(info.audioCodec).slice(0, 40),
    durationSeconds: Number(info.durationSeconds) || null, gopCount: Number(info.gopCount),
    audioTimescale: Number(info.audioTimescale) || null, audioEditOffsetSeconds: Number(info.audioEditOffsetSeconds) || 0,
    audioRollDistance: Number(info.audioRollDistance) || 0
  });
  const init = parseWasmJSON(await state.api.buildInitSegments(state.layoutId, state.leaseId), "buildInitSegments");
  const gop = parseWasmJSON(await state.api.buildGopSegments(state.layoutId, 0, state.leaseId), "buildGopSegments");
  const videoInit = decodeWasmBytes(init && init.videoInit, "videoInit");
  const audioInit = decodeWasmBytes(init && init.audioInit, "audioInit");
  const videoSegment = decodeWasmBytes(gop && gop.videoSegment, "videoSegment");
  const audioSegment = decodeWasmBytes(gop && gop.audioSegment, "audioSegment");
  state.touchedBuffers.push(videoInit, audioInit, videoSegment, audioSegment);
  emit("playback.cenc.route-b.b1.segments-built", "info", {
    videoSamples: Number(gop.videoSamples) || 0, audioSamples: Number(gop.audioSamples) || 0,
    startSec: Number(gop.startSec) || 0, endSec: Number(gop.endSec) || 0,
    rangeRequests: Number(gop.rangeRequests) || 0, rangeBytes: Number(gop.rangeBytes) || 0
  });

  const Ctor = typeof MediaSource === "function" ? MediaSource :
    (typeof ManagedMediaSource === "function" ? ManagedMediaSource : null);
  if (!Ctor || typeof Ctor.isTypeSupported !== "function" || typeof URL.createObjectURL !== "function") {
    throw routeBError("mse-unavailable", "MediaSource or ManagedMediaSource is unavailable");
  }
  const videoType = "video/mp4; codecs=\"" + info.videoCodec + "\"";
  const audioType = "audio/mp4; codecs=\"" + info.audioCodec + "\"";
  if (!Ctor.isTypeSupported(videoType) || !Ctor.isTypeSupported(audioType)) {
    throw routeBError("mse-codec-unsupported", "The browser does not support the exact normalized video/audio codec strings");
  }

  const mediaSource = new Ctor();
  const objectURL = URL.createObjectURL(mediaSource);
  const previousSrc = video.currentSrc || video.src || "";
  const previousTime = Number(video.currentTime) || 0;
  const sourceOpen = waitRouteEvent(mediaSource, "sourceopen", 12000);
  let installed = false;
  try {
    if (activeFirstGopURL) {
      try { URL.revokeObjectURL(activeFirstGopURL); } catch {}
      activeFirstGopURL = "";
    }
    video.pause();
    video.src = objectURL;
    video.load();
    await sourceOpen;
    const videoBuffer = mediaSource.addSourceBuffer(videoType);
    const audioBuffer = mediaSource.addSourceBuffer(audioType);
    const metadataWait = waitRouteEvent(video, "loadedmetadata", 15000).then(() => ({ ok: true }), error => ({ ok: false, error }));
    const frameWait = waitRouteEvent(video, "loadeddata", 15000).then(() => ({ ok: true }), error => ({ ok: false, error }));
    await appendFMP4Buffer(videoBuffer, videoInit);
    await appendFMP4Buffer(audioBuffer, audioInit);
    emit("playback.cenc.route-b.b1.init-appended", "info", {
      videoCodec: info.videoCodec, audioCodec: info.audioCodec,
      videoInitBytes: videoInit.byteLength, audioInitBytes: audioInit.byteLength,
      audioEditListRetained: true, timestampOffsetChanged: false, appendWindowChanged: false
    });
    await appendFMP4Buffer(videoBuffer, videoSegment);
    await appendFMP4Buffer(audioBuffer, audioSegment);
    const metadataResult = await metadataWait;
    if (!metadataResult.ok) throw metadataResult.error;
    const frameResult = await frameWait;
    if (!frameResult.ok) throw frameResult.error;
    let playingEvent = false;
    let playErrorName = "";
    const playingWait = waitRouteEvent(video, "playing", 6000).then(() => true, () => false);
    try { await video.play(); } catch (error) { playErrorName = String(error && error.name || "PlayError"); }
    playingEvent = await playingWait;
    installed = true;
    activeFirstGopURL = objectURL;
    video.addEventListener("loadstart", () => {
      if (activeFirstGopURL === objectURL && video.currentSrc && video.currentSrc !== objectURL) {
        try { URL.revokeObjectURL(objectURL); } catch {}
        activeFirstGopURL = "";
      }
    });
    emit("playback.cenc.route-b.b1.first-frame-ready", "info", {
      loadedmetadata: true, loadeddata: true, videoReadyState: Number(video.readyState),
      videoBufferedRanges: video.buffered ? video.buffered.length : 0,
      audioBufferedRanges: audioBuffer.buffered ? audioBuffer.buffered.length : 0,
      playingEvent, playErrorName, audioSamples: Number(gop.audioSamples) || 0, playbackProven: false
    });
    return {
      ok: true, verdictCode: "B1_FIRST_GOP_APPENDED_FIRST_FRAME_READY",
      firstFrameReady: true, playingEvent, playErrorName, playbackProven: false,
      videoCodec: info.videoCodec, audioCodec: info.audioCodec,
      videoSamples: Number(gop.videoSamples) || 0, audioSamples: Number(gop.audioSamples) || 0,
      rangeRequests: state.rangeRequests, rangeBytes: state.rangeBytes, totalBytes: state.totalBytes
    };
  } catch (error) {
    try { video.pause(); } catch {}
    if (previousSrc && previousSrc !== objectURL) {
      video.src = previousSrc;
      video.load();
      if (previousTime > 0) {
        const restoreTime = () => { try { video.currentTime = previousTime; } catch {} video.removeEventListener("loadedmetadata", restoreTime); };
        video.addEventListener("loadedmetadata", restoreTime);
      }
    } else {
      video.removeAttribute("src");
      video.load();
    }
    throw error;
  } finally {
    if (!installed) { try { URL.revokeObjectURL(objectURL); } catch {} }
  }
}

export async function runRouteBFirstGop(video, input, onDiagnostic = () => {}) {
  if (!video || typeof video.load !== "function" || typeof video.addEventListener !== "function") {
    throw routeBError("invalid-video-element", "An HTMLVideoElement is required for Route B first-GOP validation");
  }
  return runRouteBPreflight(input, onDiagnostic, { firstGopVideo: video });
}
export async function runRouteBPreflight(input, onDiagnostic = () => {}, options = {}) {
  if (diagnosticInFlight) throw routeBError("preflight-busy", "A Route B preflight is already running");
  diagnosticInFlight = true;
  const state = {
    totalBytes: 0,
    rangeRequests: 0,
    rangeBytes: 0,
    cacheBytes: 0,
    rangeCache: new Map(),
    lastFailureClass: "",
    api: null,
    layoutId: "",
    leaseId: "",
    previousFetchCallback: undefined,
    fetchCallback: null,
    touchedBuffers: []
  };
  const emit = (event, level, detail) => emitSafely(onDiagnostic, event, level, detail);
  let mediaHost = "";
  try {
    const url = new URL(String(input && input.url || ""));
    if (url.protocol !== "https:" || url.username || url.password) {
      throw routeBError("unsafe-media-url", "Media URL must be HTTPS without user information");
    }
    mediaHost = url.hostname;
    const keyHex = String(input && input.keyHex || "");
    if (!/^[a-fA-F0-9]{32}$/.test(keyHex)) {
      throw routeBError("clear-key-unavailable", "The current playback does not hold a valid 16-byte ClearKey");
    }

    const fetchRange = async (offsetValue, countValue) => {
      const offset = Number(offsetValue), count = Number(countValue);
      if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(count) || offset < 0 || count <= 0 ||
          count > ROUTE_B_LIMITS.maxSingleRange || offset > Number.MAX_SAFE_INTEGER - count) {
        throw routeBError("range-request-out-of-bounds", "Range request is outside the diagnostic bounds");
      }
      if (state.totalBytes && offset + count > state.totalBytes) {
        throw routeBError("range-request-out-of-bounds", "Range request exceeds the reported media length");
      }
      const cacheKey = String(offset) + ":" + String(count);
      if (state.rangeCache.has(cacheKey)) { const cached = state.rangeCache.get(cacheKey).slice(); state.touchedBuffers.push(cached); return cached; }
      if (state.rangeRequests >= ROUTE_B_LIMITS.maxRequests) {
        throw routeBError("range-request-budget-exceeded", "Route B exceeded the Range request limit");
      }
      if (state.rangeBytes + count > ROUTE_B_LIMITS.maxRangeBytes) {
        throw routeBError("range-byte-budget-exceeded", "Route B exceeded the Range byte budget");
      }
      state.rangeRequests++;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const response = await fetch(url.href, {
          method: "GET", mode: "cors", credentials: "omit", cache: "no-store",
          referrerPolicy: "no-referrer",
          headers: { Range: "bytes=" + offset + "-" + (offset + count - 1) },
          signal: controller.signal
        });
        if (response.status !== 206) {
          try { await response.body?.cancel(); } catch {}
          state.lastFailureClass = response.status === 403 ? "upstream-http-403" :
            response.status === 416 ? "range-not-satisfiable" :
            response.status === 200 ? "range-not-honored" : "upstream-http-error";
          throw routeBError(state.lastFailureClass, "Upstream did not return HTTP 206 Partial Content", response.status);
        }
        const contentRange = parseContentRange(response.headers.get("content-range"));
        if (!contentRange) {
          try { await response.body?.cancel(); } catch {}
          state.lastFailureClass = "content-range-not-exposed-or-invalid";
          throw routeBError(state.lastFailureClass, "Content-Range was not exposed as a valid header");
        }
        if (contentRange.start !== offset || contentRange.end !== offset + count - 1) {
          try { await response.body?.cancel(); } catch {}
          state.lastFailureClass = "content-range-mismatch";
          throw routeBError(state.lastFailureClass, "Content-Range does not match the requested byte range");
        }
        if (state.totalBytes && state.totalBytes !== contentRange.total) {
          try { await response.body?.cancel(); } catch {}
          state.lastFailureClass = "media-length-changed";
          throw routeBError(state.lastFailureClass, "Upstream media length changed between Range requests");
        }
        state.totalBytes = contentRange.total;
        const bytes = await readBoundedResponseBody(response, count);
        state.touchedBuffers.push(bytes);
        state.rangeBytes += bytes.byteLength;
        if (state.cacheBytes + bytes.byteLength <= ROUTE_B_LIMITS.maxRangeBytes) {
          state.rangeCache.set(cacheKey, bytes.slice());
          state.cacheBytes += bytes.byteLength;
        }
        return bytes;
      } catch (error) {
        if (error && error.routeBFailureClass) throw error;
        state.lastFailureClass = error && error.name === "AbortError" ? "range-timeout" :
          error && error.name === "TypeError" ? "cors-or-network-failure" : "range-fetch-failed";
        throw routeBError(state.lastFailureClass, "Browser could not read the upstream Range response");
      } finally {
        clearTimeout(timer);
        controller.abort();
      }
    };

    const oneByte = await fetchRange(0, 1);
    oneByte.fill(0);
    emit("playback.cenc.route-b.range-probe", "info", {
      mediaHost, httpStatus: 206, rangeHonored: true, contentRangeReadable: true,
      totalBytes: state.totalBytes, rangeRequests: state.rangeRequests, rangeBytes: state.rangeBytes,
      maxRangeRequests: ROUTE_B_LIMITS.maxRequests, maxRangeBytes: ROUTE_B_LIMITS.maxRangeBytes
    });

    let metadata = null;
    try {
      metadata = await probeDirectMediaMetadata(url.href, {
        timeoutMs: 4500, maxMoovBytes: ROUTE_B_LIMITS.maxMetadataMoovBytes
      });
    } catch (error) {
      metadata = { ok: false, failureClass: "metadata-probe-exception", errorName: String(error && error.name || "Error") };
    }
    const videoCodec = metadata && metadata.ok && metadata.videoCodecString
      ? String(metadata.videoCodecString) : "";
    const audioCodec = metadata && metadata.ok && metadata.audioCodecString
      ? String(metadata.audioCodecString) : "";
    emit(metadata && metadata.ok ? "playback.cenc.route-b.metadata" : "playback.cenc.route-b.metadata-incomplete",
      metadata && metadata.ok ? "info" : "warn", {
        mediaHost, ok: !!(metadata && metadata.ok),
        failureClass: String(metadata && metadata.failureClass || ""),
        totalBytesMatches: Number(metadata && metadata.totalBytes || 0) === state.totalBytes,
        moovSize: Number(metadata && metadata.moovSize || 0) || null,
        hvcCValid: !!(metadata && metadata.hvcCValid),
        videoCodec: videoCodec.slice(0, 80), audioCodec: audioCodec.slice(0, 40),
        audioProtectionState: String(metadata && metadata.audioProtectionState || "unknown")
      });

    const mseSupport = summarizeMseSupport(
      typeof MediaSource === "undefined" ? null : MediaSource, videoCodec, audioCodec
    );
    emit("playback.cenc.route-b.mse-capability", "info", Object.assign({ mediaHost }, mseSupport));

    state.api = await ensureCencWasm();
    state.previousFetchCallback = globalThis.__BXG_CENC_FETCH_RANGE;
    state.fetchCallback = async (_id, offset, count) => fetchRange(Number(offset), Number(count));
    globalThis.__BXG_CENC_FETCH_RANGE = state.fetchCallback;
    state.layoutId = "route-b-" + (typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
    state.leaseId = "lease-" + (typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
    emit("playback.cenc.route-b.wasm-start", "info", {
      mediaHost, cencWasmReady: true, cencRangeApiReady: true,
      maxSingleRangeBytes: ROUTE_B_LIMITS.maxSingleRange
    });
    const openedRaw = await state.api.open(
      state.layoutId, state.totalBytes, keyHex, Date.now() + 120000, state.leaseId
    );
    const opened = typeof openedRaw === "string" ? JSON.parse(openedRaw) : openedRaw;
    if (!opened || opened.protected !== true) {
      throw routeBError("cenc-layout-not-protected", "CENC parser did not find a protected layout");
    }
    emit("playback.cenc.route-b.layout-opened", "info", {
      mediaHost, protectedLayout: true, layoutCached: !!opened.cached,
      rangeRequests: state.rangeRequests, rangeBytes: state.rangeBytes,
      totalBytes: state.totalBytes, playbackProven: false
    });

    if (options && options.firstGopVideo) {
      return await appendAndPlayFirstGop(options.firstGopVideo, state, {url:url.href,mediaHost}, emit);
    }

    const mdat = await findFirstMdatPayload(fetchRange, state.totalBytes);
    if (!mdat) throw routeBError("mp4-mdat-not-found", "No top-level mdat box was found");
    let mediaWindowsTried = 0, changedByteCount = 0, firstChangedWindow = -1;
    let mediaBytesRead = 0, decryptCallAccepted = false;
    for (let index = 0; index < ROUTE_B_LIMITS.maxMediaWindows; index++) {
      const start = mdat.payloadOffset + index * ROUTE_B_LIMITS.mediaWindowBytes;
      if (start >= mdat.end) break;
      const count = Math.min(ROUTE_B_LIMITS.mediaWindowBytes, mdat.end - start);
      const cipherBytes = await fetchRange(start, count);
      const originalBytes = cipherBytes.slice();
      state.touchedBuffers.push(cipherBytes, originalBytes);
      mediaWindowsTried++;
      mediaBytesRead += cipherBytes.length;
      const accepted = state.api.decrypt(state.layoutId, start, cipherBytes, state.leaseId);
      decryptCallAccepted = decryptCallAccepted || accepted === true;
      let changed = 0;
      for (let i = 0; i < cipherBytes.length; i++) if (cipherBytes[i] !== originalBytes[i]) changed++;
      changedByteCount += changed;
      if (changed > 0 && firstChangedWindow < 0) firstChangedWindow = index;
      originalBytes.fill(0);
      if (changed > 0) break;
    }
    emit(changedByteCount > 0 ? "playback.cenc.route-b.decrypt-window" : "playback.cenc.route-b.decrypt-window-no-change",
      changedByteCount > 0 ? "info" : "warn", {
        mediaHost, mdatLocated: true, mediaWindowsTried, mediaBytesRead,
        decryptCallAccepted, changedByteCount, firstChangedWindow,
        statement: changedByteCount > 0
          ? "WASM changed bytes inside an mdat window; this does not prove plaintext correctness or playback"
          : "No changed bytes were observed in the bounded mdat windows; no decryption conclusion",
        playbackProven: false
      });

    const verdictCode = changedByteCount > 0
      ? "RANGE_AND_CENC_LAYOUT_PASS_DECRYPT_WINDOW_TOUCHED"
      : "RANGE_AND_LAYOUT_PASS_SAMPLE_INTERSECTION_UNCONFIRMED";
    return {
      ok: changedByteCount > 0, verdictCode,
      rangeReadable: true, cencWasmReady: true, protectedLayoutOpened: true,
      mediaWindowsTried, mediaBytesRead, changedByteCount, mseSupport,
      rangeRequests: state.rangeRequests, rangeBytes: state.rangeBytes,
      totalBytes: state.totalBytes, playbackProven: false
    };
  } catch (error) {
    const failureClass = String(error && error.routeBFailureClass || state.lastFailureClass || "route-b-preflight-failed");
    const httpStatus = Number(error && error.routeBHttpStatus || 0) || null;
    emit("playback.cenc.route-b.failed", "error", {
      mediaHost, failureClass, errorName: String(error && error.name || "Error"),
      httpStatus, rangeRequests: state.rangeRequests, rangeBytes: state.rangeBytes,
      totalBytes: state.totalBytes || null, playbackProven: false
    });
    return {
      ok: false,
      verdictCode: failureClass === "cors-or-network-failure" || failureClass === "content-range-not-exposed-or-invalid"
        ? "BLOCKED_DIRECT_RANGE_READ" : failureClass.indexOf("range-") === 0 || failureClass.indexOf("upstream-") === 0
          ? "BLOCKED_DIRECT_RANGE_READ" : "ROUTE_B_PREFLIGHT_FAILED",
      failureClass, httpStatus,
      rangeRequests: state.rangeRequests, rangeBytes: state.rangeBytes,
      totalBytes: state.totalBytes || null, playbackProven: false
    };
  } finally {
    if (state.api && state.layoutId && state.leaseId) {
      try { state.api.release(state.layoutId, state.leaseId); } catch {}
    }
    if (globalThis.__BXG_CENC_FETCH_RANGE === state.fetchCallback) {
      if (typeof state.previousFetchCallback === "function") {
        globalThis.__BXG_CENC_FETCH_RANGE = state.previousFetchCallback;
      } else {
        delete globalThis.__BXG_CENC_FETCH_RANGE;
      }
    }
    for (const bytes of state.touchedBuffers) {
      try { bytes.fill(0); } catch {}
    }
    for (const bytes of state.rangeCache.values()) {
      try { bytes.fill(0); } catch {}
    }
    state.rangeCache.clear();
    diagnosticInFlight = false;
  }
}
