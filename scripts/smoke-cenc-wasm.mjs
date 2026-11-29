import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { webcrypto } from "node:crypto";

if (!globalThis.crypto) globalThis.crypto = webcrypto;
const root = process.cwd();
const wasmPath = resolve(root, "dist", "assets", "cenc.wasm");
const runtimePath = resolve(root, "dist", "assets", "wasm_exec.js");

async function main() {
  await import(pathToFileURL(runtimePath).href);
  if (typeof globalThis.Go !== "function") throw new Error("wasm_exec.js did not expose Go");
  const wasmBytes = await readFile(wasmPath);
  let resolveReady;
  let rejectReady;
  const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  const timer = setTimeout(() => rejectReady(new Error("CENC WASM ready callback timed out")), 8000);
  globalThis.__BXG_CENC_READY_CALLBACK = () => resolveReady();
  try {
    const go = new globalThis.Go();
    const instantiated = await WebAssembly.instantiate(wasmBytes, go.importObject);
    const instance = instantiated instanceof WebAssembly.Instance ? instantiated : instantiated.instance;
    const running = go.run(instance);
    running.catch((error) => rejectReady(error));
    await ready;
    const api = globalThis.__BXG_CENC;
    for (const method of ["open", "decrypt", "close", "ping"]) {
      if (!api || typeof api[method] !== "function") throw new Error("CENC WASM API missing method: " + method);
    }
    if (api.ping() !== true) throw new Error("CENC WASM ping failed");
    process.stdout.write("CENC WASM bridge smoke test passed; " + wasmBytes.byteLength + " bytes.\n");
    process.exit(0);
  } finally {
    clearTimeout(timer);
    delete globalThis.__BXG_CENC_READY_CALLBACK;
  }
}

main().catch((error) => {
  process.stderr.write("CENC WASM bridge smoke test failed: " + String(error?.message || error) + "\n");
  process.exit(1);
});
