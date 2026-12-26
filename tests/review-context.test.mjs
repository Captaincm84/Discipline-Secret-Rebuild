import test from 'node:test';
import assert from 'node:assert/strict';
import { marketReview, plannedPaperRisk, reviewedNews } from '../src/lib/review-context.ts';
import { decisionPreview } from '../src/lib/decision-preview.ts';

const hour=3600000, now=Date.UTC(2026,11,26,12,30);
const candles=Array.from({length:30},(_,i)=>({time:new Date(now-((30-i)*hour+hour/2)).toISOString(),open:100+i,high:102+i,low:99+i,close:101+i,volume:10}));

test('market review blocks stale and damaged candles',()=>{
  assert.equal(marketReview(candles,now).pass,true);
  assert.equal(marketReview(candles,now+4*hour).pass,false);
  const duplicate=[...candles,candles.at(-1)];
  assert.equal(marketReview(duplicate,now).pass,false);
});

test('planned risk and manual news expiry are enforced in preview',()=>{
  assert.equal(plannedPaperRisk(100,95,2,10000,0.5,1).pass,true);
  const risk=plannedPaperRisk(100,90,20,10000,0.5,1);
  assert.equal(risk.pass,false);
  assert.equal(plannedPaperRisk(100,105,1,10000,0.5,1).pass,false);
  assert.equal(reviewedNews('Clear',now-1800001,now),'Unknown');
  assert.equal(reviewedNews('Clear',now,now),'Clear');
  const preview=decisionPreview('TEST',candles,{fast:2,slow:4},{news:'Clear',riskPercent:0.5,maxRiskPercent:1,plannedRisk:risk,market:{pass:false,detail:'Stale'}});
  assert.equal(preview.modules[0].pass,false);
  assert.equal(preview.modules[4].pass,false);
  assert.equal(preview.decision,'No trade / wait');
});

test('paper risk stress includes both sides of costs and adverse stop gaps',()=>{
  const base=plannedPaperRisk(100,95,10,10000,0.55,1);
  const costs={feeBps:10,spreadBps:20,slippageBps:5,gapBps:50};
  const stressed=plannedPaperRisk(100,95,10,10000,0.55,1,costs);
  assert.equal(base.pass,true);
  assert.equal(stressed.pass,false);
  assert.ok(stressed.percent>base.percent);
  assert.equal(plannedPaperRisk(100,95,10,10000,0.6,1,{...costs,gapBps:-1}).percent,null);
  assert.equal(plannedPaperRisk(100,95,10,10000,0.6,1,{...costs,feeBps:NaN}).pass,false);
});
