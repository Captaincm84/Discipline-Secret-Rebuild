import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEcbRates, fetchEcbRates } from '../server/ecb-rates.mjs';
import { referenceRate, convertCurrency } from '../src/lib/fx-conversion.ts';
import { runBacktest } from '../src/lib/backtest.ts';

test('ECB cross rates use EUR base and never assume USDT equals USD',async()=>{
  const xml="<gesmes:Envelope><Cube><Cube time='2026-12-24'><Cube currency='USD' rate='1.2'/><Cube currency='GBP' rate='0.9'/></Cube></Cube></gesmes:Envelope>";
  const ref=parseEcbRates(xml);
  assert.equal(referenceRate(ref,'USD','GBP'),0.75);
  assert.equal(referenceRate(ref,'GBP','EUR'),1/0.9);
  assert.equal(referenceRate(ref,'USDT','USD'),null);
  assert.equal(convertCurrency(100,0.75),75);
  assert.throws(()=>convertCurrency(100,0));
  await assert.rejects(fetchEcbRates(async()=>({ok:false})));
});

test('spread and cost breakdown reduce simulated capital',()=>{
  const prices=[10,10,10,10,10,12,14,16,18,16,14,12,10,9,8,10,12,14,16,18,16,14];
  const candles=prices.map((p,i)=>({time:new Date(1700000000000+i*3600000).toISOString(),open:p,high:p+1,low:p-1,close:p,volume:10}));
  const base={fast:2,slow:4,capital:10000,feeBps:0,slippageBps:0};
  const free=runBacktest(candles,base), paid=runBacktest(candles,{...base,feeBps:10,slippageBps:5,spreadBps:20});
  assert.ok(paid.trades.length>0);
  assert.ok(paid.finalCapital<free.finalCapital);
  assert.ok(Object.values(paid.executionCosts).every(n=>n>0));
  assert.throws(()=>runBacktest(candles,{...base,spreadBps:-1}));
});
