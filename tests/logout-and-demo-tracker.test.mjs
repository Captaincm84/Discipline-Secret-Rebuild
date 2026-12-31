import test from 'node:test';
import assert from 'node:assert/strict';
import {signOutLocally} from '../src/lib/local-signout.ts';
import {createDemoJournal,DEMO_DATE} from '../src/lib/demo-data.ts';
import {createDemoTracker} from '../src/lib/demo-tracker.ts';
import {tradingBehaviour} from '../src/lib/trading-behaviour.ts';
import {disciplineScore} from '../src/lib/discipline-score.ts';

test('logout clears the browser session and notifies before a failed network request',async()=>{
 let stored={user:'test'},notifications=0;const order=[];
 const result=signOutLocally(stored,()=>{stored=null;order.push('clear');},()=>{notifications++;assert.equal(stored,null);order.push('notify');},async()=>{order.push('revoke');throw Error('Expired token or offline');});
 assert.equal(stored,null);assert.equal(notifications,1);assert.deepEqual(order,['clear','notify']);
 await result;assert.deepEqual(order,['clear','notify','revoke']);assert.equal(stored,null);
});

test('logout finishes when the mobile network stalls and cancels its request',async()=>{
 let signal,cleared=false;
 await signOutLocally({user:'test'},()=>{cleared=true;},()=>{},async(_session,s)=>{signal=s;return new Promise(()=>{});},15);
 assert.equal(cleared,true);assert.equal(signal.aborted,true);
});

test('a late logout response cannot erase a newer login and an empty session sends no request',async()=>{
 let stored={user:'old'},finish;
 const result=signOutLocally(stored,()=>{stored=null;},()=>{},()=>new Promise(resolve=>{finish=resolve;}));
 await Promise.resolve();stored={user:'new'};finish();await result;assert.deepEqual(stored,{user:'new'});
 let requests=0;
 await signOutLocally(null,()=>{},()=>{},async()=>{requests++;});assert.equal(requests,0);
});

test('the opening demo tracker reflects the added warning examples and retains unfinished habits',()=>{
 const journal=createDemoJournal(),tracker=createDemoTracker(Object.keys(journal.days));
 const tasks=tracker.tasks.filter(t=>t.date===DEMO_DATE),habits=tracker.habits.filter(h=>h.date===DEMO_DATE);
 const all=Object.entries(journal.days).flatMap(([date,day])=>day.rows.map(trade=>({date,trade,isSample:true})));
 const entries=all.filter(e=>e.date===DEMO_DATE),behaviour=tradingBehaviour(entries,'manual');
 const flags=new Set([...behaviour.quick,...behaviour.lossRecovery,...behaviour.revenge,...behaviour.overtrading,...behaviour.qtyExceed]);
 const good=habits.filter(h=>h.type==='Good').length,bad=habits.filter(h=>h.type==='Bad').length;
 const status=disciplineScore({tasksDone:tasks.filter(t=>t.done).length,tasksTotal:tasks.length,water:tracker.water[DEMO_DATE].count,waterGoal:8,exercise:tracker.exercise[DEMO_DATE],goodHabits:good,badHabits:bad,rules:good,mistakes:bad,trades:entries.length,reviewFlags:flags.size,overallProfit:all.reduce((n,e)=>n+e.trade.profit,0),dailyProfit:entries.reduce((n,e)=>n+e.trade.profit,0),overtrading:behaviour.overtrading.size>0||behaviour.sessions.length>0,qtyExceed:behaviour.qtyExceed.size>0});
 assert.equal(status.label,'Worried');assert.ok(status.score<=29);assert.ok(behaviour.overtrading.size>0&&behaviour.qtyExceed.size>0);
 assert.ok(tasks.some(t=>t.done)&&tasks.some(t=>!t.done));
 assert.ok(tracker.water[DEMO_DATE].count<8);assert.ok(tracker.exercise[DEMO_DATE]<5);
 assert.ok(good>0&&bad>0);assert.equal(tracker.exerciseActivities[DEMO_DATE].length,tracker.exercise[DEMO_DATE]);
});
