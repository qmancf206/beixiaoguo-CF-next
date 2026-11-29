const rangeFetchers = new Map();
let runtimePromise = null;
let wasmByteLength = null;

function installRangeFetcherDispatcher() {
  const dispatcher = (id, offset, count) => {
    const fetchRange = rangeFetchers.get(String(id));
    if (typeof fetchRange !== "function") {
      return Promise.reject(new Error("CENC range fetcher is not registered for this session"));
    }
    try { return Promise.resolve(fetchRange(offset, count)); }
    catch (error) { return Promise.reject(error); }
  };
  Object.defineProperty(dispatcher, "__bxgCencRangeDispatcher", { value: true });
  globalThis.__BXG_CENC_FETCH_RANGE = dispatcher;
}

async function ensureGoRuntimeScript() {
  if (typeof globalThis.Go === "function") return;
  if (typeof document === "undefined") throw new Error("Go WebAssembly runtime requires a browser document");
  const scriptUrl = new URL("./wasm_exec.js", import.meta.url).href;
  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = scriptUrl;
    script.async = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error("Unable to load the Go WebAssembly runtime script"));
    document.head.append(script);
  });
  if (typeof globalThis.Go !== "function") throw new Error("Go WebAssembly runtime script loaded without exposing Go");
}

export async function ensureCencRuntime() {
  installRangeFetcherDispatcher();
  if (!runtimePromise) {
    runtimePromise = (async () => {
      await ensureGoRuntimeScript();
      const wasmUrl = new URL("./cenc.wasm", import.meta.url);
      const response = await fetch(wasmUrl, { method: "GET", cache: "no-store", credentials: "omit" });
      if (!response.ok) throw new Error("CENC WebAssembly asset returned HTTP " + response.status);
      const wasmBytes = await response.arrayBuffer();
      if (wasmBytes.byteLength < 100000) throw new Error("CENC WebAssembly asset is unexpectedly small");
      const go = new globalThis.Go();
      let resolveReady;
      let rejectReady;
      let readyTimer;
      const ready = new Promise((resolve, reject) => {
        resolveReady = resolve;
        rejectReady = reject;
        readyTimer = setTimeout(() => reject(new Error("CENC WebAssembly API readiness timed out")), 8000);
      });
      globalThis.__BXG_CENC_READY_CALLBACK = () => {
        if (readyTimer) clearTimeout(readyTimer);
        resolveReady();
      };
      try {
        const instantiated = await WebAssembly.instantiate(wasmBytes, go.importObject);
        const instance = instantiated instanceof WebAssembly.Instance ? instantiated : instantiated.instance;
        if (!(instance instanceof WebAssembly.Instance)) throw new Error("CENC WebAssembly did not create an instance");
        const running = go.run(instance);
        running.catch((error) => {
          globalThis.__BXG_CENC_RUNTIME_ERROR = String(error?.message || error);
          if (readyTimer) clearTimeout(readyTimer);
          rejectReady(new Error("CENC WebAssembly runtime stopped unexpectedly"));
        });
        await ready;
        const api = globalThis.__BXG_CENC;
        if (!api || typeof api.open !== "function" || typeof api.decrypt !== "function" ||
            typeof api.close !== "function" || typeof api.ping !== "function") {
          throw new Error("CENC WebAssembly did not expose the expected API");
        }
        globalThis.__BXG_CENC_GO = go;
        wasmByteLength = wasmBytes.byteLength;
        return api;
      } finally {
        if (readyTimer) clearTimeout(readyTimer);
        delete globalThis.__BXG_CENC_READY_CALLBACK;
      }
    })().catch((error) => {
      runtimePromise = null;
      throw error;
    });
  }
  return runtimePromise;
}

export async function selfTestCencRuntime() {
  const api = await ensureCencRuntime();
  if (api.ping() !== true) throw new Error("CENC WebAssembly ping failed");
  return { runtimeLoaded: true, apiReady: true, pingPassed: true, wasmBytes: wasmByteLength };
}

export function registerCencRangeFetcher(sessionId, fetchRange) {
  const id = String(sessionId || "");
  if (!id || id.length > 128 || !/^[a-zA-Z0-9._:-]+$/.test(id)) throw new TypeError("Invalid CENC session ID");
  if (typeof fetchRange !== "function") throw new TypeError("CENC range fetcher must be a function");
  rangeFetchers.set(id, fetchRange);
  return () => rangeFetchers.delete(id);
}

export async function openCencSession({ id, total, keyHex, expiresAt, fetchRange }) {
  if (!Number.isSafeInteger(total) || total <= 0 || !Number.isSafeInteger(expiresAt)) {
    throw new TypeError("Invalid CENC session size or expiry");
  }
  const cleanup = registerCencRangeFetcher(id, fetchRange);
  try {
    const api = await ensureCencRuntime();
    const raw = await api.open(String(id), total, String(keyHex), expiresAt);
    return typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch (error) {
    cleanup();
    throw error;
  }
}

export async function decryptCencRange(sessionId, fileOffset, bytes) {
  if (!(bytes instanceof Uint8Array) || !Number.isSafeInteger(fileOffset) || fileOffset < 0) {
    throw new TypeError("CENC decrypt expects a Uint8Array and a non-negative safe file offset");
  }
  const api = await ensureCencRuntime();
  if (api.decrypt(String(sessionId), fileOffset, bytes) !== true) {
    throw new Error("CENC session is unavailable or the range could not be decrypted");
  }
  return bytes;
}

export async function closeCencSession(sessionId) {
  const id = String(sessionId || "");
  try { if (runtimePromise) { const api = await runtimePromise; api.close(id); } }
  finally { rangeFetchers.delete(id); }
}
