import test from "node:test";
import assert from "node:assert/strict";
import { buildClearKeyConfiguration, summarizeIsoBmff } from "../assets/clear-key.js";

test("ClearKey EME config declares non-empty audio/video MP4 capabilities", () => {
  const config = buildClearKeyConfiguration({codec:"h264"});
  assert.deepEqual(config.initDataTypes, ["cenc"]);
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

test("unknown source codec retains a conservative H.264/AAC negotiation baseline", () => {
  const config = buildClearKeyConfiguration({codec:"unknown-vendor-codec"});
  assert.equal(config.videoCapabilities.length, 1);
  assert.equal(config.audioCapabilities.length, 1);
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
