import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const workspace=fileURLToPath(new URL('../../../../',import.meta.url));
const parent=resolve(workspace,'.agent_tmp/route-selection-integration');mkdirSync(parent,{recursive:true});
const scratch=mkdtempSync(resolve(parent,'run-'));
Object.assign(process.env,{DB_PATH:resolve(scratch,'test.db'),MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',NODE_ENV:'test',TEMP:scratch,TMP:scratch,NODE_DISABLE_COMPILE_CACHE:'1'});
const {getDb,closeDatabase}=await import('../dist/db/index.js');
const condition=await import('../dist/modules/condition/service.js');
const service=await import('../dist/modules/planner/service.js');
const {rebuildJourney}=await import('../dist/modules/planner/order.js');
const {validate}=await import('../dist/modules/validator/service.js');
const {buildSummary}=await import('../dist/modules/planner/explain.js');
const {receiptFor}=await import('../dist/modules/planner/receipt.js');
const {rememberRouteQuote}=await import('../dist/modules/map/route-query.js');
const {createApp}=await import('../dist/app.js');
const {appConfig}=await import('../dist/config.js');
const {default:jwt}=await import('jsonwebtoken');
const db=getDb();
const facts=Array.from({length:3},(_,i)=>({attractionId:`RS${i}`,name:`合成路线站${i}`,lat:22.3+i*.001,lng:113.5,stayDurationMin:10,
  openInfo:{state:'KNOWN',text:'synthetic',windows:[{start:'00:00',end:'24:00'}]},feeInfo:{state:'KNOWN',amount:0,scope:'PER_PERSON'},busReachable:true,
  busSchedule:{known:true,text:'synthetic'},verifyStatus:'VERIFIED',petPolicy:'ALLOWED'}));
const insert=db.prepare('INSERT INTO ATTRACTION(attraction_id,name,lat,lng,stay_duration_min,open_info,fee_info,bus_reachable,bus_schedule,verify_status,pet_policy) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
for(const fact of facts)insert.run(fact.attractionId,fact.name,fact.lat,fact.lng,10,JSON.stringify(fact.openInfo),JSON.stringify(fact.feeInfo),1,JSON.stringify(fact.busSchedule),fact.verifyStatus,fact.petPolicy);
let sequence=0;
async function plan(){
  const id=`route-selection-${++sequence}`;
  db.prepare('INSERT INTO USER(user_id,account,pwd_hash,pwd_salt,nickname,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(id,id,'synthetic','synthetic','test','','');
  condition.updatePreference(id,{tripDate:'2026-11-01',departTime:'09:00',durationLimit:600,origin:'RS0',destination:'RS2',partySize:3,
    budgetScope:'PER_GROUP',budgetAmount:1000,allowedModes:['DRIVE'],walkLimit:10000,mustVisit:['RS1']});condition.confirmPreference(id);
  const pref=condition.getConfirmedPreference(id),point=fact=>({name:fact.name,attractionId:fact.attractionId,coord:{lat:fact.lat,lng:fact.lng}});
  const provider={routeTime:async(from,to,mode)=>{
    const primary={mode,source:'amap',seconds:120,meters:800,walkingMeters:0,routeId:'synthetic-recommended',label:'推荐',geometryQuality:'FULL',
      geometrySegments:[{points:[from,to],stepIndexes:[0]}],gaps:[],fare:{state:'UNKNOWN',scope:'PER_GROUP',source:'amap'},steps:[{instruction:'合成测试原指令',road:'合成道路',roadName:'合成道路',maneuver:'STRAIGHT',distanceMeters:800,durationSeconds:120}]};
    return {...primary,alternatives:[primary,{...primary,routeId:'synthetic-slower',label:'方案2',seconds:360}]};
  }};
  const journey=await rebuildJourney(pref,[facts[1]],point(facts[0]),point(facts[2]),provider,['DRIVE','DRIVE'],Date.now()+1000,facts);
  const validation=validate(journey.activities,pref,{attractions:facts,...journey});
  const itinerary=receiptFor(pref,{...journey,status:'OK',summary:buildSummary(journey.activities,validation,journey.legs),validation,
    warnings:[],adjustments:[],explanations:[],estimated:true});
  return {id,pref,itinerary};
}
after(()=>{closeDatabase();rmSync(scratch,{recursive:true,force:true});});
test('a signed leg alternative goes through preview, adoption and undo with all later arrivals synchronized',async()=>{
  const {id,pref,itinerary}=await plan();
  const proposal=await service.recomputeItinerary(id,{basePlanReceipt:itinerary.planReceipt,routeSelection:{legSeq:1,routeId:'synthetic-slower'}});
  assert.deepEqual(condition.getConfirmedPreference(id),pref);
  assert.equal(proposal.after.legs[0].seconds,360);
  assert.equal(Date.parse(proposal.after.legs[1].plannedArrive)-Date.parse(itinerary.legs[1].plannedArrive),240000);
  const adopted=service.adoptItinerary(id,{proposalToken:proposal.proposalToken});
  assert.equal(adopted.after.legs[0].routeId,'synthetic-slower');
  const undo=await service.undoRecomputeItinerary(id,{undoToken:adopted.undoToken,basePlanReceipt:adopted.planReceipt});
  assert.equal(undo.after.legs[0].seconds,120);assert.equal(undo.after.legs[1].plannedArrive,itinerary.legs[1].plannedArrive);
});
test('a supplemental quote can be adopted only for its requesting account and matching signed endpoints/mode',async()=>{
  const {id,itinerary}=await plan();const leg=itinerary.legs[0];
  const option={...leg,routeId:'synthetic-new-query',seconds:180,alternatives:[]};
  rememberRouteQuote(id,leg.from.coord,leg.to.coord,option,Date.now(),'normal',{tripDate:'2026-11-01',departTime:'09:00'});
  const proposal=await service.recomputeItinerary(id,{basePlanReceipt:itinerary.planReceipt,routeSelection:{legSeq:1,routeId:option.routeId}});
  assert.equal(proposal.after.legs[0].seconds,180);assert.equal(proposal.after.validation.passed,true);
  const other=await plan();
  await assert.rejects(()=>service.recomputeItinerary(other.id,{basePlanReceipt:other.itinerary.planReceipt,routeSelection:{legSeq:1,routeId:option.routeId}}),error=>error.code===4001);
  await assert.rejects(()=>service.recomputeItinerary(id,{basePlanReceipt:itinerary.planReceipt,routeSelection:{legSeq:2,routeId:option.routeId}}),error=>error.code===4001);
});
test('automatic repair applies fresh same-id quotes in one preview/adopt without leaving stale candidate values',async()=>{
  const {id,itinerary}=await plan();const [first,second]=itinerary.legs;
  rememberRouteQuote(id,first.from.coord,first.to.coord,{...first,seconds:180,alternatives:[]},Date.now(),'normal',{tripDate:'2026-11-01',departTime:'09:00'});
  rememberRouteQuote(id,second.from.coord,second.to.coord,{...second,seconds:210,alternatives:[]},Date.now(),'normal',{tripDate:'2026-11-01',departTime:'09:12'});
  const proposal=await service.recomputeItinerary(id,{basePlanReceipt:itinerary.planReceipt,routeSelections:[
    {legSeq:1,routeId:first.routeId},{legSeq:2,routeId:second.routeId}]});
  assert.deepEqual(proposal.after.legs.map(leg=>leg.seconds),[180,210]);
  assert.deepEqual(proposal.after.legs[0].alternatives,[],'a fresh single-path response cannot inherit the old candidate family');
  assert.equal(proposal.after.summary.totalMinutes,17);
  const adopted=service.adoptItinerary(id,{proposalToken:proposal.proposalToken});
  assert.deepEqual(adopted.after.legs.map(leg=>leg.seconds),[180,210]);
  assert.equal(typeof adopted.planReceipt,'string');
});
test('automatic geometry repair cannot overwrite an explicitly adopted alternative with a new recommendation',async()=>{
  const {id,itinerary}=await plan();
  const manual=await service.recomputeItinerary(id,{basePlanReceipt:itinerary.planReceipt,routeSelection:{legSeq:1,routeId:'synthetic-slower'}});
  const adopted=service.adoptItinerary(id,{proposalToken:manual.proposalToken});
  assert.equal(adopted.after.legs[0].userSelected,true);
  const leg=adopted.after.legs[0],newRecommendation={...leg,routeId:'new-default',seconds:110,label:'推荐',alternatives:[]};
  rememberRouteQuote(id,leg.from.coord,leg.to.coord,newRecommendation,Date.now(),'normal',{tripDate:'2026-11-01',departTime:'09:00'});
  await assert.rejects(()=>service.recomputeItinerary(id,{basePlanReceipt:adopted.planReceipt,routeSelections:[{legSeq:1,routeId:'new-default'}]}),error=>error.code===4001);
});
test('HTTP recompute forwards singular, batch and refresh fields to the route-selection service',async()=>{
  const {id,itinerary}=await plan();
  const server=createApp().listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const token=jwt.sign({userId:id},appConfig.jwtSecret,{expiresIn:'5m'});
  const post=async(body)=>{
    const response=await fetch(`http://127.0.0.1:${server.address().port}/api/plan/recompute`,{method:'POST',
      headers:{'content-type':'application/json',authorization:`Bearer ${token}`},body:JSON.stringify({basePlanReceipt:itinerary.planReceipt,...body})});
    return response.json();
  };
  try{
    const singular=await post({routeSelection:{legSeq:1,routeId:'synthetic-slower'}});
    assert.equal(singular.code,0);assert.equal(singular.data.after.legs[0].routeId,'synthetic-slower');
    assert.equal(singular.data.after.legs[0].userSelected,true);
    const first=itinerary.legs[0];
    rememberRouteQuote(id,first.from.coord,first.to.coord,{...first,routeId:'http-fresh',seconds:180,alternatives:[]},Date.now(),'normal',{tripDate:'2026-11-01',departTime:'09:00'});
    const batch=await post({routeSelections:[{legSeq:1,routeId:'http-fresh'}]});
    assert.equal(batch.code,0);assert.equal(batch.data.after.legs[0].routeId,'http-fresh');
    assert.equal(batch.data.after.legs[0].seconds,180);
    const refreshed=await post({routeRefresh:{legSeq:1}});
    assert.equal(refreshed.code,3001,'local-only provider cannot provide a confirmed refreshed road quote');
  }finally{await new Promise(resolve=>server.close(resolve));}
});
