import { test } from "node:test";
import assert from "node:assert/strict";
import { chartRequest, parseChartData, chartDataHandler } from "../server/chart-data.mjs";

test("chart requests use an allowlisted market and timeframe",()=>{
  assert.deepEqual(chartRequest("NASDAQ:AAPL","60"),{symbol:"AAPL",exchange:"NASDAQ",interval:"1h"});
  assert.deepEqual(chartRequest("FX:EURUSD","5"),{symbol:"EUR/USD",interval:"5min"});
  assert.equal(chartRequest("https://example.com","60"),null);
  assert.equal(chartRequest("NSE:RELIANCE","bad"),null);
});
test("chart parser orders candles and rejects invalid OHLC",()=>{
  const values=[{datetime:"2026-12-02 10:00:00",open:"2",high:"4",low:"1",close:"3"},
    {datetime:"2026-12-01 10:00:00",open:"2",high:"4",low:"1",close:"3",volume:"5"},
    {datetime:"bad",open:2,high:1,low:4,close:3}];
  const candles=parseChartData(values);
  assert.equal(candles.length,2);assert.equal(candles[0].time,"2026-12-01T10:00:00.000Z");
});
test("chart endpoint rejects unauthenticated requests before fetching market data",async()=>{
  let status,body;
  const res={setHeader(){},status(n){status=n;return this;},json(v){body=v;return this;}};
  await chartDataHandler({method:"GET",query:{symbol:"NSE:RELIANCE",interval:"60"},headers:{}},res);
  assert.equal(status,401);assert.match(body.error,/Sign in/);
});
