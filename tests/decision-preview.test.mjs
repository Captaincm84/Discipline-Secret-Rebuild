import test from 'node:test';
import assert from 'node:assert/strict';
import { findStructureBreaks } from '../src/lib/structure-breaks.ts';
import { decisionPreview } from '../src/lib/decision-preview.ts';
import { explainEmaSignal } from '../src/lib/strategy-rules.ts';

const rows = [8,9,11,14,11,9,8,9,11,13,11,9,8,10,15,16,15].map((p,i)=>({time:new Date(i*60000).toISOString(),open:p,high:p+0.2,low:p-0.2,close:p,volume:100}));
test('structure breaks do not use unconfirmed future pivots', () => {
  const prefix=rows.slice(0,15), end=prefix.at(-1).time;
  assert.deepEqual(findStructureBreaks(rows).filter(b=>b.time<=end),findStructureBreaks(prefix));
});
test('unknown news blocks the preview and EMA explanation is available', () => {
  const preview=decisionPreview('TEST',rows,{fast:2,slow:4},{news:'Unknown',riskPercent:0.5,maxRiskPercent:1});
  assert.equal(preview.decision,'No trade / wait');
  assert.equal(preview.modules.find(m=>m.name==='News review').pass,false);
  assert.ok(Number.isFinite(explainEmaSignal(rows,{fast:2,slow:4}).fastEma));
});
