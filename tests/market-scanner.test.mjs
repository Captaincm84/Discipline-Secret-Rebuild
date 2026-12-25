import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMarketCsv, sampleMarketCsv, scanCandles } from '../src/lib/market-scanner.ts';

test('demo candles produce finite rankings', () => {
  const groups = parseMarketCsv(sampleMarketCsv());
  assert.equal(groups.size, 3);
  for (const [symbol, rows] of groups) {
    const result = scanCandles(symbol, rows);
    assert.ok(result && Number.isFinite(result.score));
    assert.ok(result.score >= 0 && result.score <= 100);
    assert.ok(result.rsi >= 0 && result.rsi <= 100);
  }
});
test('invalid and duplicate candles are rejected', () => {
  const header = 'symbol,time,open,high,low,close,volume';
  assert.throws(() => parseMarketCsv(`${header}\nA,2026-01-01,10,9,8,10,100`));
  assert.throws(() => parseMarketCsv(`${header}\nA,2026-01-01,10,11,9,10,100\nA,2026-01-01,10,11,9,10,100`));
  assert.equal(scanCandles('A', []), null);
});
