import test from 'node:test';
import assert from 'node:assert/strict';
import { eventRisk } from '../src/lib/market-events.ts';
import { validateChronologically, walkForward } from '../src/lib/strategy-validation.ts';
import { createPaperLedger, applyPaperFill } from '../src/lib/paper-ledger.ts';
import { checkPaperLimits, defaultPaperLimits } from '../src/lib/paper-limits.ts';
import { paperJournalCsv } from '../src/lib/paper-journal.ts';

test('event window includes only nearby high impact events', () => {
  const at = Date.parse('2026-01-01T12:00:00Z');
  const events = [{id:'1',title:'A',time:'2026-01-01T12:20:00Z',impact:'High',kind:'Calendar'}, {id:'2',title:'B',time:'2026-01-01T13:00:00Z',impact:'High',kind:'News'}, {id:'3',title:'C',time:'2026-01-01T12:00:00Z',impact:'Low',kind:'News'}];
  assert.deepEqual(eventRisk(events,at).map(e=>e.id),['1']);
});
test('paper ledger tracks virtual cash and rejects overspending', () => {
  const start = createPaperLedger(100);
  const bought = applyPaperFill(start,{side:'Buy',quantity:2,price:20,time:'t'});
  assert.equal(bought.cash,60); assert.equal(bought.units,2); assert.equal(start.cash,100);
  const sold = applyPaperFill(bought,{side:'Sell',quantity:2,price:25,time:'t'});
  assert.equal(sold.cash,110); assert.equal(sold.units,0);
  assert.throws(()=>applyPaperFill(bought,{side:'Sell',quantity:3,price:20,time:'t'}));
  assert.throws(()=>applyPaperFill(start,{side:'Buy',quantity:10,price:20,time:'t'}));
});
test('validation uses chronological independent segments', () => {
  const rows = Array.from({length:100},(_,i)=>({time:new Date(i*60000).toISOString(),open:100+Math.sin(i/3),close:100+Math.sin(i/3),high:102,low:98,volume:100}));
  const options = {fast:3,slow:8,capital:10000,feeBps:10,slippageBps:5};
  assert.equal(validateChronologically(rows,options).split,70);
  const windows = walkForward(rows,options);
  assert.equal(windows.length,2);
  assert.ok(windows[0].to < windows[1].from);
  assert.throws(()=>validateChronologically(rows.slice(0,10),options));
});
test('paper limits block oversized buys and journal exports fills', () => {
  const ledger = createPaperLedger(10000), fill = {side:'Buy',quantity:30,price:100,time:'2026-01-01'};
  assert.throws(()=>checkPaperLimits(ledger,fill,10000,defaultPaperLimits));
  assert.doesNotThrow(()=>checkPaperLimits(ledger,{...fill,quantity:10},10000,defaultPaperLimits));
  assert.match(paperJournalCsv('BTCUSDT',[fill]), /BTCUSDT/);
});
