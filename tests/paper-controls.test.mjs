import { test } from "node:test";
import assert from "node:assert/strict";
import { entryKind, entryTriggered, validPaperLevels, replayDelay } from "../src/lib/paper-order.ts";
import { activePaperVenue, paperAccountSummary, paperAccountCash, applyAccountPaperFill } from "../src/lib/paper-account.ts";
import { createPaperLedger, applyPaperFill } from "../src/lib/paper-ledger.ts";
import { snapshotAt, CYCLE_MS, ringProgressAt } from "../src/lib/breathing.ts";

test("entry directions, triggers and levels work for buy and sell", () => {
  for (const [side,entry,kind,hit,miss] of [
    ["Buy",90,"Limit",89,91],["Buy",110,"Stop",111,109],
    ["Sell",110,"Limit",111,109],["Sell",90,"Stop",89,91]
  ]) {
    assert.equal(entryKind(side,entry,100),kind);
    assert.equal(entryTriggered(side,kind,entry,hit),true);
    assert.equal(entryTriggered(side,kind,entry,miss),false);
  }
  assert.ok(validPaperLevels("Buy",100,95,110)); assert.ok(validPaperLevels("Sell",100,105,90));
  assert.equal(validPaperLevels("Sell",100,95,110),false);
});
test("all replay speeds remain ordered and slower", () => {
  assert.deepEqual([1,2,3,4].map(replayDelay),[1300,650,1300/3,325]);
});
test("breathing phases, countdown and cycle boundaries stay synchronized", () => {
  assert.equal(CYCLE_MS,15000);
  assert.deepEqual([0,4000,8000,14000,15000].map(t=>snapshotAt(t).phase),["inhale","hold","exhale","rest","inhale"]);
  assert.deepEqual([0,4000,8000].map(t=>snapshotAt(t).countdown),[4,4,6]);
  assert.equal(snapshotAt(7000).scale,1); assert.equal(snapshotAt(15000).cycle,2);
  assert.equal(snapshotAt(2500).scale,snapshotAt(17500).scale);
});
test("breathing ring fills each phase and resets on the next cycle", () => {
  assert.deepEqual(ringProgressAt(0),[0,0,0]);
  assert.deepEqual(ringProgressAt(6000),[1,.5,0]);
  assert.deepEqual(ringProgressAt(11000),[1,1,.5]);
  assert.deepEqual(ringProgressAt(14000),[1,1,1]);
  assert.equal(snapshotAt(14999).phase,"rest");
  assert.equal(snapshotAt(14999).scale,snapshotAt(14000).scale);
  assert.deepEqual(ringProgressAt(15000),[0,0,0]);
});
test("paper dashboard counts realized closing fills from the active account only", () => {
  const time = new Date(2026,11,28,12).toISOString();
  let ledger = applyPaperFill(createPaperLedger(1000),{side:"Buy",quantity:2,price:100,time});
  ledger = applyPaperFill(ledger,{side:"Sell",quantity:1,price:110,time});
  const ledgers = {"OpenTick:ABC":ledger,"Vembit:ABC":ledger};
  assert.equal(activePaperVenue(ledgers),"OpenTick");
  assert.deepEqual(paperAccountSummary(ledgers,"2026-12-28"),{venue:"OpenTick",todayPnl:10,totalPnl:10,closedTrades:1});
  assert.equal(paperAccountSummary({"Vembit:ABC":ledger},"2026-12-28").closedTrades,0);
});

test("symbols share one cash balance and cannot spend it twice", () => {
  const fill = {side:"Buy",quantity:60,price:100,time:"2026-12-28T12:00:00Z"};
  const ledgers = {"OpenTick:ABC":applyAccountPaperFill({},"OpenTick:ABC",fill)};
  assert.equal(paperAccountCash(ledgers,"OpenTick"),4000);
  assert.throws(()=>applyAccountPaperFill(ledgers,"OpenTick:XYZ",fill),/buying power/);
  ledgers["OpenTick:XYZ"]=applyAccountPaperFill(ledgers,"OpenTick:XYZ",{...fill,quantity:20});
  assert.equal(paperAccountCash(ledgers,"OpenTick"),2000);
  ledgers["OpenTick:ABC"]=applyAccountPaperFill(ledgers,"OpenTick:ABC",{...fill,side:"Sell",quantity:60,price:110});
  assert.equal(paperAccountCash(ledgers,"OpenTick"),8600);
});

test("short proceeds remain reserved and closing losses are recorded", () => {
  const fill = {side:"Sell",quantity:60,price:100,time:"2026-12-28T12:00:00Z"};
  const ledgers = {"OpenTick:ABC":applyAccountPaperFill({},"OpenTick:ABC",fill,{}, {allowShort:true})};
  assert.equal(paperAccountCash(ledgers,"OpenTick"),16000);
  assert.throws(()=>applyAccountPaperFill(ledgers,"OpenTick:XYZ",{...fill,side:"Buy",quantity:50}),/buying power/);
  ledgers["OpenTick:ABC"]=applyAccountPaperFill(ledgers,"OpenTick:ABC",{...fill,side:"Buy",price:300});
  assert.equal(paperAccountCash(ledgers,"OpenTick"),-2000);
});
