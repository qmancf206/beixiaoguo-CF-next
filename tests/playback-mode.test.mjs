import test from "node:test";
import assert from "node:assert/strict";
import { normalizePlaybackMediaMode, buildEmeDirectPlaybackInfo, EME_DIRECT_NO_STORE_HEADERS } from "../functions/playback-mode.js";

test("compatibility route remains default; unsupported labels do not silently select Route A", () => {
  assert.equal(normalizePlaybackMediaMode(undefined),"edge");
  assert.equal(normalizePlaybackMediaMode("edge"),"edge");
  assert.equal(normalizePlaybackMediaMode("eme-direct"),"eme-direct");
  assert.equal(normalizePlaybackMediaMode("local-wasm-range"),"edge");
});

test("EME-direct response returns direct HTTPS source and ClearKey contract with no-store headers", () => {
  const expiry=Date.now()+60_000;
  const info=buildEmeDirectPlaybackInfo({protected:true,quality:"720p",src:""},["https://media.example.test/episode.mp4?sig=short-lived"],"00112233445566778899aabbccddeeff",expiry);
  assert.equal(info.src,"https://media.example.test/episode.mp4?sig=short-lived");
  assert.equal(info.cencMode,"eme-direct");
  assert.equal(info.clearKeyHex,"00112233445566778899aabbccddeeff");
  assert.equal(info.expires_at,Math.floor(expiry/1000));
  assert.equal(EME_DIRECT_NO_STORE_HEADERS["Cache-Control"],"no-store, max-age=0");
  assert.equal(EME_DIRECT_NO_STORE_HEADERS["Referrer-Policy"],"no-referrer");
  const withBackup = buildEmeDirectPlaybackInfo(
    {protected:true,quality:"720p",src:""},
    ["https://primary.example.test/e.mp4","https://backup.example.test/e.mp4","http://insecure.example.test/e.mp4","https://user:pass@bad.example.test/e.mp4"],
    "00112233445566778899aabbccddeeff",
    expiry
  );
  assert.deepEqual(withBackup.backupSources,["https://backup.example.test/e.mp4"]);
});

test("EME-direct rejects insecure URLs, user info, malformed keys and expired streams", () => {
  const expiry=Date.now()+60_000, key="00112233445566778899aabbccddeeff";
  assert.throws(()=>buildEmeDirectPlaybackInfo({},["http://media.example.test/a.mp4"],key,expiry),/HTTPS/);
  assert.throws(()=>buildEmeDirectPlaybackInfo({},["https://user:pass@media.example.test/a.mp4"],key,expiry),/HTTPS/);
  assert.throws(()=>buildEmeDirectPlaybackInfo({},["https://media.example.test/a.mp4"],"bad",expiry),/16 bytes/);
  assert.throws(()=>buildEmeDirectPlaybackInfo({},["https://media.example.test/a.mp4"],key,Date.now()-1),/expired/);
});
