import test from "node:test";
import assert from "node:assert/strict";
import {mt5UtcTime} from "../src/lib/mt5-time.ts";
import {tradingDayKey} from "../src/lib/journal-day.ts";
import {disciplineScore} from "../src/lib/discipline-score.ts";
process.env.TZ="Asia/Kolkata";
test("raw broker timestamps are converted once to actual UTC",()=>{
 const stamp=mt5UtcTime("2026-12-29T06:44:00Z",7200);
 assert.equal(stamp,"2026-12-29T04:44:00.000Z");
 assert.equal(new Date(stamp).getHours(),10);assert.equal(new Date(stamp).getMinutes(),14);
 assert.equal(mt5UtcTime("2026-12-29T04:44:00Z",0),stamp);
 assert.equal(mt5UtcTime("not a time",7200),null);
});
test("trading day changes exactly at the chosen local reset",()=>{
 assert.equal(tradingDayKey(new Date("2026-12-29T03:29:59+05:30"),"03:30"),"2026-12-28");
 assert.equal(tradingDayKey(new Date("2026-12-29T03:30:00+05:30"),"03:30"),"2026-12-29");
 assert.equal(tradingDayKey(new Date("2027-01-01T01:00:00+05:30"),"03:30"),"2026-12-31");
 assert.equal(tradingDayKey(new Date("2026-12-29T00:00:00+05:30"),"00:00"),"2026-12-29");
});
test("discipline meter distinguishes missing activity, completed goals and review flags",()=>{
 const empty={tasksDone:0,tasksTotal:0,water:0,waterGoal:8,exercise:0,goodHabits:0,badHabits:0,trades:0,reviewFlags:0,rules:0,mistakes:0};
 assert.equal(disciplineScore(empty).label,"Start today");
 const complete={...empty,tasksDone:4,tasksTotal:4,water:8,exercise:5,goodHabits:2,trades:2,rules:2};
 assert.equal(disciplineScore(complete).label,"Disciplined");
 assert.ok(disciplineScore({...complete,reviewFlags:2,badHabits:2,mistakes:3}).score<disciplineScore(complete).score);
});
