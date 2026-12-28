import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePaperMarket } from "../src/lib/mt5-paper-data.ts";

test("MT5 paper data validates candles and uses only recent bid/ask quotes",()=>{
  const now=1700000000000;
  const snapshot={broker_symbol:"XAUUSD.m",quote:{bid:2500,ask:2502,time:1700000000},
    candles:{"1h":[[1699990000,2499,2502,2498,2500,20],[1699991000,10,9,8,10,1]]}};
  const result=parsePaperMarket(snapshot,"1h",now);
  assert.equal(result.price,2501);
  assert.equal(result.candles.length,1);
  assert.equal(result.brokerSymbol,"XAUUSD.m");
  assert.equal(parsePaperMarket(snapshot,"1h",now+121000).price,null);
  assert.equal(parsePaperMarket({...snapshot,quote:{bid:2502,ask:2500,time:1700000000}},"1h",now).price,null);
  assert.equal(parsePaperMarket(null,"5m",now).candles.length,0);
});
