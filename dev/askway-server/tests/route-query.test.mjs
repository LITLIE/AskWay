import test from 'node:test';
import assert from 'node:assert/strict';
const query=await import('../dist/modules/map/route-query.js').catch(()=>({}));
const from={lat:22,lng:113},to={lat:22.1,lng:113.1};
const route={mode:'DRIVE',source:'amap',seconds:120,meters:1000,routeId:'synthetic-route',label:'推荐',
  geometryQuality:'FULL',geometrySegments:[{points:[from,to],stepIndexes:[0]}],gaps:[],alternatives:[]};
test('queried choices are account, endpoint and mode bound, expire and cannot leak across users',()=>{
  assert.equal(typeof query.rememberRouteQuote,'function');
  query.rememberRouteQuote('account-a',from,to,route,1000);
  assert.equal(query.findRouteQuote('account-a',from,to,'DRIVE','synthetic-route',1001)?.seconds,120);
  assert.equal(query.findRouteQuote('account-b',from,to,'DRIVE','synthetic-route',1001),undefined);
  assert.equal(query.findRouteQuote('account-a',to,from,'DRIVE','synthetic-route',1001),undefined);
  assert.equal(query.findRouteQuote('account-a',from,to,'TAXI','synthetic-route',1001),undefined);
  assert.equal(query.findRouteQuote('account-a',from,to,'DRIVE','synthetic-route',1000+15*60000),undefined);
});
test('a quote for another departure calendar cannot be applied to a signed planned leg',()=>{
  query.rememberRouteQuote('calendar-fixture',from,to,route,1000,'normal',{tripDate:'2026-11-01',departTime:'09:00'});
  assert.equal(Boolean(query.findRouteQuote('calendar-fixture',from,to,'DRIVE',route.routeId,1001,{tripDate:'2026-11-02',departTime:'09:00'})),false);
  assert.equal(Boolean(query.findRouteQuote('calendar-fixture',from,to,'DRIVE',route.routeId,1001,{tripDate:'2026-11-01',departTime:'10:00'})),false);
  assert.equal(query.findRouteQuote('calendar-fixture',from,to,'DRIVE',route.routeId,1001,{tripDate:'2026-11-01',departTime:'09:00'})?.seconds,120);
});
test('route query reports NO_RESULT as NONE and never fabricates road geometry',async()=>{
  assert.equal(typeof query.queryRouteWithBudget,'function');
  const {AppError,ErrorCode}=await import('../dist/shared/errors.js');
  const provider={routeTime:async()=>{throw new AppError(ErrorCode.NO_FEASIBLE_PLAN,'fixture')}};
  const result=await query.queryRouteWithBudget('no-result',provider,from,to,'DRIVE',{});
  assert.equal(result.degradationReason,'NO_RESULT');assert.equal(result.source,'estimate');
  assert.equal(result.geometryQuality,'NONE');assert.deepEqual(result.geometrySegments,[]);
});
test('independent query budget caps non-cooperative provider at three seconds',async()=>{
  assert.equal(typeof query.queryRouteWithBudget,'function');
  const started=Date.now();
  const result=await query.queryRouteWithBudget('timeout-fixture',{routeTime:()=>new Promise(()=>{})},from,to,'TAXI',{});
  assert.equal(result.degradationReason,'TIMEOUT');assert.ok(Date.now()-started<3300);
  assert.equal(result.fare?.state,'UNKNOWN');assert.equal(result.fare?.amount,undefined);
});
test('three supplemental segments can query concurrently while a fourth is rejected',async()=>{
  const completions=[];
  const provider={routeTime:()=>new Promise(resolve=>completions.push(resolve))};
  const requests=Array.from({length:3},()=>query.queryRouteWithBudget('concurrency-fixture',provider,from,to,'DRIVE',{}));
  await Promise.resolve();await Promise.resolve();
  assert.equal(completions.length,3);
  await assert.rejects(()=>query.queryRouteWithBudget('concurrency-fixture',provider,from,to,'DRIVE',{}),error=>error.httpStatus===429 || error.code===429 || error.code===6004 || /三段/.test(error.message));
  for(const done of completions)done(route);
  const results=await Promise.all(requests);
  assert.equal(results.filter(result=>result.source==='amap').length,3);
});
test('fresh quotes carry only their same-query candidate family rather than old alternatives',()=>{
  const primary={...route,routeId:'family-primary'},alternative={...route,routeId:'family-alternative',seconds:150,label:'方案2'};
  query.rememberRouteQuote('family-test',from,to,{...primary,alternatives:[primary,alternative]},1000,'normal');
  const result=query.findRouteQuote('family-test',from,to,'DRIVE',primary.routeId,1001);
  assert.deepEqual(result?.alternatives?.map(option=>option.routeId),['family-primary','family-alternative']);
  assert.ok(result.alternatives.every(option=>option.alternatives===undefined));
});
