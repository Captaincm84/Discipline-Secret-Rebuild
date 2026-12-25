import test from 'node:test';
import assert from 'node:assert/strict';
import { readDailyReports } from '../server/daily-reports.mjs';
import handler from '../api/market-reports.js';

test('daily reports request bounded history and surface unavailable data',async()=>{
  const env={VITE_SUPABASE_URL:'https://example.supabase.co',VITE_SUPABASE_ANON_KEY:'test'};
  const rows=await readDailyReports(async url=>{
    assert.equal(url.pathname,'/rest/v1/smm_daily_market_reports');
    assert.equal(url.searchParams.get('limit'),'84');
    return {ok:true,json:async()=>[{report_day:'2026-01-01',symbol:'BTCUSDT'}]};
  },env);
  assert.equal(rows.length,1);
  await assert.rejects(readDailyReports(async()=>({ok:false}),env));
  await assert.rejects(readDailyReports(async()=>({ok:true,json:async()=>({})}),env));
  await assert.rejects(readDailyReports(async()=>({ok:true}),{}));
});

test('report endpoint only accepts GET',async()=>{
  const res={code:0,setHeader(){},status(n){this.code=n;return this;},json(){return this;}};
  await handler({method:'POST'},res); assert.equal(res.code,405);
});
