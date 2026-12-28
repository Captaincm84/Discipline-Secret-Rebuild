import { test } from "node:test";
import assert from "node:assert/strict";
import { journalInsights } from "../src/lib/journal-insights.ts";

const row = (day, profit, qty="1", extra={}) => ({
  date: `2026-12-${day}`, trade: { time:"07:30 AM", session:"London", symbol:"ABC", qty, profit, reason:"Pullback", exit:"Manual Exit" }, ...extra
});
test("insights group actual closed records, exclude samples and qualify evidence", () => {
  const rows = [row("01",10),row("01",5),row("02",-2),row("02",8),row("03",4),row("04",999,"1",{isSample:true})];
  const result = journalInsights(rows,"manual");
  assert.equal(result.count,5);
  assert.deepEqual(result.sessions[0],{label:"London",count:5,days:3,winningDays:3,wins:4,net:25,average:5,sufficient:true});
  assert.equal(result.hours[0].label,"07:00–08:00");
  assert.equal(result.quantities[0].label,"ABC · 1");
  assert.equal(result.patterns[0].label,"Pullback");
});
test("missing time and quantity do not invent groups or evidence", () => {
  const r = row("01",-1); r.trade.time=""; r.trade.qty=""; r.trade.session=""; r.trade.reason="";
  const result = journalInsights([r],"mt5");
  assert.equal(result.hours.length,0); assert.equal(result.quantities.length,0); assert.equal(result.sessions.length,0);
});
