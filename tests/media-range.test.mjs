import test from "node:test";
import assert from "node:assert/strict";
import {
  MEDIA_RANGES,
  getMediaRange,
  formatMediaRange,
  validateRangeHeaders,
  classifyMediaRangeResponse,
} from "../assets/media-range.js";

test("defines initial and non-zero 1 KiB byte ranges", () => {
  assert.deepEqual(MEDIA_RANGES.start, { id: "start", label: "文件开头", start: 0, end: 1023 });
  assert.deepEqual(MEDIA_RANGES.offset, { id: "offset", label: "近端非零偏移", start: 1024, end: 2047 });
  assert.equal(formatMediaRange(getMediaRange("start")), "bytes=0-1023");
  assert.equal(formatMediaRange(getMediaRange("offset")), "bytes=1024-2047");
  assert.deepEqual(MEDIA_RANGES.deep, { id: "deep", label: "远端偏移 1 MiB", start: 1048576, end: 1049599 });
  assert.equal(formatMediaRange(getMediaRange("deep")), "bytes=1048576-1049599");
  assert.equal(getMediaRange("unknown"), null);
});

test("validates matching Content-Range and Content-Length at both offsets", () => {
  assert.deepEqual(validateRangeHeaders({
    range: MEDIA_RANGES.start,
    contentRange: "bytes 0-1023/5601779",
    contentLength: "1024",
  }), { valid: true, rangeVerified: true, outcome: "range-headers-verified" });
  assert.equal(validateRangeHeaders({
    range: MEDIA_RANGES.offset,
    contentRange: "bytes 1024-2047/5601779",
    contentLength: "1024",
  }).valid, true);
  assert.equal(validateRangeHeaders({
    range: MEDIA_RANGES.deep,
    contentRange: "bytes 1048576-1049599/5601779",
    contentLength: "1024",
  }).valid, true);
});

test("rejects wrong offsets, malformed Content-Range and wrong lengths", () => {
  assert.equal(validateRangeHeaders({
    range: MEDIA_RANGES.offset,
    contentRange: "bytes 0-1023/5601779",
    contentLength: "1024",
  }).outcome, "range-content-range-mismatch");
  assert.equal(validateRangeHeaders({
    range: MEDIA_RANGES.offset,
    contentRange: "not-a-range",
    contentLength: "1024",
  }).outcome, "range-content-range-invalid");
  assert.equal(validateRangeHeaders({
    range: MEDIA_RANGES.offset,
    contentRange: "bytes 1024-2047/5601779",
    contentLength: "512",
  }).outcome, "range-content-length-mismatch");
});

test("requires a full readable 1 KiB body and distinguishes hidden Content-Range", () => {
  assert.deepEqual(classifyMediaRangeResponse({
    status: 206,
    range: MEDIA_RANGES.offset,
    contentRange: "bytes 1024-2047/5601779",
    contentLength: "1024",
    bytesRead: 1024,
  }), {
    state: "ok", bodyReadable: true, rangeVerified: true, outcome: "range-verified",
  });

  const hiddenHeader = classifyMediaRangeResponse({
    status: 206,
    range: MEDIA_RANGES.offset,
    contentRange: null,
    contentLength: "1024",
    bytesRead: 1024,
  });
  assert.equal(hiddenHeader.state, "partial");
  assert.equal(hiddenHeader.bodyReadable, true);
  assert.equal(hiddenHeader.rangeVerified, false);

  assert.equal(classifyMediaRangeResponse({
    status: 206,
    range: MEDIA_RANGES.offset,
    contentRange: "bytes 1024-2047/5601779",
    contentLength: "1024",
    bytesRead: 300,
  }).outcome, "range-short-body");
});

test("does not classify non-206 responses as valid Range results", () => {
  assert.deepEqual(classifyMediaRangeResponse({
    status: 200,
    range: MEDIA_RANGES.start,
    bytesRead: 1024,
  }), {
    state: "bad", bodyReadable: false, rangeVerified: false, outcome: "range-status-not-206",
  });
});
