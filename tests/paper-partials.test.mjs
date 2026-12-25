import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLimitOrders } from '../src/lib/paper-limit-orders.ts';
import { createPaperLedger } from '../src/lib/paper-ledger.ts';
import { defaultPaperLimits } from '../src/lib/paper-limits.ts';
import { paperJournalCsv } from '../src/lib/paper-journal.ts';

const candle=(day,close,high=close+1,low=close-1)=>({time:`2026-01-${String(day).padStart(2,'0')}T00:00:00Z`,open:close,high,low,close,volume:10});
const order={id:'order-1',side:'Buy',kind:'Stop',quantity:3,limit:105,placedAfter:candle(1,100).time,status:'Pending'};

test('partial stop fills once per candle and remainder uses the next price',()=>{
  const limits={...defaultPaperLimits,maxExposurePercent:100};
  const costs={feeBps:10,slippageBps:5};
  const first=checkLimitOrders([order],createPaperLedger(10000),candle(2,106),limits,10000,undefined,'Candle range',costs,1);
  assert.equal(first.orders[0].status,'Pending'); assert.equal(first.orders[0].filledQuantity,1);
  const repeat=checkLimitOrders(first.orders,first.ledger,candle(2,106),limits,10000,undefined,'Candle range',costs,1);
  assert.equal(repeat.ledger.fills.length,1);
  const second=checkLimitOrders(first.orders,first.ledger,candle(3,100),limits,10000,undefined,'Candle range',costs,2);
  assert.equal(second.orders[0].status,'Filled'); assert.equal(second.ledger.units,3);
  assert.equal(second.ledger.fills[1].referencePrice,100);
  assert.equal(second.ledger.fills[1].orderId,'order-1');
  assert.match(paperJournalCsv('BTCUSDT',second.ledger.fills),/order_id,order_type,fill_model/);
});

test('blocked fills retain an explanation and invalid caps fail',()=>{
  const result=checkLimitOrders([order],createPaperLedger(10),candle(2,106),defaultPaperLimits,10);
  assert.equal(result.ledger.fills.length,0); assert.ok(result.orders[0].lastIssue);
  assert.throws(()=>checkLimitOrders([order],createPaperLedger(100),candle(2,106),defaultPaperLimits,100,undefined,'Close',undefined,0));
});
