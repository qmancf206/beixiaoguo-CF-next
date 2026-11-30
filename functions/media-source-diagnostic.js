import { openMediaSession, safeMediaSource } from "./media-session.js";

function diagnosticError(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

/**
 * Resolve only the primary HTTPS source of an already-issued media session.
 * The CENC content key remains server-side and is never part of this result.
 */
export async function resolveMediaSourceForDiagnostic(token, secret) {
  if (typeof secret !== "string" || secret.length < 32) {
    throw diagnosticError(503, "MEDIA_SECRET_REQUIRED", "媒体诊断服务未配置有效 Secret。");
  }

  let media;
  try {
    media = await openMediaSession(token, secret);
  } catch (_) {
    throw diagnosticError(404, "MEDIA_SESSION_INVALID", "播放会话无效，请重新播放当前分集后重试。");
  }

  if (media.exp <= Date.now()) {
    throw diagnosticError(410, "MEDIA_SESSION_EXPIRED", "播放会话已过期，请重新播放当前分集后重试。");
  }

  let normalized;
  try {
    normalized = safeMediaSource(media.sources[0]);
  } catch (_) {
    throw diagnosticError(502, "MEDIA_SOURCE_REJECTED", "无法提取有效的上游测试地址，请重新播放当前分集。");
  }

  const source = new URL(normalized);
  return {
    url: source.href,
    host: source.hostname,
    expiresAt: media.exp
  };
}
