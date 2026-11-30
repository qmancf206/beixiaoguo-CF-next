const PROFILE_DB = "bxg-next-local";
const PROFILE_STORE = "sdk";
const PROFILE_KEY = "anonymous-profile";
const COOKIE_SENTINEL = "__bxg_browser_managed_cookie__";
const MAX_RESPONSE_BYTES = 16 * 1024 * 1024;

let runtimePromise = null;

export function normalizeBrowserProfile(rawProfile) {
  const profile = JSON.parse(String(rawProfile));
  if (profile && profile.device_id_str && profile.install_id_str && !profile.ttreq) {
    profile.ttreq = COOKIE_SENTINEL;
  }
  return JSON.stringify(profile);
}

function openProfileDB(indexedDBImpl = globalThis.indexedDB) {
  if (!indexedDBImpl) return Promise.reject(new Error("此浏览器不支持 IndexedDB，无法保存匿名设备状态。"));
  return new Promise((resolve, reject) => {
    const request = indexedDBImpl.open(PROFILE_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROFILE_STORE)) db.createObjectStore(PROFILE_STORE, { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("打开本地匿名状态失败。"));
    request.onblocked = () => reject(new Error("本地匿名状态数据库正在被其他页面占用。"));
  });
}

export function createIndexedDBProfileStore(options = {}) {
  const indexedDBImpl = options.indexedDBImpl || globalThis.indexedDB;
  let dbPromise;
  const db = () => dbPromise || (dbPromise = openProfileDB(indexedDBImpl));
  return {
    load: async () => {
      const handle = await db();
      return new Promise((resolve, reject) => {
        const tx = handle.transaction(PROFILE_STORE, "readonly");
        const req = tx.objectStore(PROFILE_STORE).get(PROFILE_KEY);
        req.onsuccess = () => resolve(req.result ? req.result.value : null);
        req.onerror = () => reject(req.error || new Error("读取本地匿名状态失败。"));
      });
    },
    save: async (rawProfile) => {
      const handle = await db();
      const value = normalizeBrowserProfile(rawProfile);
      return new Promise((resolve, reject) => {
        const tx = handle.transaction(PROFILE_STORE, "readwrite");
        tx.objectStore(PROFILE_STORE).put({ key: PROFILE_KEY, value });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error("保存本地匿名状态失败。"));
        tx.onabort = () => reject(tx.error || new Error("保存本地匿名状态失败。"));
      });
    },
    reset: async () => {
      const handle = await db();
      return new Promise((resolve, reject) => {
        const tx = handle.transaction(PROFILE_STORE, "readwrite");
        tx.objectStore(PROFILE_STORE).delete(PROFILE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error("清除本地匿名状态失败。"));
        tx.onabort = () => reject(tx.error || new Error("清除本地匿名状态失败。"));
      });
    },
  };
}

async function readResponseLimited(response, maxBytes) {
  if (!response.body) return new Uint8Array(0);
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > maxBytes) {
        await reader.cancel("API response size limit exceeded").catch(() => {});
        throw new Error("上游接口返回超过 16 MiB，已中止读取。");
      }
      chunks.push(part.value);
    }
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export function createBrowserTransport(fetchImpl = globalThis.fetch, options = {}) {
  const timeoutMs = options.timeoutMs || 30000;
  const maxBytes = options.maxResponseBytes || MAX_RESPONSE_BYTES;
  if (typeof fetchImpl !== "function") throw new TypeError("Fetch is unavailable");
  return async function transport(request) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = {};
      for (const [name, value] of Object.entries(request.headers || {})) {
        const lower = name.toLowerCase();
        if (lower === "cookie" || lower === "host" || lower === "content-length" ||
            lower === "origin" || lower === "referer" || lower.startsWith("sec-")) continue;
        headers[name] = value;
      }
      const method = String(request.method || "GET").toUpperCase();
      const init = {
        method,
        headers,
        credentials: "include",
        redirect: "follow",
        cache: "no-store",
        signal: controller.signal,
      };
      if (method !== "GET" && method !== "HEAD") init.body = request.body || new Uint8Array(0);
      const response = await fetchImpl(request.url, init);
      const body = await readResponseLimited(response, maxBytes);
      const responseHeaders = {};
      response.headers.forEach((value, name) => { responseHeaders[name.toLowerCase()] = value; });
      // Browser Fetch exposes the decompressed body; do not let Go try to gunzip it again.
      delete responseHeaders["content-encoding"];
      delete responseHeaders["content-length"];
      return { status: response.status, headers: responseHeaders, cookies: {}, body };
    } catch (error) {
      if (error && error.name === "AbortError") throw new Error("上游请求超时（30 秒）。");
      if (error instanceof TypeError) throw new Error("浏览器未能读取上游响应；请检查网络、TLS 或接口跨域许可。");
      throw error;
    } finally {
      clearTimeout(timer);
    }
  };
}

async function ensureWasmRuntime() {
  if (!runtimePromise) {
    runtimePromise = (async () => {
      if (typeof globalThis.Go !== "function") {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = new URL("./wasm_exec.js", import.meta.url).href;
          script.async = true;
          script.onload = resolve;
          script.onerror = () => reject(new Error("加载 Go WebAssembly 运行时失败。"));
          document.head.append(script);
        });
      }
      if (typeof globalThis.Go !== "function") throw new Error("Go WebAssembly 运行时没有初始化。");
      const response = await fetch(new URL("./openhongguo.wasm", import.meta.url), { credentials: "omit", cache: "no-store" });
      if (!response.ok) throw new Error("SDK WASM 资源加载失败（HTTP " + response.status + "）。");
      const bytes = await response.arrayBuffer();
      let readyResolve;
      let readyReject;
      const ready = new Promise((resolve, reject) => { readyResolve = resolve; readyReject = reject; });
      const timer = setTimeout(() => readyReject(new Error("SDK WASM 初始化超时。")), 10000);
      globalThis.__BXG_OPENHONGGUO_READY_CALLBACK = () => readyResolve();
      try {
        const go = new globalThis.Go();
        const instantiated = await WebAssembly.instantiate(bytes, go.importObject);
        const instance = instantiated instanceof WebAssembly.Instance ? instantiated : instantiated.instance;
        const running = go.run(instance);
        running.catch(() => readyReject(new Error("SDK WASM 运行时意外退出。")));
        await ready;
        if (!globalThis.__BXG_OPENHONGGUO || typeof globalThis.__BXG_OPENHONGGUO.newClient !== "function") {
          throw new Error("SDK WASM 未暴露客户端工厂。");
        }
        return globalThis.__BXG_OPENHONGGUO;
      } catch (error) {
        runtimePromise = null;
        throw error;
      } finally {
        clearTimeout(timer);
        delete globalThis.__BXG_OPENHONGGUO_READY_CALLBACK;
      }
    })();
  }
  return runtimePromise;
}

export async function createOpenHongguoClient(options = {}) {
  const wasm = await ensureWasmRuntime();
  const bridge = wasm.newClient({
    transport: createBrowserTransport(options.fetchImpl || globalThis.fetch, options.transportOptions),
    profile: createIndexedDBProfileStore({ indexedDBImpl: options.indexedDBImpl }),
    options: JSON.stringify({
      apiOrigin: options.apiOrigin || "",
      registerOrigin: options.registerOrigin || "",
      distributionOrigin: options.distributionOrigin || "",
      deviceResets: 0,
    }),
  });
  if (!bridge || typeof bridge.call !== "function") {
    throw new Error(bridge && bridge.error ? bridge.error : "创建匿名 SDK 客户端失败。");
  }
  return {
    call: async (method, args = []) => {
      let result;
      try {
        result = await bridge.call(String(method), JSON.stringify(args));
      } catch (error) {
        const code = error && error.code ? String(error.code) + ": " : "";
        throw new Error(code + String(error && error.message ? error.message : error));
      }
      if (typeof result !== "string") return result;
      try { return JSON.parse(result); }
      catch { throw new Error("SDK 返回了无法解析的结果。"); }
    },
  };
}
