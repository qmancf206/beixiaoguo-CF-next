import test from "node:test";
import assert from "node:assert/strict";
import { buildClearKeyConfiguration, buildKeyIdsInitData, buildClearKeyResponse, summarizeIsoBmff, summarizeCodecSupport, codecCapabilityBasis } from "../assets/clear-key.js";

test("ClearKey EME config declares non-empty audio/video MP4 capabilities", () => {
  const config = buildClearKeyConfiguration({codec:"h264"});
  assert.deepEqual(config.initDataTypes, ["cenc", "keyids"]);
  assert.deepEqual(config.sessionTypes, ["temporary"]);
  assert.ok(config.videoCapabilities.some((item) => item.contentType === 'video/mp4; codecs="avc1.42E01E"'));
  assert.ok(config.audioCapabilities.some((item) => item.contentType === 'audio/mp4; codecs="mp4a.40.2"'));
});

test("ClearKey EME config maps ByteVC1 and preserves explicit RFC 6381 codecs", () => {
  const bytevc = buildClearKeyConfiguration({codec:"bytevc1"});
  assert.ok(bytevc.videoCapabilities.some((item) => item.contentType === 'video/mp4; codecs="hvc1.1.6.L93.B0"'));
  const explicit = buildClearKeyConfiguration({codec:"hvc1.1.6.L93.B0,mp4a.40.2"});
  assert.ok(explicit.videoCapabilities.some((item) => item.contentType === 'video/mp4; codecs="hvc1.1.6.L93.B0"'));
  assert.ok(explicit.audioCapabilities.some((item) => item.contentType === 'audio/mp4; codecs="mp4a.40.2"'));
});

test("known-clear AAC is omitted from EME capabilities while video protection stays enabled", () => {
  const config = buildClearKeyConfiguration(
    {codec:"hvc1.1.6.L186,mp4a.40.2"},
    {audioProtectionState:"clear"}
  );
  assert.deepEqual(config.initDataTypes, ["cenc", "keyids"]);
  assert.equal(config.videoCapabilities.length, 1);
  assert.equal("audioCapabilities" in config, false);
});

test("unknown source codec retains a conservative H.264/AAC negotiation baseline", () => {
  const config = buildClearKeyConfiguration({codec:"unknown-vendor-codec"});
  assert.equal(config.videoCapabilities.length, 1);
  assert.equal(config.audioCapabilities.length, 1);
});

test("codec support summary distinguishes unsupported media types and available MSE support", () => {
  const config = buildClearKeyConfiguration({codec:"bytevc1"});
  const result = summarizeCodecSupport(
    {canPlayType: (contentType) => contentType.includes("hvc1") ? "" : "maybe"},
    config,
    {isTypeSupported: (contentType) => contentType.includes("hvc1")}
  );
  assert.ok(result.videoCanPlayType.includes('codecs="hvc1.1.6.L93.B0"=unsupported'));
  assert.ok(result.videoMediaSourceSupport.includes('codecs="hvc1.1.6.L93.B0"=true'));
  assert.ok(result.videoCanPlayType.includes('codecs="hev1.1.6.L93.B0"=maybe'));
  assert.ok(result.audioCanPlayType.includes('codecs="mp4a.40.2"=maybe'));
});

test("codec capability basis distinguishes explicit RFC 6381 strings from heuristic aliases", () => {
  assert.equal(codecCapabilityBasis("bytevc1"), "mapped-alias");
  assert.equal(codecCapabilityBasis("hvc1.1.6.L93.B0"), "explicit-rfc6381");
  assert.equal(codecCapabilityBasis("unknown-codec"), "fallback-default");
});

test("ISO-BMFF sample summary exposes scalar box layout and codec markers", () => {
  const bytes = new Uint8Array(40);
  const writeU32 = (offset, value) => {
    bytes[offset] = (value >>> 24) & 255;
    bytes[offset + 1] = (value >>> 16) & 255;
    bytes[offset + 2] = (value >>> 8) & 255;
    bytes[offset + 3] = value & 255;
  };
  const writeText = (offset, value) => {
    for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i);
  };
  writeU32(0,16);writeText(4,"ftyp");writeText(8,"isom");
  writeU32(16,16);writeText(20,"moov");writeText(24,"avc1");
  writeU32(32,8);writeText(36,"mdat");
  const summary = summarizeIsoBmff(bytes);
  assert.equal(summary.sampleBytes,40);
  assert.equal(summary.majorBrand,"isom");
  assert.equal(summary.topLevelBoxTypes,"ftyp,moov,mdat");
  assert.equal(summary.topLevelBoxes,"ftyp:16,moov:16,mdat:8");
  assert.ok(summary.boxMarkersSeen.includes("moov"));
  assert.equal(summary.codecMarkersSeen,"avc1");
});

test("PSSH-less CENC fallback creates standard keyids init data and a matching ClearKey response", () => {
  const kidHex = "ab".repeat(16);
  const initData = buildKeyIdsInitData([kidHex]);
  const payload = JSON.parse(new TextDecoder().decode(initData));
  assert.equal(payload.kids.length, 1);
  assert.equal(payload.kids[0].length, 22);
  const response = JSON.parse(new TextDecoder().decode(buildClearKeyResponse(
    new TextEncoder().encode(JSON.stringify({ kids: payload.kids })),
    "01".repeat(16)
  )));
  assert.equal(response.type, "temporary");
  assert.equal(response.keys.length, 1);
  assert.equal(response.keys[0].kid, payload.kids[0]);
  assert.equal(response.keys[0].k.length, 22);
});

test("PSSH-less fallback can request distinct video and audio KIDs without exposing raw KIDs", () => {
  const videoKid = "ab".repeat(16);
  const audioKid = "cd".repeat(16);
  const payload = JSON.parse(new TextDecoder().decode(buildKeyIdsInitData([videoKid, audioKid, videoKid])));
  assert.equal(payload.kids.length, 2);
  assert.notEqual(payload.kids[0], payload.kids[1]);
  const response = JSON.parse(new TextDecoder().decode(buildClearKeyResponse(
    new TextEncoder().encode(JSON.stringify({kids:payload.kids})),
    "01".repeat(16)
  )));
  assert.equal(response.keys.length, 2);
  assert.deepEqual(response.keys.map((item) => item.kid), payload.kids);
  assert.equal(response.keys[0].k, response.keys[1].k);
});

test("keyids init data refuses to run without a valid 16-byte KID", () => {
  assert.throws(() => buildKeyIdsInitData([]), /valid 16-byte default KID/);
  assert.throws(() => buildKeyIdsInitData(["not-a-kid"]), /valid 16-byte default KID/);
});
