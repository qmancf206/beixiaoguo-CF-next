import test from "node:test";
import assert from "node:assert/strict";
import {
  ROUTE_B_LIMITS,
  insertSpanChunk,
  readSpanFromChunks,
  parseContentRange,
  parseTopLevelBoxHeader,
  summarizeMseSupport,
  availableMediaSourceConstructor,
  findRouteBGopIndex,
  findNextRouteBGopIndex,
  getRouteBGopAppendDisposition,
  getRouteBLeaseExpiry,
  runRouteBContinuous,
  runRouteBFirstGop
} from "../assets/route-b.js";

test("Route B exposes continuous GOP playback and a separate first-GOP diagnostic", () => {
  assert.equal(typeof runRouteBContinuous, "function");
  assert.equal(typeof runRouteBFirstGop, "function");
});

test("Route B refills the first gap after seeking back into an earlier buffered range", () => {
  const gops = Array.from({length: 32}, (_, index) => ({
    index, startSec: index * 2, endSec: (index + 1) * 2
  }));
  // Previously appended ranges are [0..34] and [40..64], while the playhead
  // has returned to 20 seconds. The scheduler must refill GOP 17 at 34s.
  const next = findNextRouteBGopIndex(gops, 34, 20, (gop) =>
    gop.index <= 16 || gop.index >= 20
  );
  assert.equal(next, 17);
  assert.equal(findNextRouteBGopIndex(gops, null, 41, () => false), 20);
});

test("Route B does not repeatedly append a GOP that failed to become fully buffered", () => {
  const gop = { index: 2, startSec: 7.3, endSec: 11.5666666667 };
  const appended = new Map([[2, { startSec: gop.startSec, endSec: gop.endSec }]]);
  assert.equal(getRouteBGopAppendDisposition(gop, appended, () => false), "buffer-gap");
  assert.equal(getRouteBGopAppendDisposition(gop, appended, () => true), "already-buffered");
  assert.equal(getRouteBGopAppendDisposition({ ...gop, index: 3 }, appended, () => false), "append");
  const sameGeneration = new Map([[2, { ...gop, generation: 4 }]]);
  assert.equal(getRouteBGopAppendDisposition(gop, sameGeneration, () => false, 4), "buffer-gap");
  assert.equal(getRouteBGopAppendDisposition(gop, sameGeneration, () => false, 5), "append");
});

test("Route B advances past an already-buffered GOP at a short GOP boundary", () => {
  const gops = [
    { index: 0, startSec: 0, endSec: 3.65 },
    { index: 1, startSec: 3.65, endSec: 7.3 },
    { index: 2, startSec: 7.3, endSec: 11.5 },
    { index: 3, startSec: 11.5666667, endSec: 15.8 }
  ];
  const next = findNextRouteBGopIndex(gops, 11.5, 11.5, (gop) => gop.index <= 2);
  assert.equal(next, 3);
});

test("Route B renews a 45-minute layout lease while the media URL remains valid", () => {
  const now = 1_000_000;
  assert.equal(getRouteBLeaseExpiry(now, now + 60 * 60 * 1000), now + 45 * 60 * 1000);
  assert.equal(getRouteBLeaseExpiry(now, now + 2 * 60 * 1000), now + 2 * 60 * 1000);
  assert.equal(getRouteBLeaseExpiry(now, now - 1), now);
});

test("Route B maps a seek timestamp to the GOP covering that presentation time", () => {
  const gops = [
    {index:0,startSec:0,endSec:2.04},
    {index:1,startSec:2.04,endSec:4.08},
    {index:2,startSec:4.08,endSec:6.12},
    {index:3,startSec:6.12,endSec:8.16}
  ];
  assert.equal(findRouteBGopIndex(gops,0),0);
  assert.equal(findRouteBGopIndex(gops,2.04),1);
  assert.equal(findRouteBGopIndex(gops,5.9),2);
  assert.equal(findRouteBGopIndex(gops,7.8),3);
  assert.equal(findRouteBGopIndex(gops,100),3);
  assert.equal(findRouteBGopIndex([],3),0);
});

test("Range parser requires a concrete, internally consistent byte range", () => {
  assert.deepEqual(parseContentRange("bytes 0-0/12345"), { start: 0, end: 0, total: 12345 });
  assert.deepEqual(parseContentRange("bytes 65536-131071/1000000"), { start: 65536, end: 131071, total: 1000000 });
  for (const value of ["", "bytes */123", "bytes 2-1/10", "bytes 0-9/9", "items 0-1/10", "bytes 0-1/*"]) {
    assert.equal(parseContentRange(value), null, value);
  }
});

test("MP4 top-level header parser supports standard, extended-size and to-EOF boxes", () => {
  const normal = new Uint8Array([0,0,0,16, 109,100,97,116, 1,2,3,4,5,6,7,8]);
  assert.deepEqual(parseTopLevelBoxHeader(normal, 0, 100), {
    valid: true, type: "mdat", offset: 0, size: 16, headerBytes: 8,
    payloadOffset: 8, end: 16, payloadBytes: 8
  });
  const extended = new Uint8Array([0,0,0,1, 102,116,121,112, 0,0,0,0,0,0,0,16]);
  assert.equal(parseTopLevelBoxHeader(extended, 0, 100).headerBytes, 16);
  assert.equal(parseTopLevelBoxHeader(extended, 0, 100).size, 16);
  const toEnd = new Uint8Array([0,0,0,0, 109,100,97,116]);
  assert.equal(parseTopLevelBoxHeader(toEnd, 20, 120).size, 100);
  assert.equal(parseTopLevelBoxHeader(new Uint8Array([1,2]), 0, 100).valid, false);
  const invalid = new Uint8Array([0,0,0,4, 109,100,97,116]);
  assert.equal(parseTopLevelBoxHeader(invalid, 0, 100).valid, false);
});

test("MSE constructor selection falls back to ManagedMediaSource when needed", () => {
  const savedMediaSource = globalThis.MediaSource;
  const savedManaged = globalThis.ManagedMediaSource;
  try {
    globalThis.MediaSource = undefined;
    class FakeManagedMediaSource {
      static isTypeSupported() { return true; }
    }
    globalThis.ManagedMediaSource = FakeManagedMediaSource;
    assert.equal(availableMediaSourceConstructor(), FakeManagedMediaSource);
    assert.equal(summarizeMseSupport(availableMediaSourceConstructor(), "hvc1.1.6.L186", "mp4a.40.2").mediaSourceAvailable, true);
  } finally {
    if (savedMediaSource === undefined) delete globalThis.MediaSource;
    else globalThis.MediaSource = savedMediaSource;
    if (savedManaged === undefined) delete globalThis.ManagedMediaSource;
    else globalThis.ManagedMediaSource = savedManaged;
  }
});

test("MSE capability reporting probes separate tracks and the combined codec string", () => {
  const seen = [];
  const FakeMediaSource = {
    isTypeSupported(type) {
      seen.push(type);
      return type.includes("hvc1") || type.includes("mp4a.40.2");
    }
  };
  const result = summarizeMseSupport(FakeMediaSource, "hvc1.1.6.L186", "mp4a.40.2");
  assert.equal(result.mediaSourceAvailable, true);
  assert.equal(result.videoSupported, true);
  assert.equal(result.audioSupported, true);
  assert.equal(result.combinedSupported, true);
  assert.equal(seen.length, 3);
  assert.match(seen[0], /hvc1\.1\.6\.L186/);
  assert.match(seen[1], /mp4a\.40\.2/);
  assert.match(seen[2], /hvc1\.1\.6\.L186,mp4a\.40\.2/);
  assert.deepEqual(
    { maxRequests: ROUTE_B_LIMITS.maxRequests, maxRangeBytes: ROUTE_B_LIMITS.maxRangeBytes, maxMediaWindows: ROUTE_B_LIMITS.maxMediaWindows },
    { maxRequests: 32, maxRangeBytes: 4 * 1024 * 1024, maxMediaWindows: 4 }
  );
});

test("MSE capability reporting does not claim support when MediaSource is unavailable", () => {
  const result = summarizeMseSupport(null, "hvc1.1.6.L186", "mp4a.40.2");
  assert.equal(result.mediaSourceAvailable, false);
  assert.equal(result.videoSupported, null);
  assert.equal(result.audioSupported, null);
  assert.equal(result.combinedSupported, null);
});


test("Route B span chunk cache handles overlaps and cross-chunk reads", () => {
  const truth = Uint8Array.from({length:1000},(_,i)=>i%251);
  const chunks = [];
  assert.equal(insertSpanChunk(chunks,0,truth.subarray(0,100)),100);
  assert.equal(insertSpanChunk(chunks,50,truth.subarray(50,250)),150);
  assert.equal(insertSpanChunk(chunks,400,truth.subarray(400,600)),200);
  assert.equal(insertSpanChunk(chunks,10,truth.subarray(10,90)),0);
  assert.deepEqual(readSpanFromChunks(chunks,0,250),truth.subarray(0,250));
  assert.equal(readSpanFromChunks(chunks,200,100),null);
  assert.equal(insertSpanChunk(chunks,250,truth.subarray(250,400)),150);
  assert.deepEqual(readSpanFromChunks(chunks,0,600),truth.subarray(0,600));
});

test("Route B keeps seek lease helper in scope and starts with one GOP", async () => {
  const {readFile} = await import("node:fs/promises");
  const source = await readFile(new URL("../assets/route-b.js",import.meta.url),"utf8");
  assert.ok(source.indexOf("const keepLeaseAlive = () =>") < source.indexOf("const onSeeking = () =>"),
    "keepLeaseAlive must be declared before onSeeking");
  assert.equal(ROUTE_B_LIMITS.startupGopCount,1);
});
