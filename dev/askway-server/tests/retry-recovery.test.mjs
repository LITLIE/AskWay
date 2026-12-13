import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const scratch=resolve(fileURLToPath(new URL('../../',import.meta.url)),'.agent_tmp/retry-recovery');
mkdirSync(scratch,{recursive:true});const run=mkdtempSync(resolve(scratch,'run-'));
Object.assign(process.env,{DB_PATH:resolve(run,'isolated.db'),TEMP:run,TMP:run,NODE_ENV:'test',NODE_DISABLE_COMPILE_CACHE:'1',MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LLM_BASE_URL:'',LLM_MODEL:'',LLM_FALLBACK_MODELS:'',LOG_LEVEL:'silent',JWT_SECRET:'retry-recovery-disposable-key'});
const {getDb,closeDatabase}=await import('../dist/db/index.js');
const cond=await import('../dist/modules/condition/service.js');
const plan=await import('../dist/modules/planner/service.js');
const trips=await import('../dist/modules/tripplan/service.js');
const {mapProvider}=await import('../dist/modules/map/index.js');
const {LocalMapProvider}=await import('../dist/modules/map/local.js');
const {register}=await import('../dist/modules/auth/service.js');
const {displayedSelection}=await import('./helpers/receipt-flow.mjs');
const db=getDb();
for(const [id,lat]of[['O',22.26],['A',22.265],['B',22.27],['D',22.275]]){
 db.prepare('INSERT INTO ATTRACTION(attraction_id,name,lat,lng,stay_duration_min,open_info,fee_info,bus_reachable,verify_status,pet_policy) VALUES(?,?,?,?,?,?,?,?,?,?)')
 .run(id,id,lat,113.57,10,JSON.stringify({state:'KNOWN',windows:[{start:'00:00',end:'24:00'}]}),JSON.stringify({state:'KNOWN',amount:0,scope:'PER_PERSON'}),1,'VERIFIED','ALLOWED');
}
let serial=0,seconds=60,routeCalls=0;
const originalRoute=mapProvider.routeTime;
const controlledRoute=async(a,b,mode)=>{routeCalls++;return {seconds,meters:100,mode,source:'amap',walkingMeters:mode==='WALK'?100:20,fare:{amount:0,scope:'PER_PERSON',source:'amap'},queriedAt:new Date().toISOString(),steps:[{instruction:'retry-provider-instruction',road:'',distanceMeters:100,durationSeconds:seconds}]}};
mapProvider.routeTime=controlledRoute;
async function user(patch={}){
 const {user}=await register('retry-'+(++serial),'test-password','测试');
 cond.updatePreference(user.userId,{tripDate:'2026-10-11',departTime:'09:00',durationLimit:180,origin:'O',destination:'D',partySize:1,mustVisit:['A'],avoidVisit:['B'],allowedModes:['WALK'],budgetScope:'PER_GROUP',budgetAmount:100,walkLimit:5000,...patch});
 cond.confirmPreference(user.userId);seconds=60;return user.userId;
}
after(()=>{mapProvider.routeTime=originalRoute;closeDatabase();rmSync(run,{recursive:true,force:true})});

test('identical lost-response undo retries reproduce the restored receipt without a second condition mutation',async()=>{
 const u=await user({mustVisit:['A','B'],avoidVisit:[]}),p=await plan.generateItinerary(u);
 const preview=await plan.recomputeItinerary(u,{basePlanReceipt:p.planReceipt,addAvoid:['A']});
 const adopted=plan.adoptItinerary(u,{proposalToken:preview.proposalToken});
 const request={undoToken:adopted.undoToken,basePlanReceipt:adopted.planReceipt};
 const first=await plan.undoRecomputeItinerary(u,request),revision=cond.getConfirmedPreference(u).updatedAt;
 const retries=await Promise.all([plan.undoRecomputeItinerary(u,request),plan.undoRecomputeItinerary(u,request)]);
 for(const retry of retries){assert.deepEqual(retry,first);assert.deepEqual(retry.afterPreference.mustVisit,['A','B']);}
 assert.equal(cond.getConfirmedPreference(u).updatedAt,revision);
 const other=await user();await assert.rejects(()=>plan.undoRecomputeItinerary(other,request),e=>e.code===4001);
 await assert.rejects(()=>plan.undoRecomputeItinerary(u,{...request,basePlanReceipt:first.planReceipt}),e=>e.code===4001);
 cond.updatePreference(u,{budgetAmount:80});cond.confirmPreference(u);
 await assert.rejects(()=>plan.undoRecomputeItinerary(u,request),e=>e.code===4001);
 const stored=JSON.stringify(db.prepare('SELECT * FROM PLAN_UNDO WHERE user_id=?').all(u));
 assert.equal(stored.includes('retry-provider-instruction'),false);assert.equal(stored.includes(request.undoToken),false);assert.equal(stored.includes(request.basePlanReceipt),false);
});

test('direct planReceipt retries return the committed version without refreshing changed or unavailable traffic',async()=>{
 const u=await user(),p=await plan.generateItinerary(u),request={planReceipt:p.planReceipt,expectedVersionNo:0};
 const first=await trips.saveTrip(u,request);assert.equal(first.status,'SAVED');assert.equal(first.versionNo,1);
 seconds=600;const calls=routeCalls;
 const repeats=await Promise.all([trips.saveTrip(u,request),trips.saveTrip(u,request)]);
 for(const r of repeats){assert.equal(r.status,'SAVED');assert.equal(r.versionId,first.versionId);assert.equal(r.created,false);}
 assert.equal(routeCalls,calls);assert.equal(trips.listTrips(u).length,1);
 mapProvider.routeTime=async()=>{throw Error('retry must not query unavailable provider')};
 try{assert.equal((await trips.saveTrip(u,request)).versionId,first.versionId)}finally{mapProvider.routeTime=controlledRoute}
 const other=await user();await assert.rejects(()=>trips.saveTrip(other,request),e=>e.code===4001);
 cond.updatePreference(u,{budgetAmount:80});cond.confirmPreference(u);
 await assert.rejects(()=>trips.saveTrip(u,request),e=>e.code===4001);
 const stored=JSON.stringify(db.prepare('SELECT * FROM TRIP_SAVE_RECEIPT WHERE user_id=?').all(u));
 assert.equal(stored.includes('retry-provider-instruction'),false);assert.equal(stored.includes(p.planReceipt),false);
});

test('a concurrent identical save that resumes after another commit returns that version instead of a fresh review',async()=>{
 const u=await user(),p=await plan.generateItinerary(u),request={planReceipt:p.planReceipt,expectedVersionNo:0};
 let release,arrived;
 const blocked=new Promise(r=>{release=r}),entered=new Promise(r=>{arrived=r});let held=false;
 mapProvider.routeTime=async(...args)=>{if(!held){held=true;arrived();await blocked}return controlledRoute(...args)};
 const slow=trips.saveTrip(u,request);await entered;
 let fast;
 try{fast=await trips.saveTrip(u,request);assert.equal(fast.status,'SAVED');seconds=600;release();
  const r=await slow;assert.equal(r.status,'SAVED');assert.equal(r.versionId,fast.versionId);assert.equal(r.created,false);assert.equal(trips.listTrips(u).length,1);
 }finally{release();mapProvider.routeTime=controlledRoute;await slow.catch(()=>{})}
});

test('an old committed token does not override a later different saved selection with unchanged conditions',async()=>{
 const u=await user({mustVisit:[],avoidVisit:[]});
 const firstPlan=await displayedSelection(u,{activities:[{seq:1,attractionId:'A',legMode:'WALK'}],destinationLegMode:'WALK'});
 const request={planReceipt:firstPlan.planReceipt,expectedVersionNo:0};
 const first=await trips.saveTrip(u,request);assert.equal(first.status,'SAVED');
 const nextPlan=await displayedSelection(u,{activities:[{seq:1,attractionId:'B',legMode:'WALK'}],destinationLegMode:'WALK'});
 const next=await trips.saveTrip(u,{planReceipt:nextPlan.planReceipt,expectedVersionNo:1});assert.equal(next.status,'SAVED');assert.equal(next.versionNo,2);
 await assert.rejects(()=>trips.saveTrip(u,request),e=>e.code===4001&&e.reason==='VERSION_CONFLICT');
 assert.equal(trips.getLatestTrip(u).version.versionId,next.versionId);
});

test('review selection-only fallback stores owned metrics and no online itinerary summary or validation residue',async()=>{
 const u=await user({allowedModes:['BUS']});
 db.prepare('UPDATE ATTRACTION SET bus_reachable=0 WHERE attraction_id=?').run('A');
 try{
  const p=await plan.generateItinerary(u);seconds=600;
  const review=await trips.saveTrip(u,{planReceipt:p.planReceipt});assert.equal(review.status,'REVIEW_REQUIRED');assert.equal(review.refreshedPlan.summary.totalMinutes,30);assert.equal(review.refreshedPlan.summary.walkMeters,40);
  const saved=await trips.saveTrip(u,{reviewToken:review.reviewToken});assert.equal(saved.status,'SAVED');
  const row=db.prepare('SELECT summary,journey_snapshot FROM TRIP_VERSION WHERE version_id=?').get(saved.versionId);
  const summary=JSON.parse(row.summary),snapshot=JSON.parse(row.journey_snapshot);
  assert.equal(summary.routeSnapshotKind,'SELECTION_ONLY');assert.equal(snapshot.routeComplete,false);assert.deepEqual(snapshot.legs,[]);
  assert.equal(snapshot.summary,undefined);assert.equal(snapshot.status,undefined);assert.equal(snapshot.explanations,undefined);
  assert.equal(snapshot.validation.passed,false);assert.equal(snapshot.validation.metrics.totalMinutes,10);assert.equal(snapshot.validation.metrics.walkMeters,0);
  assert.ok(snapshot.validation.violations.some(v=>v.code==='ROUTE_INCOMPLETE'));
  assert.equal(row.journey_snapshot.includes('retry-provider-instruction'),false);assert.equal(row.journey_snapshot.includes('queriedAt'),false);
  assert.equal((await trips.saveTrip(u,{reviewToken:review.reviewToken})).created,false);
 }finally{db.prepare('UPDATE ATTRACTION SET bus_reachable=1 WHERE attraction_id=?').run('A')}
});

test('local BUS summaries expose unknown transfer walking in generated and saved plans',async()=>{
 const u=await user({allowedModes:['BUS']}),pref=cond.getConfirmedPreference(u),provider=new LocalMapProvider();
 const p=await plan.generateFromPreference(pref,{provider});
 assert.equal(p.validation.passed,true);assert.equal(p.summary.walkMeters,0);assert.equal(p.summary.walkComplete,false);
 assert.ok(p.validation.uncertainties.some(v=>v.code==='TRANSIT_WALK_UNKNOWN'));
 const saved=await trips.saveTrip(u,{planReceipt:p.planReceipt,provider});assert.equal(saved.status,'SAVED');
 assert.equal(trips.getTripById(u,saved.versionId).version.summary.walkComplete,false);
});

test('known BUS transfer walking is complete in the displayed and online saved quote',async()=>{
 const u=await user({allowedModes:['BUS']}),p=await plan.generateItinerary(u);
 assert.equal(p.summary.walkMeters,40);assert.equal(p.summary.walkComplete,true);
 const saved=await trips.saveTrip(u,{planReceipt:p.planReceipt});assert.equal(saved.status,'SAVED');
 assert.equal(saved.onlineJourney.summary.walkComplete,true);assert.equal(saved.onlineJourney.summary.walkMeters,40);
 assert.equal(trips.getTripById(u,saved.versionId).version.summary.walkComplete,false);
});

test('zero-movement BUS legs have complete zero walking without transfer uncertainty',async()=>{
 const u=await user({origin:'A',destination:'A',allowedModes:['BUS'],avoidVisit:['O','B','D']}),p=await plan.generateItinerary(u);
 assert.equal(p.summary.walkMeters,0);assert.equal(p.summary.walkComplete,true);assert.ok(p.legs.every(l=>l.noMovement));
 assert.equal(p.validation.uncertainties.some(v=>v.code==='TRANSIT_WALK_UNKNOWN'),false);
 const saved=await trips.saveTrip(u,{planReceipt:p.planReceipt});assert.equal(saved.status,'SAVED');
 assert.equal(trips.getTripById(u,saved.versionId).version.summary.walkComplete,true);
});
