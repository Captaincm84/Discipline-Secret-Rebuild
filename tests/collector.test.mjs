import test from 'node:test';
import assert from 'node:assert/strict';
import { openCandleStore } from '../tools/collector/candle-store.mjs';
import { parseClosedKlines, collectOnce } from '../tools/collector/binance-feed.mjs';

test('SQLite stores candles once per symbol, interval and timestamp', () => {
  const store=openCandleStore();
  try {
    const candle={time:1000,open:10,high:12,low:9,close:11,volume:20};
    store.write('BTCUSDT','1h',[candle]); store.write('BTCUSDT','1h',[{...candle,close:10}]);
    assert.equal(store.candles('BTCUSDT','1h').length,1);
    assert.equal(store.candles('BTCUSDT','1h')[0].close,10);
    assert.equal(store.status()[0].candles,1);
  } finally {store.close();}
});
test('collector filters open candles and logs failed requests', async () => {
  const rows=[[1000,'10','12','9','11','20',1999],[2000,'10','12','9','11','20',2999]];
  assert.equal(parseClosedKlines(rows,2500).length,1);
  const store=openCandleStore();
  try {
    const result=await collectOnce(store,['BTCUSDT'],'1h',async()=>({ok:false,status:503}));
    assert.match(result[0].error,/503/); assert.equal(store.runs()[0].rows_written,0);
  } finally {store.close();}
});
