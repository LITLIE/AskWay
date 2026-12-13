/** Self-owned catalog suggestions. Straight-line distance is only a shortlist key. */
import {randomUUID} from 'node:crypto';
import type {Attraction,Itinerary,Preference,RouteStop} from '../../shared/types.js';
import {AppError,ErrorCode} from '../../shared/errors.js';
import {normalizeRouteStops,preferenceStops,sameStopCoord} from '../../shared/route-stops.js';
import {haversineMeters} from '../map/geo.js';
import {validate} from '../validator/service.js';
import {SolveDeadlineError} from './deadline.js';
export interface WaypointSuggestion {
 suggestionId:string;stop:RouteStop;afterStopId:string;beforeStopId:string;stageIndex:number;
 reason:string;deltaMinutes:number;estimated:boolean;warnings:string[];
}
export interface WaypointSuggestionSelection {suggestionSetId:string;suggestionId:string}
export type SuggestionReason='LIMIT_REACHED'|'NO_CANDIDATE'|'CONSTRAINT_CONFLICT'|'TIMEOUT';
export interface SuggestionBuild {items:WaypointSuggestion[];complete:boolean;reasons:SuggestionReason[];coarseCandidates:number;attemptedTrials:number}
export interface WaypointSuggestionSet extends SuggestionBuild {suggestionSetId:string;conditionKey:string;basePlanKey:string;expiresAt:string}
export function insertSuggestion(stops:RouteStop[],suggestion:Pick<WaypointSuggestion,'stop'|'stageIndex'|'afterStopId'|'beforeStopId'>):RouteStop[]{
 const rows=normalizeRouteStops(stops),i=suggestion.stageIndex;
 if(rows.length>=7||!Number.isInteger(i)||i<0||i>=rows.length-1||rows[i]!.stopId!==suggestion.afterStopId||rows[i+1]!.stopId!==suggestion.beforeStopId||suggestion.stop.role!=='WAYPOINT')throw new AppError(ErrorCode.VERSION_CONFLICT,'建议区间或途经额度已改变，请重新查看建议');
 return normalizeRouteStops([...rows.slice(0,i+1),suggestion.stop,...rows.slice(i+1)]);
}
type Trial=(next:Preference,options:{deadlineMs:number})=>Promise<Itinerary>;
export async function buildWaypointSuggestions(pref:Preference,base:Itinerary,facts:Attraction[],deadlineMs:number,trial:Trial,report:(progress:SuggestionBuild)=>void=()=>{}):Promise<SuggestionBuild>{
 const stops=preferenceStops(pref,facts);
 if(!stops)throw new AppError(ErrorCode.VALIDATION_FAILED,'请先确认有坐标的起终点和途经点');
 if(pref.waypointMode!=='AUTO'&&pref.waypointMode!=='MIXED')throw new AppError(ErrorCode.VALIDATION_FAILED,'请先选择自动建议或混合模式并确认条件');
 const result:SuggestionBuild={items:[],complete:true,reasons:[],coarseCandidates:0,attemptedTrials:0};
 const capacity=7-stops.length;
 if(!capacity){result.reasons.push('LIMIT_REACHED');return result;}
 const excluded=new Set([...pref.avoidVisit,...pref.mustVisit,...base.activities.map(a=>a.attractionId),...stops.flatMap(s=>s.attractionId?[s.attractionId]:[])]);
 const available=facts.filter(f=>!excluded.has(f.attractionId)&&!excluded.has(f.name)&&f.name.trim().length>0&&f.name.trim().length<=64&&Number.isFinite(f.lat)&&Number.isFinite(f.lng)&&Math.abs(f.lat)<=90&&Math.abs(f.lng)<=180&&!stops.some(s=>sameStopCoord(s.coord,{lat:f.lat,lng:f.lng}))&&!base.activities.some(a=>{const chosen=facts.find(x=>x.attractionId===a.attractionId);return chosen&&sameStopCoord({lat:chosen.lat,lng:chosen.lng},{lat:f.lat,lng:f.lng})}));
 // Keep at most one best interval per owned identity, then at most twelve candidates.
 const best=new Map<string,{fact:Attraction;stageIndex:number;extra:number}>();
 for(const f of available)for(let i=0;i<stops.length-1;i++){
  const a=stops[i]!.coord,b=stops[i+1]!.coord,c={lat:f.lat,lng:f.lng},extra=Math.max(0,haversineMeters(a,c)+haversineMeters(c,b)-haversineMeters(a,b));
  const prior=best.get(f.attractionId);if(!prior||extra<prior.extra)best.set(f.attractionId,{fact:f,stageIndex:i,extra});
 }
 const shortlist=[...best.values()].sort((a,b)=>a.extra-b.extra||a.fact.attractionId.localeCompare(b.fact.attractionId)||a.stageIndex-b.stageIndex).slice(0,12);
 result.coarseCandidates=shortlist.length;
 report(result);
 if(!shortlist.length){result.reasons.push('NO_CANDIDATE');return result;}
 for(const c of shortlist.slice(0,Math.min(3,capacity))){
  if(Date.now()>=deadlineMs){result.complete=false;result.reasons.push('TIMEOUT');break;}
  const suggestion:WaypointSuggestion={suggestionId:randomUUID(),stop:{stopId:`G4-${randomUUID()}`,role:'WAYPOINT',name:c.fact.name.trim(),coord:{lat:c.fact.lat,lng:c.fact.lng},system:'GCJ02',source:'LIBRARY',attractionId:c.fact.attractionId,verified:false,stayMinutes:0},stageIndex:c.stageIndex,afterStopId:stops[c.stageIndex]!.stopId,beforeStopId:stops[c.stageIndex+1]!.stopId,reason:'顺路候选：来自自有目录，已在相邻锚点间完成试排；默认仅经过。',deltaMinutes:0,estimated:true,warnings:[]};
  result.attemptedTrials++;
  report(result);
  try{
   const next={...pref,routeStops:insertSuggestion(stops,suggestion)},after=await trial(next,{deadlineMs});
   const check=validate(after.activities,next,{...after,attractions:facts,legs:after.legs??[],origin:after.origin!,destination:after.destination!});
   if(!check.passed||!after.routeComplete||!['OK','TIMEOUT_WITH_CANDIDATE'].includes(after.status)){
    if(after.status.startsWith('TIMEOUT')){result.complete=false;result.reasons.push('TIMEOUT');}else result.reasons.push('CONSTRAINT_CONFLICT');continue;
   }
   const delta=after.summary.totalMinutes-base.summary.totalMinutes;if(!Number.isFinite(delta))throw Error('Invalid full-trial duration');
   suggestion.deltaMinutes=delta;suggestion.estimated=after.estimated||check.verdict==='ESTIMATED';suggestion.warnings=[...new Set([...after.warnings,...(check.uncertainties??[]).map(w=>w.message)])].slice(0,30);
   result.items.push(suggestion);
   report(result);
   if(Date.now()>=deadlineMs||after.status==='TIMEOUT_WITH_CANDIDATE'){result.complete=false;result.reasons.push('TIMEOUT');break;}
  }catch(error){if(error instanceof SolveDeadlineError||Date.now()>=deadlineMs){result.complete=false;result.reasons.push('TIMEOUT');break;}result.reasons.push('CONSTRAINT_CONFLICT');}
 }
 result.reasons=[...new Set(result.reasons)];return result;
}
