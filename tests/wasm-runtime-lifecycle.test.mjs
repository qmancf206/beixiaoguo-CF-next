import test from "node:test";
import assert from "node:assert/strict";
import { watchGoRuntimeExit } from "../assets/wasm-runtime-lifecycle.js";

test("Go runtime observer invalidates after an unexpected normal exit", async () => {
  let resolveRun;
  const runPromise = new Promise((resolve) => { resolveRun = resolve; });
  const errors = [];
  const notified = watchGoRuntimeExit(runPromise, (error) => errors.push(error));
  resolveRun(); await runPromise; await Promise.resolve();
  assert.equal(notified(), true); assert.equal(errors.length, 1);
  assert.match(errors[0].message, /exited unexpectedly/);
});

test("Go runtime observer invalidates after an exceptional exit", async () => {
  let rejectRun;
  const runPromise = new Promise((_, reject) => { rejectRun = reject; });
  const errors = [];
  const notified = watchGoRuntimeExit(runPromise, (error) => errors.push(error));
  const expected = new Error("Go program has already exited");
  rejectRun(expected); await assert.rejects(runPromise, /already exited/); await Promise.resolve();
  assert.equal(notified(), true); assert.equal(errors.length, 1); assert.equal(errors[0], expected);
});

test("Go runtime observer reports an exit at most once", async () => {
  let resolveRun;
  const runPromise = new Promise((resolve) => { resolveRun = resolve; });
  let count = 0;
  const notified = watchGoRuntimeExit(runPromise, () => { count++; });
  resolveRun(); await runPromise; await Promise.resolve();
  assert.equal(notified(), true); assert.equal(count, 1);
});
