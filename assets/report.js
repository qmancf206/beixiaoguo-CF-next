const stringOrNull = (value) => typeof value === "string" ? value : null;
const numberOrNull = (value) => Number.isFinite(value) ? value : null;

function safeApiResult(item = {}) {
  return {
    id: stringOrNull(item.id),
    label: stringOrNull(item.label),
    host: stringOrNull(item.host),
    status: numberOrNull(item.status),
    elapsedMs: numberOrNull(item.elapsedMs),
    responseBytes: numberOrNull(item.responseBytes),
    contentType: stringOrNull(item.contentType),
    errorType: stringOrNull(item.errorType),
    readable: typeof item.readable === "boolean" ? item.readable : null,
  };
}

function safeMediaResult(item = {}) {
  const rangeStart = numberOrNull(item.rangeStart);
  const rangeEnd = numberOrNull(item.rangeEnd);
  return {
    sampleIndex: numberOrNull(item.sampleIndex),
    host: stringOrNull(item.host),
    finalHost: stringOrNull(item.finalHost),
    redirected: typeof item.redirected === "boolean" ? item.redirected : null,
    requestProfile: stringOrNull(item.requestProfile),
    rangeStart,
    rangeEnd,
    requestedRange: rangeStart !== null && rangeEnd !== null ? "bytes=" + rangeStart + "-" + rangeEnd : null,
    status: numberOrNull(item.status),
    elapsedMs: numberOrNull(item.elapsedMs),
    bytesRead: numberOrNull(item.bytesRead),
    contentRange: stringOrNull(item.contentRange),
    contentLength: stringOrNull(item.contentLength),
    acceptRanges: stringOrNull(item.acceptRanges),
    contentType: stringOrNull(item.contentType),
    bodyReadable: typeof item.bodyReadable === "boolean" ? item.bodyReadable : null,
    rangeVerified: typeof item.rangeVerified === "boolean" ? item.rangeVerified : null,
    outcome: stringOrNull(item.outcome),
    errorType: stringOrNull(item.errorType),
  };
}

function safeCencRuntimeResult(item = {}) {
  return {
    testedAt: stringOrNull(item.testedAt),
    runtimeLoaded: typeof item.runtimeLoaded === "boolean" ? item.runtimeLoaded : null,
    apiReady: typeof item.apiReady === "boolean" ? item.apiReady : null,
    pingPassed: typeof item.pingPassed === "boolean" ? item.pingPassed : null,
    wasmBytes: numberOrNull(item.wasmBytes),
    errorType: stringOrNull(item.errorType),
  };
}

function safeBatchRun(item = {}) {
  if (!item || typeof item !== "object") return null;
  const safeTextList = (value) => Array.isArray(value)
    ? value.filter((entry) => typeof entry === "string").map((entry) => entry.replace(/https?:\/\/[^\s]+/gi, "[URL redacted]").slice(0, 160)).slice(0, 20)
    : [];
  return {
    startedAt: stringOrNull(item.startedAt), completedAt: stringOrNull(item.completedAt),
    durationMs: numberOrNull(item.durationMs), status: stringOrNull(item.status),
    rangeMode: item.rangeMode === "full" ? "full" : item.rangeMode === "gaps" ? "gaps" : null,
    mediaSamplesRequested: numberOrNull(item.mediaSamplesRequested),
    mediaRangeRequestsAttempted: numberOrNull(item.mediaRangeRequestsAttempted),
    mediaRangeRequestsVerified: numberOrNull(item.mediaRangeRequestsVerified),
    apiTargetsTested: numberOrNull(item.apiTargetsTested), apiReadableCount: numberOrNull(item.apiReadableCount),
    capabilitiesCompleted: typeof item.capabilitiesCompleted === "boolean" ? item.capabilitiesCompleted : null,
    cencPingPassed: typeof item.cencPingPassed === "boolean" ? item.cencPingPassed : null,
    failedChecks: safeTextList(item.failedChecks), skippedChecks: safeTextList(item.skippedChecks),
  };
}

function safeCapabilitiesResult(item = {}) {
  return {
    secureContext: typeof item.secureContext === "boolean" ? item.secureContext : null,
    mediaSource: typeof item.mediaSource === "boolean" ? item.mediaSource : null,
    managedMediaSource: typeof item.managedMediaSource === "boolean" ? item.managedMediaSource : null,
    mseHvc1: typeof item.mseHvc1 === "boolean" ? item.mseHvc1 : null,
    mseHev1: typeof item.mseHev1 === "boolean" ? item.mseHev1 : null,
    mmsHvc1: typeof item.mmsHvc1 === "boolean" ? item.mmsHvc1 : null,
    progressiveHevc: stringOrNull(item.progressiveHevc),
    webCryptoAesCtr: typeof item.webCryptoAesCtr === "boolean" ? item.webCryptoAesCtr : null,
    opfs: typeof item.opfs === "boolean" ? item.opfs : null,
    serviceWorker: typeof item.serviceWorker === "boolean" ? item.serviceWorker : null,
    mediaCapabilities: item.mediaCapabilities && typeof item.mediaCapabilities === "object"
      ? {
          apiAvailable: typeof item.mediaCapabilities.apiAvailable === "boolean" ? item.mediaCapabilities.apiAvailable : null,
          supported: typeof item.mediaCapabilities.supported === "boolean" ? item.mediaCapabilities.supported : null,
          smooth: typeof item.mediaCapabilities.smooth === "boolean" ? item.mediaCapabilities.smooth : null,
          powerEfficient: typeof item.mediaCapabilities.powerEfficient === "boolean" ? item.mediaCapabilities.powerEfficient : null,
          errorType: stringOrNull(item.mediaCapabilities.errorType),
        }
      : null,
  };
}

export function makeSanitizedReport({
  generatedAt = new Date().toISOString(),
  pageOrigin = null,
  userAgent = null,
  apiResults = [],
  mediaResults = [],
  capabilities = null,
  cencRuntimeResult = null,
  batchRun = null,
} = {}) {
  return {
    schemaVersion: 5,
    project: "beixiaoguo-CF-next",
    generatedAt: stringOrNull(generatedAt),
    pageOrigin: stringOrNull(pageOrigin),
    userAgent: stringOrNull(userAgent),
    apiResults: Array.isArray(apiResults) ? apiResults.map(safeApiResult) : [],
    mediaResults: Array.isArray(mediaResults) ? mediaResults.map(safeMediaResult) : [],
    capabilities: capabilities ? safeCapabilitiesResult(capabilities) : null,
    cencRuntimeResult: cencRuntimeResult ? safeCencRuntimeResult(cencRuntimeResult) : null,
    batchRun: batchRun ? safeBatchRun(batchRun) : null,
    historicalEvidence: {
      date: "2026-11-30", mediaRangeSamples: 3, mediaRangeRequests: 6, exactRangePasses: 6,
      ranges: ["bytes=0-1023", "bytes=1024-2047"],
      scope: "用户提供的历史实测；原始 URL 未保留；不代表本轮部署或当前 URL 的测试结果。",
    },
    interpretationNotes: [
      "This export is a client-side diagnostic snapshot, not proof of end-to-end playback.",
      "The one-click suite can sequentially issue up to 15 independent media Range requests; each reads at most 1 KiB and non-206 bodies are cancelled.",
      "A readable 206 body without an exposed matching Content-Range does not independently verify the requested byte offset.",
      "Fetch errors alone do not distinguish CORS, DNS, TLS, redirects, or connection failures.",
      "CORS response headers not exposed to JavaScript must be inspected in browser DevTools.",
      "Media Range sends the existing server-side proxy Accept value and uses no-referrer; an HTTP 403 still does not identify its exact upstream cause.",
      "The CENC WASM self-test loads only same-origin build assets and invokes a ping method; it does not verify real-media decryption or playback.",
      "No full media URL, URL query, request/response body, Cookie, token, or content key is included by the exporter.",
    ],
  };
}
