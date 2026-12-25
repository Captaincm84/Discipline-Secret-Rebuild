import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBreakouts } from '../src/lib/setup-validation.ts';
import { withPaperCosts } from '../src/lib/paper-costs.ts';
import { createPaperLedger, applyPaperFill } from '../src/lib/paper-ledger.ts';
import { paperPnl } from '../src/lib/paper-pnl.ts';
import { paperJournalCsv } from '../src/lib/paper-journal.ts';

test('paper costs affect cash, realized P&L and journal without breaking limit prices',()=>{
  const costs={feeBps:10,slippageBps:100};
  const buy=withPaperCosts({side:'Buy',quantity:2,price:100,time:'a'},costs);
  assert.equal(buy.price,101); assert.equal(buy.fee,0.202);
  assert.equal(withPaperCosts({side:'Buy',quantity:1,price:100,time:'a'},costs,100).price,100);
  let ledger=applyPaperFill(createPaperLedger(1000),buy);
  ledger=applyPaperFill(ledger,withPaperCosts({side:'Sell',quantity:2,price:110,time:'b'},costs));
  assert.ok(Math.abs(paperPnl(ledger,110).realized-(ledger.cash-1000))<1e-9);
  assert.match(paperJournalCsv('BTCUSDT',ledger.fills),/fee_quote/);
  assert.throws(()=>withPaperCosts(buy,{feeBps:-1,slippageBps:0}));
});

test('breakout validation requires sufficient ordered data and returns separate segments',()=>{
  const rows=Array.from({length:100},(_,i)=>({time:new Date(1700000000000+i*3600000).toISOString(),open:100,high:101,low:99,close:100,volume:1}));
  const result=validateBreakouts(rows,3);
  assert.equal(result.split,70); assert.equal(result.holdout.signals,0);
  assert.equal(result.earlier.meanPercent,null);
  assert.throws(()=>validateBreakouts(rows.slice(0,20)));
  assert.throws(()=>validateBreakouts(rows,0));
  assert.throws(()=>validateBreakouts([...rows].reverse()));
});
