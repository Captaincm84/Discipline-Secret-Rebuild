import test from 'node:test';
import assert from 'node:assert/strict';
import { RequestCache } from '../src/lib/request-cache.ts';

test('fresh page data is reused and simultaneous reads share a request',async()=>{
  let now=100,calls=0,finish;
  const cache=new RequestCache(1000,()=>now);
  const fetcher=()=>{calls++;return new Promise(resolve=>{finish=resolve;});};
  const a=cache.load('account-a:Blog',fetcher),b=cache.load('account-a:Blog',fetcher);
  await Promise.resolve();assert.equal(calls,1);finish(['post']);
  assert.deepEqual(await a,['post']);assert.deepEqual(await b,['post']);
  assert.deepEqual(await cache.load('account-a:Blog',()=>{throw Error('Unneeded fetch');}),['post']);
  now=1101;assert.equal(cache.fresh('account-a:Blog'),false);
  assert.deepEqual(cache.peek('account-a:Blog').value,['post']);
});
test('refresh failure leaves the last good value available',async()=>{
  let now=0;const cache=new RequestCache(100,()=>now);
  await cache.load('page',async()=>['saved']);now=101;
  await assert.rejects(cache.load('page',async()=>{throw Error('Offline');}),/Offline/);
  assert.deepEqual(cache.peek('page').value,['saved']);
  assert.deepEqual(await cache.load('page',async()=>['updated']),['updated']);
});
test('an older in-flight response cannot undo a deletion invalidation',async()=>{
  const cache=new RequestCache(1000);let finish;
  const old=cache.load('page',()=>new Promise(resolve=>{finish=resolve;}));await Promise.resolve();
  cache.invalidate('page');await cache.load('page',async()=>[]);finish(['deleted-post']);await old;
  assert.deepEqual(cache.peek('page').value,[]);
});
test('account scopes are isolated and logout clears cached and pending values',async()=>{
  const cache=new RequestCache(1000);let finish;
  await cache.load('admin:manage',async()=>['draft']);
  assert.equal(cache.peek('member:manage'),undefined);
  const pending=cache.load('admin:next',()=>new Promise(resolve=>{finish=resolve;}));await Promise.resolve();
  cache.clear();finish(['late draft']);await pending;
  assert.equal(cache.peek('admin:manage'),undefined);assert.equal(cache.peek('admin:next'),undefined);
});
