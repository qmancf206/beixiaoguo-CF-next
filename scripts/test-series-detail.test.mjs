import assert from "node:assert/strict";
import test from "node:test";
import { loadSeriesDetail } from "../functions/series-detail.js";

test("series detail mirrors native getSeries then listEpisodes and preserves response shape", async () => {
  const calls = [];
  const series = { id: "series-1", title: "sample" };
  const episodes = [{ id: "episode-1" }];
  const callClient = async (_session, method, _trace, ...args) => {
    calls.push([method, ...args]);
    if (method === "getSeries") return series;
    if (method === "listEpisodes") return { items: episodes };
    throw new Error("unexpected SDK method: " + method);
  };
  const result = await loadSeriesDetail(callClient, "session-1", [], "series-1");
  assert.deepEqual(calls, [
    ["getSeries", "series-1"],
    ["listEpisodes", "series-1", { cursor: "", pageSize: 100 }],
  ]);
  assert.deepEqual(result, { series, episodes });
});

test("ANONYMOUS_LIMITED on episodes keeps the series and returns an empty array", async () => {
  let diagnosticCount = 0;
  const callClient = async (_session, method) => {
    if (method === "getSeries") return { id: "series-1" };
    throw Object.assign(new Error("anonymous response was empty"), { code: "ANONYMOUS_LIMITED" });
  };
  const result = await loadSeriesDetail(callClient, "session-1", [], "series-1", () => diagnosticCount++);
  assert.deepEqual(result, { series: { id: "series-1" }, episodes: [] });
  assert.equal(diagnosticCount, 1);
});

test("non-anonymous episode errors remain visible", async () => {
  const failure = Object.assign(new Error("transport failed"), { code: "TRANSPORT" });
  const callClient = async (_session, method) => {
    if (method === "getSeries") return { id: "series-1" };
    throw failure;
  };
  await assert.rejects(loadSeriesDetail(callClient, "session-1", [], "series-1"), e => e === failure);
});

test("missing series skips the episodes request", async () => {
  const calls = [];
  const result = await loadSeriesDetail(async (_session, method) => { calls.push(method); return null; }, "session-1", [], "series-1");
  assert.deepEqual(result, { series: null, episodes: [] });
  assert.deepEqual(calls, ["getSeries"]);
});
