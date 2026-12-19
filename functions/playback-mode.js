export function normalizePlaybackMediaMode(value) {
  return value === "eme-direct" ? "eme-direct" : "edge";
}
export const EME_DIRECT_NO_STORE_HEADERS = Object.freeze({
  "Cache-Control": "no-store, max-age=0", "Pragma": "no-cache", "Referrer-Policy": "no-referrer"
});
export function buildEmeDirectPlaybackInfo(info, safeSources, key, expiresAt) {
  if (!info || typeof info !== "object") throw new TypeError("Playback info is required.");
  if (!Array.isArray(safeSources) || !safeSources.length || typeof safeSources[0] !== "string") throw new TypeError("A validated upstream media URL is required.");
  let source;
  try { source = new URL(safeSources[0]); } catch { throw new TypeError("The upstream media URL is invalid."); }
  if (source.protocol !== "https:" || source.username || source.password) throw new TypeError("The upstream media URL must be HTTPS without user info.");
  if (typeof key !== "string" || !/^[a-fA-F0-9]{32}$/.test(key)) throw new TypeError("ClearKey must be exactly 16 bytes in hexadecimal form.");
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) throw new TypeError("The upstream playback URL has expired.");
  const backupSources = (Array.isArray(safeSources) ? safeSources.slice(1) : []).map((raw) => {
    try {
      const backup = new URL(String(raw || ""));
      return backup.protocol === "https:" && !backup.username && !backup.password && backup.href !== source.href
        ? backup.href : "";
    } catch { return ""; }
  }).filter(Boolean);
  const result = { ...info, src: source.href, cencMode: "eme-direct", clearKeyHex: key, expires_at: Math.floor(expiresAt / 1000) };
  if (backupSources.length) result.backupSources = backupSources;
  return result;
}
