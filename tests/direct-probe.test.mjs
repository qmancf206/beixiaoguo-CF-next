import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, mkdir, writeFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildStaticSite } from "../scripts/build-static.mjs";
import { makeSanitizedReport } from "../assets/report.js";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const js = await readFile(new URL("../assets/probe.js", import.meta.url), "utf8");
const cencRuntime = await readFile(new URL("../assets/cenc-runtime.js", import.meta.url), "utf8");
const protocol = await readFile(new URL("../PROTOCOL.md", import.meta.url), "utf8");
const validation = await readFile(new URL("../docs/direct-connect-validation.md", import.meta.url), "utf8");
const deployGuide = await readFile(new URL("../docs/WORKERS-AND-PAGES-SETUP-CN.md", import.meta.url), "utf8");
const packageInfo = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));

test("probe page exposes manual API, media range and browser-capability actions", () => {
  for (const id of ["run-all", "batch-media-urls", "batch-range-mode", "batch-progress", "batch-summary-results", "export-combined-report", "run-api", "run-media", "clear-media", "clear-media-results", "media-range", "media-sample", "run-capabilities", "run-cenc-runtime", "cenc-runtime-results", "export-report"]) {
    assert.ok(html.includes('id="' + id + '"'), "missing page control: " + id);
  }
  assert.ok(js.includes('$("run-all").addEventListener("click", () => { if (!isBatchRunning) void runAllDiagnostics(); })'));
  assert.ok(js.includes("async function runAllDiagnostics()"));
  assert.ok(js.includes("MAX_BATCH_SAMPLES = 5"));
  assert.ok(js.includes('rangeMode === "full" ? ["start", "offset", "deep"] : ["deep"]'));
  assert.ok(js.includes("await runMediaProbe()"));
  assert.ok(js.includes("await runApiProbe()"));
  assert.ok(js.includes("await runCapabilityProbe()"));
  assert.ok(js.includes("await runCencRuntimeProbe()"));
  assert.ok(js.includes("batchRun: last.batchRun"));
  assert.ok(js.includes('$("run-api").addEventListener("click", () => { if (!isBatchRunning) void runApiProbe(); }'));
  assert.ok(js.includes('$("run-media").addEventListener("click", () => { if (!isBatchRunning) void runMediaProbe(); })'));
  assert.ok(js.includes('$("clear-media-results").addEventListener("click"'));
  assert.ok(js.includes('$("run-capabilities").addEventListener("click", () => { if (!isBatchRunning) void runCapabilityProbe(); })'));
  assert.ok(js.includes('$("run-cenc-runtime").addEventListener("click", () => { if (!isBatchRunning) void runCencRuntimeProbe(); })'));
  assert.ok(cencRuntime.includes("WebAssembly.instantiate"));
  assert.ok(cencRuntime.includes("registerCencRangeFetcher"));
  assert.doesNotMatch(js, /addEventListener\(["'](?:load|DOMContentLoaded)["']/);
});

test("only known read-only API hosts are probed; registration is not automatically called", () => {
  assert.ok(js.includes("api5-normal-sinfonlinea.fqnovel.com"));
  assert.ok(js.includes("api5-normal-sinfonlineb.fqnovel.com"));
  assert.ok(!js.includes("log5-applog-lq.fqnovel.com"));
  assert.doesNotMatch(js, /device_register|resetDevice|registerDevice/i);
});

test("each media click issues one capped HTTPS Range request with calibrated headers", () => {
  assert.ok(js.includes('url.protocol !== "https:"'));
  assert.ok(js.includes('"Range": formatMediaRange(range)'));
  assert.ok(js.includes('"Accept": "video/mp4,application/octet-stream;q=0.9,*/*;q=0.1"'));
  assert.ok(js.includes('referrerPolicy: "no-referrer"'));
  assert.ok(js.includes("new URL(response.url).hostname"));
  assert.ok(js.includes('"upstream-forbidden-403"'));
  assert.ok(js.includes("readAtMost(response, MEDIA_RANGE_BYTES)"));
  assert.ok(js.includes("probe only needs status and exposed headers"));
  assert.ok(js.includes("range+edge-accept-no-referrer"));
  const mediaFunction = js.slice(js.indexOf("async function runMediaProbe"), js.indexOf("async function testWebCryptoAesCtr"));
  assert.ok(mediaFunction.includes("await withTimedFetch("));
  assert.doesNotMatch(mediaFunction, /Promise\.all|for\s*\(/);
  assert.ok(mediaFunction.includes("last.mediaResults.push"));
});

test("probe does not persist or log complete media URL", () => {
  assert.doesNotMatch(js, /localStorage|sessionStorage|indexedDB|console\.(?:log|info|warn|error)/);
  assert.ok(html.includes("不记录完整地址或 query"));
  assert.ok(js.includes("never sent to the export builder or logged"));
});

test("capability probe checks MSE, MMS, HEVC, WebCrypto AES-CTR and OPFS without network fetch", () => {
  assert.ok(js.includes("globalThis.MediaSource"));
  assert.ok(js.includes("globalThis.ManagedMediaSource"));
  assert.ok(js.includes("canPlayType(HEVC_WITH_AUDIO)"));
  assert.ok(js.includes("testWebCryptoAesCtr"));
  assert.ok(js.includes("navigator.storage?.getDirectory"));
  assert.ok(js.includes("navigator.mediaCapabilities.decodingInfo"));
  const capabilityFunction = js.slice(js.indexOf("async function runCapabilityProbe"), js.indexOf("function updateExportButton"));
  assert.doesNotMatch(capabilityFunction, /fetch\(/);
});

test("sanitized report allowlists repeated media results and excludes sensitive input fields", () => {
  const report = makeSanitizedReport({
    generatedAt: "2026-11-30T00:00:00.000Z",
    pageOrigin: "https://probe.example.test",
    userAgent: "ExampleBrowser/1",
    apiResults: [{
      id: "primary", label: "主匿名 API", host: "api.example.test",
      status: 403, elapsedMs: 321, responseBytes: 12,
      contentType: "application/json", readable: true,
      url: "https://api.example.test/?secret=DO_NOT_EXPORT", token: "DO_NOT_EXPORT",
    }],
    mediaResults: [{
      sampleIndex: 2, host: "cdn.example.test", finalHost: "cdn-final.example.test",
      redirected: true, requestProfile: "range+edge-accept-no-referrer",
      rangeStart: 1024, rangeEnd: 2047, status: 206, elapsedMs: 100, bytesRead: 1024,
      contentRange: "bytes 1024-2047/9999", contentLength: "1024",
      acceptRanges: "bytes", contentType: "video/mp4", bodyReadable: true,
      rangeVerified: true, outcome: "range-verified",
      url: "https://cdn.example.test/video.mp4?token=DO_NOT_EXPORT",
      body: "DO_NOT_EXPORT", token: "DO_NOT_EXPORT",
    }],
    cencRuntimeResult: { testedAt: "2026-11-30T00:00:00.000Z", runtimeLoaded: true, apiReady: true, pingPassed: true, wasmBytes: 250000, url: "https://cdn.example.test/?secret=DO_NOT_EXPORT" },
    batchRun: {
      startedAt: "2026-11-30T00:00:00.000Z", completedAt: "2026-11-30T00:00:05.000Z",
      durationMs: 5000, status: "completed_with_findings", rangeMode: "gaps",
      mediaSamplesRequested: 3, mediaRangeRequestsAttempted: 3, mediaRangeRequestsVerified: 2,
      apiTargetsTested: 2, apiReadableCount: 0, capabilitiesCompleted: true, cencPingPassed: true,
      failedChecks: ["API TypeError needs DevTools", "https://cdn.example.test/?secret=DO_NOT_EXPORT"], skippedChecks: [],
      secret: "DO_NOT_EXPORT", url: "https://cdn.example.test/?secret=DO_NOT_EXPORT",
    },
    capabilities: {
      secureContext: true, mediaSource: true, managedMediaSource: false,
      mseHvc1: true, mseHev1: false, mmsHvc1: false,
      progressiveHevc: "maybe", webCryptoAesCtr: true, opfs: true, serviceWorker: true,
      mediaCapabilities: { apiAvailable: true, supported: true, smooth: true, powerEfficient: false },
      secret: "DO_NOT_EXPORT",
    },
  });
  const json = JSON.stringify(report);
  assert.ok(json.includes("bytes=1024-2047"));
  assert.ok(json.includes("bytes 1024-2047/9999"));
  assert.ok(json.includes("api.example.test"));
  assert.doesNotMatch(json, /DO_NOT_EXPORT|token=|\/video\.mp4\?/);
  assert.equal(report.schemaVersion, 5);
  assert.equal(report.mediaResults.length, 1);
  assert.equal(report.mediaResults[0].sampleIndex, 2);
  assert.equal(report.mediaResults[0].rangeVerified, true);
  assert.equal("url" in report.mediaResults[0], false);
  assert.equal("body" in report.mediaResults[0], false);
  assert.equal("token" in report.mediaResults[0], false);
  assert.equal(report.mediaResults[0].finalHost, "cdn-final.example.test");
  assert.equal(report.mediaResults[0].redirected, true);
  assert.equal(report.cencRuntimeResult.pingPassed, true);
  assert.equal(report.cencRuntimeResult.wasmBytes, 250000);
  assert.equal("url" in report.cencRuntimeResult, false);
  assert.equal(report.batchRun.rangeMode, "gaps");
  assert.equal(report.batchRun.mediaRangeRequestsAttempted, 3);
  assert.equal(report.batchRun.mediaRangeRequestsVerified, 2);
  assert.deepEqual(report.batchRun.failedChecks, ["API TypeError needs DevTools", "[URL redacted]"]);
  assert.equal("url" in report.batchRun, false);
  assert.equal(report.historicalEvidence.exactRangePasses, 6);
});

test("export schema includes diagnostic scope and excludes unknown input fields", () => {
  const report = makeSanitizedReport({});
  assert.equal(report.project, "beixiaoguo-CF-next");
  assert.equal(report.schemaVersion, 5);
  assert.deepEqual(report.mediaResults, []);
  assert.equal(report.cencRuntimeResult, null);
  assert.equal(report.batchRun, null);
  assert.equal(report.historicalEvidence.exactRangePasses, 6);
  assert.ok(report.interpretationNotes.join(" ").includes("not proof of end-to-end playback"));
  assert.ok(report.interpretationNotes.join(" ").includes("up to 15 independent media Range requests"));
  assert.ok(report.interpretationNotes.join(" ").includes("DevTools"));
});

test("browser cache keys and visible diagnostic version match package.json", () => {
  assert.ok(html.includes("./assets/style.css?v=" + packageInfo.version));
  assert.ok(html.includes("./assets/probe.js?v=" + packageInfo.version));
  assert.ok(html.includes("诊断器 v" + packageInfo.version));
  assert.ok(js.includes('./report.js?v=' + packageInfo.version));
  assert.ok(js.includes('./media-range.js?v=' + packageInfo.version));
  assert.ok(js.includes('./cenc-runtime.js?v=' + packageInfo.version));
});

test("project protocol documents CORS limits, one-request probes and handoff updates", () => {
  assert.ok(protocol.includes("no-cors"));
  assert.ok(protocol.includes("HANDOFF-CN.md"));
  assert.ok(protocol.includes("DEVELOPMENT-LOG-CN.md"));
  assert.ok(protocol.includes("每次点击只发起一个"));
  assert.ok(validation.includes("真实媒体 URL"));
  assert.ok(validation.includes("bytes=1024-2047"));
});

test("static build publishes allowlisted public assets but not repository docs or tests", async () => {
  const root = await mkdtemp(join(tmpdir(), "bxg-static-build-"));
  try {
    await mkdir(join(root, "assets"), { recursive: true });
    await mkdir(join(root, "docs"), { recursive: true });
    await mkdir(join(root, "tests"), { recursive: true });
    await writeFile(join(root, "index.html"), "index");
    await writeFile(join(root, "assets", "probe.js"), "probe");
    await writeFile(join(root, "assets", "report.js"), "report");
    await writeFile(join(root, "assets", "media-range.js"), "media range");
    await writeFile(join(root, "assets", "cenc-runtime.js"), "cenc runtime");
    await writeFile(join(root, "assets", "style.css"), "style");
    await writeFile(join(root, "AGENTS.md"), "development instructions");
    await writeFile(join(root, "docs", "HANDOFF-CN.md"), "handoff");
    await writeFile(join(root, "tests", "example.test.js"), "test");

    const output = await buildStaticSite({ rootDir: root });
    assert.equal(output, join(root, "dist"));
    assert.deepEqual((await readdir(output)).sort(), ["assets", "index.html"]);
    assert.deepEqual((await readdir(join(output, "assets"))).sort(), ["cenc-runtime.js", "media-range.js", "probe.js", "report.js", "style.css"]);
    assert.equal(await readFile(join(output, "index.html"), "utf8"), "index");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("deployment tutorial and CI are wired to the safe dist build", async () => {
  const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const ci = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.equal(packageJson.scripts.build, "node scripts/build-static.mjs && node scripts/build-cenc-wasm.mjs");
  assert.ok(deployGuide.includes("Build output directory"));
  assert.ok(deployGuide.includes("暂时不要新建 Next Worker"));
  assert.ok(ci.includes("npm run build"));
  assert.ok(ci.includes("node --check assets/media-range.js"));
  assert.ok(ci.includes("go test ./..."));
  assert.ok(ci.includes("smoke-cenc-wasm.mjs"));
  assert.ok(ci.includes("go vet ./..."));
  assert.ok(html.includes("github.com/xiaobei206/beixiaoguo-CF-next/blob/main/docs/direct-connect-validation.md"));
});
