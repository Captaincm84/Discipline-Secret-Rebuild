import test from 'node:test';
import assert from 'node:assert/strict';
import {fixedSampleDay,SAMPLE_DATE} from '../src/lib/journal-sample-data.ts';
import {withJournalSample} from '../src/lib/journal-sample.ts';
import {createDemoJournal,DEMO_DATE} from '../src/lib/demo-data.ts';
import {tradingBehaviour} from '../src/lib/trading-behaviour.ts';
import {initialDemoChoice} from '../src/lib/demo-preference.ts';
import {localSymbolSuggestions,parseCryptoTick,formatWatchNumber,formatWatchVolume} from '../src/lib/watchlist-live.ts';
import {searchWatchSymbols,parseSymbolSearch} from '../server/watchlist-symbols.mjs';
import {fetchWatchQuotes} from '../server/watchlist-quotes.mjs';
test('manual sample and opening Demo use identical fixed profitable trades with every requested hint',()=>{
 const sample=fixedSampleDay(),demo=createDemoJournal();assert.equal(SAMPLE_DATE,DEMO_DATE);assert.deepEqual(sample,demo.days[DEMO_DATE]);assert.equal(sample.rows.reduce((s,t)=>s+t.profit,0),237);assert.ok(sample.rows.filter(t=>t.profit>0).length>sample.rows.length/2);
 const flags=tradingBehaviour(sample.rows.map(trade=>({date:SAMPLE_DATE,trade})),'manual');for(const name of ['quick','lossRecovery','revenge','overtrading','qtyExceed'])assert.ok(flags[name].size>0,name);
 const legacy={days:{'2026-11-27':{...sample,rows:[{...sample.rows[0],id:1}],strategy:sample.strategy}},samplesCleared:false};const migrated=withJournalSample(legacy,false);assert.deepEqual(Object.keys(migrated.days),[SAMPLE_DATE]);assert.deepEqual(migrated.days[SAMPLE_DATE],sample);
 const real={...sample,isSample:false,rows:[{...sample.rows[0],id:999}]};assert.deepEqual(withJournalSample({days:{[SAMPLE_DATE]:real},samplesCleared:false},false).days[SAMPLE_DATE],real);
 assert.equal(Object.keys(withJournalSample(migrated,true).days).length,0);
});
test('other Demo days keep their original three trades and P&L while appended trades demonstrate all hints',()=>{
 for(const [date,day] of Object.entries(createDemoJournal().days)){if(date===DEMO_DATE)continue;assert.equal(day.rows.length,10);assert.equal(day.rows.slice(3).reduce((s,t)=>s+t.profit,0),0);const flags=tradingBehaviour(day.rows.map(trade=>({date,trade})),'manual');for(const name of ['quick','lossRecovery','revenge','overtrading','qtyExceed'])assert.ok(flags[name].size>0,date+' '+name);}
});
test('first visit defaults to Demo, returning users and explicit choices keep their saved preference',()=>{assert.equal(initialDemoChoice(null),true);assert.equal(initialDemoChoice(null,true),false);assert.equal(initialDemoChoice('false'),false);assert.equal(initialDemoChoice('true',true),true);});
test('suggestions match company names, validate queries, and never leak API keys',async()=>{
 assert.ok(localSymbolSuggestions('India','state').some(s=>s.symbol==='SBIN.NS'));assert.ok(localSymbolSuggestions('Crypto','bitcoin').some(s=>s.symbol==='BTCUSDT'));
 for(const q of ['a','../../','AAPL&access_key=x','x'.repeat(51)])assert.throws(()=>parseSymbolSearch(q,'India'));
 const rows=await searchWatchSymbols('example','US Stocks',async url=>{assert.ok(String(url).startsWith('https://api.marketstack.com/v2/tickers?'));return {ok:true,json:async()=>({data:[{symbol:'EXAMPLE',name:'Example Company',stock_exchange:{country_code:'US'}}]})};},{MARKETSTACK_API_KEY:'private-test-key'},1000);
 assert.equal(rows[0].symbol,'EXAMPLE');assert.ok(!JSON.stringify(rows).includes('private-test-key'));
});
test('only valid subscribed crypto ticks update numeric prices',()=>{
 const q=parseCryptoTick({data:{s:'BTCUSDT',c:'100',p:'-2',P:'-1.9',v:'12',E:1000}},['BTCUSDT']);assert.equal(q.last,100);assert.equal(q.change,-2);
 assert.equal(parseCryptoTick({s:'OTHER',c:100,p:1,P:1,v:1,E:1000},['BTCUSDT']),null);assert.equal(parseCryptoTick({s:'BTCUSDT',c:null,p:1,P:1,v:1,E:1000},['BTCUSDT']),null);
});
test('supported intraday feed replaces EOD using the prior close, while unsupported feeds retain honest EOD data',async()=>{
 const key='intraday-only-test-key';const fetcher=async url=>String(url).includes('/intraday/')?{ok:true,json:async()=>({data:[{symbol:'LIVETEST',last:115,volume:20,date:'2026-12-31T10:30:00Z'}]})}:{ok:true,json:async()=>({data:[{symbol:'LIVETEST',close:110,volume:10,date:'2026-12-30T00:00:00Z'},{symbol:'LIVETEST',close:100,date:'2026-12-29T00:00:00Z'}]})};
 const live=await fetchWatchQuotes([{market:'US Stocks',symbol:'LIVETEST'}],fetcher,{MARKETSTACK_API_KEY:key},5000);assert.equal(live[0].last,115);assert.equal(live[0].change,5);assert.ok(live[0].source.includes('intraday'));assert.ok(!JSON.stringify(live).includes(key));
 const eod=await fetchWatchQuotes([{market:'US Stocks',symbol:'EODTEST'}],async url=>String(url).includes('/intraday/')?{ok:false,json:async()=>({error:{code:'function_access_restricted'}})}:{ok:true,json:async()=>({data:[{symbol:'EODTEST',close:90,date:'2026-12-30'}]})},{MARKETSTACK_API_KEY:'eod-test-key'},6000);assert.equal(eod[0].last,90);assert.ok(eod[0].source.includes('end of day'));
});

test('watchlist numbers always retain exactly two displayed decimals',()=>{
 assert.equal(formatWatchNumber(55.5),'55.50');assert.equal(formatWatchNumber(55.1),'55.10');assert.equal(formatWatchNumber(-.4),'-0.40');assert.equal(formatWatchNumber(null),'—');assert.equal(formatWatchNumber(Infinity),'—');assert.equal(formatWatchVolume(12000),'12.00K');assert.equal(formatWatchVolume(55.5),'55.50');
});
