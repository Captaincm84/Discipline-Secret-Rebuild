import {test} from "node:test";
import assert from "node:assert/strict";
import {parseBrokerCsv, appendBrokerCsv, CSV_TEMPLATE} from "../src/lib/broker-csv.ts";
test("CSV import validates closed data and skips identical imports",()=>{
  const rows=parseBrokerCsv(CSV_TEMPLATE+'2026-12-21,13:45,"ABC, Ltd",Buy,2,100,95,110,20\n',"Zerodha");
  assert.equal(rows[0].trade.symbol,"ABC, Ltd");
  assert.equal(rows[0].trade.time,"01:45 PM");
  assert.equal(rows[0].trade.profit,20);
  const result=appendBrokerCsv({days:{},samplesCleared:true},rows);
  assert.equal(result.imported,1);
  assert.equal(appendBrokerCsv(result.store,rows).imported,0);
  assert.throws(()=>parseBrokerCsv(CSV_TEMPLATE+"2026-02-30,13:45,ABC,Buy,2,100,95,110,20\n","Zerodha"));
  assert.throws(()=>parseBrokerCsv(CSV_TEMPLATE+"2026-12-21,13:45,ABC,Buy,2,100,95,110,\n","Zerodha"));
});

test("CSV retains entry and exit prices and times, including exported 12-hour times",()=>{
  const [row]=parseBrokerCsv("date,symbol,side,entry_time,exit_time,entry_price,exit_price,quantity,pnl,reason,exit_type\n2026-12-22,XAUUSD,Sell,01:30 PM,02:10 PM,3600,3599.5,0.1,5,Breakout,Manual Exit\n","MT5");
  assert.equal(row.trade.entry,"3600");
  assert.equal(row.trade.exitPrice,"3599.5");
  assert.equal(row.trade.exitTime,"02:10 PM");
  assert.equal(row.trade.exit,"Manual Exit");
  assert.throws(()=>parseBrokerCsv("date,symbol,side,quantity,pnl,exit_price\n2026-12-22,XAUUSD,Buy,1,1,invalid\n","MT5"));
});
