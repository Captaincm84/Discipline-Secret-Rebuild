import test from 'node:test';
import assert from 'node:assert/strict';
import { paperPnl } from '../src/lib/paper-pnl.ts';
import { createPaperLedger, applyPaperFill } from '../src/lib/paper-ledger.ts';
import { fetchCryptoMarks } from '../src/lib/crypto-marks.ts';
import { runBacktest } from '../src/lib/backtest.ts';

test('paper P&L uses weighted average cost for partial sales', () => {
  let ledger=createPaperLedger(10000);
  for (const fill of [{side:'Buy',quantity:2,price:100,time:'a'},{side:'Buy',quantity:2,price:120,time:'b'},{side:'Sell',quantity:1,price:130,time:'c'}]) ledger=applyPaperFill(ledger,fill);
  const pnl=paperPnl(ledger,120);
  assert.equal(pnl.averageEntry,110); assert.equal(pnl.realized,20); assert.equal(pnl.unrealized,30);
});
test('crypto marks accept only supported symbols', async () => {
  const original=globalThis.fetch;
  try {
    globalThis.fetch=async ()=>({ok:true,json:async()=>[{symbol:'BTCUSDT',price:'123'}]});
    const marks=await fetchCryptoMarks(['BTCUSDT','EURUSD']);
    assert.equal(marks.BTCUSDT.price,123); assert.equal(marks.BTCUSDT.quoteToAccount,1); assert.equal(marks.EURUSD,undefined);
  } finally { globalThis.fetch=original; }
});
test('backtest equity curve ends at final capital', () => {
  const rows=[10,9,8,7,6,7,9,11,12,10,8,7,6,8,10,11].map((p,i)=>({time:new Date(i*60000).toISOString(),open:p,high:p+1,low:p-1,close:p,volume:10}));
  const result=runBacktest(rows,{fast:2,slow:3,capital:10000,feeBps:10,slippageBps:5});
  assert.equal(result.equityCurve[0].equity,10000);
  assert.equal(result.equityCurve.at(-1).equity,result.finalCapital);
});
