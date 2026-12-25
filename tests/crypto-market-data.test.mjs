import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBinanceCandles, loadCryptoWatchlist } from '../src/lib/crypto-market-data.ts';

test('only closed Binance candles are included', () => {
  const rows = [[1000,'10','12','9','11','20',1999], [2000,'11','13','10','12','30',2999]];
  const candles = parseBinanceCandles(rows, 2500);
  assert.equal(candles.length, 1);
  assert.equal(candles[0].close, 11);
  assert.throws(() => parseBinanceCandles({ error: 'unavailable' }));
});
test('feed errors are surfaced', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: false, status: 429 });
    await assert.rejects(loadCryptoWatchlist('1h'), /429/);
  } finally { globalThis.fetch = original; }
});
