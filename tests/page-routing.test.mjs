import test from 'node:test';
import assert from 'node:assert/strict';
import { DASHBOARD_PAGES, parseDashboardRoute, dashboardHash, dashboardHistoryAction } from '../src/lib/page-routing.ts';

test('every application page round-trips through a refreshable URL',()=>{
  for(const page of DASHBOARD_PAGES)assert.deepEqual(parseDashboardRoute(dashboardHash({page})),{page});
});
test('tabs and CMS page selection survive URL serialization',()=>{
  const route={page:'Admin Dashboard',tab:'Content',content:'E-Book Store'};
  assert.deepEqual(parseDashboardRoute(dashboardHash(route)),route);
  assert.deepEqual(parseDashboardRoute('#dashboard/news?tab=Economic+Calendar'),{page:'News',tab:'Economic Calendar'});
  assert.deepEqual(parseDashboardRoute('#dashboard/papertrading?tab=backtest'),{page:'Papertrading',tab:'backtest'});
});
test('landing anchors, OAuth callbacks and unknown pages are not dashboard routes',()=>{
  for(const hash of ['','#features','#how-it-helps','#access_token=token','#dashboard/unknown','#dashboard-extra'])assert.equal(parseDashboardRoute(hash),null);
  assert.equal(parseDashboardRoute('#dashboard/news?tab='+'x'.repeat(81)).tab,undefined);
});
test('child pages share a Dashboard back destination without adding tab history',()=>{
  assert.equal(dashboardHistoryAction('Dashboard','Journal',true),'push');
  assert.equal(dashboardHistoryAction('Journal','News',false),'replace');
  assert.equal(dashboardHistoryAction('News','Dashboard',false),'back');
  assert.equal(dashboardHistoryAction('Dashboard','Dashboard',true),'replace');
});
