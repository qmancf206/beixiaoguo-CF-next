import test from "node:test";
import assert from "node:assert/strict";
import { createCencContextRegistry } from "../functions/cenc-context-registry.js";

test("33 concurrent unique layout opens soft-overflow without evicting active fetch contexts", () => {
  let now = 1000;
  const registry = createCencContextRegistry({ maxEntries: 32, idleTtlMs: 120000, now: () => now });
  const releases = [];
  for (let i = 0; i < 33; i += 1) {
    releases.push(registry.acquire("token-" + i, {
      sources: ["https://media.example/" + i], exp: now + 600000
    }, 100000 + i));
  }
  assert.equal(registry.size, 33);
  const first = registry.get("token-0");
  assert.ok(first);
  assert.equal(first.total, 100000);
  assert.deepEqual(first.sources, ["https://media.example/0"]);
  releases[0]();
  releases[0]();
  assert.equal(registry.size, 32);
  assert.equal(registry.get("token-0"), null);
  for (let i = 1; i < releases.length; i += 1) releases[i]();
  assert.ok(registry.size <= 32);
});

test("active fetch context has a bounded idle fallback and idempotent release", () => {
  let now = 5000;
  const registry = createCencContextRegistry({ maxEntries: 32, idleTtlMs: 120000, now: () => now });
  const release = registry.acquire("slow-open", {
    sources: ["https://media.example/slow"], exp: now + 600000
  }, 2048);
  assert.ok(registry.get("slow-open"));
  now += 120001;
  assert.equal(registry.get("slow-open"), null);
  assert.equal(registry.size, 0);
  release();
  release();
  assert.equal(registry.size, 0);
});
