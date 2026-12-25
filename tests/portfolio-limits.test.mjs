import test from 'node:test';
import assert from 'node:assert/strict';
import { portfolioExposure, checkPortfolioBuy, defaultPortfolioLimits } from '../src/lib/portfolio-limits.ts';
import { createPaperLedger, applyPaperFill } from '../src/lib/paper-ledger.ts';

const now=Date.parse('2026-01-01T12:00:00Z'), asOf=new Date(now).toISOString();
const ledgers={A:applyPaperFill(createPaperLedger(10000),{side:'Buy',quantity:10,price:100,time:asOf}),B:applyPaperFill(createPaperLedger(10000),{side:'Buy',quantity:5,price:100,time:asOf})};
const config={...defaultPortfolioLimits,enabled:true,capital:10000,maxExposurePercent:20,marks:{A:{price:100,quoteToAccount:1,asOf},B:{price:100,quoteToAccount:2,asOf}}};
test('gross exposure converts each symbol into account currency', () => {
  assert.equal(portfolioExposure(ledgers,config,now).total,2000);
  assert.throws(()=>checkPortfolioBuy('A',{side:'Buy',quantity:1,price:100,time:asOf},ledgers,config,now),/exceeds/);
  assert.doesNotThrow(()=>checkPortfolioBuy('A',{side:'Sell',quantity:1,price:100,time:asOf},ledgers,config,now));
});
test('missing or stale marks block new buys when enabled', () => {
  const stale={...config,marks:{...config.marks,B:{...config.marks.B,asOf:'2025-01-01T00:00:00Z'}}};
  assert.equal(portfolioExposure(ledgers,stale,now).total,null);
  assert.throws(()=>checkPortfolioBuy('A',{side:'Buy',quantity:1,price:100,time:asOf},ledgers,stale,now),/stale/);
  assert.doesNotThrow(()=>checkPortfolioBuy('A',{side:'Buy',quantity:1,price:100,time:asOf},ledgers,{...stale,enabled:false},now));
});
