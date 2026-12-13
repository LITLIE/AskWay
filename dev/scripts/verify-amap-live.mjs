/** Bounded live smoke check of the production adapter; persist capability diagnostics only, never route data. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const project=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const evidence=resolve(project,'docs/upgrade-2026-10-09');mkdirSync(evidence,{recursive:true});
process.env.LOG_LEVEL='silent';process.env.NODE_DISABLE_COMPILE_CACHE='1';
const require=createRequire(resolve(project,'askway-server/package.json'));
const env=require('dotenv').parse(readFileSync(resolve(project,'askway-server/.env'),'utf8'));
const {AmapMapProvider}=await import(pathToFileURL(resolve(project,'askway-server/dist/modules/map/amap.js')).href);
const fallback={kind:'local',isOnline:()=>false,async routeTime(_a,_b,mode){return{source:'estimate',mode,seconds:1,meters:1}}};
const provider=new AmapMapProvider(fallback,{apiKey:env.AMAP_WEB_KEY??'',baseUrl:'https://restapi.amap.com',timeoutMs:6000});
const result={checkedAt:new Date().toISOString(),rawProviderDataWritten:false,checks:[]};
if(!provider.isOnline())throw Error('Existing AMap configuration is missing; no configuration was changed');
for(const mode of ['WALK','BIKE','BUS']){
 try{
  const r=await provider.routeTime({lat:22.2608,lng:113.5788},{lat:22.2755,lng:113.5733},mode,{tripDate:'2026-10-11',departTime:'09:00'});
  result.checks.push({mode,passed:r.source==='amap',source:r.source,validDistance:Number.isFinite(r.meters),validDuration:Number.isFinite(r.seconds),
    hasSteps:Boolean(r.steps?.length),hasGeometry:Boolean(r.polyline),hasInstructionText:Boolean(r.steps?.some(s=>s.instruction)),hasTransitLines:Boolean(r.transitLines?.length),hasFare:Boolean(r.fare),hasWalkingComponent:Number.isFinite(r.walkingMeters),hasQueryTime:Boolean(r.queriedAt)});
 }catch(error){result.checks.push({mode,passed:false,error: error.code ? `business code ${error.code}` : error.name})}
}
result.passed=result.checks.every(c=>c.passed);
writeFileSync(resolve(evidence,'amap-live.json'),JSON.stringify(result,null,2)+'\n','utf8');
console.log(JSON.stringify(result,null,2));if(!result.passed)process.exitCode=1;
