import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeMarketEvents, eventRisk } from '../src/lib/market-events.ts';

test('calendar merges duplicates and retains chronological order', () => {
  const a={id:'1',title:'Rate decision',time:'2026-01-01T12:00:00Z',impact:'High',kind:'Calendar'};
  const b={id:'2',title:'News',time:'2026-01-01T11:00:00Z',impact:'Low',kind:'News'};
  const merged=mergeMarketEvents([a],[{...a,id:'3',title:'RATE DECISION'},b]);
  assert.deepEqual(merged.map(e=>e.id),['2','1']);
  assert.equal(eventRisk(merged,Date.parse(a.time)).length,1);
});
