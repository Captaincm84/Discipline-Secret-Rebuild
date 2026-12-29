import test from "node:test";
import assert from "node:assert/strict";
import {createDemoJournal,DEMO_DATE,DEMO_MONTH} from "../src/lib/demo-data.ts";
import {noticeAccountScope,readAccountNotices} from "../src/lib/account-notices.ts";
import {isCurrentAnalysisDay,nextIndiaDay} from "../src/lib/analysis-day.ts";
import {BREATH_MS,CYCLE_MS,REST_MS,ringOpacityAt,ringProgressAt} from "../src/lib/breathing.ts";

test("demo covers three profitable months with 12 trading days each and a fixed December default",()=>{
 const journal=createDemoJournal(),ids=new Set();
 assert.equal(DEMO_MONTH,"2026-12");assert.ok(journal.days[DEMO_DATE]);
 for(const month of ["2026-10","2026-11","2026-12"]){
  const days=Object.entries(journal.days).filter(([date])=>date.startsWith(month));
  assert.equal(days.length,12);
  const trades=days.flatMap(([,day])=>day.rows);
  assert.ok(trades.reduce((sum,t)=>sum+t.profit,0)>0);
  assert.ok(trades.some(t=>t.profit<0));assert.ok(trades.filter(t=>t.profit>0).length>trades.length/2);
  for(const t of trades){assert.ok(!ids.has(t.id));ids.add(t.id);assert.ok(Number(t.entry)>0&&Number(t.exitPrice)>0);}
 }
 assert.equal(ids.size,108);
 assert.deepEqual(journal,createDemoJournal());
});

test("notification scopes separate website users, selected broker accounts, manual journal and demo",()=>{
 const scopes=[noticeAccountScope("u1","mt5","a1"),noticeAccountScope("u1","mt5","a2"),noticeAccountScope("u2","mt5","a1"),noticeAccountScope("u1","manual","a1"),noticeAccountScope("u1","mt5","a1",true)];
 assert.equal(new Set(scopes).size,5);
 const notices=scopes.map((scope,i)=>({scope,id:"alert-"+i,title:"Overtrading",sub:"Review",ago:"Now",tone:"text-loss"}));
 for(const scope of scopes)assert.deepEqual(readAccountNotices(JSON.stringify(notices),scope),notices.filter(n=>n.scope===scope));
 assert.deepEqual(readAccountNotices(JSON.stringify([{id:"legacy",title:"Old unscoped alert"}]),scopes[0]),[]);
 assert.deepEqual(readAccountNotices("malformed",scopes[0]),[]);
});

test("old analysis expires exactly at India midnight and no report timestamp is guessed",()=>{
 const generated=Date.parse("2026-12-29T08:00:00Z"),midnight=Date.parse("2026-12-29T18:30:00Z");
 assert.equal(nextIndiaDay(generated),midnight);
 assert.equal(isCurrentAnalysisDay(generated,midnight-1),true);
 assert.equal(isCurrentAnalysisDay(generated,midnight),false);
 assert.equal(isCurrentAnalysisDay("2026-12-29T08:00:00Z",midnight),false);
 assert.equal(isCurrentAnalysisDay(undefined,midnight),false);
 assert.equal(isCurrentAnalysisDay("invalid",midnight),false);
});

test("breathing stroke dissolves through the rest period before progress resets",()=>{
 assert.equal(ringOpacityAt(BREATH_MS-1),1);
 assert.equal(ringOpacityAt(BREATH_MS),1);
 assert.ok(Math.abs(ringOpacityAt(BREATH_MS+REST_MS/2)-.5)<1e-9);
 assert.ok(ringOpacityAt(CYCLE_MS-1)<.0001);
 assert.deepEqual(ringProgressAt(CYCLE_MS-1),[1,1,1]);
 assert.deepEqual(ringProgressAt(CYCLE_MS),[0,0,0]);
 assert.equal(ringOpacityAt(CYCLE_MS),1);
});
