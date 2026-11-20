import test,{after} from 'node:test';import assert from 'node:assert/strict';import {mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';import {resolve} from 'node:path';import {fileURLToPath} from 'node:url';
const workspace=resolve(fileURLToPath(new URL('../../../../',import.meta.url))),parent=resolve(workspace,'.agent_tmp/askway-route-stops/save');mkdirSync(parent,{recursive:true});const run=mkdtempSync(resolve(parent,'run-'));
Object.assign(process.env,{DB_PATH:resolve(run,'isolated.db'),TEMP:run,TMP:run,NODE_ENV:'test',MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LOG_LEVEL:'silent',JWT_SECRET:'route-stops-save-disposable-0123456789'});
const {getDb,closeDatabase,resolveDbPath}=await import('../dist/db/index.js');assert.equal(resolveDbPath(),process.env.DB_PATH);
const {runSeed}=await import('../dist/db/seed.js');runSeed();
const {register}=await import('../dist/modules/auth/service.js');const cond=await import('../dist/modules/condition/service.js');const planner=await import('../dist/modules/planner/service.js');const trips=await import('../dist/modules/tripplan/service.js');
const {listAttractions}=await import('../dist/modules/content/service.js');const {mapProvider}=await import('../dist/modules/map/index.js');const {receiptFor}=await import('../dist/modules/planner/receipt.js');
const {rebuildJourney}=await import('../dist/modules/planner/order.js');const {buildSummary}=await import('../dist/modules/planner/explain.js');const {validate}=await import('../dist/modules/validator/service.js');const {routeStopPoint}=await import('../dist/shared/route-stops.js');
const fixture=JSON.parse(readFileSync(new URL('../../fixtures/route-stops.json',import.meta.url),'utf8')),clone=x=>structuredClone(x),rows=id=>clone(fixture.cases.find(c=>c.id===id).routeStops);
let count=0;const user=async(id='web-two')=>{const u=(await register(`route_save_${++count}`,'password','合成测试')).user.userId;cond.updatePreference(u,{routeStops:rows(id),tripDate:'2026-11-05',departTime:'08:00',durationLimit:900,partySize:1,budgetAmount:99999,budgetScope:'PER_GROUP',walkLimit:100000,allowedModes:['WALK'],avoidVisit:listAttractions().map(a=>a.attractionId)});cond.confirmPreference(u);return u;};
const save=async(u,p,provider)=>{let r=await trips.saveTrip(u,{planReceipt:p.planReceipt,provider});if(r.status==='REVIEW_REQUIRED'){assert.equal(r.canSave,true);assert.equal(typeof r.reviewToken,'string');r=await trips.saveTrip(u,{reviewToken:r.reviewToken});}assert.equal(r.status,'SAVED');return r;};
after(()=>{closeDatabase();rmSync(run,{recursive:true,force:true});});
for(const c of fixture.cases)test(`external ${c.id} saves and reads all points without fake activities`,async()=>{
  const u=await user(c.id),p=await planner.generateItinerary(u),before=getDb().prepare('SELECT COUNT(*) n FROM ATTRACTION').get().n;
  const saved=await save(u,p),detail=trips.getTripById(u,saved.versionId);
  assert.deepEqual(detail.routeStops,c.routeStops);assert.equal(detail.waypointMode,'MANUAL');assert.equal(detail.activities.length,0);
  assert.equal(detail.stayEvents.reduce((n,e)=>n+e.stayMinutes,0),c.expected.userStayMinutes??0);
  assert.equal(getDb().prepare('SELECT COUNT(*) n FROM ATTRACTION').get().n,before);
  assert.equal(getDb().prepare('SELECT COUNT(*) n FROM TRIP_ACTIVITY WHERE version_id=?').get(saved.versionId).n,0);
});
test('lost save response retries identical proof without provider call or new version',async()=>{
  const u=await user(),p=await planner.generateItinerary(u),saved=await save(u,p);
  const r=await trips.saveTrip(u,{planReceipt:p.planReceipt,expectedVersionNo:0,provider:{...mapProvider,routeTime:async()=>{throw Error('Retry must recover committed result')}}});
  assert.equal(r.versionId,saved.versionId);assert.equal(r.created,false);assert.equal(trips.listTrips(u).length,1);
});
test('same selection fresh proof remains content-idempotent',async()=>{
  const u=await user(),p=await planner.generateItinerary(u),one=await save(u,p),two=await save(u,await planner.generateItinerary(u));
  assert.equal(two.versionId,one.versionId);assert.equal(two.created,false);
});
test('coordinate, waypoint order and stay changes invalidate old proof and create new versions',async()=>{
  const u=await user(),original=await planner.generateItinerary(u);let current=original;const first=await save(u,current);let expected=first.versionNo;
  for(const change of [s=>{[s[1],s[2]]=[s[2],s[1]]},s=>{s[1].coord.lng+=0.001},s=>{s[1].stayMinutes+=5}]){
    const next=clone(cond.getPreference(u).routeStops);change(next);cond.updatePreference(u,{routeStops:next});cond.confirmPreference(u);
    await assert.rejects(()=>trips.saveTrip(u,{planReceipt:current.planReceipt}),e=>e.code===4001);
    current=await planner.generateItinerary(u);const saved=await save(u,current);assert.equal(saved.created,true);assert.equal(saved.versionNo,++expected);
    assert.deepEqual(trips.getTripById(u,saved.versionId).routeStops,next);
  }
});
test('another account cannot read/save the selected external coordinates',async()=>{
  const u=await user(),v=await user(),p=await planner.generateItinerary(u),saved=await save(u,p);
  assert.throws(()=>trips.getTripById(v,saved.versionId),e=>e.code===1003);await assert.rejects(()=>trips.saveTrip(v,{planReceipt:p.planReceipt}),e=>e.code===4001);
});
test('online provider geometry, steps, POI fields and receipt stay out of every JSON column',async()=>{
  const u=await user('one'),p=cond.getConfirmedPreference(u),sentinel=fixture.supplierSentinel;
  const provider={...mapProvider,kind:'amap',isOnline:()=>true,routeTime:async(_a,_b,mode)=>({mode,seconds:60,meters:100,source:'amap',geometryQuality:'NONE',geometrySegments:[],steps:[{instruction:sentinel,road:sentinel,meters:100,distanceMeters:100,durationSeconds:60}],polyline:sentinel,poiId:sentinel,raw:{field:sentinel}})};
  const online=await planner.generateFromPreference(p,{provider});const saved=await save(u,online,provider);
  const row=getDb().prepare('SELECT summary,confirmed_pref_snapshot,journey_snapshot FROM TRIP_VERSION WHERE version_id=?').get(saved.versionId);
  const json=JSON.stringify(row);assert.equal(json.includes(sentinel),false);assert.equal(json.includes('planReceipt'),false);
  const snapshot=JSON.parse(row.journey_snapshot);assert.equal(snapshot.schema,2);assert.deepEqual(snapshot.routeStops,rows('one'));
  for(const leg of snapshot.legs)for(const forbidden of ['polyline','geometrySegments','gaps','steps','alternatives','roadSummary','routeId','poiId','raw'])assert.equal(forbidden in leg,false);
});
test('pure anchor route choice comparison/adopt/undo keeps order and recovers lost responses',async()=>{
  const u=await user('one'),p=cond.getConfirmedPreference(u);
  const provider={...mapProvider,kind:'amap',isOnline:()=>true,routeTime:async(_a,_b,mode)=>({routeId:'synthetic-a',label:'合成推荐',mode,seconds:60,meters:100,source:'amap',geometryQuality:'NONE',geometrySegments:[],alternatives:[{routeId:'synthetic-a',label:'合成推荐',mode,seconds:60,meters:100,source:'amap'},{routeId:'synthetic-b',label:'合成二',mode,seconds:120,meters:120,source:'amap'}]})};
  const before=await planner.generateFromPreference(p,{provider}),preview=await planner.recomputeItinerary(u,{basePlanReceipt:before.planReceipt,routeSelection:{legSeq:1,routeId:'synthetic-b'}});
  assert.deepEqual(preview.after.routeStops,p.routeStops);assert.equal(preview.after.summary.totalMinutes-before.summary.totalMinutes,1);
  const adopted=planner.adoptItinerary(u,{proposalToken:preview.proposalToken}),retry=planner.adoptItinerary(u,{proposalToken:preview.proposalToken});assert.equal(adopted.planReceipt,retry.planReceipt);
  const undoInput={undoToken:adopted.undoToken,basePlanReceipt:adopted.planReceipt},undone=await planner.undoRecomputeItinerary(u,undoInput),again=await planner.undoRecomputeItinerary(u,undoInput);
  assert.deepEqual(undone.after.routeStops,p.routeStops);assert.equal(undone.after.summary.totalMinutes,before.summary.totalMinutes);assert.equal(undone.planReceipt,again.planReceipt);
});
test('unvisited library waypoint remains eligible for saved traffic refresh',async()=>{
  const u=await user('one'),s=rows('one'),f=listAttractions()[0];s[1]={...s[1],name:f.name,coord:{lat:f.lat,lng:f.lng},source:'LIBRARY',attractionId:f.attractionId,stayMinutes:0};
  cond.updatePreference(u,{routeStops:s});cond.confirmPreference(u);const plan=await planner.generateItinerary(u),saved=await save(u,plan);let calls=0;
  const provider={...mapProvider,kind:'amap',isOnline:()=>true,routeTime:async(_a,_b,mode)=>{calls++;return {mode,source:'amap',seconds:60,meters:100,geometryQuality:'NONE',geometrySegments:[]};}};
  const detail=await trips.refreshTripRoutes(u,saved.versionId,{provider});assert.ok(calls>0);assert.equal(detail.onlineStatus,'available');assert.deepEqual(detail.onlineJourney.routeStops,s);
});
test('activity recomputation keeps unaffected manual leg modes by endpoint identity',async()=>{
  const u=await user('one'),a=listAttractions()[0],s=rows('one');s[0].coord={lat:a.lat-0.002,lng:a.lng-0.002};s[1].coord={lat:a.lat-0.001,lng:a.lng-0.001};s[1].stayMinutes=0;s[2].coord={lat:a.lat+0.001,lng:a.lng+0.001};
  cond.updatePreference(u,{routeStops:s,mustVisit:[a.attractionId],avoidVisit:listAttractions().filter(f=>f.attractionId!==a.attractionId).map(f=>f.attractionId),allowedModes:['WALK','BIKE','TAXI']});cond.confirmPreference(u);const p=cond.getConfirmedPreference(u);
  const provider={...mapProvider,routeTime:async(_a,_b,mode)=>({mode,source:'estimate',seconds:60,meters:100,walkingMeters:0})};
  const j=await rebuildJourney(p,[a],routeStopPoint(s[0]),routeStopPoint(s.at(-1)),provider,['BIKE','WALK','TAXI'],Date.now()+5000,listAttractions());const validation=validate(j.activities,p,{...j,attractions:listAttractions()});assert.equal(validation.passed,true);
  const before=receiptFor(p,{...j,status:'OK',validation,summary:buildSummary(j.activities,validation,j.legs),explanations:[],warnings:[],estimated:true,adjustments:[]});
  const preview=await planner.recomputeItinerary(u,{basePlanReceipt:before.planReceipt});assert.deepEqual(preview.after.legs.map(l=>l.mode),['BIKE','WALK','TAXI']);assert.deepEqual(preview.after.routeStops,s);
});
