import test from "node:test";
import assert from "node:assert/strict";
import {selectDailyQuotes} from "../server/daily-quotes.mjs";
import {parseWatchItems,fetchWatchQuotes} from "../server/watchlist-quotes.mjs";
import watchHandler from "../api/watchlist-quotes.js";
test("two daily quotes are deterministic and offline fallbacks are honestly attributed",()=>{
 const a=selectDailyQuotes([],"2026-12-31");assert.equal(a.length,2);assert.deepEqual(a,selectDailyQuotes([],"2026-12-31"));assert.notEqual(a[0].text,a[1].text);assert.ok(a.every(q=>q.author==="Discipline Secrets"&&q.source==="Daily reflection"));
 const rows=[{q:"Practice a useful habit each day.",a:"Test Author"},{q:"Exercise builds strength for life.",a:"Test Author"}];assert.equal(selectDailyQuotes(rows,"2026-12-31").length,2);
});
test("watchlist validates symbols and rejects provider URL injection",()=>{
 assert.equal(parseWatchItems("Crypto:BTCUSDT,India:RELIANCE.NS").length,2);
 for(const value of ["Crypto:../../test","Forex:EURUSD","India:ABC&access_key=bad","Crypto:https://test"]){assert.throws(()=>parseWatchItems(value));}
});
test("watchlist maps Binance values and exposes missing stock config without inventing prices",async()=>{
 const quotes=await fetchWatchQuotes([{market:"Crypto",symbol:"TESTUSDT"},{market:"India",symbol:"RELIANCE.NS"}],async()=>({ok:true,json:async()=>({lastPrice:"100",priceChange:"-2",priceChangePercent:"-1.96",volume:"450",closeTime:1000})}),{},1000);
 assert.equal(quotes.find(q=>q.symbol==="TESTUSDT").last,100);assert.equal(quotes.find(q=>q.symbol==="RELIANCE.NS").error,"Marketstack key required");
});
test("Marketstack keys stay server-side and EOD changes use a previous dated close",async()=>{
 const rows=await fetchWatchQuotes([{market:"US Stocks",symbol:"TESTA"}],async url=>{if(String(url).includes("/intraday/"))return {ok:false,json:async()=>({error:{code:"function_access_restricted"}})};assert.ok(String(url).startsWith("https://api.marketstack.com/v2/eod?"));return {ok:true,json:async()=>({data:[{symbol:"TESTA",close:110,volume:200,date:"2026-12-31"},{symbol:"TESTA",close:100,volume:180,date:"2026-12-30"}]})};},{MARKETSTACK_API_KEY:"test-only-key"},2000);
 assert.equal(rows[0].change,10);assert.equal(rows[0].percent,10);assert.ok(!JSON.stringify(rows).includes("test-only-key"));
});
test("stock quote endpoint requires a signed-in session before using a provider key",async()=>{
 const res={code:0,body:null,setHeader(){},status(c){this.code=c;return this;},json(b){this.body=b;return this;}};
 await watchHandler({method:"GET",query:{symbols:"India:RELIANCE.NS"},headers:{}},res);assert.equal(res.code,401);
});
