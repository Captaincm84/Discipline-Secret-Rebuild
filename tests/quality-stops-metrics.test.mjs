import test from 'node:test';
import assert from 'node:assert/strict';
import { candleQuality } from '../src/lib/candle-quality.ts';
import { checkLimitOrders } from '../src/lib/paper-limit-orders.ts';
import { createPaperLedger } from '../src/lib/paper-ledger.ts';
import { defaultPaperLimits } from '../src/lib/paper-limits.ts';
import { tradeMetrics } from '../src/lib/backtest-metrics.ts';

const candle=(i,close=100)=>({time:new Date(i*60000).toISOString(),open:close,high:close+1,low:close-1,close,volume:10});
test('quality reports gaps, duplicates and invalid candles', () => {
  const result=candleQuality([candle(0),candle(1),candle(1),candle(2),candle(3),candle(4),candle(8),{...candle(9),high:0}]);
  assert.equal(result.duplicates,1); assert.equal(result.invalid,1); assert.equal(result.largeGaps,1);
});
test('paper buy stop triggers on a later close at or above its price', () => {
  const order={id:'1',kind:'Stop',side:'Buy',quantity:1,limit:105,placedAfter:candle(0).time,status:'Pending'};
  const ledger=createPaperLedger(10000);
  assert.equal(checkLimitOrders([order],ledger,candle(1,104),defaultPaperLimits,10000).orders[0].status,'Pending');
  assert.equal(checkLimitOrders([order],ledger,candle(2,106),defaultPaperLimits,10000).orders[0].status,'Filled');
});
test('profit factor and expectancy use net trade results', () => {
  const metrics=tradeMetrics([{pnl:30},{pnl:-10},{pnl:20}]);
  assert.equal(metrics.profitFactor,5); assert.equal(metrics.expectancy,40/3);
  assert.equal(tradeMetrics([]).profitFactor,null);
});
