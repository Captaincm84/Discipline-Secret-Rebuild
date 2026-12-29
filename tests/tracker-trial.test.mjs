import test from 'node:test';
import assert from 'node:assert/strict';
import {localTrackerAccess,trackerAllowedAt,TRACKER_TRIAL_MS,hasTrackerChanges,withoutTrackerChanges} from '../src/lib/tracker-trial.ts';
import {createDemoJournal} from '../src/lib/demo-data.ts';
import {demoCandles} from '../src/lib/demo-market.ts';

test('tracker trial lasts exactly 120 hours and paid access does not expire with it',()=>{
 const start=Date.parse('2026-12-29T12:34:56Z');
 const access=localTrackerAccess(new Date(start).toISOString(),false,start);
 assert.equal(TRACKER_TRIAL_MS,120*3600000);
 assert.equal(trackerAllowedAt(access,start+TRACKER_TRIAL_MS-1),true);
 assert.equal(trackerAllowedAt(access,start+TRACKER_TRIAL_MS),false);
 assert.equal(localTrackerAccess(access.startedAt,false,start+TRACKER_TRIAL_MS).allowed,false);
 assert.equal(trackerAllowedAt(localTrackerAccess(access.startedAt,true,start),start+2*TRACKER_TRIAL_MS),true);
 assert.equal(localTrackerAccess(null,false,start).allowed,false);
 assert.equal(localTrackerAccess('invalid',false,start).allowed,false);
});

test('expired tracker filtering preserves unrelated journal and paper account settings',()=>{
 const patch={tasks:[{title:'Plan'}],habits:[],water:{},exercise:{},exerciseActivities:{},dailyStrategies:{},paperLedgers:{account:'saved'},source:'mt5',resetHour:3};
 assert.equal(hasTrackerChanges(patch),true);
 assert.deepEqual(withoutTrackerChanges(patch),{paperLedgers:{account:'saved'},source:'mt5',resetHour:3});
 assert.equal(hasTrackerChanges(withoutTrackerChanges(patch)),false);
 assert.equal(patch.tasks.length,1);
});

test('each demo month contains red and green weekday heatmap cells while remaining profitable',()=>{
 const days=createDemoJournal().days;
 for(const month of ['2026-10','2026-11','2026-12']){
  const totals=new Map();let net=0;
  for(const [date,day] of Object.entries(days).filter(([date])=>date.startsWith(month))){
   const profit=day.rows.reduce((sum,t)=>sum+t.profit,0),weekday=new Date(date+'T12:00:00').getDay();
   totals.set(weekday,(totals.get(weekday)||0)+profit);net+=profit;
  }
  assert.ok(net>0);assert.ok([...totals.values()].some(v=>v<0));assert.ok([...totals.values()].some(v=>v>0));
 }
});

test('demo candles contain standard valid OHLC bars in both directions',()=>{
 const bars=demoCandles('BTCUSDT','1h',5000,Date.parse('2026-12-29T12:00:00Z'));
 assert.ok(bars.some(b=>b.close>b.open));assert.ok(bars.some(b=>b.close<b.open));
 for(let i=0;i<bars.length;i++){
  const b=bars[i];assert.ok(b.low>0&&b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close));
  if(i)assert.equal(b.open,bars[i-1].close);
 }
 assert.deepEqual(bars,demoCandles('BTCUSDT','1h',5000,Date.parse('2026-12-29T12:00:00Z')));
});
