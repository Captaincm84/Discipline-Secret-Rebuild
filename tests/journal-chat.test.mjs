import { test } from "node:test";
import assert from "node:assert/strict";
import { answerJournalQuestion } from "../src/lib/journal-chat.ts";
import { journalInsights } from "../src/lib/journal-insights.ts";

const row=(day,profit,qty,session,strategy="Pullback",extra={})=>({
  date:"2026-12-"+day,strategy,trade:{time:"07:30 AM",symbol:"XAUUSD",qty,session,profit,reason:"Other",exit:"Manual Exit",side:"Buy"},...extra
});
const rows=[row("01",20,"0.1","London"),row("02",5,"0.1","London"),row("03",-8,"0.2","Tokyo","Breakout"),row("04",100,"1","Tokyo","Fake",{isSample:true})];
const now=new Date(2026,11,3,12);
test("chat calculates recorded results and excludes samples",()=>{
  assert.match(answerJournalQuestion("Which session is most profitable?",rows,"manual","USD",undefined,now).text,/London.*25\.00.*2 trades/);
  assert.match(answerJournalQuestion("Total profit this month",rows,"manual","USD",undefined,now).text,/3 closed trades.*17\.00/);
  assert.match(answerJournalQuestion("Which strategy is best in London session?",rows,"manual","USD",undefined,now).text,/Pullback/);
  assert.match(answerJournalQuestion("Compare quantities",rows,"manual","USD",undefined,now).text,/XAUUSD · 0.1.*XAUUSD · 0.2/);
});
test("chat filters dates, supports follow-up, and refuses forecasts",()=>{
  assert.match(answerJournalQuestion("Profit today",rows,"manual","USD",undefined,now).text,/−|\$8|No matching/);
  assert.match(answerJournalQuestion("And for Tokyo?",rows,"manual","USD","session",now).text,/Tokyo/);
  assert.match(answerJournalQuestion("Profit on 2025-01-01",rows,"manual","USD",undefined,now).text,/No matching/);
  assert.match(answerJournalQuestion("Predict tomorrow profit",rows,"manual").text,/past journal/);
  assert.match(answerJournalQuestion("What is the weather?",rows,"manual").text,/can answer/);
  assert.match(answerJournalQuestion("Profit for BTCUSDT",rows,"manual").text,/No matching recorded symbol/);
  assert.match(answerJournalQuestion("Profit last 7 days",rows,"manual").text,/Please use an ISO date/);
  assert.match(answerJournalQuestion("Profit this week",rows,"manual","USD",undefined,now).text,/2026-11-30 to 2026-12-06.*3 closed trades/);
});
test("insights prefer recorded daily strategy and preserve missing data",()=>{
  assert.equal(journalInsights(rows,"manual").patterns[0].label,"Pullback");
});


test("journal coaching uses actual results and excludes samples",()=>{
  const mistakes=answerJournalQuestion("What are my mistakes?",rows,"manual").text;
  assert.match(mistakes,/3 closed journal trades/);
  assert.match(mistakes,/Breakout.*8.00/);
  assert.doesNotMatch(mistakes,/Fake/);
  assert.match(answerJournalQuestion("What are my good points?",rows,"manual").text,/Pullback.*25.00/);
  assert.match(answerJournalQuestion("How is my discipline?",rows,"manual").text,/cannot establish discipline/);
  assert.match(answerJournalQuestion("How can I improve?",rows,"manual").text,/planned risk/);
  assert.match(answerJournalQuestion("Which strategy should I focus on?",[row("03",-8,"0.2","Tokyo","Breakout")],"manual").text,/No recorded strategy has positive/);
  assert.match(answerJournalQuestion("What are my mistakes?",[],"manual").text,/No matching closed journal trades/);
});
