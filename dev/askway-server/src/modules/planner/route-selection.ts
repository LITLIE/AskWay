/** Reflow a server-owned quote through the existing journey and independent validator. */
import type { Attraction, Itinerary, Preference, RouteAlternative, RouteOption, RouteStop, StopStayEvent, TripLeg } from '../../shared/types.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { visitStart } from './order.js';
import { validate } from '../validator/service.js';
import { buildSummary } from './explain.js';
import { preferenceStops, sameStopCoord } from '../../shared/route-stops.js';
type SelectionOption=RouteOption & {alternatives?:RouteAlternative[]};

export function selectJourneyRoute(pref: Preference, before: Itinerary, legSeq: number, option: SelectionOption, facts: Attraction[]): Itinerary {
  return selectJourneyRoutes(pref,before,[{legSeq,option}],facts);
}
export function selectJourneyRoutes(pref: Preference, before: Itinerary, selections: {legSeq:number;option:SelectionOption}[], facts: Attraction[]): Itinerary {
  const selected=new Map<number,SelectionOption>();
  for (const {legSeq,option} of selections) {
    const old=before.legs?.[legSeq-1];
    if (!old || old.seq!==legSeq || selected.has(legSeq) || option.mode!==old.mode || !before.origin || !before.destination ||
      !Number.isFinite(option.seconds) || option.seconds<0 || !Number.isFinite(option.meters) || option.meters<0) {
      throw new AppError(ErrorCode.VALIDATION_FAILED,'所选路线不属于当前路段，请重新查询');
    }
    selected.set(legSeq,option);
  }
  if (!before.origin || !before.destination) throw new AppError(ErrorCode.VALIDATION_FAILED,'路线端点缺失');
  const {planReceipt:_proof,...base}=before;
  const activities=before.activities.map(activity=>({...activity}));
  const byId=new Map(facts.map(fact=>[fact.attractionId,fact]));
  let clock=Date.parse(`${pref.tripDate}T${pref.departTime}:00+08:00`);
  const stops=preferenceStops(pref,facts),stayEvents:StopStayEvent[]=[];
  let nextActivity=0,previousFact:Attraction|undefined;
  const stay=(stop:RouteStop,stageIndex:number,absorbed=0)=>{
    const stayMinutes=Math.max(0,stop.stayMinutes-absorbed);
    if(stayMinutes){const arrive=clock;clock+=stayMinutes*60000;stayEvents.push({stopId:stop.stopId,stageIndex,stayMinutes,plannedArrive:new Date(arrive).toISOString(),plannedLeave:new Date(clock).toISOString()});}
  };
  if(stops){const first=activities[0]?byId.get(activities[0].attractionId):undefined;stay(stops[0]!,0,first&&sameStopCoord({lat:first.lat,lng:first.lng},stops[0]!.coord)?first.stayDurationMin:0);}
  const legs: TripLeg[]=[];
  for (const original of before.legs ?? []) {
    const replacement=selected.get(original.seq),chosen=replacement ?? original;
    const {alternatives:_replacementFamily,...replacementChoice}=replacement ?? {};
    const freshFamily=replacement?.alternatives;
    const allChoices=(freshFamily ?? original.alternatives ?? []).map(choice=>choice.routeId===replacement?.routeId ?
      {...replacementChoice,routeId:choice.routeId,label:replacement.label ?? choice.label} as RouteAlternative : choice);
    if (freshFamily===undefined && replacement?.routeId && !allChoices.some(choice=>choice.routeId===replacement.routeId)) {
      allChoices.unshift({...replacementChoice,routeId:replacement.routeId,label:replacement.label ?? '推荐'} as RouteAlternative);
    }
    const leg:TripLeg=replacement ? {...chosen,seq:original.seq,from:original.from,to:original.to,
      ...(stops?{stageIndex:original.stageIndex,fromStopId:original.fromStopId,toStopId:original.toStopId}:{}),
      alternatives:allChoices.length>1 ? allChoices.slice(0,3) : [],plannedDepart:'',plannedArrive:'',
      geometryQuality:chosen.source==='amap' ? chosen.geometryQuality ?? 'NONE' : 'NONE',
      geometrySegments:chosen.source==='amap' ? chosen.geometrySegments ?? [] : [],gaps:chosen.gaps ?? [],
      ...(original.userSelected ? {userSelected:true} : {}),
    } : {...original};
    leg.plannedDepart=new Date(clock).toISOString();
    if(leg.mode==='BUS' && leg.source==='amap')leg.queryDepart=replacement?.queryDepart ?? original.queryDepart ?? original.plannedDepart;
    clock+=Math.ceil(leg.seconds/60)*60000;
    leg.plannedArrive=new Date(clock).toISOString();
    legs.push(leg);
    if(stops&&leg.toStopId){const stop=stops.find(s=>s.stopId===leg.toStopId);if(!stop)throw new AppError(ErrorCode.VERSION_CONFLICT,'锚点资料已改变，请重新生成');
      stay(stop,leg.stageIndex!,previousFact&&leg.noMovement&&sameStopCoord({lat:previousFact.lat,lng:previousFact.lng},stop.coord)?previousFact.stayDurationMin:0);previousFact=undefined;continue;}
    const activity=activities[stops?nextActivity++:leg.seq-1];
    if (!activity) continue;
    const fact=byId.get(activity.attractionId);
    if (!fact) throw new AppError(ErrorCode.VERSION_CONFLICT,'景点资料已改变，请重新生成');
    const start=visitStart(fact,clock,pref);
    activity.waitMinutes=(start-clock)/60000;
    activity.plannedArrive=new Date(start).toISOString();
    clock=start+fact.stayDurationMin*60000;
    activity.plannedLeave=new Date(clock).toISOString();
    activity.legMode=leg.mode;activity.legRouteTime=leg.seconds;activity.legMeters=leg.meters;activity.legSource=leg.source;
    previousFact=fact;
  }
  const validation=validate(activities,pref,{...before,attractions:facts,legs,origin:before.origin,destination:before.destination,...(stops?{routeStops:stops,stayEvents}:{})});
  if (!validation.passed) throw new AppError(ErrorCode.NO_FEASIBLE_PLAN,`调整未提交：${validation.violations.map(v=>v.message).join('；')}。原方案已保留`);
  return {...base,activities,legs,waypointMode:pref.waypointMode??'MANUAL',...(stops?{routeStops:stops,stayEvents}:{}),validation,summary:buildSummary(activities,validation,legs,stops),
    warnings:[...new Set([...legs.flatMap(leg=>leg.warnings ?? []),...(validation.uncertainties ?? []).map(v=>v.message)])],
    estimated:legs.some(leg=>leg.source==='estimate'&&!leg.noMovement)||validation.verdict==='ESTIMATED'};
}
