import test from 'node:test';
import assert from 'node:assert/strict';
import { emaCrossoverSignals } from '../src/lib/strategy-rules.ts';
import { runBacktest } from '../src/lib/backtest.ts';
import { findChartPatterns } from '../src/lib/chart-patterns.ts';

const candles = [10,9,8,7,6,7,9,11,12,10,8,7,6,8,10,11].map((close,i) => ({ time:new Date(i*60000).toISOString(), open:close, high:close+0.5, low:close-0.5, close, volume:100 }));
const options = {fast:2,slow:3,capital:10000,feeBps:0,slippageBps:0};
test('signals use only current and earlier closes', () => {
  assert.deepEqual(emaCrossoverSignals(candles,options).slice(0,8), emaCrossoverSignals(candles.slice(0,8),options));
  assert.throws(() => emaCrossoverSignals(candles,{fast:5,slow:3}));
});
test('simulation enters at the next open and costs reduce returns', () => {
  const signals = emaCrossoverSignals(candles,options), signalIndex = signals.indexOf('Enter long');
  assert.ok(signalIndex >= 0);
  const result = runBacktest(candles,options);
  assert.ok(result.trades.length > 0);
  assert.equal(result.trades[0].entryTime,candles[signalIndex+1].time);
  assert.equal(result.trades[0].entry,candles[signalIndex+1].open);
  assert.ok(runBacktest(candles,{...options,feeBps:10,slippageBps:5}).finalCapital < result.finalCapital);
  assert.ok(result.maxDrawdown >= 0);
});
test('invalid inputs and insufficient history are rejected', () => {
  assert.throws(() => runBacktest(candles.slice(0,2),options));
  assert.throws(() => runBacktest(candles,{...options,capital:-1}));
  assert.deepEqual(findChartPatterns([]),[]);
});
test('double top uses confirmed pivots and neckline', () => {
  const prices = [8,9,11,14,11,9,8,9,11,14.05,11,9,8,7,6];
  const rows = prices.map((p,i) => ({time:new Date(i*60000).toISOString(),open:p,high:p+0.2,low:p-0.2,close:p,volume:100}));
  assert.ok(findChartPatterns(rows).some(p => p.name === 'Double top' && p.status === 'Break confirmed'));
});
