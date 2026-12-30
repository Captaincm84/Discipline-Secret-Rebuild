import { test } from "node:test";
import assert from "node:assert/strict";
import { tradingBehaviour } from "../src/lib/trading-behaviour.ts";

const manual = (id, time, exitTime, profit, qty = "1", date = "2026-12-22", session = "") =>
  ({ date, trade: { id, time, exitTime, profit, session, qty, symbol:"XAUUSD" } });

test("Quick Trade compares consecutive entries, requires current loss and excludes exactly ten minutes", () => {
  const rows = [manual(1,"10:00","10:01",5), manual(2,"10:09:59","10:10",-2),
    manual(3,"10:19:59","10:20",-3), manual(4,"10:21","10:22",4), manual(5,"10:22","10:23",0)];
  assert.deepEqual([...tradingBehaviour(rows.reverse(), "manual").quick], [2]);
  assert.equal(tradingBehaviour([manual(1,"09:00","09:55",-1),manual(2,"10:04","10:05",-2)],"manual").quick.size,0);
});

test("Loss Recovery requires a previous loss, same symbol, increased quantity and exit gap strictly under five minutes", () => {
  const previous=manual(1,"10:00","10:05",-5,"0.1");
  const current=manual(2,"10:09:59","10:10",3,"0.2");
  assert.deepEqual([...tradingBehaviour([previous,current],"manual").lossRecovery],[2]);
  for(const changed of [{...previous,trade:{...previous.trade,profit:5}},{...previous,trade:{...previous.trade,symbol:"BTCUSDT"}},{...previous,trade:{...previous.trade,qty:"0.2"}},{...previous,trade:{...previous.trade,exitTime:""}}]){
    assert.equal(tradingBehaviour([changed,current],"manual").lossRecovery.size,0);
  }
  assert.equal(tradingBehaviour([previous,{...current,trade:{...current.trade,time:"10:10"}}],"manual").lossRecovery.size,0);
});

test("Loss Recovery wins over Quick Trade and never skips an overlapping previous exit", () => {
  const rows=[manual(1,"10:00","10:05",-1,"0.1"),manual(2,"10:06","10:30",-2,"0.2"),manual(3,"10:07","10:08",-3,"0.3")];
  const result=tradingBehaviour(rows,"manual");
  assert.deepEqual([...result.lossRecovery],[2]);assert.deepEqual([...result.quick],[3]);
  for(const id of result.quick)assert.equal(result.lossRecovery.has(id),false);
});

test("QTY Exceed compares earlier smallest or previous quantity and requires current loss", () => {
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
    {...manual(2,"","",-1,"0.2"),openedAt:"2026-12-22T05:09:00Z",closedAt:"2026-12-22T05:10:00Z",entryDay:"2026-12-22"},
    {...manual(3,"","",1,"0.2"),openedAt:"2026-12-22T05:15:00Z",closedAt:"2026-12-22T05:16:00Z",entryDay:"2026-12-22"}
  ];
  const result=tradingBehaviour(rows.reverse(),"mt5");
  assert.deepEqual([...result.quick],[]);assert.deepEqual([...result.lossRecovery],[2]);
  assert.deepEqual([...result.qtyExceed],[2]);assert.deepEqual([...result.overtrading],[3]);
});

test("Manual comparisons cross midnight and loss recovery uses the following-day exit", () => {
  const rows=[manual(1,"23:55","00:01",-1,"1"),manual(2,"00:04","00:05",-1,"2","2026-12-23")];
  const result=tradingBehaviour(rows,"manual");
  assert.deepEqual([...result.quick],[]);assert.deepEqual([...result.lossRecovery],[2]);assert.deepEqual([...result.qtyExceed],[2]);
});

test("QTY baseline is symbol-scoped, uses earlier trades only and still warns on equal or reduced size above the historical minimum",()=>{
  const rows=[manual(1,"10:00","10:01",1,"0.1"),manual(2,"10:20","10:21",-1,"0.3"),manual(3,"10:40","10:41",-1,"0.2"),manual(4,"11:00","11:01",-1,"0.2"),manual(5,"11:20","11:21",-1,"0.01")];
  assert.deepEqual([...tradingBehaviour(rows.reverse(),"manual").qtyExceed],[2,3,4]);
  const foreign={...manual(6,"11:40","11:41",-1,"1"),trade:{...manual(6,"11:40","11:41",-1,"1").trade,symbol:"BTCUSDT"}};
  assert.equal(tradingBehaviour([manual(1,"10:00","10:01",1,"0.1"),foreign],"manual").qtyExceed.size,0);
});
