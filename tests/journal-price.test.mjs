import test from "node:test";
import assert from "node:assert/strict";
import {formatJournalPrice} from "../src/lib/journal-price.ts";
test("journal display rounds long broker prices to two decimals without changing input",()=>{
 const raw="3551.15333333";
 assert.equal(formatJournalPrice(raw),"3551.15");assert.equal(raw,"3551.15333333");
 assert.equal(formatJournalPrice("3541.199"),"3541.20");assert.equal(formatJournalPrice("3550"),"3550.00");
 assert.equal(formatJournalPrice("0"),"0.00");assert.equal(formatJournalPrice("-1.239"),"-1.24");
});
test("missing levels remain blank and unavailable placeholders stay intact",()=>{
 for(const v of [null,undefined,""])assert.equal(formatJournalPrice(v),"");
 assert.equal(formatJournalPrice("-"),"-");
});
