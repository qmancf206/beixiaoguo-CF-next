import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, mkdir, writeFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildStaticSite } from "../scripts/build-static.mjs";
import { makeSanitizedReport } from "../assets/report.js";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const js = await readFile(new URL("../assets/probe.js", import.meta.url), "utf8");
const protocol = await readFile(new URL("../PROTOCOL.md", import.meta.url), "utf8");
const validation = await readFile(new URL("../docs/direct-connect-validation.md", import.meta.url), "utf8");
const deployGuide = await readFile(new URL("../docs/WORKERS-AND-PAGES-SETUP-CN.md", import.meta.url), "utf8");
const packageInfo = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));

test("probe page exposes manual API, media and browser-capability actions", () => {
  assert.match(html, /id="run-api"/);
  assert.match(html, /id="run-media"/);
  assert.match(html, /id="clear-media"/);
  assert.match(html, /id="run-capabilities"/);
  assert.match(html, /id="export-report"/);
  assert.match(js, /\$\("run-api"\)\.addEventListener\("click", runApiProbe\)/);
  assert.match(js, /\$\("run-media"\)\.addEventListener\("click", runMediaProbe\)/);
  assert.match(js, /\$\("run-capabilities"\)\.addEventListener\("click", runCapabilityProbe\)/);
  assert.doesNotMatch(js, /addEventListener\(["'](?:load|DOMContentLoaded)["']/);
});

test("only known read-only API hosts are probed; registration is not automatically called", () => {
  assert.match(js, /api5-normal-sinfonlinea\.fqnovel\.com/);
  assert.match(js, /api5-normal-sinfonlineb\.fqnovel\.com/);
  assert.doesNotMatch(js, /log5-applog-lq\.fqnovel\.com/);
  assert.doesNotMatch(js, /device_register|resetDevice|registerDevice/i);
});

test("media probe restricts to HTTPS and sends a 1 KiB Range request", () => {
  assert.match(js, /url\.protocol !== "https:"/);
  assert.match(js, /"Range": "bytes=0-1023"/);
  assert.ok(js.includes('"Accept": "video/mp4,application/octet-stream;q=0.9,*/*;q=0.1"'));
  assert.ok(js.includes('referrerPolicy: "no-referrer"'));
  assert.ok(js.includes("new URL(response.url).hostname"));
  assert.ok(js.includes('"upstream-forbidden-403"'));
  assert.ok(js.includes("readAtMost(response, 1024)"));
  assert.match(js, /response\.status === 206/);
  assert.ok(js.includes("probe only needs status and exposed headers"));
  assert.match(js, /safeContentHeader\(response, "content-range"\)/);
  assert.match(js, /safeContentHeader\(response, "content-length"\)/);
  assert.match(js, /safeContentHeader\(response, "accept-ranges"\)/);
});

test("probe does not persist or log complete media URL", () => {
  assert.doesNotMatch(js, /localStorage|sessionStorage|indexedDB|console\.(?:log|info|warn|error)/);
  assert.match(html, /不会包含完整媒体 URL/);
  assert.match(js, /It is never sent to the export builder or logged/);
});

test("capability probe checks MSE, MMS, HEVC, WebCrypto AES-CTR and OPFS without network fetch", () => {
  assert.match(js, /globalThis\.MediaSource/);
  assert.match(js, /globalThis\.ManagedMediaSource/);
  assert.match(js, /canPlayType\(HEVC_WITH_AUDIO\)/);
  assert.match(js, /testWebCryptoAesCtr/);
  assert.match(js, /navigator\.storage\?\.getDirectory/);
  assert.match(js, /navigator\.mediaCapabilities\.decodingInfo/);
  const capabilityFunction = js.slice(js.indexOf("async function runCapabilityProbe"), js.indexOf("function updateExportButton"));
  assert.doesNotMatch(capabilityFunction, /fetch\(/);
});

test("sanitized report allowlists safe fields instead of serializing arbitrary probe objects", () => {
  const report = makeSanitizedReport({
    generatedAt: "2026-11-29T00:00:00.000Z",
    pageOrigin: "https://probe.example.test",
    userAgent: "ExampleBrowser/1",
    apiResults: [{
      id: "primary",
      label: "主匿名 API",
      host: "api.example.test",
      status: 403,
      elapsedMs: 321,
      responseBytes: 12,
      contentType: "application/json",
      readable: true,
      url: "https://api.example.test/?secret=DO_NOT_EXPORT",
      token: "DO_NOT_EXPORT",
    }],
    mediaResult: {
      host: "cdn.example.test",
      finalHost: "cdn-final.example.test",
      redirected: true,
      requestProfile: "range+edge-accept-no-referrer",
      status: 206,
      elapsedMs: 100,
      bytesRead: 1024,
      contentRange: "bytes 0-1023/9999",
      contentLength: "1024",
      acceptRanges: "bytes",
      contentType: "video/mp4",
      bodyReadable: true,
      outcome: "range-body-readable",
      url: "https://cdn.example.test/video.mp4?token=DO_NOT_EXPORT",
      body: "DO_NOT_EXPORT",
    },
    capabilities: {
      secureContext: true,
      mediaSource: true,
      managedMediaSource: false,
      mseHvc1: true,
      mseHev1: false,
      mmsHvc1: false,
      progressiveHevc: "maybe",
      webCryptoAesCtr: true,
      opfs: true,
      serviceWorker: true,
      mediaCapabilities: { apiAvailable: true, supported: true, smooth: true, powerEfficient: false },
      secret: "DO_NOT_EXPORT",
    },
  });
  const json = JSON.stringify(report);
  assert.match(json, /bytes 0-1023\/9999/);
  assert.match(json, /api\.example\.test/);
  assert.doesNotMatch(json, /DO_NOT_EXPORT|token=|\/video\.mp4\?/);
  assert.equal("url" in report.apiResults[0], false);
  assert.equal("token" in report.apiResults[0], false);
  assert.equal("url" in report.mediaResult, false);
  assert.equal("body" in report.mediaResult, false);
  assert.equal(report.mediaResult.finalHost, "cdn-final.example.test");
  assert.equal(report.mediaResult.redirected, true);
  assert.equal(report.mediaResult.requestProfile, "range+edge-accept-no-referrer");
});

test("export schema includes explicit diagnostic scope and excludes unknown input fields", () => {
  const report = makeSanitizedReport({});
  assert.equal(report.project, "beixiaoguo-CF-next");
  assert.equal(report.schemaVersion, 2);
  assert.match(report.interpretationNotes.join(" "), /not proof of end-to-end playback/);
  assert.match(report.interpretationNotes.join(" "), /DevTools/);
});

test("browser asset cache keys and visible diagnostic version match package.json", () => {
  assert.ok(html.includes("./assets/style.css?v=" + packageInfo.version));
  assert.ok(html.includes("./assets/probe.js?v=" + packageInfo.version));
  assert.ok(html.includes("诊断器 v" + packageInfo.version));
  assert.ok(js.includes('./report.js?v=' + packageInfo.version));
});

test("project protocol documents CORS limitation and requires handoff updates", () => {
  assert.match(protocol, /no-cors/);
  assert.match(protocol, /HANDOFF-CN\.md/);
  assert.match(protocol, /DEVELOPMENT-LOG-CN\.md/);
  assert.match(validation, /真实媒体 URL/);
});


test("static build publishes only allowlisted website files, not repository docs or tests", async () => {
  const root = await mkdtemp(join(tmpdir(), "bxg-static-build-"));
  try {
    await mkdir(join(root, "assets"), { recursive: true });
    await mkdir(join(root, "docs"), { recursive: true });
    await mkdir(join(root, "tests"), { recursive: true });
    await writeFile(join(root, "index.html"), "index");
    await writeFile(join(root, "assets", "probe.js"), "probe");
    await writeFile(join(root, "assets", "report.js"), "report");
    await writeFile(join(root, "assets", "style.css"), "style");
    await writeFile(join(root, "AGENTS.md"), "development instructions");
    await writeFile(join(root, "docs", "HANDOFF-CN.md"), "handoff");
    await writeFile(join(root, "tests", "example.test.js"), "test");

    const output = await buildStaticSite({ rootDir: root });
    assert.equal(output, join(root, "dist"));
    assert.deepEqual((await readdir(output)).sort(), ["assets", "index.html"]);
    assert.deepEqual((await readdir(join(output, "assets"))).sort(), ["probe.js", "report.js", "style.css"]);
    assert.equal(await readFile(join(output, "index.html"), "utf8"), "index");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("deployment tutorial and CI are wired to the safe dist build", async () => {
  const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const ci = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.equal(packageJson.scripts.build, "node scripts/build-static.mjs");
  assert.match(deployGuide, /Build output directory/);
  assert.match(deployGuide, /暂时不要新建 Next Worker/);
  assert.match(ci, /npm run build/);
  assert.match(html, /github\.com\/xiaobei206\/beixiaoguo-CF-next\/blob\/main\/docs\/direct-connect-validation\.md/);
});
