import test from 'node:test';
import assert from 'node:assert/strict';
import { detectCandlePatterns } from '../src/lib/candle-patterns.ts';
import { compareTimeframes } from '../src/lib/timeframe-analysis.ts';
import { calculatePaperRisk } from '../src/lib/paper-risk.ts';

const candle = (open,high,low,close) => ({time:'2026-01-01',open,high,low,close,volume:100});
test('basic candle shapes and engulfing', () => {
  assert.ok(detectCandlePatterns([candle(10,12,8,10.1)]).includes('Doji'));
  assert.ok(detectCandlePatterns([candle(10,11.2,6,11)]).includes('Hammer shape'));
  assert.ok(detectCandlePatterns([candle(12,13,9,10),candle(9,14,8,13)]).includes('Bullish engulfing'));
  assert.deepEqual(detectCandlePatterns([]), []);
});
test('timeframe comparison reports missing data', () => {
  assert.equal(compareTimeframes({}).alignment, 'Incomplete');
  assert.equal(compareTimeframes({}).frames.length, 3);
});
test('paper sizing rounds down to unit step and rejects invalid input', () => {
  const input = {capital:100000,riskPercent:0.5,entry:250,stop:245,quoteToAccount:1,unitStep:1};
  assert.equal(calculatePaperRisk(input).units, 100);
  assert.equal(calculatePaperRisk({...input,stop:243}).units, 71);
  assert.throws(() => calculatePaperRisk({...input,stop:250}));
  assert.throws(() => calculatePaperRisk({...input,riskPercent:101}));
});
