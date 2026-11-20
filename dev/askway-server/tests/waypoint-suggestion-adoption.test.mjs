import test,{after} from 'node:test';import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';import {resolve} from 'node:path';import {fileURLToPath} from 'node:url';
const workspace=resolve(fileURLToPath(new URL('../../../../',import.meta.url))),parent=resolve(workspace,'.agent_tmp/askway-g4/adoption-tests');mkdirSync(parent,{recursive:true});const run=mkdtempSync(resolve(parent,'run-'));
Object.assign(process.env,{DB_PATH:resolve(run,'isolated.db'),TEMP:run,TMP:run,NODE_ENV:'test',MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LOG_LEVEL:'silent',JWT_SECRET:'g4-adoption-disposable-0123456789012345'});
const {getDb,closeDatabase,resolveDbPath}=await import('../dist/db/index.js');assert.equal(resolveDbPath(),process.env.DB_PATH);
(await import('../dist/db/seed.js')).runSeed();
const {register}=await import('../dist/modules/auth/service.js'),cond=await import('../dist/modules/condition/service.js');
const planner=await import('../dist/modules/planner/service.js'),receipt=await import('../dist/modules/planner/receipt.js');
const {rebuildJourney}=await import('../dist/modules/planner/order.js'),{routeStopPoint}=await import('../dist/shared/route-stops.js');
const {validate}=await import('../dist/modules/validator/service.js'),{buildSummary}=await import('../dist/modules/planner/explain.js');
const {listAttractions}=await import('../dist/modules/content/service.js'),{mapProvider}=await import('../dist/modules/map/index.js');
const {createApp}=await import('../dist/app.js'),{recomputeSchema}=await import('../dist/shared/validation.js');
const fixtures=JSON.parse(readFileSync(new URL('../../fixtures/route-stops.json',import.meta.url),'utf8'));
const old={kind:mapProvider.kind,isOnline:mapProvider.isOnline,routeTime:mapProvider.routeTime,poiAround:mapProvider.poiAround};let around=0,routeCalls=0;
mapProvider.kind='amap';mapProvider.isOnline=()=>true;mapProvider.routeTime=async(_a,_b,mode)=>{routeCalls++;return {mode,seconds:60,meters:100,walkingMeters:100,source:'amap',geometryQuality:'NONE',geometrySegments:[],gaps:[],fare:{amount:0,scope:'PER_GROUP',source:'amap'}}};mapProvider.poiAround=async()=>{around++;throw Error('Suggestions must not use around')};
const server=createApp().listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const origin=`http://127.0.0.1:${server.address().port}`;
const request=async(path,body,token)=>{const response=await fetch(origin+path,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body)});return {http:response.status,...await response.json()}};
let count=0;
async function scenario(mode='MIXED',lifetime=900000){
 const auth=await register(`g4_api_${++count}`,'password','合成测试'),all=listAttractions(),routeStops=structuredClone(fixtures.cases.find(c=>c.id==='web-two').routeStops);
 cond.updatePreference(auth.user.userId,{routeStops,waypointMode:mode,tripDate:'2026-11-09',departTime:'08:00',durationLimit:600,partySize:1,budgetScope:'PER_GROUP',budgetAmount:1000,walkLimit:100000,allowedModes:['WALK'],avoidVisit:all.slice(3).map(a=>a.attractionId)});
 const pref=cond.confirmPreference(auth.user.userId).preference;
 const journey=await rebuildJourney(pref,[],routeStopPoint(routeStops[0]),routeStopPoint(routeStops.at(-1)),mapProvider,[],Date.now()+5000,all),validation=validate(journey.activities,pref,{...journey,attractions:all});assert.equal(validation.passed,true);
 const base={...journey,status:'OK',validation,summary:buildSummary(journey.activities,validation,journey.legs,routeStops),explanations:[],warnings:[],adjustments:[],estimated:true};
 const basePlanReceipt=receipt.signTicket('plan',auth.user.userId,pref,{plan:base},lifetime);
 return {auth,pref,base,basePlanReceipt};
}
after(async()=>{await new Promise(r=>server.close(r));Object.assign(mapProvider,old);closeDatabase();rmSync(run,{recursive:true,force:true});});
test('G4-02/03/05/06/07 real HTTP suggestions -> preview -> adopt replay -> proof save -> undo replay',async()=>{
 const s=await scenario(),user=s.auth.user.userId;
 const response=await request('/api/plan/waypoint-suggestions',{basePlanReceipt:s.basePlanReceipt},s.auth.token);assert.equal(response.http,200);assert.equal(response.code,0);assert.ok(response.data.items.length>=1&&response.data.items.length<=3);assert.deepEqual(cond.getConfirmedPreference(user),s.pref);assert.equal(around,0);
 const set=response.data,first=set.items[0],waypointSuggestion={suggestionSetId:set.suggestionSetId,suggestionId:first.suggestionId};
 const preview=await request('/api/plan/recompute',{basePlanReceipt:s.basePlanReceipt,waypointSuggestion},s.auth.token);assert.equal(preview.code,0);assert.ok(preview.data.proposalToken);assert.deepEqual(cond.getConfirmedPreference(user),s.pref);assert.equal(preview.data.after.routeStops[first.stageIndex+1].stopId,first.stop.stopId);assert.equal(preview.data.after.waypointMode,'MIXED');
 const adopted=await request('/api/plan/adopt',{proposalToken:preview.data.proposalToken},s.auth.token);assert.equal(adopted.code,0);
 const again=await request('/api/plan/adopt',{proposalToken:preview.data.proposalToken},s.auth.token);assert.deepEqual(again.data,adopted.data);assert.equal(cond.getConfirmedPreference(user).routeStops[first.stageIndex+1].stopId,first.stop.stopId);
 assert.equal((await request('/api/plan/recompute',{basePlanReceipt:adopted.data.planReceipt,waypointSuggestion},s.auth.token)).code,4001);
 let saved=await request('/api/trips/save',{planReceipt:adopted.data.planReceipt},s.auth.token);if(saved.data?.status==='REVIEW_REQUIRED')saved=await request('/api/trips/save',{reviewToken:saved.data.reviewToken},s.auth.token);assert.equal(saved.code,0);assert.equal(saved.data.status,'SAVED');
 const row=getDb().prepare('SELECT journey_snapshot,confirmed_pref_snapshot FROM TRIP_VERSION WHERE version_id=?').get(saved.data.versionId);assert.equal(JSON.parse(row.journey_snapshot).waypointMode,'MIXED');assert.equal(JSON.parse(row.journey_snapshot).routeStops[first.stageIndex+1].stopId,first.stop.stopId);
 for(const sentinel of [set.suggestionSetId,first.suggestionId,first.reason,'waypointSuggestion','alongRouteContext','geometrySegments','reminder'])assert.equal(JSON.stringify(row).includes(sentinel),false);
 const undoBody={undoToken:adopted.data.undoToken,basePlanReceipt:adopted.data.planReceipt},undo=await request('/api/plan/undo',undoBody,s.auth.token),undoAgain=await request('/api/plan/undo',undoBody,s.auth.token);assert.equal(undo.code,0);assert.deepEqual(undoAgain.data,undo.data);assert.deepEqual(undo.data.after.routeStops,s.pref.routeStops);assert.deepEqual(cond.getConfirmedPreference(user).routeStops,s.pref.routeStops);assert.equal(around,0);
});
test('G4-06 strict API rejects client facts, missing auth, wrong owner, mode and expired base receipt',async()=>{
 const s=await scenario(),other=await scenario();
 assert.equal((await request('/api/plan/waypoint-suggestions',{basePlanReceipt:s.basePlanReceipt},null)).http,401);
 assert.equal((await request('/api/plan/waypoint-suggestions',{basePlanReceipt:s.basePlanReceipt,candidates:[{name:'untrusted'}]},s.auth.token)).http,400);
 assert.equal((await request('/api/plan/waypoint-suggestions',{basePlanReceipt:s.basePlanReceipt},other.auth.token)).code,4001);
 const manual=await scenario('MANUAL');assert.equal((await request('/api/plan/waypoint-suggestions',{basePlanReceipt:manual.basePlanReceipt},manual.auth.token)).code,1001);
 const short=await scenario('AUTO',50),set=await request('/api/plan/waypoint-suggestions',{basePlanReceipt:short.basePlanReceipt},short.auth.token);assert.equal(set.code,0);assert.ok(Date.parse(set.data.expiresAt)<=Date.now()+50);await new Promise(r=>setTimeout(r,55));assert.equal((await request('/api/plan/waypoint-suggestions',{basePlanReceipt:short.basePlanReceipt},short.auth.token)).code,4001);
});
test('G4-06 suggestion intent is exclusive with every other modification',()=>{
 const base={basePlanReceipt:'proof',waypointSuggestion:{suggestionSetId:'set',suggestionId:'item'}};
 assert.equal(recomputeSchema.safeParse(base).success,true);
 for(const patch of [{addMust:[]},{addAvoid:[]},{removeMust:[]},{removeAvoid:[]},{replace:{fromAttractionId:'a',toAttractionId:'b'}},{routeSelection:{legSeq:1,routeId:'r'}},{routeSelections:[{legSeq:1,routeId:'r'}]},{routeRefresh:{legSeq:1}},{destinationLegMode:'WALK'}])assert.equal(recomputeSchema.safeParse({...base,...patch}).success,false);
 assert.equal(recomputeSchema.safeParse({...base,waypointSuggestion:{...base.waypointSuggestion,stop:{name:'forged'}}}).success,false);
});
test('G4-06 a consumed/evicted session rejects an unadopted signed proposal and condition changes reject old IDs',async()=>{
 const {waypointSuggestionStore}=await import('../dist/modules/planner/waypoint-suggestion-store.js');
 const s=await scenario(),set=await planner.waypointSuggestions(s.auth.user.userId,s.basePlanReceipt),waypointSuggestion={suggestionSetId:set.suggestionSetId,suggestionId:set.items[0].suggestionId};
 const preview=await planner.recomputeItinerary(s.auth.user.userId,{basePlanReceipt:s.basePlanReceipt,waypointSuggestion});waypointSuggestionStore.invalidate(s.auth.user.userId);
 assert.throws(()=>planner.adoptItinerary(s.auth.user.userId,{proposalToken:preview.proposalToken}),e=>e.code===4001);assert.deepEqual(cond.getConfirmedPreference(s.auth.user.userId),s.pref);
 cond.updatePreference(s.auth.user.userId,{budgetAmount:2000});cond.confirmPreference(s.auth.user.userId);
 await assert.rejects(()=>planner.recomputeItinerary(s.auth.user.userId,{basePlanReceipt:s.basePlanReceipt,waypointSuggestion}),e=>e.code===4001);
});
test('G4-06 a supplied stale comparison preference is rejected for suggestion preview',async()=>{
 const s=await scenario(),set=await planner.waypointSuggestions(s.auth.user.userId,s.basePlanReceipt),waypointSuggestion={suggestionSetId:set.suggestionSetId,suggestionId:set.items[0].suggestionId};
 await assert.rejects(()=>planner.recomputeItinerary(s.auth.user.userId,{basePlanReceipt:s.basePlanReceipt,waypointSuggestion,basePreference:{...s.pref,updatedAt:'stale-revision'}}),e=>e.code===4001);
});
test('G4-12 a pending recommendation does not acquire the shared save operation lock',async()=>{
 const {withOperationLimit}=await import('../dist/shared/resource-limits.js');const s=await scenario();
 const saved=mapProvider.routeTime;let release;const gate=new Promise(r=>release=r);let started=false;
 mapProvider.routeTime=async(...args)=>{started=true;await gate;return saved(...args)};
 const task=planner.waypointSuggestions(s.auth.user.userId,s.basePlanReceipt);
 try{while(!started)await new Promise(r=>setTimeout(r,1));
  const allowed=await Promise.race([withOperationLimit(s.auth.user.userId,async()=>true),new Promise(r=>setTimeout(()=>r(false),100))]);assert.equal(allowed,true);
 }finally{release();await task;mapProvider.routeTime=saved;}
});
test('G4-12 solve timeout retains the recommendation slot until underlying non-cooperative route promises end',async()=>{
 const s=await scenario('AUTO',1000),saved=mapProvider.routeTime;let release;const gate=new Promise(r=>release=r);let starts=0;
 mapProvider.routeTime=async(...args)=>{starts++;await gate;return saved(...args)};
 try{
  await assert.rejects(()=>planner.waypointSuggestions(s.auth.user.userId,s.basePlanReceipt),e=>e.code===4001);
  const endingStarts=starts;assert.ok(endingStarts>=1,'the first task must have actual provider work still pending');
  const {selectJourneyRoute}=await import('../dist/modules/planner/route-selection.js');
  const otherBase=selectJourneyRoute(s.pref,s.base,1,{mode:'WALK',seconds:120,meters:100,walkingMeters:100,source:'amap'},listAttractions());
  const longer=receipt.signTicket('plan',s.auth.user.userId,s.pref,{plan:otherBase},5000);
  await assert.rejects(()=>planner.waypointSuggestions(s.auth.user.userId,longer),e=>e.httpStatus===429 && e.code===1005);
  assert.equal(starts,endingStarts,'no route request from a second suggestion task may start while the first task is still ending');
 }finally{release();await new Promise(r=>setTimeout(r,10));mapProvider.routeTime=saved;}
});
test('G4-12 G4 suggestion preview/adopt/undo lineage inherits exhausted G3 6/3 budget',async()=>{
 const {AlongRoutePoiService}=await import('../dist/modules/map/along-route-service.js'),fixture=JSON.parse(readFileSync(new URL('../../fixtures/along-route-pois.json',import.meta.url),'utf8'));
 let calls=0,active=0,max=0;const service=new AlongRoutePoiService({kind:'amap',isOnline:()=>true,poiAround:async()=>{calls++;max=Math.max(max,++active);await new Promise(r=>setTimeout(r,5));active--;return {status:'ONLINE',items:[],pageLimited:true}}});
 // A valid six-anchor base leaves one waypoint slot; retain continuous synthetic geometry.
 const user='g4-lineage',base=structuredClone(fixture.sevenStop.journey);base.routeStops.splice(1,1);
 const ref=service.create(user,base,{receipt:'g4-base'});const queried=await service.query(user,ref);assert.equal(calls,6);assert.ok(max<=3);assert.equal(queried.coverage.attemptedRequests,6);
 service.rememberPreview(user,'g4-base','g4-proposal');const changed=structuredClone(base);changed.routeStops.splice(1,0,{...changed.routeStops[1],stopId:'g4-inserted',name:'自有建议新锚点',coord:{lat:22.271,lng:113.551},stayMinutes:0});assert.equal(changed.routeStops.length,7);
 const adopted=service.adopt(user,'g4-proposal',changed,{receipt:'g4-adopted',undoToken:'g4-undo'});assert.ok(adopted);assert.equal(adopted.contextId,ref.contextId);assert.equal((await service.query(user,adopted)).coverage.attemptedRequests,6);
 const undone=service.undo(user,'g4-undo',base,'g4-restored');assert.ok(undone);assert.equal((await service.query(user,undone)).coverage.attemptedRequests,6);assert.equal(calls,6);assert.ok(max<=3);
});
