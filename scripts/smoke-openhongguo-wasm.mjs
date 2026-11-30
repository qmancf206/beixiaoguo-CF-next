import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { webcrypto } from "node:crypto";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

async function main() {
  await import(pathToFileURL(resolve("public/assets/wasm_exec.js")).href);
  if (typeof globalThis.Go !== "function") throw new Error("wasm_exec.js did not expose Go");
  const bytes = await readFile(resolve("public/assets/openhongguo.wasm"));
  let readyResolve;
  let readyReject;
  const ready = new Promise((resolve, reject) => { readyResolve = resolve; readyReject = reject; });
  const timer = setTimeout(() => readyReject(new Error("SDK WASM readiness timed out")), 10000);
  globalThis.__BXG_OPENHONGGUO_READY_CALLBACK = () => readyResolve();
  try {
    const go = new globalThis.Go();
    const result = await WebAssembly.instantiate(bytes, go.importObject);
    const instance = result instanceof WebAssembly.Instance ? result : result.instance;
    go.run(instance).catch((error) => readyReject(error));
    await ready;
    const factory = globalThis.__BXG_OPENHONGGUO;
    if (!factory || typeof factory.newClient !== "function") throw new Error("SDK WASM client factory missing");
    const calls = [];
    const bridge = factory.newClient({
      transport: async (request) => { calls.push(request); throw new Error("unexpected network request during client creation"); },
      profile: { load: async () => null, save: async () => {}, reset: async () => {} },
      options: JSON.stringify({ deviceResets: 0 }),
    });
    if (!bridge || typeof bridge.call !== "function") throw new Error("SDK bridge creation failed");
    let rejected = false;
    try { await bridge.call("unknown-smoke-method", "[]"); }
    catch (error) { rejected = /unknown SDK method/.test(String(error && error.message)); }
    if (!rejected || calls.length !== 0) throw new Error("SDK bridge contract failed");
    process.stdout.write("openhongguo SDK WASM smoke test passed; " + bytes.byteLength + " bytes; client creation made no requests.\n");
    process.exit(0);
  } finally {
    clearTimeout(timer);
    delete globalThis.__BXG_OPENHONGGUO_READY_CALLBACK;
  }
}

main().catch((error) => {
  process.stderr.write("openhongguo SDK WASM smoke test failed: " + String(error && error.message ? error.message : error) + "\n");
  process.exit(1);
});
