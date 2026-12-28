import test from 'node:test';
import assert from 'node:assert/strict';
import { relativeStrengthIndex, stochasticRsi } from '../src/lib/technical-indicators.ts';
import { rsiThresholdSignals } from '../src/lib/strategy-rules.ts';
import { runBacktest } from '../src/lib/backtest.ts';

test('RSI returns 50 for flat prices and approaches 100 or 0 in one-way runs', () => {
  assert.equal(relativeStrengthIndex(Array(20).fill(100), 5).at(-1), 50);
  assert.equal(relativeStrengthIndex(Array.from({length:20}, (_,index)=>100+index), 5).at(-1), 100);
  assert.equal(relativeStrengthIndex(Array.from({length:20}, (_,index)=>100-index), 5).at(-1), 0);
});

test('Stochastic RSI stays in range and produces smoothed K and D values', () => {
  const prices=Array.from({length:100}, (_,index)=>100+Math.sin(index/4)*8);
  const result=stochasticRsi(prices);
  assert.ok(result.k.at(-1)!==null && result.d.at(-1)!==null);
  for (const value of [...result.k,...result.d].filter(value=>value!==null)) assert.ok(value>=0 && value<=100);
});

test('custom RSI threshold strategy and EMA slow period 38 run with sufficient candles', () => {
  const closes=Array.from({length:160}, (_,index)=>100+Math.sin(index/4)*12);
  const candles=closes.map((close,index)=>({time:new Date(index*300000).toISOString(),open:close,high:close+1,low:close-1,close,volume:100}));
  const signals=rsiThresholdSignals(candles,{period:5,buyBelow:35,exitAbove:65});
  assert.ok(signals.includes('Enter long'));
  assert.ok(signals.includes('Exit long'));
  const base={fast:10,slow:38,capital:10000,feeBps:10,slippageBps:5};
  assert.doesNotThrow(()=>runBacktest(candles,base));
  assert.doesNotThrow(()=>runBacktest(candles,{...base,strategy:'rsi',rsiPeriod:14,rsiBuyBelow:30,rsiExitAbove:60}));
});
