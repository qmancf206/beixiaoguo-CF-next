import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const js = await readFile(new URL("../assets/probe.js", import.meta.url), "utf8");
const protocol = await readFile(new URL("../PROTOCOL.md", import.meta.url), "utf8");

test("probe page has both explicit manual actions and no auto-probe on load", () => {
  assert.match(html, /id="run-api"/);
  assert.match(html, /id="run-media"/);
  assert.match(html, /id="clear-media"/);
  assert.match(js, /\$\("run-api"\)\.addEventListener\("click", runApiProbe\)/);
  assert.match(js, /\$\("run-media"\)\.addEventListener\("click", runMediaProbe\)/);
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
  assert.match(js, /response\.status === 206/);
  assert.match(js, /probe does not download a whole video/);
});

test("probe does not persist or log complete media URL", () => {
  assert.doesNotMatch(js, /localStorage|sessionStorage|indexedDB|console\.(?:log|info|warn|error)/);
  assert.match(js, /不保存|不会保存|never log/i);
});

test("project protocol documents CORS limitation and requires handoff updates", () => {
  assert.match(protocol, /no-cors/);
  assert.match(protocol, /HANDOFF-CN\.md/);
  assert.match(protocol, /DEVELOPMENT-LOG-CN\.md/);
});
