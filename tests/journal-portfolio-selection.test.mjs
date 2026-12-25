import test from 'node:test';
import assert from 'node:assert/strict';
import { previewPaperBuy } from '../src/lib/portfolio-preview.ts';
import { createPaperLedger } from '../src/lib/paper-ledger.ts';
import { defaultPaperLimits } from '../src/lib/paper-limits.ts';
import { decisionJournalCsv } from '../src/lib/decision-journal.ts';
import { selectWalkForward } from '../src/lib/strategy-validation.ts';

test('paper preview checks cash and exposure without changing the ledger', () => {
  const ledger=createPaperLedger(10000), candle={time:'2026-01-01',open:100,high:101,low:99,close:100,volume:10};
  assert.equal(previewPaperBuy(ledger,candle,1,defaultPaperLimits).pass,true);
  assert.equal(previewPaperBuy(ledger,candle,30,defaultPaperLimits).pass,false);
  assert.equal(ledger.cash,10000); assert.equal(ledger.units,0);
});
test('decision export includes review details', () => {
  const csv=decisionJournalCsv([{savedAt:'a',symbol:'BTCUSDT',candleTime:'b',decision:'No trade / wait',reviews:[{name:'News',detail:'Unknown',pass:false}]}]);
  assert.match(csv,/News: Unknown/);
});
test('parameter selection uses chronological holdout windows', () => {
  const rows=Array.from({length:120},(_,i)=>{const p=100+5*Math.sin(i/3);return {time:new Date(i*60000).toISOString(),open:p,high:p+1,low:p-1,close:p,volume:100};});
  const costs={capital:10000,feeBps:10,slippageBps:5};
  const result=selectWalkForward(rows,costs,[{fast:2,slow:4},{fast:3,slow:6}]);
  assert.equal(result.length,2); assert.equal(result[0].from,rows[60].time); assert.ok(result[0].to<result[1].from);
  const changed=rows.map((r,i)=>i<60?r:{...r,close:r.close*2,open:r.open*2,high:r.high*2,low:r.low*2});
  assert.deepEqual(selectWalkForward(changed,costs,[{fast:2,slow:4},{fast:3,slow:6}])[0].rules,result[0].rules);
  assert.throws(()=>selectWalkForward(rows.slice(0,5),costs));
});
