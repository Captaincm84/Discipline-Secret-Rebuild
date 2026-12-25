import {test} from "node:test";
import assert from "node:assert/strict";
import {tradingBehaviour} from "../src/lib/trading-behaviour.ts";
const e=(id,time,session="London",profit=-1,date="2026-12-22",openedAt)=>({date,openedAt,entryDay:openedAt?date:undefined,trade:{id,time,session,profit}});
test("quick entries and loss warnings use chronological entry times and session-day groups",()=>{
 const entries=[e(3,"11:10 AM"),e(1,"11:00 AM"),e(2,"11:05 AM"),e(4,"11:00 AM","Tokyo",1),e(5,"11:00 AM","London",1,"2026-12-23")];
 const r=tradingBehaviour(entries,"manual");
 assert.ok(r.quick.has(2)&&r.quick.has(3));
 assert.equal(r.sessions.length,1);
 assert.equal(r.sessions[0].trades,3);
 assert.equal(r.sessions[0].losses,3);
});
test("MT5 quick trades use opened timestamps, not displayed closing time",()=>{
 const a=e(10,"01:00 PM","London",-1,"2026-12-22","2026-12-22T05:00:00Z");
 const b=e(11,"04:00 PM","London",-1,"2026-12-22","2026-12-22T05:04:59Z");
 const c=e(12,"04:01 PM","London",-1);
 const r=tradingBehaviour([b,c,a],"mt5");
 assert.deepEqual([...r.quick],[11]);
 assert.equal(r.sessions.length,0);
});
