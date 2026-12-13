import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { order, rebuildJourney } from '../dist/modules/planner/order.js';
import { validate } from '../dist/modules/validator/service.js';

// These are synthetic, explicitly known facts; no real-world facts are asserted by the fixture.
const pref = (patch = {}) => ({
  prefId:'P',userId:'U',tripDate:'2026-10-11',departTime:'09:00',durationLimit:180,
  origin:'起点',destination:'终点',partySize:2,budgetScope:'PER_GROUP',budgetAmount:200,
  walkLimit:10000,mustVisit:['A'],avoidVisit:[],petNeed:false,allowedModes:['WALK'],
  fieldStates:{},status:'CONFIRMED',createdAt:'',updatedAt:'',...patch,
});
const spot = (patch = {}) => ({
  attractionId:'A',name:'合成景点A',type:'fixture',lat:22.01,lng:113,coordSystem:'GCJ02',
  stayDurationMin:30,openInfo:{state:'KNOWN',text:'合成开放时段',windows:[{start:'00:00',end:'24:00'}]},
  feeInfo:{state:'KNOWN',amount:0,text:'合成免费',scope:'PER_PERSON'},
  coastlineSide:null,shadeNearby:true,safetyNote:'',busReachable:true,
  busSchedule:{known:true,text:'合成班次'},petPolicy:'ALLOWED',verifyStatus:'VERIFIED',sourceRefs:['synthetic-test'],...patch,
});
const origin = {name:'起点',coord:{lat:22,lng:113}};
const destination = {name:'终点',coord:{lat:22.02,lng:113}};
const provider = {
  kind:'local',isOnline:()=>false,geocode:async()=>null,poiSearch:async()=>[],
  async routeTime(from,to,mode) {
    const meters = Math.round(Math.abs(from.lat-to.lat)*100000);
    return {seconds:Math.round(meters*0.6),meters,mode,source:'amap'};
  },
};
async function planned(patch = {}, spots = [spot()], extra = {}) {
  return order({pref:pref(patch),candidates:spots,origin:origin.coord,destination:destination.coord,
    provider,deadlineMs:Date.now()+5000,...extra});
}
function fixture(patch = {}, spotPatch = {}) {
  const p = pref(patch), a = spot(spotPatch);
  const activity = {seq:1,attractionId:'A',attractionName:a.name,plannedArrive:'2026-10-11T01:10:00.000Z',
    plannedLeave:'2026-10-11T01:40:00.000Z',stayDurationMin:30,estFee:0,legRouteTime:600,
    legMode:'WALK',legMeters:1000,legSource:'amap',reason:'合成测试',waitMinutes:0,feeState:'KNOWN'};
  const ap = {name:a.name,coord:{lat:a.lat,lng:a.lng},attractionId:'A'};
  const legs = [
    {seq:1,from:origin,to:ap,mode:'WALK',seconds:600,meters:1000,source:'amap',plannedDepart:'2026-10-11T01:00:00.000Z',plannedArrive:'2026-10-11T01:10:00.000Z'},
    {seq:2,from:ap,to:destination,mode:'WALK',seconds:600,meters:1000,source:'amap',plannedDepart:'2026-10-11T01:40:00.000Z',plannedArrive:'2026-10-11T01:50:00.000Z'},
  ];
  return {p,a,activities:[activity],context:{attractions:[a],legs,origin,destination}};
}

test('the complete route contains both the initial leg and destination leg', async () => {
  const result = await planned();
  assert.equal(result.legs?.length,2);
  assert.deepEqual(result.legs[1].to.coord,destination.coord);
  assert.equal(result.routeComplete,true);
});

test('a mandatory stop is rejected when the final leg makes its duration infeasible', async () => {
  const result = await planned({durationLimit:45});
  const check = validate(result.activities,pref({durationLimit:45}),{attractions:[spot()],legs:result.legs??[],origin,destination});
  assert.equal(check.passed,false);
});

test('Shanghai departure times are emitted as genuine UTC instants', async () => {
  const result = await planned();
  assert.equal(result.activities[0].plannedArrive,'2026-10-11T01:10:00.000Z');
  assert.equal(result.timeZone,'Asia/Shanghai');
});

test('waiting for opening is counted in the timeline and total duration', async () => {
  const a = spot({openInfo:{state:'KNOWN',text:'合成10点开放',windows:[{start:'10:00',end:'11:00'}]}});
  const result = await planned({},[a]);
  assert.equal(result.activities[0].waitMinutes,50);
  assert.equal(result.activities[0].plannedArrive,'2026-10-11T02:00:00.000Z');
  const check = validate(result.activities,pref(),{attractions:[a],legs:result.legs,origin,destination});
  assert.equal(check.metrics.totalMinutes,100);
});

test('known closing windows cannot be bypassed by partially completing a stay', async () => {
  const a = spot({openInfo:{state:'KNOWN',text:'合成短窗口',windows:[{start:'09:00',end:'09:20'}]}});
  const result = await planned({},[a]);
  const check = validate(result.activities,pref(),{attractions:[a],legs:result.legs??[],origin,destination});
  assert.equal(check.passed,false);
});

test('walking-only preference never silently changes a mandatory leg to cycling', async () => {
  const result = await planned({walkLimit:1500});
  assert.equal(result.activities.some(a=>a.legMode==='BIKE'||a.legMode==='BUS'),false);
  const check = validate(result.activities,pref({walkLimit:1500}),{attractions:[spot()],legs:result.legs??[],origin,destination});
  assert.equal(check.passed,false);
});

test('unknown facts yield an explicitly estimated usable plan, never verified free facts', () => {
  const f = fixture({}, {openInfo:{state:'UNKNOWN',text:'未知'},feeInfo:{state:'UNKNOWN',amount:0,text:'未知'},verifyStatus:'UNVERIFIED'});
  const check = validate(f.activities,f.p,f.context);
  assert.equal(check.passed,true);
  assert.equal(check.verdict,'ESTIMATED');
  assert.ok(check.uncertainties.some(v=>v.code==='FEE_UNKNOWN'));
  assert.ok(check.uncertainties.some(v=>v.code==='OPEN_INFO_UNKNOWN'));
});

test('known per-person admission multiplies by party size independently of client fee', () => {
  const f = fixture({budgetAmount:30},{feeInfo:{state:'KNOWN',amount:20,text:'合成门票',scope:'PER_PERSON'}});
  const check = validate(f.activities,f.p,f.context);
  assert.equal(check.metrics.totalFee,40);
  assert.equal(check.passed,false);
  assert.ok(check.violations.some(v=>v.code==='BUDGET_EXCEEDED'));
});

test('two bus legs charge one day pass for the whole party', () => {
  const f = fixture({allowedModes:['BUS'],budgetAmount:40});
  f.activities[0].legMode='BUS'; f.activities[0].legSource='estimate';
  f.context.legs.forEach(l=>{l.mode='BUS';l.source='estimate';});
  const check = validate(f.activities,f.p,f.context);
  assert.equal(check.metrics.busFee,40);
  assert.equal(check.metrics.totalFee,40);
  assert.equal(check.passed,true);
});

test('known pet prohibition is a hard conflict', () => {
  const f = fixture({petNeed:true},{petPolicy:'FORBIDDEN'});
  const check = validate(f.activities,f.p,f.context);
  assert.equal(check.passed,false);
  assert.ok(check.violations.some(v=>v.code==='PET_FORBIDDEN'));
});

test('independent validation rejects missing destination, altered mode and disconnected timing', () => {
  for (const mutate of [
    f=>f.context.legs.pop(),
    f=>{f.context.legs[1].mode='BIKE';},
    f=>{f.context.legs[1].plannedDepart='2026-10-11T01:20:00.000Z';},
  ]) {
    const f=fixture(); mutate(f);
    assert.equal(validate(f.activities,f.p,f.context).passed,false);
  }
});

test('an invalid route metric cannot silently pass numeric comparisons', () => {
  const f=fixture(); f.context.legs[1].seconds=NaN;
  assert.equal(validate(f.activities,f.p,f.context).passed,false);
});

test('a single-day journey cannot arrive after Shanghai midnight', async () => {
  const result = await planned({departTime:'23:30',durationLimit:180});
  const check = validate(result.activities,pref({departTime:'23:30'}),{attractions:[spot()],legs:result.legs??[],origin,destination});
  assert.equal(check.passed,false);
});

test('a stalled route provider obeys the total deadline', async () => {
  const start=Date.now();
  const slow={...provider,routeTime:async(...args)=>{await new Promise(r=>setTimeout(r,180));return provider.routeTime(...args);}};
  const result=await planned({},[spot()],{provider:slow,deadlineMs:start+30});
  assert.equal(result.timedOut,true);
  assert.ok(Date.now()-start<140,'The solve must stop at its own deadline, not await the provider timeout');
});

let harness, cleanup, serial=0;
after(()=>cleanup?.());
async function integration() {
  if (harness) return harness;
  const workspace=fileURLToPath(new URL('../../../../',import.meta.url));
  const scratch=resolve(workspace,'.agent_tmp/askway-upgrade/planner');
  mkdirSync(scratch,{recursive:true});
  const runDir=mkdtempSync(resolve(scratch,'journey-'));
  Object.assign(process.env,{DB_PATH:resolve(runDir,'test.db'),MAP_PROVIDER:'local',AMAP_WEB_KEY:'',
    LLM_API_KEY:'',LLM_BASE_URL:'',LLM_MODEL:'',JWT_SECRET:'synthetic-journey-test-secret-0123456789',NODE_ENV:'test',TEMP:runDir,TMP:runDir,NODE_DISABLE_COMPILE_CACHE:'1'});
  const dbModule=await import('../dist/db/index.js');
  assert.equal(dbModule.resolveDbPath(),resolve(runDir,'test.db'),'Planner import must not initialize DB configuration before the harness');
  const db=dbModule.getDb();
  const condition=await import('../dist/modules/condition/service.js');
  const service=await import('../dist/modules/planner/service.js');
  const insert=db.prepare(`INSERT INTO ATTRACTION(attraction_id,name,lat,lng,stay_duration_min,open_info,fee_info,pet_policy,verify_status,bus_reachable,bus_schedule,source_refs) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`);
  for(const [id,lat] of [['A',22.01],['B',22.02],['C',22.03]]) {
    const a=spot({attractionId:id,lat});
    insert.run(id,id,lat,113,30,JSON.stringify(a.openInfo),JSON.stringify(a.feeInfo),'ALLOWED','VERIFIED',1,JSON.stringify(a.busSchedule),'["synthetic-test"]');
  }
  cleanup=()=>{dbModule.closeDatabase();rmSync(runDir,{recursive:true,force:true});};
  harness={db,condition,service,async user(patch={}) {
    const id=`J-${++serial}`;
    db.prepare('INSERT INTO USER(user_id,account,pwd_hash,pwd_salt,nickname,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(id,id,'test-only','test-only','合成测试','','');
    condition.updatePreference(id,{tripDate:'2026-10-11',departTime:'09:00',durationLimit:240,origin:'A',destination:'C',
      partySize:2,budgetScope:'PER_GROUP',budgetAmount:200,allowedModes:['WALK'],walkLimit:20000,mustVisit:['A'],avoidVisit:[],...patch});
    condition.confirmPreference(id); return id;
  }};
  return harness;
}

test('the generated service result validates the complete chain and exposes the destination',async()=>{
  const h=await integration(),id=await h.user();
  const result=await h.service.generateFromPreference(h.condition.getConfirmedPreference(id));
  assert.equal(result.validation.passed,true);
  assert.equal(result.destination.attractionId,'C');
  assert.equal(result.legs.length,result.activities.length+1);
  assert.equal(result.summary.timeZone,'Asia/Shanghai');
});

test('geocoding shares the same hard solve deadline',async()=>{
  const h=await integration(),start=Date.now();
  const slow={...provider,geocode:async()=>{await new Promise(r=>setTimeout(r,160));return {coord:origin.coord,source:'estimate',formattedAddress:'合成起点'};}};
  const result=await h.service.generateFromPreference(pref(),{provider:slow,attractions:[spot()],timeoutMs:25});
  assert.equal(result.status,'TIMEOUT_NO_CANDIDATE');
  assert.ok(Date.now()-start<130);
});

test('replacing a mandatory stop atomically updates must and avoid and describes metric changes',async()=>{
  const h=await integration(),id=await h.user();
  h.condition.updatePreference(id,{avoidVisit:['B']});h.condition.confirmPreference(id);
  const {adoptSelectionEdit}=await import('./helpers/receipt-flow.mjs');
  const result=await adoptSelectionEdit(id,{replace:{fromAttractionId:'A',toAttractionId:'B'}});
  const current=h.condition.getConfirmedPreference(id);
  assert.deepEqual(current.mustVisit,['B']);
  assert.ok(current.avoidVisit.includes('A'));
  assert.equal(result.after.activities.some(a=>a.attractionId==='A'),false);
  assert.ok(result.changes.some(s=>s.includes('总时长')));
  assert.ok(result.changes.some(s=>s.includes('移除')));
  assert.ok(result.changes.some(s=>s.includes('步行')));
});

test('a replacement that cannot fit opening hours leaves the prior confirmed conditions intact',async()=>{
  const h=await integration(),id=await h.user({avoidVisit:['B']}),before=h.condition.getPreference(id);
  const displayed=await h.service.generateItinerary(id);
  h.db.prepare('UPDATE ATTRACTION SET open_info=? WHERE attraction_id=?').run(JSON.stringify({state:'KNOWN',text:'合成闭馆',windows:[]}),'B');
  try {
    await assert.rejects(()=>h.service.recomputeItinerary(id,{basePlanReceipt:displayed.planReceipt,replace:{fromAttractionId:'A',toAttractionId:'B'}}),e=>e.code===3001);
    assert.deepEqual(h.condition.getPreference(id),before);
  } finally {h.db.prepare('UPDATE ATTRACTION SET open_info=? WHERE attraction_id=?').run(JSON.stringify(spot().openInfo),'B');}
});

test('removing a mandatory requirement preserves the explicit relaxation',async()=>{
  const h=await integration(),id=await h.user();
  const {adoptSelectionEdit}=await import('./helpers/receipt-flow.mjs');
  await adoptSelectionEdit(id,{removeMust:['A']});
  assert.deepEqual(h.condition.getConfirmedPreference(id).mustVisit,[]);
});

test('a destination outside the activities still restricts terminal bus availability',async()=>{
  const a=spot(),end=spot({attractionId:'D',name:'禁止巴士终点',lat:22.08,busReachable:false});
  const target={name:end.name,attractionId:'D',coord:{lat:end.lat,lng:end.lng}};
  const localProvider={...provider,async routeTime(...args){return {...await provider.routeTime(...args),source:'estimate'};}};
  const result=await rebuildJourney(pref({allowedModes:['BIKE','BUS']}),[a],origin,target,localProvider,['BIKE'],Date.now()+5000,[a,end]);
  assert.equal(result.legs[1].mode,'BIKE');
});

test('an infeasible exclusion preview leaves the active confirmed selection intact',async()=>{
  const h=await integration(),id=await h.user();
  const before=h.condition.getConfirmedPreference(id),displayed=await h.service.generateItinerary(id);
  await assert.rejects(()=>h.service.recomputeItinerary(id,{basePlanReceipt:displayed.planReceipt,addAvoid:['A','B','C']}),e=>e.code===3001);
  assert.deepEqual(h.condition.getConfirmedPreference(id),before);
});

test('timing out during optional expansion returns the previously complete validated candidate',async()=>{
  const a=spot(),b=spot({attractionId:'B',name:'合成景点B',lat:22.015});
  const slow={...provider,async routeTime(from,to,mode){
    if(to.lat===b.lat) await new Promise(r=>setTimeout(r,160));
    return provider.routeTime(from,to,mode);
  }};
  const result=await planned({},[a,b],{provider:slow,deadlineMs:Date.now()+30});
  assert.equal(result.timedOut,true);
  assert.deepEqual(result.activities.map(a=>a.attractionId),['A']);
  assert.equal(result.legs.length,2);
  assert.equal(validate(result.activities,pref(),{attractions:[a,b],legs:result.legs,origin,destination}).passed,true);
});

test('an abort-aware provider still produces a timeout result rather than an internal error',async()=>{
  const aborting={...provider,routeTime:(_from,_to,_mode,options)=>new Promise((_resolve,reject)=>{
    options.signal.addEventListener('abort',()=>reject(new Error('Aborted by caller')),{once:true});
  })};
  const result=await planned({},[spot()],{provider:aborting,deadlineMs:Date.now()+20});
  assert.equal(result.timedOut,true);
  assert.equal(result.routeComplete,false);
});

test('independent validation refuses an unsupported route provenance tag',()=>{
  const f=fixture();f.context.legs[1].source='verified-magic';
  assert.equal(validate(f.activities,f.p,f.context).passed,false);
});

test('an inherited exhausted deadline cannot restart a new five-second solve',async()=>{
  const h=await integration(),start=Date.now();
  const result=await h.service.generateFromPreference(pref({origin:'A',destination:'A'}),{provider,attractions:[spot()],deadlineMs:start-1});
  assert.equal(result.status,'TIMEOUT_NO_CANDIDATE');
  assert.equal(result.activities.length,0);
});
