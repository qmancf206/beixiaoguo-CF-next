export const MEDIA_RANGE_BYTES = 1024;

export const MEDIA_RANGES = Object.freeze({
  start: Object.freeze({ id: "start", label: "文件开头", start: 0, end: 1023 }),
  offset: Object.freeze({ id: "offset", label: "近端非零偏移", start: 1024, end: 2047 }),
  deep: Object.freeze({ id: "deep", label: "远端偏移 1 MiB", start: 1048576, end: 1049599 }),
});

export function getMediaRange(id) {
  return MEDIA_RANGES[id] || null;
}

export function formatMediaRange(range) {
  if (!range || !Number.isSafeInteger(range.start) || !Number.isSafeInteger(range.end) || range.start < 0 || range.end < range.start) {
    throw new TypeError("Invalid media byte range");
  }
  return "bytes=" + range.start + "-" + range.end;
}

export function validateRangeHeaders({ range, contentRange = null, contentLength = null } = {}) {
  if (!range || !Number.isSafeInteger(range.start) || !Number.isSafeInteger(range.end) || range.start < 0 || range.end < range.start) {
    return { valid: false, rangeVerified: false, outcome: "invalid-request-range" };
  }
  const expectedLength = range.end - range.start + 1;
  const exposedContentRange = typeof contentRange === "string" && contentRange.trim() ? contentRange.trim() : null;
  if (exposedContentRange) {
    const match = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i.exec(exposedContentRange);
    if (!match) return { valid: false, rangeVerified: false, outcome: "range-content-range-invalid" };
    const actualStart = Number(match[1]);
    const actualEnd = Number(match[2]);
    const total = match[3] === "*" ? null : Number(match[3]);
    if (!Number.isSafeInteger(actualStart) || !Number.isSafeInteger(actualEnd) || actualStart !== range.start || actualEnd !== range.end ||
        (total !== null && (!Number.isSafeInteger(total) || total <= actualEnd))) {
      return { valid: false, rangeVerified: false, outcome: "range-content-range-mismatch" };
    }
  }
  if (contentLength !== null && contentLength !== undefined && String(contentLength).trim() !== "") {
    const declaredLength = Number(String(contentLength).trim());
    if (!Number.isSafeInteger(declaredLength) || declaredLength !== expectedLength) {
      return { valid: false, rangeVerified: Boolean(exposedContentRange), outcome: "range-content-length-mismatch" };
    }
  }
  return { valid: true, rangeVerified: Boolean(exposedContentRange), outcome: exposedContentRange ? "range-headers-verified" : "range-content-range-unexposed" };
}

export function classifyMediaRangeResponse({ status, range, contentRange = null, contentLength = null, bytesRead = 0 } = {}) {
  if (status !== 206) {
    return { state: "bad", bodyReadable: false, rangeVerified: false, outcome: "range-status-not-206" };
  }
  const headers = validateRangeHeaders({ range, contentRange, contentLength });
  if (!headers.valid) {
    return { state: "bad", bodyReadable: false, rangeVerified: false, outcome: headers.outcome };
  }
  const expectedLength = range.end - range.start + 1;
  if (bytesRead !== expectedLength) {
    return { state: "bad", bodyReadable: false, rangeVerified: false, outcome: bytesRead === 0 ? "range-empty-body" : "range-short-body" };
  }
  return {
    state: headers.rangeVerified ? "ok" : "partial",
    bodyReadable: true,
    rangeVerified: headers.rangeVerified,
    outcome: headers.rangeVerified ? "range-verified" : "range-body-readable-unverified",
  };
}