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
  return {
    host: stringOrNull(item.host),
    finalHost: stringOrNull(item.finalHost),
    redirected: typeof item.redirected === "boolean" ? item.redirected : null,
    requestProfile: stringOrNull(item.requestProfile),
    requestedRange: "bytes=0-1023",
    status: numberOrNull(item.status),
    elapsedMs: numberOrNull(item.elapsedMs),
    bytesRead: numberOrNull(item.bytesRead),
    contentRange: stringOrNull(item.contentRange),
    contentLength: stringOrNull(item.contentLength),
    acceptRanges: stringOrNull(item.acceptRanges),
    contentType: stringOrNull(item.contentType),
    bodyReadable: typeof item.bodyReadable === "boolean" ? item.bodyReadable : null,
    outcome: stringOrNull(item.outcome),
    errorType: stringOrNull(item.errorType),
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
  mediaResult = null,
  capabilities = null,
} = {}) {
  return {
    schemaVersion: 2,
    project: "beixiaoguo-CF-next",
    generatedAt: stringOrNull(generatedAt),
    pageOrigin: stringOrNull(pageOrigin),
    userAgent: stringOrNull(userAgent),
    apiResults: Array.isArray(apiResults) ? apiResults.map(safeApiResult) : [],
    mediaResult: mediaResult ? safeMediaResult(mediaResult) : null,
    capabilities: capabilities ? safeCapabilitiesResult(capabilities) : null,
    interpretationNotes: [
      "This export is a client-side diagnostic snapshot, not proof of end-to-end playback.",
      "Fetch errors alone do not distinguish CORS, DNS, TLS, redirects, or connection failures.",
      "CORS response headers not exposed to JavaScript must be inspected in browser DevTools.",
      "Media Range sends the existing server-side proxy Accept value and uses no-referrer; an HTTP 403 still does not identify its exact upstream cause.",
      "No full media URL, URL query, request/response body, Cookie, token, or content key is included by the exporter.",
    ],
  };
}
