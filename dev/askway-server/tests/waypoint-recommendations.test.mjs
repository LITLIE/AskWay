import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
process.env.DB_PATH=resolve(fileURLToPath(new URL('../../../../',import.meta.url)),'.agent_tmp/askway-g4/recommendations-unused.db');
Object.assign(process.env,{NODE_ENV:'test',MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LOG_LEVEL:'silent',JWT_SECRET:'g4-recommendation-disposable-0123456789'});
const fixture=JSON.parse(readFileSync(new URL('../../fixtures/route-stops.json',import.meta.url),'utf8'));
const rows=id=>structuredClone(fixture.cases.find(c=>c.id===id).routeStops);
// Load lazily so missing behavior is reported as an assertion, with no accidental DB import.
const module=await import('../dist/modules/planner/waypoint-recommendations.js').catch(()=>({}));
test('G4-03 insertion retains O,A,B,D and inserts only into the bound A,B interval',()=>{
 assert.equal(typeof module.insertSuggestion,'function','G4 insertion must exist');
 const base=rows('web-two'),before=structuredClone(base),suggestion={stageIndex:1,afterStopId:base[1].stopId,beforeStopId:base[2].stopId,stop:{...base[1],stopId:'g4-s',name:'独立自有建议',source:'LIBRARY',attractionId:'g4-owned',stayMinutes:0,coord:{lat:22.224,lng:113.324}}};
 const inserted=module.insertSuggestion(base,suggestion);assert.deepEqual(inserted.map(s=>s.stopId),[base[0].stopId,base[1].stopId,'g4-s',base[2].stopId,base[3].stopId]);assert.deepEqual(base,before);
 for(const patch of [{beforeStopId:base[3].stopId},{stageIndex:0},{afterStopId:'fake'},{stop:{...suggestion.stop,stopId:base[1].stopId}}])assert.throws(()=>module.insertSuggestion(base,{...suggestion,...patch}));
 assert.throws(()=>module.insertSuggestion(rows('five'),{...suggestion,stageIndex:0,afterStopId:rows('five')[0].stopId,beforeStopId:rows('five')[1].stopId}));
});
test('G4-02 recommendation builder is present and separate from the main planner',()=>assert.equal(typeof module.buildWaypointSuggestions,'function'));
const pref=(id='zero')=>({prefId:'P-g4',userId:'U-g4',status:'CONFIRMED',updatedAt:'2026-11-09T00:00:00.000Z',createdAt:'2026-11-09T00:00:00.000Z',fieldStates:{},tripDate:'2026-11-09',departTime:'08:00',durationLimit:600,partySize:1,budgetScope:'PER_GROUP',budgetAmount:1000,walkLimit:100000,allowedModes:['WALK'],mustVisit:[],avoidVisit:[],petNeed:false,origin:rows(id)[0].name,destination:rows(id).at(-1).name,routeStops:rows(id),waypointMode:'MIXED'});
const fact=(id,n)=>({attractionId:id,name:`合成自有地点${id}`,lat:22.205+n*.001,lng:113.305+n*.001,coordSystem:'GCJ02',stayDurationMin:20,openInfo:{state:'KNOWN',text:'合成全天',windows:[{start:'00:00',end:'24:00'}]},feeInfo:{state:'KNOWN',amount:0,text:'合成',scope:'PER_GROUP'},busReachable:true,busSchedule:{known:true},petPolicy:'ALLOWED',verifyStatus:'VERIFIED',sourceRefs:[],shadeNearby:true,coastlineSide:null});
const provider={kind:'local',isOnline:()=>false,routeTime:async(_a,_b,mode)=>({mode,source:'estimate',seconds:60,meters:100,walkingMeters:100}),geocode:async()=>null,poiSearch:async()=>[]};
test('G4-02 0/1/3 self-owned recommendations report full trial deltas with one deadline and no condition mutation',async()=>{
 assert.equal(typeof module.buildWaypointSuggestions,'function');
 const {generateFromPreference}=await import('../dist/modules/planner/service.js');
 for(const n of [0,1,20]){
  const p=pref(),original=structuredClone(p),base=await generateFromPreference(p,{provider,attractions:[]}),facts=Array.from({length:n},(_,i)=>fact(`owned-${i}`,i));let attempts=0;const deadlines=[];
  const result=await module.buildWaypointSuggestions(p,base,facts,Date.now()+5000,async(next,options)=>{attempts++;deadlines.push(options.deadlineMs);return generateFromPreference(next,{...options,provider,attractions:facts})});
  assert.equal(result.items.length,Math.min(3,n));assert.ok(attempts<=3);assert.ok(result.coarseCandidates<=12);assert.ok(new Set(deadlines).size<=1);assert.deepEqual(p,original);
  if(!n)assert.ok(result.reasons.includes('NO_CANDIDATE'));
  for(const s of result.items){assert.equal(s.stop.source,'LIBRARY');assert.equal(s.stop.verified,false);assert.equal(s.stop.stayMinutes,0);assert.ok(s.reason);assert.equal(s.afterStopId,p.routeStops[0].stopId);assert.equal(s.beforeStopId,p.routeStops[1].stopId);
   const next={...p,routeStops:module.insertSuggestion(p.routeStops,s)},trial=await generateFromPreference(next,{provider,attractions:facts});assert.equal(s.deltaMinutes,trial.summary.totalMinutes-base.summary.totalMinutes);assert.equal(s.estimated,true);
  }
 }
});
test('G4-04 quota, excluded catalog identities, mandatory conflict and timeout produce truthful zero/partial',async()=>{
 assert.equal(typeof module.buildWaypointSuggestions,'function');const {generateFromPreference}=await import('../dist/modules/planner/service.js');
 const p=pref(),base=await generateFromPreference(p,{provider,attractions:[]}),facts=[fact('one',1)];
 const full=pref('five');assert.ok((await module.buildWaypointSuggestions(full,base,facts,Date.now()+5000,()=>{throw Error('No trials at quota')})).reasons.includes('LIMIT_REACHED'));
 const avoid={...p,avoidVisit:['one']};assert.equal((await module.buildWaypointSuggestions(avoid,base,facts,Date.now()+5000,()=>{throw Error('Avoided fact must not be tried')})).items.length,0);
 const avoidByName={...p,avoidVisit:[facts[0].name]};assert.equal((await module.buildWaypointSuggestions(avoidByName,base,facts,Date.now()+5000,()=>{throw Error('Legacy avoided name must not be tried')})).attemptedTrials,0);
 const impossible={...p,mustVisit:['one'],durationLimit:1};const conflict=await module.buildWaypointSuggestions(impossible,base,[fact('one',1),fact('two',2)],Date.now()+5000,(next,o)=>generateFromPreference(next,{...o,provider,attractions:facts}));assert.equal(conflict.items.length,0);assert.ok(conflict.reasons.includes('CONSTRAINT_CONFLICT'));
 const expired=await module.buildWaypointSuggestions(p,base,facts,Date.now()-1,()=>{throw Error('Expired trial')} );assert.equal(expired.items.length,0);assert.ok(expired.reasons.includes('TIMEOUT'));
});
