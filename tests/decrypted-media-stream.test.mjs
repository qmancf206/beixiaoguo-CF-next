import test from "node:test";
import assert from "node:assert/strict";
import { createDecryptedMediaStream } from "../functions/decrypted-media-stream.js";

test("20 streams release their CENC lease after first-chunk cancellation", async () => {
  for (let i = 0; i < 20; i += 1) {
    let cancelCalls = 0;
    let releaseCalls = 0;
    const reader = {
      async read() { return { done: false, value: Uint8Array.from([9, 8, 7, 6]) }; },
      async cancel() { cancelCalls += 1; }
    };
    const stream = createDecryptedMediaStream({
      reader, start: 0, expectedLength: 64,
      firstChunk: Uint8Array.from([1, 2, 3, 4]),
      decrypt() { return true; },
      releaseLease() { releaseCalls += 1; }
    });
    const streamReader = stream.getReader();
    const first = await streamReader.read();
    assert.equal(first.done, false);
    assert.deepEqual(Array.from(first.value), [1, 2, 3, 4]);
    await streamReader.cancel("seek-or-switch");
    assert.equal(cancelCalls, 1);
    assert.equal(releaseCalls, 1);
  }
});

test("normal completion releases once and decrypts later chunks", async () => {
  let releaseCalls = 0;
  let cancelCalls = 0;
  const reader = {
    async read() { return { done: false, value: Uint8Array.from([3, 4]) }; },
    async cancel() { cancelCalls += 1; }
  };
  const stream = createDecryptedMediaStream({
    reader, start: 10, expectedLength: 4,
    firstChunk: Uint8Array.from([1, 2]),
    decrypt(offset, chunk) { assert.equal(offset, 12); chunk[0] += 10; return true; },
    releaseLease() { releaseCalls += 1; }
  });
  const output = [];
  const streamReader = stream.getReader();
  while (true) {
    const part = await streamReader.read();
    if (part.done) break;
    output.push(...part.value);
  }
  assert.deepEqual(output, [1, 2, 13, 4]);
  assert.equal(releaseCalls, 1);
  assert.equal(cancelCalls, 1);
});

test("decrypt failure errors the stream and releases its lease", async () => {
  let releaseCalls = 0;
  let errors = 0;
  const reader = {
    async read() { return { done: false, value: Uint8Array.from([3, 4]) }; },
    async cancel() {}
  };
  const stream = createDecryptedMediaStream({
    reader, start: 0, expectedLength: 4, firstChunk: Uint8Array.from([1, 2]),
    decrypt() { return false; },
    releaseLease() { releaseCalls += 1; },
    onError() { errors += 1; }
  });
  const streamReader = stream.getReader();
  await streamReader.read();
  await assert.rejects(streamReader.read(), /CENC layout unavailable/);
  assert.equal(releaseCalls, 1);
  assert.equal(errors, 1);
});

test("truncated upstream response errors and releases its lease", async () => {
  let releaseCalls = 0;
  let errors = 0;
  const reader = { async read() { return { done: true }; }, async cancel() {} };
  const stream = createDecryptedMediaStream({
    reader, start: 0, expectedLength: 4, firstChunk: Uint8Array.from([1, 2]),
    decrypt() { return true; },
    releaseLease() { releaseCalls += 1; },
    onError(error) { assert.match(error.message, /ended before Range completion/); errors += 1; }
  });
  const streamReader = stream.getReader();
  await streamReader.read();
  await assert.rejects(streamReader.read(), /ended before Range completion/);
  assert.equal(releaseCalls, 1);
  assert.equal(errors, 1);
});
