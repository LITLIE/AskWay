/** Real v5 around on a server-generated seven-stop journey; only counts/statuses are archived. */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync } from 'node:fs';
import { resolve, dirname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { randomUUID, createHash } from 'node:crypto';
const project=resolve(dirname(fileURLToPath(import.meta.url)),'..'), workspace=resolve(project,'../..');
const mode=process.argv.find(arg=>arg.startsWith('--mode='))?.slice(7)||'WALK';assert.ok(['WALK','BIKE','BUS','DRIVE','TAXI'].includes(mode));
const evidence=resolve(project,process.env.ASKWAY_EVIDENCE_DIR||`docs/along-route-poi-2026-11-06/live/seven-stop-${Date.now()}`);
assert.ok(evidence.startsWith(resolve(project,'docs/along-route-poi-2026-11-06/live')+sep));
assert.ok(!existsSync(resolve(evidence,'result.json')),'Preserve every completed attempt');
const parent=resolve(workspace,'.agent_tmp/askway-g3/live');mkdirSync(parent,{recursive:true});mkdirSync(evidence,{recursive:true});
const scratch=mkdtempSync(resolve(parent,'run-'));for(const child of ['temp','home','appdata','localappdata'])mkdirSync(resolve(scratch,child),{recursive:true});
const require=createRequire(resolve(project,'askway-server/package.json'));
const config=require('dotenv').parse(readFileSync(resolve(project,'askway-server/.env'),'utf8'));
Object.assign(process.env,{DB_PATH:resolve(scratch,'isolated.db'),TEMP:resolve(scratch,'temp'),TMP:resolve(scratch,'temp'),USERPROFILE:resolve(scratch,'home'),APPDATA:resolve(scratch,'appdata'),LOCALAPPDATA:resolve(scratch,'localappdata'),
  NODE_DISABLE_COMPILE_CACHE:'1',NODE_ENV:'test',LOG_LEVEL:'silent',MAP_PROVIDER:'amap',AMAP_WEB_KEY:config.AMAP_WEB_KEY||'',AMAP_WEB_BASE:config.AMAP_WEB_BASE||'https://restapi.amap.com',LLM_API_KEY:'',LLM_BASE_URL:'',LLM_MODEL:'',LLM_FALLBACK_MODELS:'',JWT_SECRET:'synthetic-g3-live-isolated-account-0123456789'});
const emit=process.stdout.write.bind(process.stdout);process.stdout.write=()=>true;process.stderr.write=()=>true;
const importBuilt=path=>import(pathToFileURL(resolve(project,'askway-server/dist',path)).href);
const startedAt=new Date().toISOString(),started=performance.now();
const result={startedAt,mode,scope:'Real v5 around and actual server-generated seven public catalog attractions; not UI/physical GPS/device evidence',configured:Boolean(config.AMAP_WEB_KEY),originalA5Threshold:8,userApprovedAlternative:false,
  providerRequests:{around:0,route:0,other:0},maximumAroundInFlight:0,maximumProviderInFlight:0,aroundSettled:0,providerReturnedPoiCount:0,normalizedCandidateCount:0,singlePointResults:[],rawResponseArchived:false,geometryArchived:false,locationUploaded:false,passed:false};
let closeDatabase=()=>{},activeAround=0;const nativeFetch=globalThis.fetch;
globalThis.fetch=async(input,options)=>{
  const url=new URL(input instanceof Request?input.url:String(input));const around=url.pathname==='/v5/place/around';
  if(around){result.providerRequests.around++;activeAround++;result.maximumAroundInFlight=Math.max(result.maximumAroundInFlight,activeAround);}
  else if(url.pathname.includes('/direction/'))result.providerRequests.route++;else result.providerRequests.other++;
  try{const response=await nativeFetch(input,options);if(around){try{const body=await response.clone().json();if(Array.isArray(body.pois))result.providerReturnedPoiCount+=body.pois.length;}catch{}}return response;}finally{if(around){activeAround--;result.aroundSettled++;}}
};
try{
  if(!config.AMAP_WEB_KEY)throw new Error('UNCONFIGURED');
  process.chdir(scratch);
  const db=await importBuilt('db/index.js');closeDatabase=db.closeDatabase;assert.equal(db.resolveDbPath(),process.env.DB_PATH);
  const {runSeed}=await importBuilt('db/seed.js');runSeed();
  const {listAttractions}=await importBuilt('modules/content/service.js');
  const ids=['ZS-001','ZS-002','ZS-003','ZS-004','ZS-005','ZS-006','ZS-007'];
  const attractions=ids.map(id=>listAttractions().find(a=>a.attractionId===id));assert.ok(attractions.every(Boolean));
  const origin=attractions.find(a=>a.attractionId==='ZS-006'),destination=attractions.find(a=>a.attractionId==='ZS-004');
  const userId='g3-live-'+randomUUID(),now=new Date().toISOString();
  const pref={prefId:'g3-live-pref',userId,tripDate:'2026-11-06',departTime:'08:00',durationLimit:900,origin:origin.name,destination:destination.name,budgetScope:'PER_GROUP',budgetAmount:10000,partySize:2,walkLimit:200000,
    mustVisit:ids,avoidVisit:[],petNeed:false,allowedModes:[mode],fieldNotes:{},unresolvedPlaces:{mustVisit:[],avoidVisit:[]},fieldStates:Object.fromEntries(['tripDate','departTime','durationLimit','origin','destination','budgetScope','budgetAmount','partySize','walkLimit','mustVisit','avoidVisit','petNeed','allowedModes'].map(k=>[k,'CONFIRMED'])),status:'CONFIRMED',createdAt:now,updatedAt:now};
  const {preferenceGuardSchema}=await importBuilt('shared/validation.js');preferenceGuardSchema.parse(pref);
  const {AmapMapProvider}=await importBuilt('modules/map/amap.js'),{LocalMapProvider}=await importBuilt('modules/map/local.js');
  const provider=new AmapMapProvider(new LocalMapProvider(),{apiKey:config.AMAP_WEB_KEY,baseUrl:config.AMAP_WEB_BASE||'https://restapi.amap.com',timeoutMs:3000,cacheTtlMs:0});
  const {mapProvider}=await importBuilt('modules/map/index.js');
  const originalAround=mapProvider.poiAround.bind(mapProvider);
  let activeProvider=0;
  mapProvider.poiAround=async(...args)=>{activeProvider++;result.maximumProviderInFlight=Math.max(result.maximumProviderInFlight,activeProvider);try{const single=await originalAround(...args);result.normalizedCandidateCount+=single.items.length;result.singlePointResults.push({status:single.status,reason:single.reasonCode||null,candidates:single.items.length,pageLimited:single.pageLimited});return single;}finally{activeProvider--;}};
  const {generateFromPreference}=await importBuilt('modules/planner/service.js');
  const plan=await generateFromPreference(pref,{provider,attractions,timeoutMs:5000});
  result.plan={status:plan.status,activityCount:plan.activities.length,sevenAttractions:ids.every(id=>plan.activities.some(a=>a.attractionId===id))&&plan.activities.length===7,validationPassed:plan.validation.passed,routeComplete:plan.routeComplete===true,
    legs:(plan.legs||[]).map(leg=>({seq:leg.seq,source:leg.source,quality:leg.geometryQuality||'NONE',noMovement:Boolean(leg.noMovement),segments:leg.geometrySegments?.length||0,points:leg.geometrySegments?.reduce((sum,s)=>sum+s.points.length,0)||0}))};
  const {createAlongRouteContext,queryAlongRoutePois}=await importBuilt('modules/map/along-route-service.js');
  const context=createAlongRouteContext(userId,plan);assert.ok(context,'Server generated online context is required');
  const poi=await queryAlongRoutePois(userId,{contextId:context.contextId,geometryRevision:context.geometryRevision});
  const {haversineMeters}=await importBuilt('modules/map/geo.js');
  const anchors=(plan.legs||[]).flatMap(l=>[l.from,l.to]).concat(plan.origin&&plan.destination?[plan.origin,plan.destination]:[],plan.routeStops||[]);
  const normalizedName=name=>name.trim().replace(/\s+/g,' ');
  const stableDedup=poi.items.every((p,i)=>poi.items.slice(i+1).every(other=>normalizedName(p.name)!==normalizedName(other.name)&&haversineMeters(p.coord,other.coord)>30));
  const noJourneyPoints=poi.items.every(p=>anchors.every(a=>haversineMeters(p.coord,a.coord)>30)&&!(p.source==='owned'&&plan.activities.some(a=>a.attractionId===p.attractionId)));
  result.alongRoute={status:poi.status,validPoiCount:poi.items.length,perCategory:Object.fromEntries(['SCENIC','PARK','SHOPPING','FOOD'].map(cat=>[cat,poi.items.filter(p=>p.category===cat).length])),coverage:poi.coverage,
    allDistanceAtMost100:poi.items.every(p=>Number.isFinite(p.distanceToRouteMeters)&&p.distanceToRouteMeters<=100),allHaveRealPositions:poi.items.every(p=>p.positions?.length>0),stableDedup,noJourneyPoints,optionalRatingsPresent:poi.items.filter(p=>Number.isFinite(p.rating)).length,optionalSummariesPresent:poi.items.filter(p=>typeof p.summary==='string'&&p.summary.length>0).length};
  result.originalRealA5Passed=result.plan.sevenAttractions&&result.plan.validationPassed&&poi.items.length>=8&&result.providerRequests.around<=6&&result.maximumAroundInFlight<=3&&result.maximumProviderInFlight<=3&&result.alongRoute.allDistanceAtMost100&&stableDedup&&noJourneyPoints&&Object.values(result.alongRoute.perCategory).every(n=>n<=8)&&poi.items.length<=20;
  result.passed=result.originalRealA5Passed;
  result.remaining=result.passed?[]:['Original real seven-stop A5 requires at least 8 valid POIs; no alternative standard has been approved'];
}catch(error){result.failureReason=error instanceof Error&&error.message==='UNCONFIGURED'?'UNCONFIGURED':error?.name==='TimeoutError'?'TIMEOUT':'GENERATION_OR_INTEGRATION_FAILED';result.passed=false;}
finally{
  globalThis.fetch=nativeFetch;closeDatabase();result.endedAt=new Date().toISOString();result.durationSeconds=(performance.now()-started)/1000;result.exitCode=result.passed?0:1;
  result.isolatedDatabaseRetained=true;result.cleanupNotAttempted='Workspace-only diagnostic DB retained; no old or rejected directory cleanup';
  writeFileSync(resolve(evidence,'result.json'),JSON.stringify(result,null,2)+'\n');
  writeFileSync(resolve(evidence,'run.json'),JSON.stringify({command:`Node22 scripts/verify-along-route-poi-live.mjs --mode=${mode}; credentials privately read from existing config`,startedAt,endedAt:result.endedAt,durationSeconds:result.durationSeconds,exitCode:result.exitCode,counts:result.providerRequests},null,2)+'\n');
  writeFileSync(resolve(evidence,'source-sha256.json'),JSON.stringify({sha256:createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url))).digest('hex')})+'\n');
  emit(JSON.stringify(result,null,2)+'\n');process.exitCode=result.exitCode;
}
