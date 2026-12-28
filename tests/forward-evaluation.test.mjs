import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateForward, forwardKey, FORWARD_HORIZONS } from '../src/lib/forward-evaluation.ts';

const hour=3600000, base=Date.UTC(2026,0,1,10);
const iso=t=>new Date(t).toISOString();
const record={id:'a',symbol:'BTCUSDT',decision:'Review long setup',candleTime:iso(base),savedAt:iso(base+hour+1000),referencePrice:100,intervalMs:hour};
const candles=Array.from({length:6},(_,i)=>({time:iso(base+i*hour),open:100+i,high:102+i,low:98+i,close:101+i,volume:1}));

test('forward windows use only full candles after the decision and wait for closure',()=>{
  assert.equal(evaluateForward(record,candles,hour,3,base+5*hour-1).status,'Waiting');
  const result=evaluateForward(record,candles,hour,3,base+5*hour);
  assert.equal(result.status,'Ready');
  assert.equal(result.result.windowStart,iso(base+2*hour));
  assert.equal(result.result.windowEnd,iso(base+5*hour));
  assert.ok(Math.abs(result.result.returnPercent-5)<1e-9);
  assert.equal(forwardKey('a',3),'a:3');
  assert.deepEqual(FORWARD_HORIZONS,[1,3,5,10,20,30,60]);
});

test('longer horizons wait for every later candle before evaluation',()=>{
  const later=Array.from({length:25},(_,i)=>({time:iso(base+i*hour),open:100,high:Math.max(102,100+i),low:98,close:100+i,volume:1}));
  assert.equal(evaluateForward(record,later,hour,20,base+21*hour).status,'Waiting');
  const result=evaluateForward(record,later,hour,20,base+22*hour);
  assert.equal(result.status,'Ready');
  assert.equal(result.result.windowEnd,iso(base+22*hour));
  assert.ok(Math.abs(result.result.returnPercent-21)<1e-9);
});

test('missing, duplicate, legacy and skipped snapshots do not produce results',()=>{
  const now=base+6*hour;
  assert.equal(evaluateForward(record,candles.filter((_,i)=>i!==3),hour,3,now).status,'Missing history');
  assert.equal(evaluateForward(record,[...candles,candles[3]],hour,3,now).status,'Missing history');
  assert.equal(evaluateForward(record,candles,hour/2,3,now).status,'Missing history');
  assert.equal(evaluateForward({...record,referencePrice:undefined},candles,hour,3,now).status,'Legacy snapshot');
  assert.equal(evaluateForward({...record,decision:'No trade / wait'},candles,hour,3,now).status,'Skipped');
  assert.throws(()=>evaluateForward(record,candles,hour,2,now));
});
