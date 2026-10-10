import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const workspace=fileURLToPath(new URL('../../../../',import.meta.url));
const scratch=resolve(workspace,'.agent_tmp/askway-local-edits');
mkdirSync(scratch,{recursive:true});
const run=mkdtempSync(resolve(scratch,'run-'));
Object.assign(process.env,{DB_PATH:resolve(run,'test.db'),MAP_PROVIDER:'local',AMAP_WEB_KEY:'',
  LLM_API_KEY:'',LLM_BASE_URL:'',LLM_MODEL:'',NODE_ENV:'test',TEMP:run,TMP:run,NODE_DISABLE_COMPILE_CACHE:'1'});
const {getDb,closeDatabase}=await import('../dist/db/index.js');
const condition=await import('../dist/modules/condition/service.js');
const rawService=await import('../dist/modules/planner/service.js');
const {adoptSelectionEdit,undoSelectionEdit}=await import('./helpers/receipt-flow.mjs');
const service={...rawService,recomputeItinerary:adoptSelectionEdit,undoRecomputeItinerary:undoSelectionEdit};
const {rebuildJourney}=await import('../dist/modules/planner/order.js');
const {validate}=await import('../dist/modules/validator/service.js');
const {AppError,ErrorCode}=await import('../dist/shared/errors.js');
const db=getDb();
const insert=db.prepare('INSERT INTO ATTRACTION(attraction_id,name,lat,lng,stay_duration_min,open_info,fee_info,bus_reachable,bus_schedule,verify_status,pet_policy) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
const facts=Array.from({length:9},(_,i)=>({attractionId:`S${i+1}`,name:`S${i+1}`,lat:22.3+i*.001,lng:113.5,stayDurationMin:10,
  openInfo:{state:'KNOWN',text:'fixture',windows:[{start:'00:00',end:'24:00'}]},feeInfo:{state:'KNOWN',amount:0,scope:'PER_PERSON'},
  busReachable:false,busSchedule:{known:false,text:'unknown'},verifyStatus:'VERIFIED',petPolicy:'ALLOWED'}));
facts.forEach(a=>insert.run(a.attractionId,a.name,a.lat,a.lng,a.stayDurationMin,JSON.stringify(a.openInfo),JSON.stringify(a.feeInfo),0,JSON.stringify(a.busSchedule),a.verifyStatus,a.petPolicy));
let serial=0;
function user(patch={}) {
  const id=`edit-${++serial}`;
  db.prepare('INSERT INTO USER(user_id,account,pwd_hash,pwd_salt,nickname,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(id,id,'fixture','fixture','test','','');
  condition.updatePreference(id,{tripDate:'2026-10-11',departTime:'09:00',durationLimit:600,origin:'S1',destination:'S8',
    partySize:2,budgetScope:'PER_GROUP',budgetAmount:200,allowedModes:['WALK'],walkLimit:20000,mustVisit:[],avoidVisit:[],...patch});
  condition.confirmPreference(id);return id;
}
const selection=(ids=['S3','S1','S6','S2','S7','S4','S5'])=>ids.map((attractionId,i)=>({seq:i+1,attractionId,legMode:'WALK'}));
const ids=it=>it.activities.map(a=>a.attractionId);
after(()=>{closeDatabase();rmSync(run,{recursive:true,force:true});});

test('deleting one of seven displayed stops leaves exactly six in their displayed order',async()=>{
  const id=user(),basePreference=condition.getConfirmedPreference(id),baseActivities=selection();
  const result=await service.recomputeItinerary(id,{basePreference,baseActivities,addAvoid:['S6']});
  assert.deepEqual(ids(result.before),baseActivities.map(a=>a.attractionId));
  assert.deepEqual(ids(result.after),baseActivities.filter(a=>a.attractionId!=='S6').map(a=>a.attractionId));
  assert.equal(result.after.legs.length,7);
  assert.equal(result.after.validation.passed,true);
});

test('local replacement occupies the removed stop slot and undo restores original selection and constraints',async()=>{
  const id=user({mustVisit:['S6']}),basePreference=condition.getConfirmedPreference(id),baseActivities=selection();
  const result=await service.recomputeItinerary(id,{basePreference,baseActivities,replace:{fromAttractionId:'S6',toAttractionId:'S9'}});
  assert.deepEqual(ids(result.after),baseActivities.map(a=>a.attractionId==='S6'?'S9':a.attractionId));
  assert.deepEqual(result.afterPreference.mustVisit,['S9']);
  const restored=await service.undoRecomputeItinerary(id,{undoToken:result.undoToken,basePreference:result.afterPreference});
  assert.deepEqual(ids(restored.after),baseActivities.map(a=>a.attractionId));
  assert.deepEqual(condition.getConfirmedPreference(id).mustVisit,['S6']);
  assert.deepEqual(condition.getConfirmedPreference(id).avoidVisit,[]);
});

test('undo rejects another account without changing either users conditions',async()=>{
  const id=user(),other=user(),basePreference=condition.getConfirmedPreference(id);
  const changed=await service.recomputeItinerary(id,{basePreference,baseActivities:selection(),addAvoid:['S6']});
  const otherBefore=condition.getConfirmedPreference(other);
  await assert.rejects(()=>service.undoRecomputeItinerary(other,{undoToken:changed.undoToken,basePreference:otherBefore}),e=>e.code===4001);
  assert.deepEqual(condition.getConfirmedPreference(id),changed.afterPreference);
  assert.deepEqual(condition.getConfirmedPreference(other),otherBefore);
});

test('undo refuses a newer condition edit and preserves its values',async()=>{
  const id=user(),basePreference=condition.getConfirmedPreference(id);
  const changed=await service.recomputeItinerary(id,{basePreference,baseActivities:selection(),addAvoid:['S6']});
  condition.updatePreference(id,{budgetAmount:150});condition.confirmPreference(id);
  const latest=condition.getConfirmedPreference(id);
  await assert.rejects(()=>service.undoRecomputeItinerary(id,{undoToken:changed.undoToken,basePreference:latest}),e=>e.code===4001);
  assert.deepEqual(condition.getConfirmedPreference(id),latest);
});

test('only the latest undo token can be used and a successful token cannot be replayed',async()=>{
  const id=user(),basePreference=condition.getConfirmedPreference(id);
  const first=await service.recomputeItinerary(id,{basePreference,baseActivities:selection(),addAvoid:['S6']});
  const second=await service.recomputeItinerary(id,{basePreference:first.afterPreference,baseActivities:first.after.activities,addAvoid:['S2']});
  await assert.rejects(()=>service.undoRecomputeItinerary(id,{undoToken:first.undoToken,basePreference:second.afterPreference}),e=>e.code===4001);
  const restored=await service.undoRecomputeItinerary(id,{undoToken:second.undoToken,basePreference:second.afterPreference});
  assert.deepEqual(ids(restored.after),['S3','S1','S2','S7','S4','S5']);
  assert.deepEqual(restored.afterPreference.avoidVisit,['S6']);
  await assert.rejects(()=>service.undoRecomputeItinerary(id,{undoToken:second.undoToken,basePreference:restored.afterPreference}),e=>e.code===4001);
});

test('expired undo tokens cannot restore an old selection',async()=>{
  const id=user(),basePreference=condition.getConfirmedPreference(id);
  const changed=await service.recomputeItinerary(id,{basePreference,baseActivities:selection(),addAvoid:['S6']});
  const originalNow=Date.now,expiredAt=originalNow()+16*60000;
  try {
    Date.now=()=>expiredAt;
    await assert.rejects(()=>service.undoRecomputeItinerary(id,{undoToken:changed.undoToken,basePreference:changed.afterPreference}),e=>e.code===4001);
    assert.deepEqual(condition.getConfirmedPreference(id),changed.afterPreference);
  } finally { Date.now=originalNow; }
});

test('local edits reject stale, wrong-account, unknown and duplicate selections before committing',async()=>{
  const id=user(),basePreference=condition.getConfirmedPreference(id);
  for(const patch of [
    {basePreference:{...basePreference,partySize:99}},
    {basePreference:{...basePreference,userId:'someone-else'}},
    {baseActivities:selection(['MISSING'])},
    {baseActivities:selection(['S1','S1'])},
    {baseActivities:[{seq:2,attractionId:'S1',legMode:'WALK'}]},
  ]) {
    await assert.rejects(()=>service.recomputeItinerary(id,{basePreference,baseActivities:selection(),addAvoid:['S6'],...patch}),e=>[1001,4001].includes(e.code));
    assert.deepEqual(condition.getConfirmedPreference(id),basePreference);
  }
});

test('client times and fees cannot bypass local-edit validation',async()=>{
  const id=user({durationLimit:30}),basePreference=condition.getConfirmedPreference(id);
  await assert.rejects(()=>service.recomputeItinerary(id,{basePreference,baseActivities:selection().map(a=>({...a,stayDurationMin:0,legRouteTime:0,estFee:0})),addAvoid:['S6']}),e=>e.code===3001);
  assert.deepEqual(condition.getConfirmedPreference(id),basePreference);
});

test('AMap transit ignores sightseeing restrictions and counts transfer walking and per-person fares',async()=>{
  const p={...condition.getConfirmedPreference(user()),allowedModes:['BUS'],walkLimit:500,budgetAmount:11,mustVisit:['S2']};
  const calls=[];
  const provider={kind:'amap',geocode:async()=>null,poiSearch:async()=>[],isOnline:()=>true,async routeTime(from,to,mode,options){
    calls.push(options);return {mode,meters:1000,seconds:600,source:'amap',walkingMeters:300,fare:{amount:3,scope:'PER_PERSON',source:'amap'},
      queriedAt:'2026-10-09T00:00:00Z',steps:[{instruction:'乘坐测试公交',road:'',distanceMeters:700,durationSeconds:600}],transitLines:[{name:'测试线',departureStop:'甲',arrivalStop:'乙',viaStops:1}]};
  }};
  const point=a=>({name:a.name,attractionId:a.attractionId,coord:{lat:a.lat,lng:a.lng}});
  const origin=point(facts[0]),destination=point(facts[7]);
  const journey=await rebuildJourney(p,[facts[1]],origin,destination,provider,['BUS','BUS'],Date.now()+5000,facts);
  const result=validate(journey.activities,p,{attractions:facts,legs:journey.legs,origin,destination});
  assert.equal(result.metrics.walkMeters,600);assert.equal(result.metrics.busFee,12);
  assert.ok(result.violations.some(v=>v.code==='WALK_LIMIT_EXCEEDED'));assert.ok(result.violations.some(v=>v.code==='BUDGET_EXCEEDED'));
  assert.equal(result.violations.some(v=>v.code==='BUS_UNREACHABLE'),false);
  assert.equal(journey.legs[0].transitLines[0].name,'测试线');assert.equal(journey.legs[0].steps.length,1);
  assert.equal(calls[0].tripDate,'2026-10-11');assert.equal(calls[0].departTime,'09:00');assert.equal(calls[1].departTime,'09:20');
});

test('real no-route for one mode tries another allowed route and evaluates actual duration',async()=>{
  const p={...condition.getConfirmedPreference(user()),allowedModes:['WALK','BIKE','BUS'],walkLimit:20000};
  const provider={kind:'amap',isOnline:()=>true,geocode:async()=>null,poiSearch:async()=>[],async routeTime(from,to,mode){
    if(mode==='BUS')throw new AppError(ErrorCode.NO_FEASIBLE_PLAN,'fixture no route');
    return {mode,meters:1000,seconds:mode==='BIKE'?1200:300,source:'amap'};
  }};
  const origin={name:'remote',coord:{lat:22.1,lng:113.5}},destination={name:'end',coord:{lat:22.4,lng:113.5}};
  const journey=await rebuildJourney(p,[facts[1]],origin,destination,provider,undefined,Date.now()+5000,facts);
  assert.deepEqual(journey.legs.map(l=>l.mode),['WALK','WALK']);
});
