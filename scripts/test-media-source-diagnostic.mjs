import assert from "node:assert/strict";
import { resolveMediaSourceForDiagnostic } from "../functions/media-source-diagnostic.js";
import { sealMediaSession } from "../functions/media-session.js";

const secret = "test-secret-0123456789abcdef0123456789";
const upstreamUrl = "https://cdn.example.com/video/episode.mp4?signature=diagnostic-only";
const contentKey = "00112233445566778899aabbccddeeff";

async function makeToken({ exp = Date.now() + 60_000, sources = [upstreamUrl] } = {}) {
  return sealMediaSession({
    v: 1,
    sources,
    key: contentKey,
    exp,
    episodeId: "episode-test",
    debugSession: "bxg-source-test-session-12345678"
  }, secret);
}

const token = await makeToken({
  sources: [upstreamUrl, "https://backup.example.net/video/episode.mp4?signature=backup-only"]
});
const data = await resolveMediaSourceForDiagnostic(token, secret);
assert.deepEqual(Object.keys(data).sort(), ["expiresAt", "host", "url"]);
assert.equal(data.url, upstreamUrl);
assert.equal(data.host, "cdn.example.com");
assert.ok(Number.isSafeInteger(data.expiresAt));
assert.equal(JSON.stringify(data).includes(contentKey), false, "content key must never be returned");

await assert.rejects(
  () => resolveMediaSourceForDiagnostic(token, ""),
  (error) => error.status === 503 && error.code === "MEDIA_SECRET_REQUIRED"
);

await assert.rejects(
  () => resolveMediaSourceForDiagnostic("not-a-valid-token", secret),
  (error) => error.status === 404 && error.code === "MEDIA_SESSION_INVALID"
);

const expiredToken = await makeToken({ exp: Date.now() - 1000 });
await assert.rejects(
  () => resolveMediaSourceForDiagnostic(expiredToken, secret),
  (error) => error.status === 410 && error.code === "MEDIA_SESSION_EXPIRED"
);

const unsafeToken = await makeToken({ sources: ["http://cdn.example.com/video.mp4"] });
await assert.rejects(
  () => resolveMediaSourceForDiagnostic(unsafeToken, secret),
  (error) => error.status === 502 && error.code === "MEDIA_SOURCE_REJECTED"
);

console.log("Media source diagnostic helper tests passed.");
