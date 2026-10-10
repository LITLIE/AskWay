import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHmac} from 'node:crypto';
import {deflateRawSync} from 'node:zlib';
const scratch=resolve(fileURLToPath(new URL('../../',import.meta.url)),'.agent_tmp/goal-acceptance');
mkdirSync(scratch,{recursive:true});const run=mkdtempSync(resolve(scratch,'run-'));
Object.assign(process.env,{DB_PATH:resolve(run,'isolated.db'),TEMP:run,TMP:run,NODE_ENV:'test',NODE_DISABLE_COMPILE_CACHE:'1',MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LLM_BASE_URL:'',LLM_MODEL:'',LLM_FALLBACK_MODELS:'',LOG_LEVEL:'silent',JWT_SECRET:'goal-acceptance-disposable-signing-key'});
const {getDb,closeDatabase}=await import('../dist/db/index.js');
const cond=await import('../dist/modules/condition/service.js');
const plan=await import('../dist/modules/planner/service.js');
const trips=await import('../dist/modules/tripplan/service.js');
const {mapProvider}=await import('../dist/modules/map/index.js');
const {listAttractions}=await import('../dist/modules/content/service.js');
const {handleMessage}=await import('../dist/modules/dialog/service.js');
const {AmapMapProvider}=await import('../dist/modules/map/amap.js');
const {LocalMapProvider}=await import('../dist/modules/map/local.js');
const {register}=await import('../dist/modules/auth/service.js');
const {createApp}=await import('../dist/app.js');
const db=getDb();
for(const [id,lat,name]of[['O',22.260,'起点'],['A',22.265,'甲景点'],['B',22.270,'乙景点'],['D',22.275,'终点'],['COUPLE',22.28,'珠海观光巴士（情侣路线）']]){
 db.prepare('INSERT INTO ATTRACTION(attraction_id,name,lat,lng,stay_duration_min,open_info,fee_info,bus_reachable,verify_status,pet_policy) VALUES(?,?,?,?,?,?,?,?,?,?)')
 .run(id,name,lat,113.57,10,JSON.stringify({state:'KNOWN',windows:[{start:'00:00',end:'24:00'}]}),JSON.stringify({state:'KNOWN',amount:0,scope:'PER_PERSON'}),1,'VERIFIED','ALLOWED');
}
let serial=0,seconds=60,routeCalls=0;
const realRoute=mapProvider.routeTime;
mapProvider.routeTime=async(a,b,mode)=>{routeCalls++;return{seconds,meters:100,mode,source:'amap',walkingMeters:mode==='WALK'?100:20,fare:{amount:0,scope:'PER_PERSON',source:'amap'},queriedAt:new Date().toISOString(),steps:[{instruction:'controlled guide',road:'',distanceMeters:100,durationSeconds:seconds}]}};
async function user(patch={}){const auth=await register('goal-'+(++serial),'test-password','审计');cond.updatePreference(auth.user.userId,{tripDate:'2026-10-11',departTime:'09:00',durationLimit:180,origin:'O',destination:'D',partySize:4,mustVisit:['A'],avoidVisit:['B','COUPLE'],allowedModes:['WALK'],budgetScope:'PER_GROUP',budgetAmount:100,walkLimit:5000,...patch});cond.confirmPreference(auth.user.userId);return auth;}
const id=a=>a.user.userId;
async function generated(a){seconds=60;return plan.generateItinerary(id(a));}
const http=createApp().listen(0,'127.0.0.1');await new Promise(r=>http.once('listening',r));
const endpoint=`http://127.0.0.1:${http.address().port}`;
async function post(a,path,body={}){return(await fetch(endpoint+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${a.token}`},body:JSON.stringify(body)})).json();}
after(async()=>{mapProvider.routeTime=realRoute;await new Promise(r=>http.close(r));closeDatabase();rmSync(run,{recursive:true,force:true})});
test('HTTP generated receipts bind a draft; receipt-less and tampered saves cannot create versions',async()=>{
 const a=await user(),r=await post(a,'/api/plan/generate');assert.equal(r.code,0);assert.equal(typeof r.data.planReceipt,'string');
 for(const body of [{activities:r.data.activities},{planReceipt:r.data.planReceipt.slice(0,-4)+'abcd'}]){const bad=await post(a,'/api/trips/save',body);assert.equal(bad.code,4001)}
 assert.equal(trips.listTrips(id(a)).length,0);
});
test('changed online save requires review; accepting signed quote never makes a third query and retries idempotently',async()=>{
 const a=await user(),p=await generated(a);assert.equal(p.summary.totalMinutes,12);seconds=600;
 const review=await post(a,'/api/trips/save',{planReceipt:p.planReceipt});assert.equal(review.code,0);assert.equal(review.data.status,'REVIEW_REQUIRED');assert.equal(review.data.refreshedPlan.summary.totalMinutes,30);assert.equal(trips.listTrips(id(a)).length,0);
 seconds=1800;const before=routeCalls;const saved=await post(a,'/api/trips/save',{reviewToken:review.data.reviewToken});assert.equal(saved.data.status,'SAVED');assert.equal(saved.data.onlineJourney.summary.totalMinutes,30);assert.equal(routeCalls,before);
 const repeated=await post(a,'/api/trips/save',{reviewToken:review.data.reviewToken});assert.equal(repeated.data.created,false);assert.equal(repeated.data.versionId,saved.data.versionId);
 const raw=JSON.stringify(db.prepare('SELECT * FROM TRIP_VERSION WHERE user_id=?').all(id(a)));assert.equal(raw.includes('controlled guide'),false);assert.equal(raw.includes('planReceipt'),false);assert.equal(raw.includes('queriedAt'),false);
});
test('save and adopt reject cross-account, expired and pre-call changed conditions',async()=>{
 const a=await user(),b=await user(),p=await generated(a);
 await assert.rejects(()=>trips.saveTrip(id(b),{planReceipt:p.planReceipt}),e=>e.code===4001);
 const oldNow=Date.now;try{const expired=oldNow()+31*60000;Date.now=()=>expired;await assert.rejects(()=>trips.saveTrip(id(a),{planReceipt:p.planReceipt}),e=>e.code===4001)}finally{Date.now=oldNow}
 cond.updatePreference(id(a),{partySize:2,departTime:'11:00'});cond.confirmPreference(id(a));await assert.rejects(()=>trips.saveTrip(id(a),{planReceipt:p.planReceipt}),e=>e.code===4001);assert.equal(trips.listTrips(id(a)).length,0);
});
test('preview compares displayed 23 to 30, leaves conditions unchanged; adopt and undo have guarded explicit effects',async()=>{
 const a=await user({mustVisit:['A','B'],avoidVisit:['COUPLE']}),p=await generated(a),before=cond.getConfirmedPreference(id(a));assert.equal(p.summary.totalMinutes,23);seconds=600;
 const r=await post(a,'/api/plan/recompute',{basePlanReceipt:p.planReceipt,addAvoid:['A']});assert.equal(r.code,0);assert.equal(r.data.before.summary.totalMinutes,23);assert.equal(r.data.after.summary.totalMinutes,30);assert.ok(r.data.changes.some(c=>c.includes('+7')));assert.deepEqual(cond.getConfirmedPreference(id(a)),before);
 const adopted=await post(a,'/api/plan/adopt',{proposalToken:r.data.proposalToken});assert.equal(adopted.code,0);assert.deepEqual(adopted.data.after.activities.map(a=>a.attractionId),['B']);assert.deepEqual(cond.getConfirmedPreference(id(a)).avoidVisit,['COUPLE','A']);assert.ok(adopted.data.after.planReceipt);
 const adoptionStorage=JSON.stringify(db.prepare('SELECT * FROM PLAN_ADOPTION WHERE user_id=?').all(id(a)));assert.equal(adoptionStorage.includes('controlled guide'),false);assert.equal(adoptionStorage.includes(r.data.proposalToken),false);assert.equal(adoptionStorage.includes('seconds'),false);
 const afterFirst=cond.getConfirmedPreference(id(a));const replay=await post(a,'/api/plan/adopt',{proposalToken:r.data.proposalToken});assert.equal(replay.code,0);assert.equal(replay.data.undoToken,adopted.data.undoToken);assert.equal(replay.data.planReceipt,adopted.data.planReceipt);assert.deepEqual(cond.getConfirmedPreference(id(a)),afterFirst);
 const undo=await post(a,'/api/plan/undo',{undoToken:adopted.data.undoToken,basePlanReceipt:adopted.data.planReceipt});assert.equal(undo.code,0);assert.deepEqual(undo.data.after.activities.map(a=>a.attractionId),['A','B']);assert.deepEqual(cond.getConfirmedPreference(id(a)).mustVisit,['A','B']);
 const redo=await post(a,'/api/plan/undo',{undoToken:adopted.data.undoToken,basePlanReceipt:undo.data.planReceipt});assert.equal(redo.code,4001);
});
test('unadopted proposal cancellation has no persisted mutation and another condition edit blocks adoption',async()=>{
 const a=await user({mustVisit:['A','B'],avoidVisit:['COUPLE']}),p=await generated(a),before=cond.getConfirmedPreference(id(a));
 const r=await plan.recomputeItinerary(id(a),{basePlanReceipt:p.planReceipt,addAvoid:['A']});assert.deepEqual(cond.getConfirmedPreference(id(a)),before);
 cond.updatePreference(id(a),{budgetAmount:80});cond.confirmPreference(id(a));const current=cond.getConfirmedPreference(id(a));
 const adopted=await post(a,'/api/plan/adopt',{proposalToken:r.proposalToken});assert.equal(adopted.code,4001);assert.deepEqual(cond.getConfirmedPreference(id(a)),current);
});
test('a newly infeasible quote returns actual hard conflicts and never offers a commit token',async()=>{
 const a=await user({durationLimit:40}),p=await generated(a);seconds=1800;const r=await post(a,'/api/trips/save',{planReceipt:p.planReceipt});assert.equal(r.code,0);assert.equal(r.data.status,'REVIEW_REQUIRED');assert.equal(r.data.canSave,false);assert.equal(r.data.reviewToken,undefined);assert.ok(r.data.refreshedPlan.validation.violations.some(v=>v.code==='TIME_LIMIT_EXCEEDED'));assert.equal(trips.listTrips(id(a)).length,0);
});
test('AMap transit keeps a low-walk candidate needed for the later leg, with real adapter and production planner',async()=>{
 const a=await user({allowedModes:['BUS'],walkLimit:150}),pref=cond.getConfirmedPreference(id(a));
 const original=global.fetch;global.fetch=async url=>{const u=new URL(url);assert.equal(u.hostname,'controlled.invalid');const first=u.searchParams.get('origin').endsWith('22.260000')||u.searchParams.get('origin').endsWith('22.26');
  const t=(s,w)=>({cost:{duration:String(s),transit_fee:'2'},distance:'1000',walking_distance:String(w),segments:[{bus:{buslines:[{name:'受控公交',departure_stop:{name:'甲'},arrival_stop:{name:'乙'},distance:'900'}]}}]});
  return{ok:true,json:async()=>({status:'1',route:{transits:first?[t(60,100),t(120,20)]:[t(60,100)]}})};};
 try{const provider=new AmapMapProvider(new LocalMapProvider(),{apiKey:'controlled',baseUrl:'https://controlled.invalid'});const p=await plan.generateFromPreference(pref,{provider});assert.equal(p.status,'OK');assert.equal(p.validation.metrics.walkMeters,120);assert.equal(p.summary.totalMinutes,13)}finally{global.fetch=original}
});
test('origin and destination are not optional intermediate stops; explicit endpoint stays occur once at their proper ends',async()=>{
 const a=await user({mustVisit:['A'],avoidVisit:['B','COUPLE']}),p=await generated(a);assert.deepEqual(p.activities.map(a=>a.attractionId),['A']);
 cond.updatePreference(id(a),{mustVisit:['D','A','O']});cond.confirmPreference(id(a));const before=routeCalls;const endpoints=await plan.generateItinerary(id(a));assert.deepEqual(endpoints.activities.map(a=>a.attractionId),['O','A','D']);assert.equal(endpoints.legs[0].seconds,0);assert.equal(endpoints.legs.at(-1).seconds,0);assert.ok(routeCalls-before<=2);
});
test('POI words and facts do not mutate unrelated user scalars while explicit corrections still work',async()=>{
 const a=await user(),before=cond.getPreference(id(a));const place=await handleMessage(id(a),'必去：珠海观光巴士（情侣路线）');assert.equal(place.preference.partySize,4);
 const facts=await handleMessage(id(a),'甲景点距离起点2公里，打车大概20元，博物馆下午3点关门');for(const k of ['walkLimit','budgetAmount','departTime'])assert.equal(facts.preference[k],before[k]);
 const corrections=await handleMessage(id(a),'我们3个人，步行最多2公里，全程预算20元，下午3点出发');assert.equal(corrections.preference.partySize,3);assert.equal(corrections.preference.walkLimit,2000);assert.equal(corrections.preference.budgetAmount,20);assert.equal(corrections.preference.departTime,'15:00');
});
test('adoption rejects catalog price changes instead of committing an unseen quote',async()=>{
 const a=await user({mustVisit:['A','B'],avoidVisit:['COUPLE']}),p=await generated(a),r=await plan.recomputeItinerary(id(a),{basePlanReceipt:p.planReceipt,addAvoid:['A']}),before=cond.getConfirmedPreference(id(a));
 const previous=db.prepare('SELECT fee_info FROM ATTRACTION WHERE attraction_id=?').get('B').fee_info;
 db.prepare('UPDATE ATTRACTION SET fee_info=? WHERE attraction_id=?').run(JSON.stringify({state:'KNOWN',amount:3,scope:'PER_PERSON'}),'B');
 try{await assert.rejects(async()=>plan.adoptItinerary(id(a),{proposalToken:r.proposalToken}),e=>e.code===4001);assert.deepEqual(cond.getConfirmedPreference(id(a)),before)}finally{db.prepare('UPDATE ATTRACTION SET fee_info=? WHERE attraction_id=?').run(previous,'B')}
});
test('save rejects a condition change occurring during its fresh provider query',async()=>{
 const a=await user(),p=await generated(a),original=mapProvider.routeTime;let changed=false;
 mapProvider.routeTime=async(...args)=>{if(!changed){changed=true;cond.updatePreference(id(a),{budgetAmount:80});cond.confirmPreference(id(a))}return {...await original(...args),seconds:600}};
 try{await assert.rejects(()=>trips.saveTrip(id(a),{planReceipt:p.planReceipt}),e=>e.code===4001);assert.equal(trips.listTrips(id(a)).length,0)}finally{mapProvider.routeTime=original}
});
test('client-held signed payloads have bounded decompression and structural validation before mutations',async()=>{
 const a=await user(),before=routeCalls;
 const tokenFor=payload=>{const body=deflateRawSync(Buffer.from(payload)).toString('base64url');return body+'.'+createHmac('sha256',process.env.JWT_SECRET).update('askway-plan-v1.'+body).digest('base64url')};
 const {conditionKey}=await import('../dist/modules/planner/receipt.js');
 for(const token of [tokenFor(' '.repeat(900*1024)),tokenFor(JSON.stringify({purpose:'plan',userId:id(a),condition:conditionKey(cond.getConfirmedPreference(id(a))),expiresAt:Date.now()+60000,data:{plan:null}}))]){
   const r=await post(a,'/api/trips/save',{planReceipt:token});assert.equal(r.code,4001);assert.equal(r.data.reason,'PLAN_REGENERATION_REQUIRED');
 }
 assert.equal(routeCalls,before);assert.equal(trips.listTrips(id(a)).length,0);
});
test('review acceptance stays idempotent with the original expected version, while an unrelated selection conflicts',async()=>{
 const a=await user(),p=await generated(a);seconds=600;const r=await trips.saveTrip(id(a),{planReceipt:p.planReceipt,expectedVersionNo:0});
 const saved=await trips.saveTrip(id(a),{reviewToken:r.reviewToken,expectedVersionNo:0});assert.equal(saved.status,'SAVED');
 const repeat=await trips.saveTrip(id(a),{reviewToken:r.reviewToken,expectedVersionNo:0});assert.equal(repeat.created,false);assert.equal(repeat.versionId,saved.versionId);
 cond.updatePreference(id(a),{mustVisit:['B'],avoidVisit:['A','COUPLE']});cond.confirmPreference(id(a));const different=await generated(a);
 await assert.rejects(()=>trips.saveTrip(id(a),{planReceipt:different.planReceipt,expectedVersionNo:0}),e=>e.code===4001&&e.reason==='VERSION_CONFLICT');
});
test('adding the departure attraction as an explicit visit keeps it first and unrelated stops in order',async()=>{
 const a=await user({mustVisit:['A','B'],avoidVisit:['COUPLE']}),p=await generated(a);
 const preview=await plan.recomputeItinerary(id(a),{basePlanReceipt:p.planReceipt,addMust:['O']});
 assert.deepEqual(preview.after.activities.map(a=>a.attractionId),['O','A','B']);assert.equal(preview.after.legs[0].noMovement,true);
 assert.deepEqual(cond.getConfirmedPreference(id(a)).mustVisit,['A','B']);
});
test('the original two 600m versus 50m transit alternatives use the valid 100m combination',async()=>{
 const a=await user({allowedModes:['BUS'],walkLimit:150}),pref=cond.getConfirmedPreference(id(a));const original=global.fetch;
 const t=(s,w)=>({cost:{duration:String(s),transit_fee:'2'},distance:'1000',walking_distance:String(w),segments:[{bus:{buslines:[{name:'受控公交',departure_stop:{name:'甲'},arrival_stop:{name:'乙'}}]}}]});
 global.fetch=async url=>{assert.equal(new URL(url).hostname,'controlled.invalid');return {ok:true,json:async()=>({status:'1',route:{transits:[t(60,600),t(120,50)]}})}};
 try{const provider=new AmapMapProvider(new LocalMapProvider(),{apiKey:'controlled',baseUrl:'https://controlled.invalid'});const p=await plan.generateFromPreference(pref,{provider});assert.equal(p.status,'OK');assert.equal(p.summary.totalMinutes,14);assert.equal(p.summary.walkMeters,100)}finally{global.fetch=original}
});
test('a catalog endpoint correction invalidates a pending saved quote without another online query',async()=>{
 const a=await user(),p=await generated(a);seconds=600;const review=await trips.saveTrip(id(a),{planReceipt:p.planReceipt});assert.equal(review.canSave,true);
 const old=db.prepare('SELECT lat FROM ATTRACTION WHERE attraction_id=?').get('O').lat;const beforeCalls=routeCalls;
 db.prepare('UPDATE ATTRACTION SET lat=? WHERE attraction_id=?').run(old+.001,'O');
 try{await assert.rejects(()=>trips.saveTrip(id(a),{reviewToken:review.reviewToken}),e=>e.code===4001);assert.equal(trips.listTrips(id(a)).length,0);assert.equal(routeCalls,beforeCalls)}finally{db.prepare('UPDATE ATTRACTION SET lat=? WHERE attraction_id=?').run(old,'O')}
});
test('an unconfirmed condition edit invalidates old receipts with a regeneration reason',async()=>{
 const a=await user(),p=await generated(a);cond.updatePreference(id(a),{partySize:2});
 const r=await post(a,'/api/trips/save',{planReceipt:p.planReceipt});assert.equal(r.code,4001);assert.equal(r.data.reason,'PLAN_REGENERATION_REQUIRED');
});
