import { createHash, webcrypto } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function run(command, args, options = {}) {
  execFileSync(command, args, {
    stdio: "inherit",
    ...options
  });
}

async function main() {
  const root = resolve(".");
  const edgeRoot = resolve(root, "edge-cenc");
  const work = await mkdtemp(join(tmpdir(), "bxg-cenc-wasm-"));
  const fixtureDir = join(work, "fixtures");
  const wasmPath = join(work, "edge-cenc.wasm");
  try {
    await mkdir(fixtureDir, { recursive: true });
    run("go", ["test", "./cenc", "-run", "^TestExportWASMFixtures$", "-count=1"], {
      cwd: edgeRoot,
      env: { ...process.env, CENC_WASM_FIXTURE_DIR: fixtureDir }
    });
    run("go", ["build", "-o", wasmPath, "./wasm"], {
      cwd: edgeRoot,
      env: { ...process.env, GOOS: "js", GOARCH: "wasm" }
    });
    const runtimePath = resolve(root, "public/assets/wasm_exec.js");
    await access(runtimePath);
    await import(pathToFileURL(runtimePath).href);

    const wasmBytes = await readFile(wasmPath);
    const byId = new Map();
    const fetchCounts = new Map();
    const delayedIds = new Set();
    globalThis.__BXG_CENC_FETCH_RANGE = async (id, offset, count) => {
      const key = String(id);
      fetchCounts.set(key, (fetchCounts.get(key) || 0) + 1);
      if (delayedIds.has(key)) await new Promise(resolve => setTimeout(resolve, 12));
      const media = byId.get(key);
      const start = Number(offset), length = Number(count);
      if (!media) throw new Error("unknown fixture id");
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(length) ||
          start < 0 || length < 0 || start + length > media.length) {
        throw new Error("fixture Range out of bounds");
      }
      return Uint8Array.from(media.subarray(start, start + length));
    };

    let resolveReady, rejectReady;
    const ready = new Promise((resolve, reject) => {
      resolveReady = resolve;
      rejectReady = reject;
    });
    const timeout = setTimeout(() => rejectReady(new Error("edge-cenc WASM readiness timeout")), 10000);
    globalThis.__BXG_CENC_READY_CALLBACK = () => resolveReady();
    const go = new globalThis.Go();
    const instantiated = await WebAssembly.instantiate(wasmBytes, go.importObject);
    go.run(instantiated.instance || instantiated).catch(rejectReady);
    await ready;
    clearTimeout(timeout);

    const api = globalThis.__BXG_CENC;
    if (!api || typeof api.open !== "function" || typeof api.decrypt !== "function" ||
        typeof api.release !== "function" || typeof api.close !== "function") {
      throw new Error("edge-cenc WASM API is incomplete");
    }
    const fixtures = [
      "senc-iv8",
      "subsamples-iv8",
      "saio-tail-moov-iv8",
      "senc-iv16"
    ];
    const chunkPattern = [1, 15, 16, 17, 37, 3071, 4093, 8191, 257];
    for (const name of fixtures) {
      const encrypted = await readFile(join(fixtureDir, name + ".encrypted.mp4"));
      const native = await readFile(join(fixtureDir, name + ".native.mp4"));
      const key = (await readFile(join(fixtureDir, name + ".key.hex"), "utf8")).trim();
      const id = "equiv-" + name;
      byId.set(id, encrypted);
      const leaseId = id + "-lease";
      const rawOpened = await api.open(id, encrypted.length, key, Date.now() + 120000, leaseId);
      const opened = typeof rawOpened === "string" ? JSON.parse(rawOpened) : rawOpened;
      if (!opened || opened.protected !== true) throw new Error(name + ": WASM did not open a protected layout");

      const actual = Buffer.from(encrypted);
      let offset = 0, part = 0;
      while (offset < actual.length) {
        const length = Math.min(chunkPattern[part % chunkPattern.length], actual.length - offset);
        const chunk = Uint8Array.from(actual.subarray(offset, offset + length));
        if (!api.decrypt(id, offset, chunk, leaseId)) throw new Error(name + ": WASM decrypt rejected Range at " + offset);
        actual.set(chunk, offset);
        offset += length;
        part++;
      }
      const actualHash = sha256(actual);
      const nativeHash = sha256(native);
      if (actualHash !== nativeHash || !actual.equals(native)) {
        throw new Error(name + ": native/WASM mismatch; native=" + nativeHash + " wasm=" + actualHash);
      }
      api.release(id, leaseId);
      api.release(id, leaseId);
      byId.delete(id);
      process.stdout.write("CENC WASM equivalence PASS " + name + " bytes=" + actual.length + " sha256=" + actualHash + "\n");
    }

    const stressName = fixtures[0];
    const stressEncrypted = await readFile(join(fixtureDir, stressName + ".encrypted.mp4"));
    const stressKey = (await readFile(join(fixtureDir, stressName + ".key.hex"), "utf8")).trim();
    const stressExpiry = Date.now() + 120000;

    const baselineId = "singleflight-baseline";
    const baselineLease = baselineId + "-lease";
    byId.set(baselineId, stressEncrypted);
    fetchCounts.set(baselineId, 0);
    const baselineRaw = await api.open(baselineId, stressEncrypted.length, stressKey, stressExpiry, baselineLease);
    const baseline = typeof baselineRaw === "string" ? JSON.parse(baselineRaw) : baselineRaw;
    if (!baseline?.protected) throw new Error("singleflight baseline did not open");
    const oneOpenFetchCount = fetchCounts.get(baselineId) || 0;
    api.release(baselineId, baselineLease);
    byId.delete(baselineId);

    const sharedId = "singleflight-shared";
    const leaseA = sharedId + "-lease-a";
    const leaseB = sharedId + "-lease-b";
    byId.set(sharedId, stressEncrypted);
    fetchCounts.set(sharedId, 0);
    delayedIds.add(sharedId);
    const [rawA, rawB] = await Promise.all([
      api.open(sharedId, stressEncrypted.length, stressKey, stressExpiry, leaseA),
      api.open(sharedId, stressEncrypted.length, stressKey, stressExpiry, leaseB)
    ]);
    delayedIds.delete(sharedId);
    const openedA = typeof rawA === "string" ? JSON.parse(rawA) : rawA;
    const openedB = typeof rawB === "string" ? JSON.parse(rawB) : rawB;
    if (!openedA?.protected || !openedB?.protected) throw new Error("same-token concurrent opens did not both acquire a layout");
    const sharedFetchCount = fetchCounts.get(sharedId) || 0;
    if (sharedFetchCount !== oneOpenFetchCount) {
      throw new Error("same-token singleflight fetched " + sharedFetchCount + " ranges; expected " + oneOpenFetchCount);
    }
    if (!api.decrypt(sharedId, 0, Uint8Array.from(stressEncrypted.subarray(0, 64)), leaseA) ||
        !api.decrypt(sharedId, 0, Uint8Array.from(stressEncrypted.subarray(0, 64)), leaseB)) {
      throw new Error("same-token concurrent leases could not both decrypt");
    }
    api.release(sharedId, leaseA);
    if (api.decrypt(sharedId, 0, Uint8Array.from(stressEncrypted.subarray(0, 64)), leaseA)) {
      throw new Error("released CENC lease remained usable");
    }
    if (!api.decrypt(sharedId, 0, Uint8Array.from(stressEncrypted.subarray(0, 64)), leaseB)) {
      throw new Error("releasing one same-token lease invalidated its sibling");
    }
    api.release(sharedId, leaseB);
    api.release(sharedId, leaseB);
    byId.delete(sharedId);
    process.stdout.write("CENC WASM same-token singleflight PASS fetches=" + sharedFetchCount + "\n");

    const activeIds = [];
    for (let i = 0; i < 9; i += 1) {
      const id = "active-layout-" + i;
      const leaseId = id + "-lease";
      byId.set(id, stressEncrypted);
      const raw = await api.open(id, stressEncrypted.length, stressKey, stressExpiry, leaseId);
      const opened = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (!opened?.protected) throw new Error("active layout " + i + " did not open");
      activeIds.push({ id, leaseId });
    }
    for (const entry of activeIds) {
      if (!api.decrypt(entry.id, 0, Uint8Array.from(stressEncrypted.subarray(0, 64)), entry.leaseId)) {
        throw new Error("active layout was evicted while its lease was held: " + entry.id);
      }
    }
    for (const entry of activeIds) {
      api.release(entry.id, entry.leaseId);
      byId.delete(entry.id);
    }
    process.stdout.write("CENC WASM 9-active-layout soft-overflow PASS\n");
    process.stdout.write("CENC WASM equivalence and concurrency tests passed for " + fixtures.length + " fixtures.\n");
    await rm(work, { recursive: true, force: true });
    delete globalThis.__BXG_CENC_FETCH_RANGE;
    delete globalThis.__BXG_CENC_READY_CALLBACK;
    process.exit(0);
  } catch (error) {
    try { await rm(work, { recursive: true, force: true }); } catch {}
    process.stderr.write("CENC WASM equivalence failed: " + String(error && error.stack || error) + "\n");
    process.exit(1);
  }
}

main().catch((error) => {
  process.stderr.write("CENC WASM equivalence harness failed: " + String(error && error.stack || error) + "\n");
  process.exit(1);
});
