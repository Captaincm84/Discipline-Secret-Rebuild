import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEcbHistory, fetchEcbHistory } from '../server/ecb-rates.mjs';
import { convertEquityHistory } from '../src/lib/fx-conversion.ts';

const xml="<gesmes:Envelope><Cube><Cube time='2026-12-24'><Cube currency='USD' rate='1.2'/></Cube><Cube time='2026-12-23'><Cube currency='USD' rate='1.1'/></Cube></Cube></gesmes:Envelope>";

test('ECB history parses daily rates and handles unavailable feeds',async()=>{
  const history=parseEcbHistory(xml);
  assert.deepEqual(history.map(r=>r.date),['2026-12-23','2026-12-24']);
  assert.equal(history[0].rates.EUR,1);
  assert.throws(()=>parseEcbHistory('<empty/>'));
  await assert.rejects(fetchEcbHistory(async()=>({ok:false})));
});

test('equity conversion uses only prior dates and blocks stale or missing rates',()=>{
  const history=parseEcbHistory(xml);
  const points=[{time:'2026-12-24T18:00:00Z',equity:100},{time:'2026-12-26T12:00:00Z',equity:110}];
  const result=convertEquityHistory(points,history,'EUR','USD');
  assert.equal(result.points[0].rateDate,'2026-12-23');
  assert.equal(result.points[1].rateDate,'2026-12-24');
  assert.equal(result.final,132);
  assert.ok(Math.abs(result.returnPercent-20)<1e-9);
  assert.throws(()=>convertEquityHistory([{time:'2026-12-23T18:00:00Z',equity:100}],history,'EUR','USD'));
  assert.throws(()=>convertEquityHistory([{time:'2027-01-05T00:00:00Z',equity:100}],history,'EUR','USD'));
  assert.throws(()=>convertEquityHistory(points,history,'USDT','USD'));
  assert.throws(()=>convertEquityHistory([...points].reverse(),history,'EUR','USD'));
});
