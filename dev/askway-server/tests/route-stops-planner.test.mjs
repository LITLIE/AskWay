import test, {after} from 'node:test';import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';import {resolve} from 'node:path';import {fileURLToPath} from 'node:url';
const workspace=resolve(fileURLToPath(new URL('../../../../',import.meta.url))),parent=resolve(workspace,'.agent_tmp/askway-route-stops/planner');mkdirSync(parent,{recursive:true});const run=mkdtempSync(resolve(parent,'run-'));
Object.assign(process.env,{DB_PATH:resolve(run,'isolated.db'),TEMP:run,TMP:run,NODE_ENV:'test',MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LOG_LEVEL:'silent',JWT_SECRET:'route-stops-planner-disposable-0123456789'});
const {closeDatabase}=await import('../dist/db/index.js');
const {generateFromPreference}=await import('../dist/modules/planner/service.js');
const {rebuildJourney}=await import('../dist/modules/planner/order.js');
const {validate}=await import('../dist/modules/validator/service.js');
const {selectJourneyRoute}=await import('../dist/modules/planner/route-selection.js');
const fixture=JSON.parse(readFileSync(new URL('../../fixtures/route-stops.json',import.meta.url),'utf8'));
const clone=x=>structuredClone(x),rows=id=>clone(fixture.cases.find(c=>c.id===id).routeStops);
const pref=(id='web-two',patch={})=>({prefId:'P-synthetic',userId:'U-synthetic',status:'CONFIRMED',updatedAt:'2026-11-05T00:00:00.000Z',createdAt:'2026-11-05T00:00:00.000Z',fieldStates:{},tripDate:'2026-11-05',departTime:'08:00',durationLimit:600,partySize:1,budgetScope:'PER_GROUP',budgetAmount:1000,walkLimit:100000,allowedModes:['WALK'],mustVisit:[],avoidVisit:[],petNeed:false,origin:rows(id)[0].name,destination:rows(id).at(-1).name,routeStops:rows(id),waypointMode:'MANUAL',...patch});
const provider={kind:'local',isOnline:()=>false,routeTime:async(_a,_b,mode)=>({mode,source:'estimate',seconds:60,meters:100,walkingMeters:100}),geocode:async()=>{throw Error('Explicit coordinates must not be geocoded')},poiSearch:async()=>[]};
const fact=(id,lat,lng,stay=20)=>({attractionId:id,name:`合成景点 ${id}`,lat,lng,coordSystem:'GCJ02',stayDurationMin:stay,openInfo:{state:'KNOWN',text:'合成全天',windows:[{start:'00:00',end:'24:00'}]},feeInfo:{state:'KNOWN',amount:0,text:'合成测试',scope:'PER_GROUP'},busReachable:true,busSchedule:{known:true,text:'合成班次'},petPolicy:'ALLOWED',verifyStatus:'VERIFIED',sourceRefs:[],shadeNearby:true,coastlineSide:null,safetyNote:'合成'});
const ctx=(journey,facts=[])=>({...journey,attractions:facts});
after(()=>{closeDatabase();rmSync(run,{recursive:true,force:true});});
for(const c of fixture.cases)test(`pure anchors shared ${c.id} generate complete ordered route without attractions`,async()=>{
  const p=pref(c.id),plan=await generateFromPreference(p,{provider,attractions:[]});
  assert.equal(plan.status,'OK');assert.equal(plan.validation.passed,true);assert.equal(plan.activities.length,0);assert.equal(typeof plan.planReceipt,'string');
  assert.deepEqual(plan.routeStops,c.routeStops);assert.deepEqual(plan.legs.map(l=>l.toStopId),c.expected.stopIds.slice(1));
  assert.deepEqual(plan.legs.map(l=>l.stageIndex),Array.from({length:c.expected.stages},(_,i)=>i));
  assert.deepEqual(plan.legs.map(l=>l.seq),Array.from({length:c.expected.stages},(_,i)=>i+1));
  assert.equal(plan.summary.totalMinutes,c.expected.stages+(c.expected.userStayMinutes??0));
});
test('multiple library visits and traffic legs fit inside one anchor interval',async()=>{
  const facts=[fact('s1',22.205,113.305),fact('s2',22.21,113.31)],p=pref('web-two',{mustVisit:['s1','s2']});
  const plan=await generateFromPreference(p,{provider,attractions:facts});
  assert.equal(plan.validation.passed,true);assert.equal(plan.activities.length,2);assert.equal(plan.legs.filter(l=>l.stageIndex===0).length,3);
  assert.deepEqual(plan.legs.filter(l=>l.toStopId).map(l=>l.toStopId),p.routeStops.slice(1).map(s=>s.stopId));
});
test('independent validator rejects wrong anchor order despite internally consistent labels',async()=>{
  const p=pref(),plan=await generateFromPreference(p,{provider,attractions:[]});
  const wrong=clone(plan);[wrong.routeStops[1],wrong.routeStops[2]]=[wrong.routeStops[2],wrong.routeStops[1]];
  [wrong.legs[0].to,wrong.legs[1].to]=[wrong.legs[1].to,wrong.legs[0].to];
  [wrong.legs[0].toStopId,wrong.legs[1].toStopId]=[wrong.legs[1].toStopId,wrong.legs[0].toStopId];
  const result=validate([],p,ctx(wrong));assert.equal(result.passed,false);assert.ok(result.violations.some(v=>v.code==='WAYPOINT_ORDER_INVALID'));
});
test('independent validator checks stage, endpoints, stop IDs and continuity',async()=>{
  const p=pref(),plan=await generateFromPreference(p,{provider,attractions:[]});
  for(const mutate of [x=>x.legs[0].stageIndex=99,x=>x.legs[1].from.coord.lng+=1,x=>x.legs[0].toStopId='wrong',x=>x.routeStops[1].coord.lng+=0.1]){
    const wrong=clone(plan);mutate(wrong);assert.equal(validate([],p,ctx(wrong)).passed,false);
  }
});
test('only passing does not count visits; setting stay adds exactly 15 minutes',async()=>{
  const p=pref('one'),staying=await generateFromPreference(p,{provider,attractions:[]});p.routeStops[1].stayMinutes=0;
  const passing=await generateFromPreference(p,{provider,attractions:[]});assert.equal(staying.summary.totalMinutes-passing.summary.totalMinutes,15);
  assert.equal(passing.activities.length,0);assert.equal(passing.stayEvents.length,0);assert.equal(staying.stayEvents[0].stayMinutes,15);
});
test('library must-visit at anchor merges one visit and max native/user stay',async()=>{
  const f=fact('at-w',22.22,113.32,20),p=pref('one',{mustVisit:['at-w']});
  for(const requested of [15,35]){
    p.routeStops[1].stayMinutes=requested;const plan=await generateFromPreference(p,{provider,attractions:[f]});
    assert.equal(plan.validation.passed,true,JSON.stringify(plan.validation.violations.map(v=>v.code)));assert.equal(plan.activities.length,1);
    assert.equal(plan.summary.totalMinutes,2+Math.max(20,requested));assert.equal(plan.stayEvents.reduce((n,e)=>n+e.stayMinutes,0),Math.max(0,requested-20));
  }
});
test('all intervals share whole-route walking, fees and duration',async()=>{
  const fareProvider={...provider,routeTime:async(_a,_b,mode)=>({mode,source:'amap',seconds:60,meters:100,walkingMeters:100,fare:{amount:5,scope:'PER_GROUP',source:'amap'},geometryQuality:'NONE'})};
  const p=pref('five',{allowedModes:['TAXI'],walkLimit:500,budgetAmount:25,durationLimit:20});
  const plan=await generateFromPreference(p,{provider:fareProvider,attractions:[]});assert.equal(plan.validation.passed,false);
  for(const code of ['WALK_LIMIT_EXCEEDED','BUDGET_EXCEEDED','TIME_LIMIT_EXCEEDED'])assert.ok(plan.validation.violations.some(v=>v.code===code));
  assert.equal(plan.validation.metrics.busFee,0);assert.equal(plan.validation.metrics.totalFee,30);
});
test('destination user stay is included in day-end validation',async()=>{
  const p=pref('zero',{departTime:'23:50'});p.routeStops.at(-1).stayMinutes=15;
  const plan=await generateFromPreference(p,{provider,attractions:[]});assert.equal(plan.validation.passed,false);assert.ok(plan.validation.violations.some(v=>v.code==='SINGLE_DAY_EXCEEDED'));
});
test('new validator rejects omitted or forged user stay events',async()=>{
  const p=pref('one'),plan=await generateFromPreference(p,{provider,attractions:[]});
  for(const mutate of [x=>x.stayEvents=[],x=>x.stayEvents[0].stayMinutes=0,x=>x.stayEvents[0].stopId='wrong']){
    const x=clone(plan);mutate(x);assert.equal(validate([],p,ctx(x)).passed,false);
  }
});
test('route choice reflows every anchor and stay without altering order',async()=>{
  const p=pref(),plan=await generateFromPreference(p,{provider,attractions:[]});
  const after=selectJourneyRoute(p,plan,1,{mode:'WALK',source:'estimate',seconds:180,meters:200,walkingMeters:200},[]);
  assert.deepEqual(after.routeStops,plan.routeStops);assert.equal(after.summary.totalMinutes-plan.summary.totalMinutes,2);
  assert.equal(after.stayEvents[0].stayMinutes,15);assert.equal(Date.parse(after.stayEvents[0].plannedArrive)-Date.parse(plan.stayEvents[0].plannedArrive),120000);
});
test('one deadline covers all intervals and provider calls are bounded',async()=>{
  const deadlines=[],p=pref('five');let active=0,max=0;
  const slow={...provider,routeTime:async(_a,_b,mode,options)=>{deadlines.push(options.deadlineMs);max=Math.max(max,++active);await new Promise(r=>setTimeout(r,15));active--;return {mode,source:'estimate',seconds:60,meters:100};}};
  const started=Date.now(),plan=await generateFromPreference(p,{provider:slow,attractions:[],timeoutMs:50});assert.ok(Date.now()-started<250);assert.ok(max<=3);
  assert.equal(new Set(deadlines).size,1);assert.ok(['TIMEOUT_NO_CANDIDATE','TIMEOUT_WITH_CANDIDATE'].includes(plan.status));
});
test('all known manual walking segments produce a complete walking subtotal',async()=>{
  const plan=await generateFromPreference(pref('one'),{provider,attractions:[]});assert.equal(plan.validation.passed,true);assert.equal(plan.summary.walkComplete,true);
});
test('library waypoint defaults to passing with no visit, fee or library stay',async()=>{
  const f=fact('pass-w',22.22,113.32,20);f.feeInfo.amount=10;
  const p=pref('one');p.routeStops[1]={...p.routeStops[1],source:'LIBRARY',attractionId:f.attractionId,stayMinutes:0};
  const plan=await generateFromPreference(p,{provider,attractions:[f]});assert.equal(plan.validation.passed,true);assert.equal(plan.activities.length,0);assert.equal(plan.summary.totalFee,0);assert.equal(plan.summary.totalMinutes,2);
});
test('same-coordinate tolerance merges mandatory library and user stay consistently',async()=>{
  const f=fact('near-w',22.2200005,113.32,20),p=pref('one',{mustVisit:['near-w']});p.routeStops[1].stayMinutes=35;
  const plan=await generateFromPreference(p,{provider,attractions:[f]});assert.equal(plan.validation.passed,true);assert.equal(plan.summary.totalMinutes,37);assert.equal(plan.stayEvents[0].stayMinutes,15);
});
test('manual backtracking is explained while keeping the user order',async()=>{
  const p=pref();p.routeStops[1].coord={lat:22.24,lng:113.34};p.routeStops[2].coord={lat:22.22,lng:113.32};
  const plan=await generateFromPreference(p,{provider,attractions:[]});assert.deepEqual(plan.routeStops,p.routeStops);assert.equal(plan.validation.passed,true);assert.ok(plan.warnings.some(w=>w.includes('折返')));
});
