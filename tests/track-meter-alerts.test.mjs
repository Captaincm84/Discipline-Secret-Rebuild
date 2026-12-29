import {demoCandles} from "../src/lib/demo-market.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {disciplineScore,journalFillWarnings} from "../src/lib/discipline-score.ts";
import {isPriorityTradeAlert} from "../src/lib/trade-alerts.ts";
import handler from "../api/ai-analysis.js";
const blank={tasksDone:0,tasksTotal:0,water:0,waterGoal:8,exercise:0,goodHabits:0,badHabits:0,trades:1,reviewFlags:0,rules:0,mistakes:0,overallProfit:100,dailyProfit:10};
test("track meter applies all five requested journal/tracker combinations",()=>{
 const complete={...blank,tasksDone:2,tasksTotal:2,water:8,exercise:5,goodHabits:2};
 assert.equal(disciplineScore(complete).label,"Disciplined");
 assert.equal(disciplineScore({...blank,water:1}).label,"On track");
 assert.equal(disciplineScore({...blank,overallProfit:-100,water:1}).label,"Balanced");
 assert.equal(disciplineScore({...blank,water:1,overtrading:true}).label,"Worried");
 assert.equal(disciplineScore({...blank,water:1,qtyExceed:true}).label,"Worried");
 assert.equal(disciplineScore({...blank,overtrading:true,qtyExceed:true}).label,"Need Reset");
 assert.ok(disciplineScore({...blank,overtrading:true,qtyExceed:true}).score<30);
});
test("journal warning includes exactly 50 percent, checks columns separately and ignores empty days",()=>{
 const filled={reason:"Candlestick",confirmation:"Candle close",correction:"SL Shifted"};
 const empty={reason:"",confirmation:" ",correction:"-"};
 assert.equal(journalFillWarnings([filled,empty]).length,3);
 assert.equal(journalFillWarnings([filled,filled,empty]).length,0);
 assert.deepEqual(journalFillWarnings([]),[]);
 assert.deepEqual(journalFillWarnings([filled,{...filled,confirmation:""}]).map(c=>c.key),["confirmation"]);
});
test("only priority trade alerts trigger popups and sound",()=>{
 for(const title of ["Overtrading warning: Tokyo","QTY Exceed review","Quantity exceeded"])assert.equal(isPriorityTradeAlert(title),true);
 for(const title of ["Task reminder","Sample journal","High-impact market event","High losses"])assert.equal(isPriorityTradeAlert(title),false);
});
test("AI endpoint starts without TypeScript imports and rejects anonymous requests",async()=>{
 const res={code:0,body:null,setHeader(){},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await handler({method:"GET",headers:{}},res);
 assert.equal(res.code,401);assert.equal(res.body.error,"Sign in first.");
});

test("demo candle data is deterministic, closed and valid for every supported timeframe",()=>{
 const now=Date.parse("2026-12-29T10:14:00Z");
 for(const interval of ["5m","15m","1h","4h","1d"]){
  const candles=demoCandles("BTCUSDT",interval,5000,now);
  assert.equal(candles.length,5000);assert.deepEqual(candles,demoCandles("BTCUSDT",interval,5000,now));
  assert.ok(Date.parse(candles.at(-1).time)<now);
  assert.ok(candles.every(c=>c.high>=Math.max(c.open,c.close)&&c.low<=Math.min(c.open,c.close)&&c.low>0));
 }
});
