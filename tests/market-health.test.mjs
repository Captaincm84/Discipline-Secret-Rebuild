import test from 'node:test';
import assert from 'node:assert/strict';
import { assessMarketRows, marketHealth } from '../server/market-health.mjs';

const hour=3600000, now=Date.UTC(2026,0,1,12,30);
const row=time=>({open_time:time,open:10,high:12,low:9,close:11,volume:5});

test('market quality detects gaps, duplicates, invalid and stale candles',()=>{
  const end=Date.UTC(2026,0,1,11);
  const rows=Array.from({length:30},(_,i)=>row(end-i*hour));
  assert.equal(assessMarketRows('BTCUSDT','1h',rows,now).status,'healthy');
  const damaged=[...rows.filter((_,i)=>i!==3),rows[0],row(end+1)];
  const result=assessMarketRows('BTCUSDT','1h',damaged,now);
  assert.equal(result.status,'warning'); assert.equal(result.missing,1);
  assert.equal(result.duplicates,1); assert.equal(result.invalid,1);
  assert.equal(assessMarketRows('BTCUSDT','1h',rows,now+4*hour).status,'stale');
  assert.equal(assessMarketRows('BTCUSDT','1h',[],now).status,'unavailable');
});

test('monitor reports all combinations without substituting the external feed',async()=>{
  const result=await marketHealth(async()=>({ok:false}),{VITE_SUPABASE_URL:'https://example.supabase.co',VITE_SUPABASE_ANON_KEY:'test'},now);
  assert.equal(result.checks.length,12);
  assert.ok(result.checks.every(c=>c.status==='unavailable'));
});
