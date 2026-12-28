import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCryptoSymbolHistory } from '../src/lib/crypto-market-data.ts';

test('automatic 5m history paginates and returns the requested 5,000 recent candles', async () => {
  const duration=300000;
  let calls=0;
  const history=await loadCryptoSymbolHistory('BTCUSDT','5m',undefined,5000,async input=>{
    calls++;
    const url=new URL(input);
    assert.equal(url.searchParams.get('symbol'),'BTCUSDT');
    assert.equal(url.searchParams.get('interval'),'5m');
    const start=Number(url.searchParams.get('startTime'));
    const limit=Number(url.searchParams.get('limit'));
    const rows=Array.from({length:limit},(_,index)=>{
      const time=start+index*duration, price=100+index/1000;
      return [time,String(price),String(price+1),String(price-1),String(price+.5),'10',time+duration-1];
    });
    return {ok:true,json:async()=>rows};
  });
  assert.equal(history.length,5000);
  assert.equal(calls,6);
  assert.ok(Date.parse(history.at(-1).time)>Date.parse(history[0].time));
});

test('historical candle request count is capped at 10,000', async () => {
  await assert.rejects(()=>loadCryptoSymbolHistory('BTCUSDT','1h',undefined,10001),/25 to 10,000/);
});
