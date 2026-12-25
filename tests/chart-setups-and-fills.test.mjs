import test from 'node:test';
import assert from 'node:assert/strict';
import { checkBreakoutSetup } from '../src/lib/chart-setups.ts';
import { simulatedOrderPrice, checkLimitOrders } from '../src/lib/paper-limit-orders.ts';
import { createPaperLedger } from '../src/lib/paper-ledger.ts';
import { defaultPaperLimits } from '../src/lib/paper-limits.ts';

const candles=values=>values.map((v,i)=>({time:new Date(1700000000000+i*3600000).toISOString(),open:v,high:v+1,low:v-1,close:v,volume:10}));

test('breakout uses a pivot confirmed before the latest candle',()=>{
  const prior=candles([10,11,13,15,17,15,13,12,14,16,19,21,19,17,16,18,20,22,20,19,18]);
  const result=checkBreakoutSetup([...prior,{...prior.at(-1),time:new Date(1700000000000+prior.length*3600000).toISOString(),open:18,high:25,low:17,close:24}]);
  assert.equal(result.status,'Confirmed'); assert.equal(result.direction,'Up'); assert.equal(result.level,23);
  assert.equal(checkBreakoutSetup(prior.slice(0,5)).status,'Insufficient data');
});

test('range fills respect limit and stop opening gaps and retain close model',()=>{
  const c={time:'2026-01-02T00:00:00Z',open:90,high:110,low:85,close:105,volume:20};
  const order={id:'1',side:'Buy',kind:'Limit',quantity:1,limit:95,placedAfter:'2026-01-01T00:00:00Z',status:'Pending'};
  assert.equal(simulatedOrderPrice(order,c,'Close'),null);
  assert.equal(simulatedOrderPrice(order,c,'Candle range'),90);
  assert.equal(simulatedOrderPrice({...order,kind:'Stop',limit:100},c,'Candle range'),100);
  assert.equal(simulatedOrderPrice({...order,side:'Sell',kind:'Stop',limit:95},c,'Candle range'),90);
  const result=checkLimitOrders([order],createPaperLedger(1000),c,defaultPaperLimits,1000,undefined,'Candle range');
  assert.equal(result.orders[0].status,'Filled'); assert.equal(result.ledger.fills[0].price,90);
});
