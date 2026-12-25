import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedCandles } from '../server/market-candles.mjs';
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
