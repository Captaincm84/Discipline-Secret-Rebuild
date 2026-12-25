import test from 'node:test';
import assert from 'node:assert/strict';
import { candleFreshness } from '../src/lib/data-freshness.ts';
import { checkLimitOrders } from '../src/lib/paper-limit-orders.ts';
import { createPaperLedger } from '../src/lib/paper-ledger.ts';
import { defaultPaperLimits } from '../src/lib/paper-limits.ts';
import { parseCalendarCsv } from '../src/lib/calendar-csv.ts';

const candle = (minute,close=100) => ({time:new Date(minute*60000).toISOString(),open:close,high:close,low:close,close,volume:1});
test('freshness uses the estimated close interval', () => {
  const rows=[candle(0),candle(1),candle(2)];
  assert.equal(candleFreshness(rows,3*60000).status,'Fresh');
  assert.equal(candleFreshness(rows,6*60000).status,'Stale');
  assert.equal(candleFreshness([],0).status,'Unknown');
});
test('paper limit orders wait for a later close and apply once', () => {
  const order={id:'1',side:'Buy',quantity:2,limit:99,placedAfter:candle(1).time,status:'Pending'};
  const ledger=createPaperLedger(10000);
  assert.equal(checkLimitOrders([order],ledger,candle(1,98),defaultPaperLimits,10000).orders[0].status,'Pending');
  const result=checkLimitOrders([order],ledger,candle(2,98),defaultPaperLimits,10000);
  assert.equal(result.orders[0].status,'Filled'); assert.equal(result.ledger.units,2);
  assert.equal(checkLimitOrders(result.orders,result.ledger,candle(3,97),defaultPaperLimits,10000).ledger.units,2);
});
test('calendar CSV requires timezone and handles quoted titles', () => {
  const events=parseCalendarCsv('title,time,impact,kind\n"Rates, meeting",2026-01-01T12:00:00Z,High,Calendar');
  assert.equal(events[0].title,'Rates, meeting');
  assert.throws(()=>parseCalendarCsv('title,time,impact,kind\nA,2026-01-01T12:00:00,High,News'));
});
