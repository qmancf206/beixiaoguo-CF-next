import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createBrowserTransport, normalizeBrowserProfile } from "../assets/openhongguo-runtime.js";
import { listFavorites, isFavorite, toggleFavorite, listHistory, recordHistory, clearHistory } from "../assets/local-data.js";
import { buildClearKeyResponse, probeDirectMediaCors } from "../assets/clear-key.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const mainHTML = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
const appVersion = (await readFile(new URL("../VERSION", import.meta.url), "utf8")).trim();
const mainApp = await readFile(new URL("../public/assets/app.js", import.meta.url), "utf8");
const routeBSource = await readFile(new URL("../assets/route-b.js", import.meta.url), "utf8");
const directHTML = await readFile(new URL("../public/direct.html", import.meta.url), "utf8");
const clearKeySource = await readFile(new URL("../assets/clear-key.js", import.meta.url), "utf8");
const directApp = await readFile(new URL("../assets/app.js", import.meta.url), "utf8");
const directCSS = await readFile(new URL("../assets/client.css", import.meta.url), "utf8");
const publicDirectApp = await readFile(new URL("../public/assets/direct-app.js", import.meta.url), "utf8");
const publicDirectRuntime = await readFile(new URL("../public/assets/openhongguo-runtime.js", import.meta.url), "utf8");
const runtime = await readFile(new URL("../assets/openhongguo-runtime.js", import.meta.url), "utf8");

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

test("direct-media CORS probe checks one-byte Range in CORS mode and cancels the body", async () => {
  let receivedURL="",receivedOptions=null,canceled=false;
  const probe=await probeDirectMediaCors("https://media.example.test/video.mp4?signature=must-not-be-logged",{
    timeoutMs:1000,
    fetchImpl:async (url,options)=>{
      receivedURL=url;receivedOptions=options;
      const sample=Uint8Array.from([0,0,0,24,102,116,121,112,105,115,111,109,0,0,0,0,105,115,111,50,109,112,52,49]);
      let read=false;
      return {status:206,type:"cors",url:"https://media.example.test/video.mp4?signature=must-not-be-logged",headers:{get:name=>({"content-type":"video/mp4","content-range":"bytes 0-23/24","content-length":"24","accept-ranges":"bytes"}[String(name).toLowerCase()]||null)},body:{getReader:()=>({read:async()=>{if(read)return {done:true};read=true;return {done:false,value:sample};},cancel:async()=>{canceled=true;}}),cancel:async()=>{canceled=true;}}};
    }
  });
  assert.equal(probe.corsAccessible,true);assert.equal(probe.httpStatus,206);assert.equal(probe.httpFailureClass,"http-ok");assert.equal(probe.responseHost,"media.example.test");assert.equal(probe.rangeHonored,true);assert.equal(probe.contentRange,"bytes 0-23/24");assert.equal(probe.sampleBytes,24);assert.equal(probe.firstBoxType,"ftyp");assert.equal(probe.majorBrand,"isom");assert.equal(probe.isoBmffLikely,true);
  assert.equal(receivedOptions.mode,"cors");assert.equal(receivedOptions.credentials,"omit");assert.equal(receivedOptions.referrerPolicy,"no-referrer");
  assert.equal(receivedOptions.headers.Range,"bytes=0-65535");assert.equal(receivedURL.includes("signature=must-not-be-logged"),true);
  assert.equal(JSON.stringify(probe).includes("signature"),false);assert.equal(receivedOptions.signal.aborted,true);assert.equal(canceled,true);
  const forbidden=await probeDirectMediaCors("https://media.example.test/video.mp4",{fetchImpl:async()=>({status:403,type:"cors",url:"https://edge-cdn.example.test/error.mp4?signature=secret",headers:{get:name=>name==="content-type"?"video/mp4":null},body:{cancel:async()=>{}}})});
  assert.equal(forbidden.corsAccessible,true);assert.equal(forbidden.httpStatus,403);assert.equal(forbidden.httpFailureClass,"upstream-forbidden");assert.equal(forbidden.responseHost,"edge-cdn.example.test");assert.equal(forbidden.rangeHonored,false);assert.equal(JSON.stringify(forbidden).includes("signature"),false);
  assert.match(mainHTML,/<meta name="referrer" content="no-referrer">/);
  assert.ok(mainHTML.indexOf('<meta name="referrer" content="no-referrer">') < mainHTML.indexOf('<link rel="stylesheet"'));
  assert.doesNotMatch(clearKeySource,/video[.]referrerPolicy/);
  assert.match(mainApp,/referrerPolicy:"document-no-referrer"/);
  assert.match(clearKeySource,/requestMediaKeySystemAccess/);assert.match(clearKeySource,/buildClearKeyConfiguration/);assert.match(clearKeySource,/summarizeCodecSupport/);assert.match(clearKeySource,/videoCapabilities/);assert.match(clearKeySource,/createMediaKeys/);assert.match(clearKeySource,/setMediaKeys/);
  assert.match(mainApp,/playback[.]cenc[.]eme-direct[.]init-stage/);assert.match(mainApp,/playback[.]cenc[.]eme-direct[.]initialization-failed/);assert.match(mainApp,/playback[.]cenc[.]eme-direct[.]codec-support/);
  const failed=await probeDirectMediaCors("https://media.example.test/video.mp4",{fetchImpl:async()=>{throw new TypeError("Failed to fetch");}});
  assert.equal(failed.corsAccessible,false);assert.equal(failed.failureClass,"cors-or-network-failure");
  assert.equal(JSON.stringify(failed).includes("Failed to fetch"),false);
});

test("playback settings are persisted per browser and wired to all three prefetch layers", () => {
  assert.match(mainApp, /PLAYBACK_SETTINGS_STORAGE_KEY/);
  assert.match(mainApp, /recommendedPlaybackSettings\(\)/);
  assert.match(mainApp, /playbackSettings\.browserPreloadCount/);
  assert.match(mainApp, /mediaWarmCount:settings\.mediaMode!=="edge"\?0:settings\.edgeMediaWarmCount/);
  assert.match(mainApp, /function savePlaybackSettings\(\)/);
  assert.match(mainApp, /function resetPlaybackSettings\(\)/);
  assert.match(mainHTML, /id="playback-settings-open"/);
  assert.match(mainHTML, /id="playback-settings-dialog"/);
  assert.match(mainHTML, /id="playback-settings-edge-count"/);
  assert.match(mainHTML, /id="playback-settings-media-warm"/);
  assert.match(mainHTML, /id="playback-settings-browser-count"/);
  assert.ok(mainApp.includes(`const APP_VERSION = "${appVersion}";`));
});

test("v0.1.69 modal toast, resume, episode paging, settings persistence and handoff guards are wired", () => {
  assert.equal(appVersion, "0.1.69");
  assert.match(mainHTML, /id="toast" class="toast" popover="manual"/);
  assert.match(mainHTML, /id="debug-verbosity-toggle"/);
  assert.match(mainHTML, /id="playback-settings-autoplay-next"/);
  assert.ok(mainApp.includes("=== BEIXIAOGUO DIAGNOSTIC REPORT v1 ==="));
  assert.match(mainApp, /function saveCurrentProgress\(force\)/);
  assert.match(mainApp, /function renderDetailEpisodeGrid\(episodes, activeIndex\)/);
  assert.match(mainApp, /resume-play-button/);
  assert.match(mainApp, /playbackSettings\.autoplayNext !== false/);
  assert.match(mainApp, /event\.origin !== pending\.origin/);
  assert.match(mainApp, /cancelAllPendingWebTvRequests/);
  assert.match(mainApp, /playback\.cenc\.route-b\.continuous\.backup-source/);
  assert.match(routeBSource, /if\(added===0\)return/);
  assert.match(routeBSource, /playback\.cenc\.route-b\.aborted/);
  assert.match(routeBSource, /const outerSignal/);
});

test("Route B is the default route; compatibility mode remains selectable and Route A is absent", async () => {
  assert.match(mainHTML, /id="playback-settings-media-mode"/);
  assert.match(mainHTML, /<option value="route-b" selected title=/);
  assert.match(mainHTML, /<option value="edge">/);
  assert.doesNotMatch(mainHTML, /<option value="route-b" disabled/);
  assert.doesNotMatch(mainHTML, /<option value="eme-direct"/);
  assert.match(mainApp, /mediaMode:"route-b"/);
  assert.match(mainApp, /activeRouteBContext/);
  assert.match(mainApp, /function currentRouteBDiagnosticContext\(\)/);
  assert.doesNotMatch(mainApp, /if \(!context \|\| !context\.protected\)/);
  assert.match(mainApp, /playback\.cenc\.route-b\.preflight\.clicked/);
  assert.match(mainApp, /playback\.cenc\.route-b\.b1\.clicked/);
  assert.match(mainApp, /safeRouteBErrorMessage\(error\)/);
  assert.match(mainHTML, /id="debug-route-b-preflight"/);
  assert.match(mainHTML, /id="debug-route-b-first-gop"/);
  assert.match(mainApp, /runRouteBFirstGop/);
  assert.match(mainApp, /runRouteBContinuous/);
  assert.match(mainApp, /routeBPlaybackDisposer/);
  assert.match(mainApp, /routeBStartupAbortController/);
  assert.match(mainApp, /previousRouteBStartupPromise/);
  assert.match(mainApp, /startupController\.signal/);
  assert.match(mainApp, /mediaMode:source\.mediaMode==="route-b"\?"route-b":source\.mediaMode==="edge"\?"edge":fallback\.mediaMode/);
  assert.match(mainApp, /playback\.cenc\.route-b\.b1\.start/);
  assert.match(mainApp, /playback\.cenc\.route-b\.continuous\.start/);
  assert.match(mainApp, /playback\.cenc\.route-b\.continuous\.playback-ready/);
  assert.match(mainApp, /mediaMode:"eme-direct"/);
  assert.match(mainApp, /playback\.cenc\.eme-direct\.configured/);
  assert.match(mainApp, /playback\.cenc\.eme-direct\.media-open-failed/);
  assert.match(mainApp, /playback\.cenc\.eme-direct\.cors-probe/);
  const api = await readFile(new URL("../functions/api/v1/[[path]].js", import.meta.url), "utf8");
  assert.match(api, /normalizePlaybackMediaMode/);
  assert.match(api, /buildEmeDirectPlaybackInfo/);
  assert.match(api, /EME_DIRECT_NO_STORE_HEADERS/);
});

test("main DEBUG is opt-in, with collection and server traces disabled by default", async () => {
  assert.match(mainHTML, /id="playback-settings-debug-mode"/);
  assert.match(mainHTML, /id="debug-log-button"[^>]*hidden/);
  assert.match(mainApp, /DEBUG_ENABLED_STORAGE_KEY/);
  assert.match(mainApp, /let debugEnabled=loadDebugModeEnabled\(\)/);
  assert.match(mainApp, /if\(!debugEnabled\)return;/);
  assert.match(mainApp, /headers\["X-BXG-Debug"\]="1"/);
  assert.match(mainApp, /setDebugMode\(nextDebugEnabled\)/);
  const api = await readFile(new URL("../functions/api/v1/[[path]].js", import.meta.url), "utf8");
  assert.match(api, /request\.headers\.get\("X-BXG-Debug"\) === "1"/);
  assert.match(api, /trace\.debugEnabled !== true/);
  assert.match(api, /response\.headers\.delete\("X-BXG-Debug"\)/);
});

test("main DEBUG no longer offers full-direct as a primary choice; the isolated full-direct page remains", () => {
  assert.match(mainHTML, /id="debug-log-button"/);
  assert.match(mainHTML, /id="debug-dialog"/);
  assert.doesNotMatch(mainHTML, /debug-connection-mode/);
  assert.doesNotMatch(mainHTML, /value="full-direct"/);
  assert.doesNotMatch(mainApp, /window\.location\.href = "\/direct\.html"/);
  assert.match(mainApp, /debugBundle\(\)/);
  assert.match(directHTML, /id="direct-debug-dialog"/);
});

test("full-direct page uses the browser SDK and exposes its own detailed DEBUG surface", () => {
  assert.match(directHTML, /贝小果 Next · 全直连实验/);
  assert.ok(directHTML.includes(`/assets/direct-app.js?v=${appVersion}`));
  assert.ok(directHTML.includes(`/assets/direct-client.css?v=${appVersion}`));
  assert.match(directHTML, /id="direct-debug-dialog"/);
  assert.match(directHTML, /id="direct-debug-copy"/);
  assert.match(directHTML, /id="direct-mode-select"/);
  assert.match(directHTML, /value="edge-hybrid"/);
  assert.match(directHTML, /id="direct-credentials-select"/);
  assert.match(directHTML, /id="direct-credentials-apply"/);
  assert.ok(directApp.includes("transportOptions: { credentialsMode: directCredentialsMode }"));
  assert.ok(directApp.includes("transport.credentials-mode.changed"));
  assert.ok(runtime.includes("credentialsMode"));
  assert.ok(runtime.includes("lastTransportError"));
  assert.match(directApp, /createOpenHongguoClient/);
  assert.match(directApp, /callSDK\("discover"/);
  assert.match(directApp, /callSDK\("resolvePlayback"/);
  assert.match(directApp, /event\.event \|\| "transport\.event"/);
  assert.match(directApp, /window\.unhandledrejection/);
  assert.match(directApp, /discover\.autoload\.start/);
  assert.match(directApp, /queueMicrotask\(\(\) => \{ void loadDiscover\(\{ trigger: "automatic" \}\); \}\)/);
  assert.match(directApp, /directDiagnosticAssessment\(\)/);
  assert.match(directHTML, /id="direct-debug-assessment"/);
  assert.match(runtime, /transport\.request/);
  assert.match(runtime, /transport\.response/);
  assert.match(runtime, /access-control-allow-origin/);
  assert.match(runtime, /profile\.load/);
  assert.equal(publicDirectApp, directApp);
  assert.equal(publicDirectRuntime, runtime);
  assert.ok(directCSS.length > 1000);
});

test("browser transport records request, response headers and failure details for DEBUG", async () => {
  const events = [];
  let seenURL;
  let seenInit;
  const fetchMock = async (url, init) => {
    seenURL = url;
    seenInit = init;
    return new Response(new Uint8Array([1, 2, 3]), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "content-encoding": "gzip",
        "content-length": "3",
        "access-control-allow-origin": "https://client.example.test",
        "access-control-allow-credentials": "true",
        "content-range": "bytes 0-2/3"
      },
    });
  };
  const transport = createBrowserTransport(fetchMock, { onEvent: (event) => events.push(event) });
  const response = await transport({
    method: "GET",
    url: "https://api.example.test/read?device_id=123&iid=456",
    headers: { Cookie: "must-not-be-set", Accept: "application/json", "X-Sample": "yes" },
    body: new Uint8Array([99]),
  });
  assert.equal(seenURL, "https://api.example.test/read?device_id=123&iid=456");
  assert.equal(seenInit.credentials, "include");
  assert.equal(seenInit.body, undefined);
  assert.equal(seenInit.headers.Cookie, undefined);
  assert.equal(seenInit.headers.Accept, "application/json");
  assert.equal(response.status, 200);
  assert.deepEqual(Array.from(response.body), [1, 2, 3]);
  assert.equal(response.headers["content-encoding"], undefined);
  assert.equal(response.headers["content-length"], undefined);
  assert.equal(response.headers["content-type"], "application/json");
  const requestEvent = events.find((event) => event.event === "transport.request");
  const responseEvent = events.find((event) => event.event === "transport.response");
  assert.ok(requestEvent);
  assert.equal(requestEvent.detail.target, "https://api.example.test/read");
  assert.equal(requestEvent.detail.credentialsMode, "include");
  assert.deepEqual(requestEvent.detail.queryKeys.sort(), ["device_id", "iid"]);
  assert.ok(responseEvent);
  assert.equal(responseEvent.detail.status, 200);
  assert.equal(responseEvent.detail.responseHeaders["access-control-allow-credentials"], "true");
  assert.equal(responseEvent.detail.responseHeaders["content-range"], "bytes 0-2/3");
  assert.ok(responseEvent.detail.durationMs >= 0);
});

test("browser transport supports an explicit credential-free CORS comparison mode", async () => {
  for (const credentialsMode of ["include", "omit"]) {
    let seenInit;
    const events = [];
    const transport = createBrowserTransport(async (_url, init) => {
      seenInit = init;
      return new Response(new Uint8Array([7]), { status: 200 });
    }, {
      clientOrigin: "https://client.example.test",
      credentialsMode,
      onEvent: (event) => events.push(event)
    });
    await transport({ method: "GET", url: "https://api.example.test/ping", headers: {} });
    assert.equal(seenInit.credentials, credentialsMode);
    const request = events.find((event) => event.event === "transport.request");
    assert.equal(request.detail.credentialsMode, credentialsMode);
  }
  let fallbackInit;
  const invalidMode = createBrowserTransport(async (_url, init) => {
    fallbackInit = init;
    return new Response(null, { status: 204 });
  }, { credentialsMode: "credentialed-maybe" });
  await invalidMode({ method: "GET", url: "https://api.example.test/ping", headers: {} });
  assert.equal(fallbackInit.credentials, "include", "unknown credential modes must not silently weaken the default");
});

test("browser transport preserves the exact Fetch failure in DEBUG instead of a generic transport message", async () => {
  const events = [];
  const transport = createBrowserTransport(async () => { throw new TypeError("Failed to fetch"); }, {
    clientOrigin: "https://client.example.test",
    onEvent: (event) => events.push(event)
  });
  await assert.rejects(
    () => transport({ method: "POST", url: "https://log.example.test/service/2/device_register/?req_id=1", headers: { "content-type": "application/octet-stream", "X-Sample": "yes" } }),
    /Failed to fetch/
  );
  const failure = events.find((event) => event.event === "transport.error");
  assert.ok(failure);
  assert.equal(failure.detail.target, "https://log.example.test/service/2/device_register/");
  assert.equal(failure.detail.errorName, "TypeError");
  assert.equal(failure.detail.errorMessage, "Failed to fetch");
  assert.match(failure.detail.hint, /OPTIONS/);
  assert.deepEqual(failure.detail.queryKeys, ["req_id"]);
  assert.equal(failure.detail.crossOrigin, true);
  assert.equal(failure.detail.preflightLikely, true);
  assert.equal(failure.detail.errorCategory, "fetch-unreadable");
  assert.ok(failure.detail.requestId);
  const request = events.find((event) => event.event === "transport.request");
  assert.equal(request.detail.requestId, failure.detail.requestId);
  assert.equal(request.detail.preflightLikely, true);
  assert.ok(Array.isArray(request.detail.preflightReasons));
});

test("browser transport reports oversized response and timeout/network conditions", async () => {
  const events = [];
  const over = createBrowserTransport(async () => new Response(new Uint8Array([1, 2, 3, 4])), {
    maxResponseBytes: 3, onEvent: (event) => events.push(event)
  });
  await assert.rejects(() => over({ method: "GET", url: "https://api.example.test", headers: {} }), /超过 3 字节/);
  assert.ok(events.some((event) => event.event === "transport.response"));
  assert.ok(events.some((event) => event.event === "transport.error"));
});

test("browser profile uses a browser-managed ticket marker when Set-Cookie is not script-readable", () => {
  const before = normalizeBrowserProfile(JSON.stringify({ cdid: "local-random-id", device_id_str: "100", install_id_str: "200" }));
  const profile = JSON.parse(before);
  assert.equal(profile.device_id_str, "100");
  assert.equal(profile.install_id_str, "200");
  assert.equal(profile.ttreq, "__bxg_browser_managed_cookie__");
  const existing = normalizeBrowserProfile(JSON.stringify({ device_id_str: "100", install_id_str: "200", ttreq: "already-set" }));
  assert.equal(JSON.parse(existing).ttreq, "already-set");
});

test("favorites and watch history are local and de-duplicate watched episodes", () => {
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

test("ClearKey response maps browser KIDs to an in-memory 16-byte key", () => {
  const kid = "AQIDBAUGBwgJCgsMDQ4PEA";
  const keyHex = "00112233445566778899aabbccddeeff";
  const result = JSON.parse(new TextDecoder().decode(buildClearKeyResponse(JSON.stringify({ kids: [kid], type: "temporary" }), keyHex)));
  assert.equal(result.type, "temporary");
  assert.equal(result.keys.length, 1);
  assert.equal(result.keys[0].kid, kid);
  assert.equal(result.keys[0].kty, "oct");
  const key = Buffer.from(result.keys[0].k.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  assert.equal(key.toString("hex"), keyHex);
  assert.throws(() => buildClearKeyResponse('{"kids":[]}', keyHex), /KID/);
  assert.throws(() => buildClearKeyResponse('{"kids":["AQID"]}', "bad"), /16 bytes/);
});
