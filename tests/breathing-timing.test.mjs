import test from "node:test";
import assert from "node:assert/strict";
import {INHALE_MS,HOLD_MS,EXHALE_MS,REST_MS,CYCLE_MS,MIN_SCALE,snapshotAt,ringProgressAt,ringOpacityAt} from "../src/lib/breathing.ts";
test("breathing uses a five-second inhale, four-second hold, six-second exhale and one-second rest",()=>{
 assert.deepEqual([INHALE_MS,HOLD_MS,EXHALE_MS,REST_MS,CYCLE_MS],[5000,4000,6000,1000,16000]);
 assert.deepEqual([0,1000,2000,3000,4000].map(t=>snapshotAt(t).countdown),[5,4,3,2,1]);
 assert.equal(snapshotAt(4999).phase,"inhale");assert.equal(snapshotAt(5000).phase,"hold");
 assert.equal(snapshotAt(9000).phase,"exhale");assert.equal(snapshotAt(15000).phase,"rest");
 assert.equal(snapshotAt(16000).phase,"inhale");assert.equal(snapshotAt(16000).cycle,2);
});
test("circle and ring transitions follow the same updated phase boundaries",()=>{
 assert.equal(snapshotAt(0).scale,MIN_SCALE);assert.equal(snapshotAt(5000).scale,1);
 assert.equal(snapshotAt(9000).scale,1);assert.equal(snapshotAt(15000).scale,MIN_SCALE);
 assert.deepEqual(ringProgressAt(5000),[1,0,0]);assert.deepEqual(ringProgressAt(9000),[1,1,0]);
 assert.equal(ringOpacityAt(15000),1);assert.ok(Math.abs(ringOpacityAt(15500)-.5)<1e-9);
 assert.ok(ringOpacityAt(15999)<.00001);
});
