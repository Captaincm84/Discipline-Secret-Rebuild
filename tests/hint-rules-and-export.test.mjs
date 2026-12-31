import test from "node:test";
import assert from "node:assert/strict";
import {normalizeHintRules,matchesTrade,defaultHintRules} from "../src/lib/hint-rules.ts";
import {tradingBehaviour} from "../src/lib/trading-behaviour.ts";
import {journalCsv} from "../src/lib/journal-export.ts";
const row=(id,time,profit)=>({date:"2026-12-31",trade:{id,time,profit,qty:"1",symbol:"XAUUSD",session:"London"}});
test("custom durations, disabled hints and profile conditions change the actual journal flags",()=>{
 const rows=[row(1,"10:00",10),row(2,"10:06",-5),row(3,"10:07",-10)];
 assert.deepEqual([...tradingBehaviour(rows,"manual").quick],[2]);
 const rules=normalizeHintRules({quick:{minutes:5},revenge:{enabled:false},lossRecovery:{enabled:false},overtrading:{enabled:false}});
 const result=tradingBehaviour(rows,"manual",rules);assert.equal(result.quick.size+result.revenge.size+result.lossRecovery.size+result.overtrading.size,0);
 const custom=normalizeHintRules({quick:{previous:"loss",current:"profit",minutes:30}});
 assert.deepEqual([...tradingBehaviour([row(1,"10:00",-5),row(2,"10:20",10)],"manual",custom).quick],[2]);
});
test("overtrading count/window are editable and malformed rule data is bounded",()=>{
 const rows=[row(1,"10:00",10),row(2,"10:04",10),row(3,"10:05",10)];
 assert.equal(tradingBehaviour(rows,"manual",normalizeHintRules({overtrading:{count:4}})).overtrading.size,0);
 assert.equal(tradingBehaviour(rows,"manual",normalizeHintRules({overtrading:{count:2,minutes:30}})).overtrading.size,2);
 const invalid=normalizeHintRules({quick:{minutes:-5,count:999,previous:"bad"}});assert.equal(invalid.quick.minutes,1);assert.equal(invalid.quick.count,50);assert.equal(invalid.quick.previous,defaultHintRules.quick.previous);
 assert.equal(matchesTrade("larger-loss",-20,-10),true);assert.equal(matchesTrade("larger-loss",10,-5),false);
});
test("Journal CSV preserves columns and quoted newlines while neutralizing spreadsheet formulas",()=>{
 const text=journalCsv([{date:"2026-12-31",trade:{symbol:"=HYPERLINK(x)",reason:'A,"B"\nC',profit:-5}}]);
 assert.ok(text.startsWith("\ufeff"));assert.ok(text.includes("Quantity"));assert.ok(text.includes('"\'=HYPERLINK(x)"'));assert.ok(text.includes('"A,""B""\nC"'));assert.ok(text.includes('"-5"'));
});
