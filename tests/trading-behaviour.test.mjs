import { test } from "node:test";
import assert from "node:assert/strict";
import { tradingBehaviour } from "../src/lib/trading-behaviour.ts";

const manual = (id, time, exitTime, profit, qty = "1", date = "2026-12-22", session = "") =>
  ({ date, trade: { id, time, exitTime, profit, session, qty, symbol:"XAUUSD" } });

test("Quick Trade requires a previous profit, current loss and entry gap strictly under ten minutes",()=>{
 const previous=manual(1,"10:00","",10), current=manual(2,"10:09:59","",-20);
 assert.deepEqual([...tradingBehaviour([previous,current],"manual").quick],[2]);
 for(const profit of [0,-10])assert.equal(tradingBehaviour([manual(1,"10:00","",profit),current],"manual").quick.size,0);
 assert.equal(tradingBehaviour([previous,manual(2,"10:10","",-20)],"manual").quick.size,0);
});

test("Loss Recovery accepts consecutive losses under ten minutes including equal or smaller losses",()=>{
 for(const loss of [-5,-10,-20]){
  const result=tradingBehaviour([manual(1,"10:00","",-10),manual(2,"10:05","",loss)],"manual");
  assert.deepEqual([...result.lossRecovery],[2]);assert.equal(result.quick.size+result.revenge.size,0);
 }
 assert.equal(tradingBehaviour([manual(1,"10:00","",-10),manual(2,"10:10","",-20)],"manual").lossRecovery.size,0);
});

test("Revenge takes priority only with a larger consecutive loss and entry gap under five minutes",()=>{
 const rows=[manual(1,"10:00","",-10),manual(2,"10:04:59","",-20),manual(3,"10:06","",-5),manual(4,"10:07","",-5)];
 const result=tradingBehaviour(rows,"manual");
 assert.deepEqual([...result.revenge],[2]);assert.deepEqual([...result.lossRecovery],[3,4]);assert.equal(result.quick.size,0);
 const all=[...result.quick,...result.lossRecovery,...result.revenge];assert.equal(new Set(all).size,all.length);
 assert.equal(tradingBehaviour([manual(1,"10:00","",10),manual(2,"10:03","",-20)],"manual").revenge.size,0);
});

test("QTY Exceed keeps a baseline until a reduction and requires current loss", () => {
  const rows = [manual(1,"10:00","10:01",-1,"0.1"),manual(2,"10:20","10:21",-2,"0.15"),
    manual(3,"10:40","10:41",-3,"0.15"),manual(4,"11:00","11:01",-4,"0.05"),
    manual(5,"11:20","11:21",5,"0.2"),manual(6,"11:40","11:41",-6,"0.3")];
  assert.deepEqual([...tradingBehaviour(rows.reverse(),"manual").qtyExceed],[2,3,6]);
});

test("QTY Exceed skips first trades, invalid/zero quantities and unknown entry order", () => {
  for(const qty of ["", "0", "bad", "Infinity", "-1"]){
    assert.equal(tradingBehaviour([manual(1,"10:00","10:01",-1,qty),manual(2,"10:20","10:21",-1,"0.2")],"manual").qtyExceed.size,0);
  }
  assert.equal(tradingBehaviour([manual(1,"","",-1,"0.1"),manual(2,"10:20","10:21",-1,"0.2")],"manual").qtyExceed.size,0);
});

test("Overtrading starts at the third entry in a rolling fifteen minutes including the boundary", () => {
  const rows = [manual(1,"10:00","10:01",5),manual(2,"10:07","10:08",-2),
    manual(3,"10:15","10:16",0),manual(4,"10:16","10:17",4),manual(5,"10:40","10:41",-4)];
  const result=tradingBehaviour(rows,"manual");
  assert.deepEqual([...result.rapidOvertrading],[3,4]);assert.deepEqual([...result.overtrading],[3,4]);
  assert.equal(tradingBehaviour([manual(1,"10:00","10:01",1),manual(2,"10:07","10:08",1),manual(3,"10:15:01","10:16",1)],"manual").overtrading.size,0);
});

test("Session Overtrading marks third and later entries outside fifteen minutes and resets by date/session", () => {
  const rows = [manual(1,"10:00","10:01",1,"1","2026-12-22","London"),
    manual(2,"11:00","11:01",1,"1","2026-12-22","London"),manual(3,"12:00","12:01",1,"1","2026-12-22","London"),
    manual(4,"13:00","13:01",-1,"1","2026-12-22","New York"),manual(5,"10:00","10:01",-1,"1","2026-12-23","London")];
  const result=tradingBehaviour(rows.reverse(),"manual");
  assert.deepEqual([...result.overtrading],[3]);assert.equal(result.rapidOvertrading.size,0);
  assert.equal(result.sessions.length,1);assert.equal(result.sessions[0].trades,3);
});

test("MT5 uses actual timestamps rather than displayed/reset-day labels", () => {
  const rows=[
    {...manual(1,"","",-1,"0.1"),openedAt:"2026-12-22T05:00:00Z",closedAt:"2026-12-22T05:05:00Z",entryDay:"2026-12-22"},
    {...manual(2,"","",-2,"0.2"),openedAt:"2026-12-22T05:04:00Z",closedAt:"2026-12-22T05:10:00Z",entryDay:"2026-12-22"},
    {...manual(3,"","",1,"0.2"),openedAt:"2026-12-22T05:15:00Z",closedAt:"2026-12-22T05:16:00Z",entryDay:"2026-12-22"}
  ];
  const result=tradingBehaviour(rows.reverse(),"mt5");
  assert.deepEqual([...result.quick],[]);assert.deepEqual([...result.revenge],[2]);assert.equal(result.lossRecovery.size,0);
  assert.deepEqual([...result.qtyExceed],[2]);assert.deepEqual([...result.overtrading],[3]);
});

test("Entry loss comparisons cross midnight", () => {
  const rows=[manual(1,"23:55","00:01",-2,"1"),manual(2,"00:04","00:05",-1,"2","2026-12-23")];
  const result=tradingBehaviour(rows,"manual");
  assert.deepEqual([...result.quick],[]);assert.deepEqual([...result.lossRecovery],[2]);assert.deepEqual([...result.qtyExceed],[]);
});

test("A reduction resets the baseline even above an older minimum; equal reduced quantities do not exceed",()=>{
 const rows=[manual(1,"10:00","10:01",1,"0.1"),manual(2,"10:20","10:21",-1,"0.3"),manual(3,"10:40","10:41",-1,"0.2"),manual(4,"11:00","11:01",-1,"0.2"),manual(5,"11:20","11:21",-1,"0.01")];
 assert.deepEqual([...tradingBehaviour(rows.reverse(),"manual").qtyExceed],[2]);
});

test("Exact requested QTY sequences stay independent for SXAUUSD and AUUSD",()=>{
 const rows=[];
 for(const [offset,symbol] of [[0,"SXAUUSD"],[100,"AUUSD"]]){
  const quantities=["0.5","0.8","0.8","0.6","0.9","0.9","0.9"];
  const profits=[-1,-1,-1,-1,-1,1,-1];
  quantities.forEach((qty,i)=>{const row=manual(offset+i+1,`10:${String(i*2).padStart(2,"0")}`,"",profits[i],qty);row.trade.symbol=symbol;rows.push(row);});
 }
 assert.deepEqual([...tradingBehaviour(rows.reverse(),"manual").qtyExceed].sort((a,b)=>a-b),[2,3,5,7,102,103,105,107]);
});

test("Quantity baselines reset on a new journal day and never cross symbols",()=>{
 const a=manual(1,"10:00","",-1,"0.1");
 const b=manual(2,"10:00","",-1,"0.9","2026-12-23");
 const c=manual(3,"10:20","",-1,"1");c.trade.symbol="BTCUSDT";
 assert.equal(tradingBehaviour([a,b,c],"manual").qtyExceed.size,0);
});

test("A profitable reduction updates the baseline, while quantity increases on profits do not",()=>{
 const rows=[manual(1,"10:00","",1,"0.5"),manual(2,"10:02","",1,"0.8"),manual(3,"10:04","",1,"0.6"),manual(4,"10:06","",-1,"0.6"),manual(5,"10:08","",1,"0.9"),manual(6,"10:10","",-1,"0.9")];
 assert.deepEqual([...tradingBehaviour(rows,"manual").qtyExceed],[6]);
});
