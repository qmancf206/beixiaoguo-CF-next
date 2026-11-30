import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, mkdir, writeFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildStaticSite } from "../scripts/build-static.mjs";
import { createBrowserTransport, normalizeBrowserProfile } from "../assets/openhongguo-runtime.js";
import { listFavorites, isFavorite, toggleFavorite, listHistory, recordHistory, clearHistory } from "../assets/local-data.js";
import { buildClearKeyResponse } from "../assets/clear-key.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await readFile(new URL("../assets/app.js", import.meta.url), "utf8");
const runtime = await readFile(new URL("../assets/openhongguo-runtime.js", import.meta.url), "utf8");

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

test("main page is an anonymous browser client, not a manual URL diagnostic form", () => {
  assert.match(html, /贝小果 · 匿名短剧客户端/);
  assert.match(html, /id="load-discover"/);
  assert.match(html, /id="search-form"/);
  assert.match(html, /id="library-view"/);
  assert.doesNotMatch(html, /textarea|type=["']password["']|batch-media-urls|run-all/);
  assert.match(app, /callSDK\("discover"/);
  assert.match(app, /callSDK\("search"/);
  assert.match(app, /callSDK\("listEpisodes"/);
  assert.match(app, /callSDK\("resolvePlayback"/);
  assert.match(app, /recordHistory\(activeSeries, episode\)/);
  assert.doesNotMatch(app, /console\.(?:log|info|warn|error)/);
});

test("browser transport relies on browser cookies, omits forbidden request headers and caps bodies", async () => {
  let seenURL;
  let seenInit;
  const fetchMock = async (url, init) => {
    seenURL = url;
    seenInit = init;
    return new Response(new Uint8Array([1, 2, 3]), {
      status: 200,
      headers: { "content-type": "application/json", "content-encoding": "gzip", "content-length": "3" },
    });
  };
  const transport = createBrowserTransport(fetchMock);
  const response = await transport({
    method: "GET", url: "https://api.example.test/read",
    headers: { Cookie: "must-not-be-set", Accept: "application/json", "X-Sample": "yes" },
    body: new Uint8Array([99]),
  });
  assert.equal(seenURL, "https://api.example.test/read");
  assert.equal(seenInit.credentials, "include");
  assert.equal(seenInit.body, undefined);
  assert.equal(seenInit.headers.Cookie, undefined);
  assert.equal(seenInit.headers.Accept, "application/json");
  assert.equal(response.status, 200);
  assert.deepEqual(Array.from(response.body), [1, 2, 3]);
  assert.equal(response.headers["content-encoding"], undefined);
  assert.equal(response.headers["content-length"], undefined);
  assert.equal(response.headers["content-type"], "application/json");
});

test("browser transport aborts oversized responses and reports fetch failures", async () => {
  const over = createBrowserTransport(async () => new Response(new Uint8Array([1, 2, 3, 4])), { maxResponseBytes: 3 });
  await assert.rejects(() => over({ method: "GET", url: "https://api.example.test", headers: {} }), /16 MiB/);
  const failed = createBrowserTransport(async () => { throw new TypeError("network error"); });
  await assert.rejects(() => failed({ method: "GET", url: "https://api.example.test", headers: {} }), /浏览器未能读取上游响应/);
});

test("browser profile storage marks browser-managed cookies without repeating registration", () => {
  const before = normalizeBrowserProfile(JSON.stringify({ cdid: "local-random-id", device_id_str: "100", install_id_str: "200" }));
  const profile = JSON.parse(before);
  assert.equal(profile.device_id_str, "100");
  assert.equal(profile.install_id_str, "200");
  assert.equal(profile.ttreq, "__bxg_browser_managed_cookie__");
  const existing = normalizeBrowserProfile(JSON.stringify({ device_id_str: "100", install_id_str: "200", ttreq: "already-set" }));
  assert.equal(JSON.parse(existing).ttreq, "already-set");
  assert.match(runtime, /indexedDBImpl\.open/);
  assert.match(runtime, /deviceResets/);
});

test("favorites and history are local, bounded and de-duplicate episode entries", () => {
  const storage = new MemoryStorage();
  const series = { id: "10001", title: "示例短剧", cover_url: "https://img.example.test/c.jpg", episode_count: 12, description: "简介" };
  assert.equal(toggleFavorite(series, storage).favorite, true);
  assert.equal(isFavorite("10001", storage), true);
  assert.equal(listFavorites(storage).length, 1);
  assert.equal(toggleFavorite(series, storage).favorite, false);
  assert.equal(listFavorites(storage).length, 0);
  recordHistory(series, { id: "ep-1", number: 1, title: "第一集" }, storage, 10);
  recordHistory(series, { id: "ep-1", number: 1, title: "第一集" }, storage, 20);
  recordHistory(series, { id: "ep-2", number: 2, title: "第二集" }, storage, 30);
  assert.equal(listHistory(storage).length, 2);
  assert.equal(listHistory(storage)[0].episode_id, "ep-2");
  assert.equal(listHistory(storage)[1].watched_at, 20);
  assert.equal(Object.hasOwn(listHistory(storage)[0], "playback_url"), false);
  clearHistory(storage);
  assert.equal(listHistory(storage).length, 0);
});

test("ClearKey response maps requested KIDs to the SDK-derived in-memory key", () => {
  const kid = "AQIDBAUGBwgJCgsMDQ4PEA";
  const keyHex = "00112233445566778899aabbccddeeff";
  const response = JSON.parse(new TextDecoder().decode(buildClearKeyResponse(JSON.stringify({ kids: [kid], type: "temporary" }), keyHex)));
  assert.equal(response.type, "temporary");
  assert.equal(response.keys.length, 1);
  assert.equal(response.keys[0].kid, kid);
  assert.equal(response.keys[0].kty, "oct");
  const key = Buffer.from(response.keys[0].k.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  assert.equal(key.toString("hex"), keyHex);
  assert.throws(() => buildClearKeyResponse('{"kids":[]}', keyHex), /KID/);
  assert.throws(() => buildClearKeyResponse('{"kids":["AQID"]}', "bad"), /16 bytes/);
});

test("static build ships only browser client files, not old diagnostics or source docs", async () => {
  const temp = await mkdtemp(join(tmpdir(), "bxg-client-build-"));
  try {
    const paths = [
      "index.html", "assets/app.js", "assets/client.css", "assets/local-data.js",
      "assets/openhongguo-runtime.js", "assets/clear-key.js", "assets/cenc-runtime.js",
    ];
    for (const path of paths) {
      const target = join(temp, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, await readFile(join(root, path)));
    }
    await mkdir(join(temp, "assets"), { recursive: true });
    await writeFile(join(temp, "assets", "probe.js"), "should-not-ship");
    const output = await buildStaticSite({ rootDir: temp, outDir: join(temp, "dist") });
    const shipped = [];
    async function walk(dir, prefix = "") {
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        const relative = prefix ? prefix + "/" + entry.name : entry.name;
        if (entry.isDirectory()) await walk(join(dir, entry.name), relative);
        else shipped.push(relative);
      }
    }
    await walk(output);
    assert.deepEqual(shipped.sort(), paths.slice().sort());
    assert.equal(shipped.some((path) => /probe|README|HANDOFF|tests/.test(path)), false);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
