import { test } from "node:test";
import assert from "node:assert/strict";
import { createPaperLedger, applyPaperFill } from "../src/lib/paper-ledger.ts";
import { paperPnl, paperFillResults } from "../src/lib/paper-pnl.ts";

test("paper short opens, marks and covers with realized and running P&L", () => {
  let ledger = applyPaperFill(createPaperLedger(1000), { side:"Sell", quantity:2, price:100, time:"a" }, { allowShort:true });
  assert.equal(ledger.units, -2);
  assert.equal(paperPnl(ledger, 90).unrealized, 20);
  ledger = applyPaperFill(ledger, { side:"Buy", quantity:1, price:85, time:"b" });
  assert.equal(paperPnl(ledger, 90).realized, 15);
  assert.equal(paperPnl(ledger, 90).unrealized, 10);
  assert.deepEqual(paperFillResults(ledger).results, [null,15]);
  ledger = applyPaperFill(ledger, { side:"Buy", quantity:1, price:110, time:"c" });
  assert.equal(ledger.cash, 1005);
  assert.equal(paperPnl(ledger, 110).realized, 5);
});
test("shorts require explicit permission and sufficient virtual equity", () => {
  const ledger = createPaperLedger(1000);
  const sell = { side:"Sell", quantity:11, price:100, time:"a" };
  assert.throws(()=>applyPaperFill(ledger,sell));
  assert.throws(()=>applyPaperFill(ledger,sell,{allowShort:true}));
});
test("short opening and closing fees reduce profit", () => {
  let ledger = applyPaperFill(createPaperLedger(1000), { side:"Sell", quantity:2, price:100, fee:2, time:"a" }, {allowShort:true});
  ledger = applyPaperFill(ledger, {side:"Buy", quantity:2, price:90, fee:2, time:"b"});
  assert.equal(paperPnl(ledger,90).realized, 16);
  assert.equal(ledger.cash, 1016);
});
