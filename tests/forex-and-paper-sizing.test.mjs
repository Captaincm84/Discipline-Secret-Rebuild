import test from 'node:test';
import assert from 'node:assert/strict';
import {watchForexQuote} from '../src/lib/watchlist-forex.ts';
import {formatWatchPrice} from '../src/lib/watchlist-live.ts';
import {applyAccountPaperFill,paperBuyingPower} from '../src/lib/paper-account.ts';
import {paperPnl} from '../src/lib/paper-pnl.ts';
const now=Date.parse('2026-12-31T13:00:00Z');
test('forex uses the newest valid broker tick and does not depend on Journal source',()=>{
 const snapshot={paper_market:{EURUSD:{quote:{bid:1.05001,ask:1.05003,time:now/1000-20},candles:{'1d':[[now/1000-86400,1,2,.9,1.04,120]]}}},quotes:[{symbol:'EURUSDm',bid:1.05005,ask:1.05007,time:new Date(now-1000).toISOString()}]};
 const quote=watchForexQuote('EURUSD',snapshot,now);assert.ok(Math.abs(quote.last-1.05006)<1e-10);assert.equal(quote.error,undefined);assert.equal(quote.at,new Date(now-1000).toISOString());assert.equal(formatWatchPrice(quote.last,'Forex','EURUSD'),'1.05006');assert.equal(formatWatchPrice(1.05007,'Forex','EURUSD'),'1.05007');
});
test('forex rejects invalid/future ticks and labels stale snapshots instead of fabricating movement',()=>{
 assert.equal(watchForexQuote('EURUSD',{quotes:[{symbol:'EURUSD',bid:1.1,ask:1.09,time:new Date(now).toISOString()}]},now).last,null);
 assert.equal(watchForexQuote('EURUSD',{quotes:[{symbol:'EURUSD',bid:1.1,ask:1.11,time:new Date(now+60000).toISOString()}]},now).last,null);
 assert.match(watchForexQuote('XAUUSD',{quotes:[{symbol:'XAUUSDm',bid:3500,ask:3501,time:new Date(now-180000).toISOString()}]},now).error,/Stale/);
 assert.equal(watchForexQuote('GBPUSD',{quotes:[{symbol:'GBPUSDm',bid:1.2,ask:1.21,time:new Date(now).toISOString()}]},now).error,undefined);
 assert.equal(formatWatchPrice(150.1234,'Forex','USDJPY'),'150.123');assert.equal(formatWatchPrice(3552.897,'Forex','XAUUSD'),'3,552.90');
});
test('paper position quantity can grow until shared buying power is exhausted',()=>{
 let ledgers={};ledgers['OpenTick:AAPL']=applyAccountPaperFill(ledgers,'OpenTick:AAPL',{side:'Buy',quantity:10,price:100,time:'2026-12-31T10:00:00Z'});
 assert.equal(paperBuyingPower(ledgers,'OpenTick:AAPL',100),9000);
 ledgers['OpenTick:AAPL']=applyAccountPaperFill(ledgers,'OpenTick:AAPL',{side:'Buy',quantity:30,price:200,time:'2026-12-31T10:01:00Z'});
 assert.equal(ledgers['OpenTick:AAPL'].units,40);assert.equal(paperPnl(ledgers['OpenTick:AAPL'],200).averageEntry,175);assert.equal(paperBuyingPower(ledgers,'OpenTick:BTCUSDT',50000),3000);
 assert.throws(()=>applyAccountPaperFill(ledgers,'OpenTick:BTCUSDT',{side:'Buy',quantity:.1,price:50000,time:'2026-12-31T10:02:00Z'}),/buying power/);
 ledgers['OpenTick:BTCUSDT']=applyAccountPaperFill(ledgers,'OpenTick:BTCUSDT',{side:'Buy',quantity:.06,price:50000,time:'2026-12-31T10:02:00Z'});assert.equal(paperBuyingPower(ledgers,'OpenTick:AAPL',200),0);
});
test('increasing a paper short reserves buying power and reduction is always possible',()=>{
 let ledgers={};ledgers['OpenTick:ABC']=applyAccountPaperFill(ledgers,'OpenTick:ABC',{side:'Sell',quantity:20,price:100,time:'2026-12-31T10:00:00Z'},{},{allowShort:true});
 assert.equal(paperBuyingPower(ledgers,'OpenTick:ABC',100),8000);
 ledgers['OpenTick:ABC']=applyAccountPaperFill(ledgers,'OpenTick:ABC',{side:'Sell',quantity:30,price:100,time:'2026-12-31T10:01:00Z'},{},{allowShort:true});assert.equal(ledgers['OpenTick:ABC'].units,-50);
 assert.throws(()=>applyAccountPaperFill(ledgers,'OpenTick:ABC',{side:'Sell',quantity:51,price:100,time:'2026-12-31T10:02:00Z'},{},{allowShort:true}),/buying power/);
 const closed=applyAccountPaperFill(ledgers,'OpenTick:ABC',{side:'Buy',quantity:50,price:500,time:'2026-12-31T10:03:00Z'});assert.equal(closed.units,0);
});
