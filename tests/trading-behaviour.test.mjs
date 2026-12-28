import { test } from "node:test";
import assert from "node:assert/strict";
import { tradingBehaviour } from "../src/lib/trading-behaviour.ts";

const manual = (id, time, exitTime, profit, date = "2026-12-22") =>
  ({ date, trade: { id, time, exitTime, profit, session: "London", qty: "1" } });

test("quick hints require a losing entry within ten minutes of the previous close", () => {
  const rows = [manual(1,"10:00","10:05",-1), manual(2,"10:14","10:16",-2),
    manual(3,"10:26","10:30",3), manual(4,"10:35","10:40",4)];
  const result = tradingBehaviour(rows.reverse(), "manual");
  assert.deepEqual([...result.quick], [2]);
  assert.deepEqual([...result.lossCooldown], [2,3]);
});
test("loss cooldown uses fifteen minutes and ignores overlapping or missing closes", () => {
  const rows = [manual(1,"10:00","10:05",-1), manual(2,"10:20","10:25",5),
    manual(3,"10:26","", -2), manual(4,"10:27","10:29",-1)];
  const result = tradingBehaviour(rows, "manual");
  assert.deepEqual([...result.lossCooldown], [2]);
  assert.deepEqual([...result.quick], [3,4]);
});
test("MT5 uses actual close and open timestamps", () => {
  const rows = [
    { date:"2026-12-22", openedAt:"2026-12-22T05:00:00Z", closedAt:"2026-12-22T06:00:00Z", trade:{id:1,profit:-1} },
    { date:"2026-12-22", openedAt:"2026-12-22T06:09:59Z", closedAt:"2026-12-22T06:20:00Z", trade:{id:2,profit:-1} },
    { date:"2026-12-22", openedAt:"2026-12-22T06:30:01Z", trade:{id:3,profit:-1} }
  ];
  const result = tradingBehaviour(rows, "mt5");
  assert.deepEqual([...result.quick], [2]);
  assert.deepEqual([...result.lossCooldown], [2,3]);
});
test("manual trades closing after midnight use the following date", () => {
  const result = tradingBehaviour([manual(1,"23:55","00:05",-1), manual(2,"00:10","00:12",-1,"2026-12-23")], "manual");
  assert.deepEqual([...result.quick], [2]);
});
