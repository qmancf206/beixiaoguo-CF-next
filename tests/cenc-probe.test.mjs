import test from "node:test";
import assert from "node:assert/strict";
import { parseIsoBmffInitializationMetadata, probeDirectMediaMetadata, runClearKeyEmeMatrix } from "../assets/cenc-probe.js";

function box(type, body = new Uint8Array(0)) {
  const out = new Uint8Array(8 + body.length), n = out.length;
  out[0] = n >>> 24; out[1] = n >>> 16; out[2] = n >>> 8; out[3] = n;
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  return out;
}
function join(...chunks) {
  const out = new Uint8Array(chunks.reduce((n, x) => n + x.length, 0));
  let offset = 0;
  for (const item of chunks) { out.set(item, offset); offset += item.length; }
  return out;
}
function u32(value) { return new Uint8Array([value >>> 24, value >>> 16, value >>> 8, value]); }
function u16(value) { return new Uint8Array([value >>> 8, value]); }
function ascii(value) { return new TextEncoder().encode(value); }
function fullBox(type, body) { return box(type, join(new Uint8Array([0, 0, 0, 0]), body)); }
function fullBoxVersion(type, version, body) { return box(type, join(new Uint8Array([version, 0, 0, 0]), body)); }
function fixtureAudioTrack(protection = "clear", kidByte = 0xcd, encryptionBoxTypes = [], diagnostics = {}) {
  const children = [box("esds", new Uint8Array(12))];
  if (protection === "protected") {
    const audioTenc = fullBox("tenc", join(new Uint8Array([0, 0, 1, 8]), new Uint8Array(16).fill(kidByte)));
    children.push(box("sinf", join(
      box("frma", ascii("mp4a")),
      fullBox("schm", join(ascii("cenc"), u32(0x00010000))),
      box("schi", audioTenc)
    )));
  }
  const entry = box(protection === "protected" ? "enca" : "mp4a", join(new Uint8Array(28), ...children));
  const stsd = fullBox("stsd", join(u32(1), entry));
  const hdlr = fullBox("hdlr", join(u32(0), ascii("soun"), new Uint8Array(12)));
  const mdhd = diagnostics.includeTiming
    ? fullBox("mdhd", join(u32(0), u32(0), u32(diagnostics.mediaTimescale || 44100), u32(3072), new Uint8Array(4)))
    : null;
  const timingBoxes = diagnostics.includeTiming ? [
    fullBox("stsz", join(u32(0), u32(3), u32(185), u32(180), u32(190))),
    fullBox("stts", join(u32(1), u32(3), u32(1024))),
    fullBoxVersion("ctts", 1, join(u32(1), u32(3), u32(0xfffff800)))
  ] : [];
  const sampleEncryptionBoxes = encryptionBoxTypes
    .filter((type) => !diagnostics.includeCencAux || !["senc", "saiz"].includes(type))
    .map((type) => box(type, new Uint8Array(4)));
  if (diagnostics.includeCencAux) {
    const firstSampleIv = new Uint8Array(8).fill(0x5a);
    const firstSamplePairs = join(u16(2), u16(3), u32(90), u16(4), u32(88));
    sampleEncryptionBoxes.push(box("senc", join(new Uint8Array([0, 0, 0, 2]), u32(3), firstSampleIv, firstSamplePairs)));
    sampleEncryptionBoxes.push(fullBox("saiz", join(new Uint8Array([22]), u32(3))));
  }
  if (diagnostics.includeRoll) {
    const rollDistance = diagnostics.rollDistance ?? -1;
    sampleEncryptionBoxes.push(fullBoxVersion("sgpd", 1, join(ascii("roll"), u32(2), u32(1), u16(rollDistance))));
    sampleEncryptionBoxes.push(fullBox("sbgp", join(ascii("roll"), u32(1), u32(3), u32(1))));
  }
  if (diagnostics.includeSeig) {
    const groupProtected = diagnostics.groupProtected ?? 0;
    const groupIvSize = diagnostics.groupIvSize ?? (groupProtected ? 8 : 0);
    const groupKid = diagnostics.groupKidByte ?? kidByte;
    const seig = join(new Uint8Array([0, 0, groupProtected, groupIvSize]), new Uint8Array(16).fill(groupKid));
    sampleEncryptionBoxes.push(fullBoxVersion("sgpd", 1, join(ascii("seig"), u32(20), u32(1), seig)));
    sampleEncryptionBoxes.push(fullBox("sbgp", join(ascii("seig"), u32(1), u32(3), u32(1))));
  }
  const mdiaChildren = join(...(mdhd ? [mdhd] : []), hdlr, box("minf", box("stbl", join(stsd, ...timingBoxes, ...sampleEncryptionBoxes))));
  const trakChildren = [];
  if (diagnostics.editListFirstMediaTime !== undefined) {
    trakChildren.push(box("edts", fullBox("elst", join(u32(1), u32(1000), u32(diagnostics.editListFirstMediaTime >>> 0), new Uint8Array([0, 1, 0, 0])))));
  }
  trakChildren.push(box("mdia", mdiaChildren));
  return box("trak", join(...trakChildren));
}

function fixtureMoov(withPssh = true, constraints = [0xB0, 0, 0, 0, 0, 0], tencFields = [0, 0, 1, 8], constantIvTail = [], audioMode = "none", audioKidByte = 0xcd, audioEncryptionBoxTypes = [], videoEncryptionBoxTypes = [], audioDiagnostics = {}) {
  const record = new Uint8Array(23);
  record[0] = 1; record[1] = 1; record[2] = 0x60; record.set(constraints, 6);
  record[12] = 93; record[17] = 2; record[18] = 2;
  const hvcC = box("hvcC", record);
  const tenc = fullBox("tenc", join(new Uint8Array(tencFields), new Uint8Array(16).fill(0xab), new Uint8Array(constantIvTail)));
  const sinf = box("sinf", join(
    box("frma", ascii("hvc1")),
    fullBox("schm", join(ascii("cenc"), u32(0x00010000))),
    box("schi", tenc)
  ));
  const entry = box("encv", join(new Uint8Array(78), hvcC, sinf));
  const stsd = fullBox("stsd", join(u32(1), entry));
  const hdlr = fullBox("hdlr", join(u32(0), ascii("vide"), new Uint8Array(12)));
  const videoSampleEncryptionBoxes = videoEncryptionBoxTypes.map((type) => box(type, new Uint8Array(4)));
  const track = box("trak", box("mdia", join(hdlr, box("minf", box("stbl", join(stsd, ...videoSampleEncryptionBoxes))))));
  const pssh = box("pssh", join(new Uint8Array(4), new Uint8Array(16).fill(0x11), u32(0)));
  const audioTracks = audioMode === "none" ? [] : [fixtureAudioTrack(audioMode, audioKidByte, audioEncryptionBoxTypes, audioDiagnostics)];
  return box("moov", join(track, ...audioTracks, ...(withPssh ? [pssh] : [])));
}
function progressiveFixture() {
  const moov = fixtureMoov();
  const ftyp = box("ftyp", join(ascii("isom"), u32(0x200), ascii("isom")));
  const mdat = box("mdat", new Uint8Array(70 * 1024).fill(0x65));
  return { file: join(ftyp, mdat, moov), moov };
}
function rangeResponse(file, start, end, status = 206) {
  if (status !== 206) return new Response(file.subarray(0, Math.min(file.length, 65536)), { status });
  const actualEnd = Math.min(end, file.length - 1);
  return new Response(file.slice(start, actualEnd + 1), {
    status: 206,
    headers: {
      "content-type": "video/mp4",
      "content-range": "bytes " + start + "-" + actualEnd + "/" + file.length,
      "accept-ranges": "bytes"
    }
  });
}

test("complete moov parser derives HEVC RFC 6381 and CENC metadata without exposing media bytes", () => {
  const result = parseIsoBmffInitializationMetadata(fixtureMoov());
  assert.equal(result.ok, true);
  assert.equal(result.trackCount, 1);
  assert.equal(result.videoFrma, "hvc1");
  assert.equal(result.videoScheme, "cenc");
  assert.equal(result.videoCodecString, "hvc1.1.6.L93.B0");
  assert.equal(result.videoProfile, 1);
  assert.equal(result.videoLevel, 93);
  assert.equal(result.videoBitDepthLuma, 10);
  assert.equal(result.defaultIsProtected, 1);
  assert.equal(result.defaultPerSampleIvSize, 8);
  assert.equal(result.videoDefaultKid, "ab".repeat(16));
  assert.equal(result.tencValid, true);
  assert.equal(result.hasPssh, true);
  assert.equal(result.psshCount, 1);
  assert.deepEqual(result.psshSystemIds, ["11111111111111111111111111111111"]);
});

test("metadata parser distinguishes a clear mp4a audio track from a protected enca track", () => {
  const clearAudio = parseIsoBmffInitializationMetadata(fixtureMoov(true, undefined, undefined, [], "clear"));
  assert.equal(clearAudio.audioSampleEntryType, "mp4a");
  assert.equal(clearAudio.audioScheme, "");
  assert.equal(clearAudio.audioTencPresent, false);
  assert.equal(clearAudio.audioProtectionState, "clear");
  const protectedAudio = parseIsoBmffInitializationMetadata(fixtureMoov(true, undefined, undefined, [], "protected"));
  assert.equal(protectedAudio.audioSampleEntryType, "enca");
  assert.equal(protectedAudio.audioScheme, "cenc");
  assert.equal(protectedAudio.audioTencPresent, true);
  assert.equal(protectedAudio.audioDefaultIsProtected, 1);
  assert.equal(protectedAudio.audioProtectionState, "protected");
});

test("metadata reports per-track CENC boxes and whether default KIDs match without conflating tracks", () => {
  const differentKids = parseIsoBmffInitializationMetadata(
    fixtureMoov(true, undefined, undefined, [], "protected", 0xcd, ["senc", "saiz"], ["saio", "sgpd"])
  );
  assert.equal(differentKids.videoAudioDefaultKidMatch, false);
  assert.equal(differentKids.videoEncryptionInfoBoxes, "saio,sgpd");
  assert.equal(differentKids.audioEncryptionInfoBoxes, "senc,saiz");
  assert.equal(differentKids.audioDefaultKidPresent, true);
  assert.equal(differentKids.videoDefaultKidPresent, true);
  assert.equal(differentKids.encryptedSampleInfoPresent, true);

  const sameKids = parseIsoBmffInitializationMetadata(
    fixtureMoov(true, undefined, undefined, [], "protected", 0xab)
  );
  assert.equal(sameKids.videoAudioDefaultKidMatch, true);
});

test("audio diagnostics resolve first-sample seig overrides and AAC edit/timing tables", () => {
  const result = parseIsoBmffInitializationMetadata(fixtureMoov(
    true, undefined, undefined, [], "protected", 0xcd, ["senc", "saiz"], [],
    { includeSeig: true, groupProtected: 0, groupIvSize: 0, groupKidByte: 0xee, includeTiming: true, editListFirstMediaTime: -2048 }
  ));
  assert.equal(result.audioSampleCount, 3);
  assert.equal(result.audioFirstSampleSize, 185);
  assert.equal(result.audioMediaTimescale, 44100);
  assert.equal(result.audioSttsFirstSampleDelta, 1024);
  assert.equal(result.audioCttsFirstSampleOffset, -2048);
  assert.equal(result.audioEditListVersion, 0);
  assert.equal(result.audioEditListEntryCount, 1);
  assert.equal(result.audioEditListFirstMediaTime, -2048);
  assert.equal(result.audioSgpdGroupingTypes, "seig");
  assert.equal(result.audioSbgpGroupingTypes, "seig");
  assert.equal(result.audioSeigDescriptionCount, 1);
  assert.equal(result.audioFirstSampleGroupIndex, 1);
  assert.equal(result.audioFirstSampleProtectionSource, "seig");
  assert.equal(result.audioFirstSampleProtectionState, "clear");
  assert.equal(result.audioFirstSampleIvSize, 0);
  assert.equal(result.audioFirstSampleKidMatchesDefault, false);
});

test("AAC roll group diagnostics expose decoder preroll distance and sample coverage", () => {
  const result = parseIsoBmffInitializationMetadata(fixtureMoov(
    true, undefined, undefined, [], "protected", 0xab, ["senc", "saiz"], [],
    { includeRoll: true, rollDistance: -1, includeTiming: true, editListFirstMediaTime: 2048 }
  ));
  assert.equal(result.audioSgpdGroupingTypes, "roll");
  assert.equal(result.audioSbgpGroupingTypes, "roll");
  assert.equal(result.audioRollDescriptionCount, 1);
  assert.equal(result.audioRollDistance, -1);
  assert.equal(result.audioRollSbgpEntryCount, 1);
  assert.equal(result.audioRollFirstRunSampleCount, 3);
  assert.equal(result.audioRollFirstGroupIndex, 1);
  assert.equal(result.audioRollCoversAllSamples, true);
  assert.equal(result.audioEditListDelayFrames, 2);
  assert.equal(result.audioEditListMediaTimeUs, 46440);
});

test("AAC first-sample CENC auxiliary diagnostics validate IV, subsample ranges and saiz length", () => {
  const result = parseIsoBmffInitializationMetadata(fixtureMoov(
    true, undefined, undefined, [], "protected", 0xab, ["senc", "saiz"], [],
    { includeCencAux: true, includeTiming: true }
  ));
  assert.equal(result.audioSencPresent, true);
  assert.equal(result.audioSencSampleCount, 3);
  assert.equal(result.audioSencHasSubsampleEncryption, true);
  assert.equal(result.audioSencHasOverrideTrackEncryption, false);
  assert.equal(result.audioFirstSampleIvBytes, 8);
  assert.equal(result.audioFirstSampleSubsampleCount, 2);
  assert.equal(result.audioFirstSampleClearBytes, 7);
  assert.equal(result.audioFirstSampleEncryptedBytes, 178);
  assert.equal(result.audioFirstSampleAuxRecordBytes, 22);
  assert.equal(result.audioSaizFirstSampleBytes, 22);
  assert.equal(result.audioFirstSampleAuxMatchesSaiz, true);
  assert.equal(result.audioFirstSampleSubsampleRangesFit, true);
});

test("audio sample-group diagnostics distinguish inherited TENC defaults from group overrides", () => {
  const result = parseIsoBmffInitializationMetadata(fixtureMoov(
    true, undefined, undefined, [], "protected", 0xab, ["senc", "saiz"], [],
    { includeSeig: true, groupProtected: 1, groupIvSize: 8, groupKidByte: 0xab }
  ));
  assert.equal(result.audioFirstSampleProtectionSource, "seig");
  assert.equal(result.audioFirstSampleProtectionState, "protected");
  assert.equal(result.audioFirstSampleIvSize, 8);
  assert.equal(result.audioFirstSampleKidMatchesDefault, true);
});

test("HEVC codec string separates each non-trailing-zero constraint byte", () => {
  const result = parseIsoBmffInitializationMetadata(fixtureMoov(true, [0xB0, 0, 0, 0, 0, 1]));
  assert.equal(result.ok, true);
  assert.equal(result.videoCodecString, "hvc1.1.6.L93.B0.00.00.00.00.01");
});

test("tenc parser reads protected flag and per-sample IV size after both reserved/pattern bytes", () => {
  const result = parseIsoBmffInitializationMetadata(fixtureMoov());
  assert.equal(result.tencValid, true);
  assert.equal(result.defaultIsProtected, 1);
  assert.equal(result.defaultPerSampleIvSize, 8);
});

test("constant IV size is read only for protected samples with per-sample IV size zero", () => {
  const protectedConstantIv = parseIsoBmffInitializationMetadata(fixtureMoov(true, undefined, [0, 0, 1, 0], [8, 0, 0, 0, 0, 0, 0, 0, 0]));
  assert.equal(protectedConstantIv.defaultIsProtected, 1);
  assert.equal(protectedConstantIv.defaultPerSampleIvSize, 0);
  assert.equal(protectedConstantIv.constantIvSize, 8);

  const unprotected = parseIsoBmffInitializationMetadata(fixtureMoov(true, undefined, [0, 0, 0, 0], [8]));
  assert.equal(unprotected.defaultIsProtected, 0);
  assert.equal(unprotected.defaultPerSampleIvSize, 0);
  assert.equal(unprotected.constantIvSize, null);
});

test("bounded Range probe locates moov after mdat exceeds the 64 KiB prefix", async () => {
  const { file, moov } = progressiveFixture();
  const ranges = [];
  const fetchImpl = async (_url, init) => {
    const match = String(init.headers.Range).match(/^bytes=(\d+)-(\d+)$/);
    const start = Number(match[1]), end = Number(match[2]);
    ranges.push([start, end]);
    return rangeResponse(file, start, end);
  };
  const result = await probeDirectMediaMetadata("https://cdn.example.test/video.mp4?signature=must-not-leak", { fetchImpl, timeoutMs: 3000 });
  assert.equal(result.ok, true);
  assert.equal(result.moovOffset, file.length - moov.length);
  assert.equal(result.moovSize, moov.length);
  assert.equal(result.videoCodecString, "hvc1.1.6.L93.B0");
  assert.ok(result.rangeRequests >= 3);
  assert.ok(ranges.some(([start, end]) => start === result.moovOffset && end === result.moovOffset + moov.length - 1));
  assert.equal(JSON.stringify(result).includes("signature=must-not-leak"), false);
});

test("bounded Range probe rejects a server that ignores Range", async () => {
  const { file } = progressiveFixture();
  const result = await probeDirectMediaMetadata("https://cdn.example.test/video.mp4", {
    fetchImpl: async () => rangeResponse(file, 0, 65535, 200), timeoutMs: 1000
  });
  assert.equal(result.ok, false);
  assert.equal(result.failureClass, "range-not-honored");
  assert.equal(result.rangeRequests, 1);
});

test("EME matrix calls each configuration separately and skips hvcC-dependent cases if codec is unknown", async () => {
  const calls = [];
  const navigatorImpl = {
    async requestMediaKeySystemAccess(keySystem, configs) {
      calls.push({ keySystem, config: configs[0] });
      return { getConfiguration: () => configs[0] };
    }
  };
  const result = await runClearKeyEmeMatrix({ navigatorImpl });
  assert.deepEqual(result.map((x) => x.caseId), ["A1", "A2", "A3", "A4", "A5", "A6", "A7"]);
  assert.equal(calls.length, 4);
  assert.ok(result.filter((x) => ["A4", "A5", "A6"].includes(x.caseId)).every((x) => x.skipped));
  assert.ok(calls.every((x) => x.keySystem === "org.w3.clearkey"));
  assert.ok(calls.every((x) => x.config.sessionTypes[0] === "temporary"));
});

test("EME matrix uses the parsed codec and applies explicit cenc only to the individual capability", async () => {
  const calls = [];
  const navigatorImpl = {
    async requestMediaKeySystemAccess(_keySystem, configs) {
      calls.push(configs[0]);
      return { getConfiguration: () => configs[0] };
    }
  };
  const result = await runClearKeyEmeMatrix({ navigatorImpl, videoCodec: "hev1.2.4.L120.B0", audioCodec: "mp4a.40.2" });
  assert.equal(result.length, 7);
  assert.equal(calls.length, 7);
  assert.equal(calls[3].videoCapabilities[0].contentType, 'video/mp4; codecs="hev1.2.4.L120.B0"');
  assert.equal(calls[4].videoCapabilities[0].encryptionScheme, "cenc");
  assert.deepEqual(calls[5].initDataTypes, ["keyids"]);
  assert.equal(calls[6].videoCapabilities[0].contentType, 'video/mp4; codecs="hev1.2.4.L120.B0"');
  assert.equal(calls[6].audioCapabilities[0].contentType, 'audio/mp4; codecs="mp4a.40.2"');
});

test("EME matrix mirrors actual clear-audio media by using a video-only protected capability", async () => {
  const calls = [];
  const result = await runClearKeyEmeMatrix({
    navigatorImpl: {
      async requestMediaKeySystemAccess(_keySystem, configs) {
        calls.push(configs[0]);
        return { getConfiguration: () => configs[0] };
      }
    },
    videoCodec: "hvc1.1.6.L186",
    audioCodec: "mp4a.40.2",
    audioProtectionState: "clear"
  });
  assert.equal(calls.length, 7);
  assert.equal("audioCapabilities" in calls[6], false);
  assert.equal(result[6].note, "hvcC-video-only-audio-clear");
});
