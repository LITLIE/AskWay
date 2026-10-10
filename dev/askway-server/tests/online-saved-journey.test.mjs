import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const scratch=resolve(fileURLToPath(new URL('../../../../',import.meta.url)),'.agent_tmp/askway-v03/online-save');
mkdirSync(scratch,{recursive:true});const run=mkdtempSync(resolve(scratch,'test-'));
Object.assign(process.env,{DB_PATH:resolve(run,'test.db'),TEMP:run,TMP:run,MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LOG_LEVEL:'silent',JWT_SECRET:'test-only-online-saved-selection',NODE_ENV:'test'});
const {getDb,closeDatabase}=await import('../dist/db/index.js');
const {register}=await import('../dist/modules/auth/service.js');
const {updatePreference,confirmPreference}=await import('../dist/modules/condition/service.js');
const rawService=await import('../dist/modules/tripplan/service.js');
const {saveSelection}=await import('./helpers/receipt-flow.mjs');
const service={...rawService,saveTrip:saveSelection};
const db=getDb();
for(const [id,lat] of [['LIVE-A',22.26],['LIVE-B',22.36]])db.prepare('INSERT INTO ATTRACTION(attraction_id,name,lat,lng,stay_duration_min,open_info,fee_info,bus_reachable) VALUES(?,?,?,?,?,?,?,?)').run(id,id,lat,113.57,10,JSON.stringify({state:'KNOWN',windows:[{start:'00:00',end:'24:00'}]}),JSON.stringify({state:'KNOWN',amount:0}),1);
let n=0;
async function user(){const s=await register('online-save-'+(++n),'test-password','测试');updatePreference(s.user.userId,{tripDate:'2026-10-11',departTime:'09:00',durationLimit:40,origin:'LIVE-A',destination:'LIVE-B',partySize:1,mustVisit:['LIVE-A'],avoidVisit:['LIVE-B'],allowedModes:['WALK'],budgetScope:'PER_GROUP',budgetAmount:100,walkLimit:50000});confirmPreference(s.user.userId);return s.user.userId}
const selection=()=>[{seq:1,attractionId:'LIVE-A',attractionName:'forged',stayDurationMin:0,estFee:0,legRouteTime:0,legMeters:0,legMode:'WALK',legSource:'amap',plannedArrive:null,plannedLeave:null,reason:'client'}];
function provider(seconds=60){return{kind:'amap',isOnline:()=>true,routeTime:async(_a,_b,mode)=>({seconds,meters:100,walkingMeters:100,mode,source:'amap',polyline:'provider-private-geometry',steps:[{instruction:'provider-private-instruction',road:'private',distanceMeters:100,durationSeconds:seconds}],queriedAt:new Date().toISOString()}),geocode:async()=>null}}
after(()=>{closeDatabase();rmSync(run,{recursive:true,force:true})});
test('an online-valid selection saves despite longer offline reference and does not persist provider data',async()=>{
 const id=await user();const saved=await service.saveTrip(id,{activities:selection(),destinationLegMode:'WALK',provider:provider()});
 const detail=service.getTripById(id,saved.versionId);assert.equal(saved.onlineJourney.validation.passed,true);assert.equal(saved.onlineJourney.summary.totalMinutes,11);
 assert.equal(detail.version.summary.onlineRefreshRequired,true);assert.equal(detail.validation.passed,false);
 const rows=JSON.stringify(db.prepare('SELECT * FROM TRIP_VERSION WHERE version_id=?').get(saved.versionId));
 assert.equal(rows.includes('provider-private'),false);assert.equal(rows.includes('queriedAt'),false);
 assert.equal(detail.activities[0].stayDurationMin,10);assert.ok(detail.warnings.some(x=>x.includes('离线')));
});
test('fresh online view preserves owned baseline, activity identity and stored rows',async()=>{
 const id=await user();const saved=await service.saveTrip(id,{activities:selection(),destinationLegMode:'WALK',provider:provider()});
 const baseline=service.getTripById(id,saved.versionId);const before=JSON.stringify(db.prepare('SELECT * FROM TRIP_VERSION WHERE version_id=?').get(saved.versionId));
 const refreshed=await service.refreshTripRoutes(id,saved.versionId,{provider:provider(120)});
 assert.deepEqual(refreshed.activities,baseline.activities);assert.equal(refreshed.onlineStatus,'available');
 assert.equal(refreshed.onlineJourney.summary.totalMinutes,12);assert.equal(refreshed.onlineJourney.activities[0].activityId,baseline.activities[0].activityId);
 assert.equal(JSON.stringify(db.prepare('SELECT * FROM TRIP_VERSION WHERE version_id=?').get(saved.versionId)),before);
});
test('failed fresh route query preserves the saved version with explicit unavailable status',async()=>{
 const id=await user();const saved=await service.saveTrip(id,{activities:selection(),destinationLegMode:'WALK',provider:provider()});
 const unavailable=provider();unavailable.routeTime=async()=>{throw Error('network unavailable')};
 const result=await service.refreshTripRoutes(id,saved.versionId,{provider:unavailable});
 assert.equal(result.version.versionId,saved.versionId);assert.equal(result.onlineJourney,undefined);assert.equal(result.onlineStatus,'unavailable');
 assert.ok(result.warnings.some(w=>w.includes('在线')));
});
test('foreign owner cannot use route-refresh to inspect saved selections',async()=>{
 const id=await user();const saved=await service.saveTrip(id,{activities:selection(),destinationLegMode:'WALK',provider:provider()});
 const other=await user();let calls=0;const p=provider();p.routeTime=async()=>{calls++;throw Error('must not query')};
 await assert.rejects(()=>service.refreshTripRoutes(other,saved.versionId,{provider:p}),e=>e.code===1003);assert.equal(calls,0);
});
test('authoritative online hard conflicts cannot be bypassed with forged client zero metrics',async()=>{
 const id=await user();await assert.rejects(()=>service.saveTrip(id,{activities:selection(),destinationLegMode:'WALK',provider:provider(3600)}),e=>e.code===3001);
 assert.equal(db.prepare('SELECT count(*) AS count FROM TRIP_VERSION WHERE user_id=?').get(id).count,0);
});
test('unbuildable offline reference retains only owned selection and remains idempotent',async()=>{
 const id=await user();updatePreference(id,{mustVisit:['LIVE-A','LIVE-B'],avoidVisit:[]});confirmPreference(id);
 db.prepare('UPDATE ATTRACTION SET open_info=? WHERE attraction_id=?').run(JSON.stringify({state:'KNOWN',windows:[{start:'09:00',end:'10:00'}]}),'LIVE-B');
 try {
  const activities=[...selection(),{...selection()[0],seq:2,attractionId:'LIVE-B'}];
  const saved=await service.saveTrip(id,{activities,destinationLegMode:'WALK',provider:provider()});
  const detail=service.getTripById(id,saved.versionId);assert.equal(detail.version.summary.routeSnapshotKind,'SELECTION_ONLY');assert.equal(detail.routeComplete,false);assert.deepEqual(detail.legs,[]);
  assert.equal(detail.activities[1].plannedArrive,null);
  const repeated=await service.saveTrip(id,{activities,destinationLegMode:'WALK',provider:provider()});assert.equal(repeated.created,false);
  assert.equal(JSON.stringify(detail).includes('provider-private'),false);
 } finally { db.prepare('UPDATE ATTRACTION SET open_info=? WHERE attraction_id=?').run(JSON.stringify({state:'KNOWN',windows:[{start:'00:00',end:'24:00'}]}),'LIVE-B'); }
});
