export function createDecryptedMediaStream(options) {
  const reader = options.reader;
  const decrypt = options.decrypt;
  const releaseLease = typeof options.releaseLease === "function" ? options.releaseLease : () => {};
  const onError = typeof options.onError === "function" ? options.onError : () => {};
  let position = options.start;
  let remaining = options.expectedLength;
  let initial = options.firstChunk;
  let released = false;

  function releaseOnce() {
    if (released) return;
    released = true;
    try { releaseLease(); } catch (_) {}
  }

  function reportError(error) {
    try { onError(error, position, remaining); } catch (_) {}
  }

  return new ReadableStream({
    async pull(controller) {
      try {
        let chunk;
        let alreadyDecrypted = false;
        if (initial !== null) {
          chunk = initial;
          initial = null;
          alreadyDecrypted = true;
        } else {
          if (remaining === 0) {
            controller.close();
            releaseOnce();
            return;
          }
          const result = await reader.read();
          if (result.done) {
            if (remaining !== 0) throw new Error("upstream ended before Range completion");
            controller.close();
            releaseOnce();
            return;
          }
          if (!result.value?.byteLength) return;
          chunk = result.value instanceof Uint8Array ? result.value : new Uint8Array(result.value);
        }
        if (chunk.byteLength > remaining) {
          chunk = chunk.subarray(0, remaining);
          void reader.cancel().catch(() => {});
        }
        if (chunk.byteLength === 0) {
          if (remaining === 0) { controller.close(); releaseOnce(); }
          return;
        }
        if (!alreadyDecrypted && decrypt(position, chunk) !== true) {
          throw new Error("CENC layout unavailable in this edge isolate");
        }
        position += chunk.byteLength;
        remaining -= chunk.byteLength;
        controller.enqueue(chunk);
        if (remaining === 0) {
          controller.close();
          void reader.cancel().catch(() => {});
          releaseOnce();
        }
      } catch (error) {
        reportError(error);
        controller.error(error);
        releaseOnce();
      }
    },
    async cancel(reason) {
      try { return await reader.cancel(reason); }
      finally { releaseOnce(); }
    }
  });
}
