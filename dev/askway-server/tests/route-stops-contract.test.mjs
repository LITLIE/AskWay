import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const workspace=resolve(fileURLToPath(new URL('../../../../',import.meta.url)));
const scratch=resolve(workspace,'.agent_tmp/askway-route-stops/contract');mkdirSync(scratch,{recursive:true});
const run=mkdtempSync(resolve(scratch,'run-'));
Object.assign(process.env,{DB_PATH:resolve(run,'isolated.db'),TEMP:run,TMP:run,NODE_ENV:'test',NODE_DISABLE_COMPILE_CACHE:'1',MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LLM_BASE_URL:'',LLM_MODEL:'',LOG_LEVEL:'silent',JWT_SECRET:'route-stops-contract-disposable-0123456789'});
const {getDb,closeDatabase,resolveDbPath}=await import('../dist/db/index.js');
assert.equal(resolveDbPath(),process.env.DB_PATH,'DB isolation must take effect before db import');
const {runSeed}=await import('../dist/db/seed.js');runSeed();
const {register}=await import('../dist/modules/auth/service.js');
const condition=await import('../dist/modules/condition/service.js');
const {conditionPatchSchema,preferenceGuardSchema}=await import('../dist/shared/validation.js');
const {conditionKey}=await import('../dist/modules/planner/receipt.js');
const {listAttractions}=await import('../dist/modules/content/service.js');
const {applyFieldEdit,handleMessage}=await import('../dist/modules/dialog/service.js');
const {modelService}=await import('../dist/modules/model/adapter.js');
const fixture=JSON.parse(readFileSync(new URL('../../fixtures/route-stops.json',import.meta.url),'utf8'));
const clone=x=>structuredClone(x);
const stops=id=>clone(fixture.cases.find(c=>c.id===id).routeStops);
let nextUser=0;
const user=async()=>(await register(`stop_contract_${++nextUser}`,'password','合成测试')).user.userId;
const base={tripDate:'2026-11-05',departTime:'08:00',durationLimit:600,partySize:1,budgetScope:'PER_GROUP',budgetAmount:1000,walkLimit:100000,allowedModes:['WALK']};
after(()=>{closeDatabase();assert.ok(run.startsWith(workspace));rmSync(run,{recursive:true,force:true});});

for(const c of fixture.cases)test(`shared RouteStop ${c.id} preserves every ordered field`,async()=>{
  const parsed=conditionPatchSchema.parse({routeStops:c.routeStops});
  assert.deepEqual(parsed.routeStops,c.routeStops);
  const id=await user(),view=condition.updatePreference(id,{...base,routeStops:c.routeStops});
  assert.deepEqual(view.preference.routeStops,c.routeStops);
  assert.equal(view.preference.origin,c.routeStops[0].name);assert.equal(view.preference.destination,c.routeStops.at(-1).name);
  assert.equal(view.preference.waypointMode,'MANUAL');
  const confirmed=condition.confirmPreference(id).preference;assert.equal(confirmed.status,'CONFIRMED');
  assert.ok(preferenceGuardSchema.safeParse(confirmed).success);
});
for(const c of fixture.invalidCases)test(`shared invalid RouteStop ${c.id} rejected with field path`,()=>{
  const rows=stops(c.baseCase);
  if(c.mutation==='six-waypoints')rows.splice(-1,0,{...clone(rows[1]),stopId:'fixture-w6',coord:{lat:22.246,lng:113.346}});
  else rows[c.index]={...rows[c.index],...c.patch};
  const result=conditionPatchSchema.safeParse({routeStops:rows});assert.equal(result.success,false);
  assert.ok(result.error.issues.some(i=>i.path[0]==='routeStops'));
});
test('finite coordinates, missing endpoints, fractional stay, unsupported mode fail',()=>{
  for(const patch of [{coord:{lat:NaN,lng:0}},{coord:{lat:0,lng:Infinity}},{stayMinutes:0.5},{system:'WGS84'}]){
    const rows=stops('one');Object.assign(rows[1],patch);assert.equal(conditionPatchSchema.safeParse({routeStops:rows}).success,false);
  }
  assert.equal(conditionPatchSchema.safeParse({routeStops:[]}).success,false);
  assert.equal(conditionPatchSchema.safeParse({waypointMode:'UNKNOWN'}).success,false);
});
test('new endpoints conflicting with legacy fields reject atomically',async()=>{
  const id=await user(),before=condition.getPreference(id);
  assert.throws(()=>condition.updatePreference(id,{...base,origin:'冲突名称',routeStops:stops('zero')}),e=>e.code===1001);
  assert.deepEqual(condition.getPreference(id),before);
});
test('legacy endpoint edits clear explicit anchors; unrelated changes preserve them',async()=>{
  const id=await user();condition.updatePreference(id,{...base,routeStops:stops('one')});condition.confirmPreference(id);
  condition.updatePreference(id,{budgetAmount:2000});assert.deepEqual(condition.getPreference(id).routeStops,stops('one'));
  condition.mergeField(id,'origin','新未解析起点');assert.equal(condition.getPreference(id).routeStops,null);
  assert.equal(condition.getPreference(id).status,'DRAFT');
});
test('legacy JSON has no invented coordinate or attraction identity',async()=>{
  const id=await user(),pref=condition.updatePreference(id,{...base,origin:fixture.legacy.origin,destination:fixture.legacy.destination}).preference;
  assert.equal(pref.routeStops,null);assert.equal(pref.waypointMode,'MANUAL');
  assert.ok(!JSON.stringify(pref).includes('attractionId'));
});
test('library identity is real and never guessed from a matching name',async()=>{
  const id=await user(),rows=stops('zero');rows[0].name=listAttractions()[0].name;
  const pref=condition.updatePreference(id,{...base,routeStops:rows}).preference;
  assert.equal(pref.routeStops[0].source,'USER_TEXT');assert.equal(pref.routeStops[0].attractionId,undefined);
  const fake=stops('zero');fake[0]={...fake[0],source:'LIBRARY',attractionId:'NO-SUCH-ATTRACTION'};
  assert.throws(()=>condition.updatePreference(id,{routeStops:fake}),e=>e.code===1001);
});
test('duplicate coordinates with distinct explicit stay semantics are retained',()=>{
  const rows=stops('one');rows[1].coord=clone(rows[0].coord);rows[1].stayMinutes=15;
  const parsed=conditionPatchSchema.parse({routeStops:rows});assert.deepEqual(parsed.routeStops,rows);
});
test('supplier fields are stripped before preference JSON storage',async()=>{
  const rows=stops('one'),id=await user();Object.assign(rows[1],{poiId:fixture.supplierSentinel,address:fixture.supplierSentinel,phone:fixture.supplierSentinel,rating:fixture.supplierSentinel,photos:[fixture.supplierSentinel],tag:fixture.supplierSentinel,raw:{value:fixture.supplierSentinel}});
  condition.updatePreference(id,{...base,routeStops:rows});
  const row=getDb().prepare('SELECT route_stops FROM PREFERENCE WHERE user_id=?').get(id);
  assert.equal(row.route_stops.includes(fixture.supplierSentinel),false);assert.deepEqual(JSON.parse(row.route_stops),stops('one'));
});
test('proof condition key is order/coordinate/stay sensitive',async()=>{
  const id=await user();condition.updatePreference(id,{...base,routeStops:stops('web-two')});const pref=condition.confirmPreference(id).preference;
  const key=conditionKey(pref);
  for(const rows of [(()=>{const r=stops('web-two');[r[1],r[2]]=[r[2],r[1]];return r;})(),(()=>{const r=stops('web-two');r[1].coord.lng+=0.001;return r;})(),(()=>{const r=stops('web-two');r[1].stayMinutes++;return r;})()])assert.notEqual(conditionKey({...pref,routeStops:rows}),key);
});
test('route-stop field edit echoes selected ordered names without raw objects or supplier values',async()=>{
  const id=await user(),r=stops('one');r[1].poiId=fixture.supplierSentinel;
  const reply=applyFieldEdit(id,'routeStops',r);assert.deepEqual(reply.preference.routeStops,stops('one'));
  assert.ok(reply.messages[0].includes('合成起点 → 合成途经一 → 合成终点'));
  assert.equal(reply.messages[0].includes('[object Object]'),false);assert.equal(reply.messages[0].includes(fixture.supplierSentinel),false);
});
test('natural-language legacy endpoint changes discard old confirmed anchor coordinates',async()=>{
  const id=await user();condition.updatePreference(id,{...base,routeStops:stops('one')});condition.confirmPreference(id);
  const reply=await handleMessage(id,'从海滨泳场出发，最后到野狸岛');assert.equal(reply.preference.routeStops,null);assert.equal(reply.preference.status,'DRAFT');assert.equal(reply.preference.origin,'海滨泳场');
});
test('language model schema cannot invent RouteStop coordinates or identities',async()=>{
  const previous=modelService.chatWithMeta;
  try{modelService.chatWithMeta=async()=>({content:JSON.stringify({routeStops:stops('one')}),modelUsed:'synthetic'});
    await assert.rejects(()=>modelService.extract('只调整预算'),e=>e.name==='ZodError');
  }finally{modelService.chatWithMeta=previous;}
});
