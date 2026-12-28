import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedCandles, storedCandles } from '../server/market-candles.mjs';
import handler from '../api/market-candles.js';

test('shared feed validates symbols and returns closed candles only', async () => {
  const now=Date.now(), rows=[[now-2000,'10','12','9','11','5',now-1000],[now-500,'11','13','10','12','6',now+10000]];
  const result=await sharedCandles('BTCUSDT','1h',async()=>({ok:true,json:async()=>rows}));
  assert.equal(result.candles.length,1); assert.equal(result.symbol,'BTCUSDT');
  await assert.rejects(sharedCandles('UNKNOWN','1h',async()=>({ok:true})),/Unsupported/);
});
test('API rejects unsupported requests without caching', async () => {
  const response={headers:{},statusCode:0,setHeader(k,v){this.headers[k]=v;},status(n){this.statusCode=n;return this;},json(body){this.body=body;return this;}};
  await handler({method:'GET',query:{symbol:'BAD',interval:'1h'}},response);
  assert.equal(response.statusCode,400); assert.equal(response.headers['Cache-Control'],'no-store');
});

test('hourly shared storage returns ordered closed candles and ignores stale or unavailable data', async () => {
  const now=Date.now(), hour=3600000, start=Math.floor(now/hour)*hour-hour;
  const env={VITE_SUPABASE_URL:'https://example.supabase.co',VITE_SUPABASE_ANON_KEY:'public-test-key'};
  const row=t=>({open_time:t,open:10,high:12,low:9,close:11,volume:5});
  const result=await storedCandles('BTCUSDT','1h',async()=>({ok:true,json:async()=>[row(start),row(start-hour)]}),env,now);
  assert.equal(result.source,'database');
  assert.equal(result.candles[0][0],start-hour);
  assert.equal(await storedCandles('BTCUSDT','1h',async()=>({ok:true,json:async()=>[row(start-4*hour)]}),env,now),null);
  assert.equal(await storedCandles('BTCUSDT','1h',async()=>{throw Error('offline');},env,now),null);
  assert.equal(await storedCandles('BTCUSDT','unsupported',async()=>{throw Error('unexpected');},env,now),null);
});

test('shared storage uses each timeframe duration and rejects stale data', async () => {
  const now=Date.now(), env={VITE_SUPABASE_URL:'https://example.supabase.co',VITE_SUPABASE_ANON_KEY:'public-test-key'};
  for (const [frame,duration] of [['5m',300000],['15m',900000],['1h',3600000],['4h',14400000],['1d',86400000]]) {
    const start=Math.floor(now/duration)*duration-duration;
    const row=t=>({open_time:t,open:10,high:12,low:9,close:11,volume:5});
    const result=await storedCandles('ETHUSDT',frame,async url=>{
      assert.equal(url.searchParams.get('interval_name'),`eq.${frame}`);
      return {ok:true,json:async()=>[row(start)]};
    },env,now);
    assert.equal(result.source,'database');
    assert.equal(result.candles[0][6],start+duration-1);
    assert.equal(await storedCandles('ETHUSDT',frame,async()=>({ok:true,json:async()=>[row(start-4*duration)]}),env,now),null);
  }
});
