import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeChart } from '../src/lib/chart-analysis.ts';

function candles(slope) {
  return Array.from({length: 35}, (_,i) => {
    const p = 100 + slope*i + 3*Math.sin(i*Math.PI/3);
    return {time: new Date(i*60000).toISOString(), open:p, high:p+0.4, low:p-0.4, close:p, volume:100};
  });
}
test('confirmed pivots identify rising and falling structure', () => {
  assert.equal(analyzeChart(candles(0.25)).trend, 'Uptrend');
  assert.equal(analyzeChart(candles(-0.25)).trend, 'Downtrend');
});
test('pivots require two later candles and levels surround last close', () => {
  const rows = candles(0.25), result = analyzeChart(rows);
  assert.ok(result.swings.every(p => p.index >= 2 && p.index < rows.length-2));
  assert.ok(result.support.every(p => p <= rows.at(-1).close));
  assert.ok(result.resistance.every(p => p >= rows.at(-1).close));
  assert.equal(analyzeChart(rows.slice(0,4)).trend, 'Insufficient data');
});
