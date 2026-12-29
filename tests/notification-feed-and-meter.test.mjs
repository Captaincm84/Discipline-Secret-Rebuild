import test from 'node:test';
import assert from 'node:assert/strict';
import {recentTradingNotices,tasksDueNow,noticeTime} from '../src/lib/notification-feed.ts';
import {disciplineScore} from '../src/lib/discipline-score.ts';
import {isActiveTrackerHabit} from '../src/lib/tracker-habits.ts';
import {noticeAccountScope,eventReminderKey} from '../src/lib/account-notices.ts';

test('notification popup keeps the five newest distinct trading alerts for the selected account',()=>{
 const scope='account-a';
 const alerts=Array.from({length:9},(_,i)=>({scope,id:'a'+i,title:'QTY Exceed review',sub:'Recorded trade',ago:'2026-12-29',tone:'text-loss',at:100+i}));
 alerts.push({...alerts[8]},{...alerts[8],scope:'account-b',id:'foreign',at:999},{...alerts[8],id:'task',title:'Task reminder',at:999},{...alerts[8],id:'sample:row',title:'Overtrading',at:999},{...alerts[8],id:'routine',title:'Sample journal',at:999});
 assert.deepEqual(recentTradingNotices(alerts.reverse(),scope).map(n=>n.id),['a8','a7','a6','a5','a4']);
});

test('tracker tasks appear only in their due minute, excluding completed, old and future tasks',()=>{
 const now=new Date(2026,11,29,10,30,15).getTime();
 const task={id:'due',title:'Review plan',date:'2026-12-29',time:'10:30',done:false};
 const rows=[task,{...task,id:'old',time:'10:29'},{...task,id:'future',time:'10:31'},{...task,id:'done',done:true},{...task,id:'yesterday',date:'2026-12-28'},{...task,id:'invalid',time:'bad'},{...task,id:'invalid-minute',time:'10:75'}];
 assert.deepEqual(tasksDueNow(rows,now).map(t=>t.id),['due']);
 assert.deepEqual(tasksDueNow([task],new Date(2026,11,29,10,31).getTime()),[]);
 assert.equal(noticeTime('2026-12-29','01:05 PM'),new Date(2026,11,29,13,5).getTime());
});

test('event reminder preferences remain separate for users and broker accounts',()=>{
 const keys=[noticeAccountScope('u1','manual',''),noticeAccountScope('u1','mt5','a1'),noticeAccountScope('u1','mt5','a2'),noticeAccountScope('u2','mt5','a1')].map(eventReminderKey);
 assert.equal(new Set(keys).size,4);
});

test('meter explains why complete tracker goals alone can remain at 49 percent',()=>{
 const complete={tasksDone:3,tasksTotal:3,water:8,waterGoal:8,exercise:5,goodHabits:4,badHabits:0,trades:3,reviewFlags:0,rules:4,mistakes:0,overallProfit:-1,dailyProfit:0};
 assert.equal(disciplineScore(complete).score,49);
 assert.equal(disciplineScore({...complete,dailyProfit:10}).score,69);
 assert.equal(disciplineScore({...complete,overallProfit:1}).score,100);
 assert.ok(disciplineScore({...complete,overallProfit:1,reviewFlags:1}).score<100);
 assert.equal(isActiveTrackerHabit('Followed Rules'),false);assert.equal(isActiveTrackerHabit('Helped Someone'),false);assert.equal(isActiveTrackerHabit('No Quick Trades'),true);
});
