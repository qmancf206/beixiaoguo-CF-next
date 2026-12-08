import "../node_modules/openhongguo/dist/wasm_exec.js";
import cencModule from "../node_modules/openhongguo/dist/cenc.wasm";
import { watchGoRuntimeExit } from "../assets/wasm-runtime-lifecycle.js";

let cencRuntimePromise = null;
let cencRuntimeGeneration = 0;

export async function ensureCencRuntime(fetchRange) {
  if (typeof fetchRange !== "function") throw new Error("CENC range callback is required");
  if (typeof globalThis.__BXG_CENC_FETCH_RANGE !== "function") globalThis.__BXG_CENC_FETCH_RANGE = fetchRange;
  if (!cencRuntimePromise) {
    const generation = ++cencRuntimeGeneration;
    let generationPromise;
    const startupPromise = (async () => {
      if (typeof globalThis.Go !== "function") throw new Error("Go WebAssembly runtime is unavailable");
      if (!(cencModule instanceof WebAssembly.Module)) throw new Error("CENC Wasm was not loaded as a compiled module");
      const go = new globalThis.Go();
      let resolveReady, rejectReady, readyTimer;
      let readyResolved = false;
      const ready = new Promise((resolve, reject) => {
        resolveReady = resolve; rejectReady = reject;
        readyTimer = setTimeout(() => reject(new Error("CENC WebAssembly API readiness timed out")), 5000);
      });
      const readyCallback = () => {
        readyResolved = true;
        if (readyTimer) clearTimeout(readyTimer);
        resolveReady();
      };
      globalThis.__BXG_CENC_READY_CALLBACK = readyCallback;
      try {
        const instantiated = await WebAssembly.instantiate(cencModule, go.importObject);
        const instance = instantiated instanceof WebAssembly.Instance ? instantiated : instantiated.instance;
        if (!(instance instanceof WebAssembly.Instance)) throw new Error("CENC Wasm instantiation did not return an instance");
        const running = go.run(instance);
        watchGoRuntimeExit(running, (error) => {
          if (generation !== cencRuntimeGeneration || cencRuntimePromise !== generationPromise) return;
          const message = String(error && error.message || error || "Go WebAssembly runtime exited unexpectedly");
          globalThis.__BXG_CENC_RUNTIME_ERROR = message;
          if (globalThis.__BXG_CENC_GO === go) delete globalThis.__BXG_CENC_GO;
          delete globalThis.__BXG_CENC;
          cencRuntimePromise = null;
          if (!readyResolved) rejectReady(new Error("CENC WebAssembly runtime exited before readiness: " + message));
        });
        await ready;
        const api = globalThis.__BXG_CENC;
        if (!api || typeof api.open !== "function" || typeof api.decrypt !== "function" || typeof api.ping !== "function") {
          throw new Error("CENC WebAssembly did not expose its API after Go main reported ready");
        }
        globalThis.__BXG_CENC_GO = go;
        delete globalThis.__BXG_CENC_RUNTIME_ERROR;
        return api;
      } finally {
        if (readyTimer) clearTimeout(readyTimer);
        if (globalThis.__BXG_CENC_READY_CALLBACK === readyCallback) delete globalThis.__BXG_CENC_READY_CALLBACK;
      }
    })();
    generationPromise = startupPromise.catch((error) => {
      if (generation === cencRuntimeGeneration && cencRuntimePromise === generationPromise) cencRuntimePromise = null;
      throw error;
    });
    cencRuntimePromise = generationPromise;
  }
  return cencRuntimePromise;
}
