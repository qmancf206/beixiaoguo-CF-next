import test from "node:test";
import assert from "node:assert/strict";
import {normalizePlaybackPrefetchOptions,MAX_EDGE_PREFETCH_COUNT,MAX_EDGE_MEDIA_WARM_COUNT} from "../functions/playback-prefetch-options.js";

test("playback prefetch independently caps parsing and full-media warming",()=>{
  const result=normalizePlaybackPrefetchOptions({
    episodeIds:["ep-1","ep-2","ep-3","ep-4"],
    edgePrefetchCount:3,
    mediaWarmCount:2
  });
  assert.deepEqual(result,{episodeIds:["ep-1","ep-2","ep-3"],edgePrefetchCount:3,mediaWarmCount:2});
});
test("zero prefetch prevents every upstream resolve and media warm",()=>{
  assert.deepEqual(normalizePlaybackPrefetchOptions({
    episodeIds:["ep-1","ep-2"],edgePrefetchCount:0,mediaWarmCount:3
  }),{episodeIds:[],edgePrefetchCount:0,mediaWarmCount:0});
});
test("media warm cannot exceed parsed episode count or server hard limit",()=>{
  const result=normalizePlaybackPrefetchOptions({
    episodeIds:["ep-1","ep-2"],edgePrefetchCount:9,mediaWarmCount:99
  });
  assert.equal(result.edgePrefetchCount,MAX_EDGE_PREFETCH_COUNT);
  assert.deepEqual(result.episodeIds,["ep-1","ep-2"]);
  assert.equal(result.mediaWarmCount,2);
  assert.equal(MAX_EDGE_MEDIA_WARM_COUNT,3);
});
test("invalid, duplicate and oversized identifiers are filtered and deduplicated",()=>{
  const result=normalizePlaybackPrefetchOptions({
    episodeIds:[" ep-1 ","","ep-1", "x".repeat(129), "ep-2"],
    edgePrefetchCount:6,
    mediaWarmCount:-2
  });
  assert.deepEqual(result,{episodeIds:["ep-1","ep-2"],edgePrefetchCount:6,mediaWarmCount:0});
});
test("omitted controls preserve backward-compatible parse count but do not warm media",()=>{
  const result=normalizePlaybackPrefetchOptions({episodeIds:["ep-1","ep-2"]});
  assert.deepEqual(result,{episodeIds:["ep-1","ep-2"],edgePrefetchCount:2,mediaWarmCount:0});
});
