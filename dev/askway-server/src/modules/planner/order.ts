/** Complete, bounded journey construction. Every retained candidate already reaches the destination. */
import type { Attraction, Coord, PlannedActivity, Preference, RoutePoint, RouteStop, StopStayEvent, TravelMode, TripLeg, WaypointMode } from '../../shared/types.js';
import { DEFAULT_TRAVEL_MODES, TRAVEL_MODES } from '../../shared/types.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { haversineMeters } from '../map/geo.js';
import { matchesOwnedPlace } from '../map/place-names.js';
import type { MapProvider, RouteEstimate } from '../map/provider.js';
import { estimateRoute } from '../map/estimate.js';
import { BUS_DAY_PASS_FEE, validate } from '../validator/service.js';
import { checkDeadline, SolveDeadlineError, withinDeadline } from './deadline.js';
import { preferenceStops, routeStopPoint, sameStopCoord } from '../../shared/route-stops.js';
import { visitTargets } from './waypoint-stages.js';

export interface OrderInput {
  pref: Preference; candidates: Attraction[]; origin: Coord | RoutePoint; destination: Coord | RoutePoint;
  provider: MapProvider; deadlineMs: number;
  /** Includes excluded attractions when they identify a route endpoint. */
  attractions?: Attraction[];
}
export interface ExcludedSpot { attractionId: string; name: string; reason: string }
export interface RebuiltJourney {
  routeStops?: RouteStop[]; waypointMode?: WaypointMode; stayEvents?: StopStayEvent[];
  activities: PlannedActivity[]; legs: TripLeg[]; origin: RoutePoint; destination: RoutePoint;
  routeComplete: boolean; timeZone: 'Asia/Shanghai';
}
export interface OrderResult extends RebuiltJourney {
  excluded: ExcludedSpot[]; timedOut: boolean; estimated: boolean; warnings: string[];
}
const modes: TravelMode[] = DEFAULT_TRAVEL_MODES;
const estimateProvider:MapProvider={kind:'local',isOnline:()=>false,routeTime:async(from,to,mode)=>estimateRoute(from,to,mode),geocode:async()=>null,poiSearch:async()=>[]};
function point(a: Attraction): RoutePoint { return { name: a.name, attractionId: a.attractionId, coord: { lat: a.lat, lng: a.lng } }; }
function asPoint(value: Coord | RoutePoint, name: string | null, all: Attraction[]): RoutePoint {
  if ('coord' in value) return value;
  const hit = all.find(a => (a.attractionId === name || a.name === name) && Math.abs(a.lat - value.lat) < 0.000001 && Math.abs(a.lng - value.lng) < 0.000001);
  return hit ? point(hit) : { name: name ?? '地点', coord: value };
}
function departure(pref: Preference): number {
  const ms = Date.parse(`${pref.tripDate}T${pref.departTime}:00+08:00`);
  if (!Number.isFinite(ms)) throw new AppError(ErrorCode.VALIDATION_FAILED, '请提供有效出行日期和出发时间');
  return ms;
}
function amount(a: Attraction, pref: Preference): number {
  const fee = a.feeInfo;
  return (Number.isFinite(fee?.amount) && fee.amount >= 0 ? fee.amount : 0) * (fee?.scope === 'PER_PERSON' ? pref.partySize ?? 1 : 1);
}
function minute(value: string): number | null {
  if (value === '24:00') return 1440;
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [h, m] = value.split(':').map(Number); return (h ?? 0) * 60 + (m ?? 0);
}
/** Unknown opening facts impose no invented restriction; known windows must contain the whole stay. */
export function visitStart(a: Attraction, arrival: number, pref: Preference): number {
  const open = a.openInfo;
  if (open?.state !== 'KNOWN') return arrival;
  if (open.closedDates?.includes(pref.tripDate ?? '')) throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, `「${a.name}」当日闭馆`);
  if (!Array.isArray(open.windows)) return arrival;
  const dayStart = Date.parse(`${pref.tripDate}T00:00:00+08:00`);
  const weekday = new Date(`${pref.tripDate}T12:00:00+08:00`).getUTCDay();
  const windows = open.windows.filter(w => !w.days || w.days.includes(weekday)).map(w => ({ start: minute(w.start), end: minute(w.end) }));
  if (windows.some(w => w.start === null || w.end === null || w.start >= w.end)) return arrival;
  for (const w of windows.sort((x, y) => (x.start ?? 0) - (y.start ?? 0))) {
    const start = Math.max(arrival, dayStart + (w.start ?? 0) * 60000);
    if (start + a.stayDurationMin * 60000 <= dayStart + (w.end ?? 0) * 60000) return start;
  }
  throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, `「${a.name}」无法在开放时段内完成 ${a.stayDurationMin} 分钟停留`);
}

class RouteCache {
  private readonly routes = new Map<string, RouteEstimate>();
  private readonly failures = new Map<string,'NO_RESULT'|'TIMEOUT'>();
  constructor(private readonly provider: MapProvider, readonly deadlineMs: number) {}
  async get(from: Coord, to: Coord, mode: TravelMode, clock: number, strategy: 'normal' | 'fast' | 'cheap'): Promise<RouteEstimate> {
    checkDeadline(this.deadlineMs);
    const localTime = new Date(clock + 8 * 3600000).toISOString();
    const tripDate = localTime.slice(0, 10), departTime = localTime.slice(11, 16);
    // Only the transit endpoint accepts a departure calendar. Other modes must share identical HTTP queries across branches.
    const calendar=mode==='BUS' ? `${tripDate}:${departTime}` : '';
    const key = `${from.lat},${from.lng}->${to.lat},${to.lng}:${mode}:${calendar}:${strategy}`;
    const hit = this.routes.get(key); if (hit) return hit;
    let route:RouteEstimate;
    try {route = await withinDeadline(this.deadlineMs, signal => this.provider.routeTime(from, to, mode, { signal, deadlineMs: this.deadlineMs, tripDate, departTime, routePreference: strategy }));}
    catch(error){
      if(error instanceof AppError && error.code===ErrorCode.NO_FEASIBLE_PLAN)this.failures.set(key,'NO_RESULT');
      else if(error instanceof SolveDeadlineError)this.failures.set(key,'TIMEOUT');
      throw error;
    }
    if (!Number.isFinite(route.seconds) || route.seconds < 0 || !Number.isFinite(route.meters) || route.meters < 0 || route.mode !== mode) throw new Error('地图服务返回了无效路线数据');
    if (route.walkingMeters !== undefined && (!Number.isFinite(route.walkingMeters) || route.walkingMeters < 0)) throw new Error('地图服务返回了无效接驳步行距离');
    if (route.fare && ((route.fare.amount === undefined ? route.fare.state !== 'UNKNOWN' : !Number.isFinite(route.fare.amount) || route.fare.amount < 0) || !['PER_PERSON', 'PER_GROUP'].includes(route.fare.scope) || !['amap', 'estimate'].includes(route.fare.source))) throw new Error('地图服务返回了无效交通票价');
    this.routes.set(key, route); return route;
  }
  /** After the online deadline, use only already observed results and explicitly marked local estimates. */
  recoveryProvider():MapProvider {
    return {...estimateProvider,
      routeTime:async(from,to,mode,options)=>{
        const calendar=mode==='BUS' ? `${options?.tripDate ?? ''}:${options?.departTime ?? ''}` : '';
        const key=`${from.lat},${from.lng}->${to.lat},${to.lng}:${mode}:${calendar}:${options?.routePreference ?? 'normal'}`;
        const cached=this.routes.get(key);if(cached)return cached;
        const reason=this.failures.get(key) ?? 'TIMEOUT';
        const estimate=estimateRoute(from,to,mode);
        return {...estimate,degradationReason:reason,
          fallbackReason:reason==='NO_RESULT' ? '高德未返回本段方案；路线待查询，当前仅为估算，不能确认此交通方式实际可用' : '规划查询已到截止时间；本段尚无真实路线，路线待查询，当前为估算'};
      }};
  }
}

export async function resolveRoutePoint(token: string | null, attractions: Attraction[], provider: MapProvider, deadlineMs = Date.now() + 5000): Promise<RoutePoint | null> {
  checkDeadline(deadlineMs);
  if (!token) return null;
  const hit = attractions.find(a => matchesOwnedPlace(token, a.attractionId, a.name));
  if (hit) return point(hit);
  const geo = await withinDeadline(deadlineMs, signal => provider.geocode(token, undefined, { signal, deadlineMs }));
  if (geo?.source === 'estimate' && geo.attractionId) {
    const owned = attractions.find(a => a.attractionId === geo.attractionId);
    if (owned) return point(owned);
  }
  return geo ? { name: token, coord: geo.coord } : null;
}
export async function resolvePlace(token: string | null, attractions: Attraction[], provider: MapProvider, deadlineMs = Date.now() + 5000): Promise<Coord | null> {
  return (await resolveRoutePoint(token, attractions, provider, deadlineMs))?.coord ?? null;
}

function walking(route: RouteEstimate): number { return route.mode === 'WALK' ? route.meters : route.walkingMeters ?? 0; }
function fare(route: RouteEstimate, pref: Preference, localPassUsed: boolean): number | undefined {
  if(route.noMovement) return 0;
  if (route.mode === 'BUS' && route.source === 'estimate') return localPassUsed ? 0 : BUS_DAY_PASS_FEE * (pref.partySize ?? 1);
  if (route.fare?.amount !== undefined) return route.fare.amount * (route.fare.scope === 'PER_PERSON' ? pref.partySize ?? 1 : 1);
  return route.mode === 'WALK' ? 0 : undefined;
}
async function chooseLegs(from: RoutePoint, to: RoutePoint, pref: Preference, cache: RouteCache, walkUsed: number,
  facts: Map<string, Attraction>, clock: number, feeUsed: number, localPassUsed: boolean,
  fixedMode?: TravelMode, strategy: 'normal' | 'fast' | 'cheap' = 'normal'): Promise<RouteEstimate[]> {
  if(sameStopCoord(from.coord,to.coord)){
    const mode=fixedMode ?? pref.allowedModes?.[0] ?? 'WALK';
    if(!(pref.allowedModes??modes).includes(mode)) throw new AppError(ErrorCode.NO_FEASIBLE_PLAN,'交通方式不在允许列表中');
    return [{seconds:0,meters:0,walkingMeters:0,mode,source:'estimate',noMovement:true}];
  }
  const distance = haversineMeters(from.coord, to.coord);
  const normal: TravelMode[] = distance < 1500 ? ['WALK', 'BIKE', 'BUS'] : distance <= 5000 ? ['BIKE', 'WALK', 'BUS'] : ['BUS', 'BIKE', 'WALK'];
  const preferred = strategy === 'fast' ? (distance < 1500 ? ['BIKE', 'BUS', 'WALK'] : ['BUS', 'BIKE', 'WALK']) as TravelMode[] : strategy === 'cheap' ? ['WALK', 'BIKE', 'BUS'] as TravelMode[] : normal;
  const allowed = pref.allowedModes ?? modes;
  // Append registered future modes while retaining old preference defaults and distance ordering.
  const orderedModes = strategy === 'fast' ? ['DRIVE', 'TAXI', ...preferred] as TravelMode[] : [...preferred, 'DRIVE', 'TAXI'] as TravelMode[];
  const candidateModes = fixedMode ? [fixedMode] : [...new Set([...orderedModes, ...TRAVEL_MODES])].filter(m => allowed.includes(m));
  async function queryMode(mode: TravelMode): Promise<RouteEstimate[]> {
    if (!allowed.includes(mode)) throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, `行程交通方式 ${mode} 不在允许列表中`);
    let leg: RouteEstimate;
    try { leg = await cache.get(from.coord, to.coord, mode, clock, strategy); }
    catch (error) {
      if (!fixedMode && error instanceof AppError && error.code === ErrorCode.NO_FEASIBLE_PLAN) return [];
      throw error;
    }
    if (mode === 'BUS' && leg.source === 'estimate' && [from, to].some(p => p.attractionId && facts.get(p.attractionId)?.busReachable === false)) {
      if (fixedMode) throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, `「${from.name}」到「${to.name}」不具备巴士接驳条件`);
      return [];
    }
    const choices = [leg, ...(leg.alternatives ?? []).filter(r => r.mode === mode)];
    const seen = new Set<string>();
    const routes:RouteEstimate[]=[];
    for (const choice of choices) {
      const identity = choice.routeId ?? `${choice.seconds}:${choice.meters}:${JSON.stringify(choice.fare)}`;
      if (seen.has(identity)) continue;
      seen.add(identity);
      routes.push({...choice, alternatives: leg.alternatives ?? []});
    }
    return routes;
  }
  let nextMode=0;
  const batches:RouteEstimate[][]=candidateModes.map(()=>[]);
  await Promise.all(Array.from({length:Math.min(3,candidateModes.length)},async()=>{
    while(nextMode<candidateModes.length){const index=nextMode++;batches[index]=await queryMode(candidateModes[index]!);}
  }));
  const routes=batches.flat();
  const limit = pref.budgetAmount === null ? null : pref.budgetAmount * (pref.budgetScope === 'PER_PERSON' ? pref.partySize ?? 1 : 1);
  const feasible = routes.filter(route => (pref.walkLimit === null || walkUsed + walking(route) <= pref.walkLimit) &&
    (limit === null || fare(route, pref, localPassUsed) === undefined || feeUsed + fare(route, pref, localPassUsed)! <= limit));
  const candidates = feasible.length ? feasible : routes; // Preserve hard conflicts for independent validation.
  candidates.sort((a, b) => {
    // When the known fees exhaust the budget, prefer known-free travel. A fast
    // retry may still use an explicitly uncertain fare if walking cannot fit.
    if (strategy === 'cheap' || (strategy === 'normal' && limit !== null && feeUsed >= limit)) {
      const aFare = fare(a, pref, localPassUsed), bFare = fare(b, pref, localPassUsed);
      if ((aFare === undefined) !== (bFare === undefined)) return aFare === undefined ? 1 : -1;
      if (aFare !== undefined && bFare !== undefined && aFare !== bFare) return aFare - bFare;
    }
    return a.seconds - b.seconds || walking(a) - walking(b) || orderedModes.indexOf(a.mode) - orderedModes.indexOf(b.mode);
  });
  if (candidates[0]) return candidates.slice(0,8);
  throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, `「${from.name}」到「${to.name}」没有允许且可用的交通方式`);
}

async function buildJourney(pref: Preference, spots: Attraction[], origin: RoutePoint, destination: RoutePoint,
  cache: RouteCache, facts: Map<string, Attraction>, confirmedModes?: TravelMode[], strategy: 'normal' | 'fast' | 'cheap' = 'normal'): Promise<RebuiltJourney> {
  interface State {activities:PlannedActivity[];legs:TripLeg[];stayEvents:StopStayEvent[];cursor:RoutePoint;clock:number;walkUsed:number;feeUsed:number;localPassUsed:boolean;unknownFares:number}
  const stops=preferenceStops(pref,[...facts.values()]);
  if(stops){origin=routeStopPoint(stops[0]!);destination=routeStopPoint(stops.at(-1)!);}
  const targets=visitTargets(pref,spots,destination);
  const started=departure(pref),budget=pref.budgetAmount===null?null:pref.budgetAmount*(pref.budgetScope==='PER_PERSON'?pref.partySize??1:1);
  let states:State[]=[{activities:[],legs:[],stayEvents:[],cursor:origin,clock:started,walkUsed:0,feeUsed:spots.reduce((n,a)=>n+amount(a,pref),0),localPassUsed:false,unknownFares:0}];
  const applyStay=(state:State,stop:RouteStop,stageIndex:number,absorbed=0)=>{
    const stayMinutes=Math.max(0,stop.stayMinutes-absorbed);
    if(stayMinutes){const arrive=state.clock;state.clock+=stayMinutes*60000;state.stayEvents.push({stopId:stop.stopId,stageIndex,stayMinutes,plannedArrive:new Date(arrive).toISOString(),plannedLeave:new Date(state.clock).toISOString()});}
  };
  if(stops){const first=targets[0]?.attraction;applyStay(states[0]!,stops[0]!,0,first&&sameStopCoord({lat:first.lat,lng:first.lng},stops[0]!.coord)?first.stayDurationMin:0);}
  let lastError:unknown;
  const penalty=(s:State)=>Number(pref.walkLimit!==null && s.walkUsed>pref.walkLimit)+Number(budget!==null&&s.feeUsed>budget)+Number(pref.durationLimit!==null&&(s.clock-started)/60000>pref.durationLimit);
  const rank=(x:State,y:State)=>penalty(x)-penalty(y)||((strategy==='cheap'||(budget!==null&&Math.min(x.feeUsed,y.feeUsed)>=budget))?x.unknownFares-y.unknownFares:0)||x.clock-y.clock||x.walkUsed-y.walkUsed||x.feeUsed-y.feeUsed;
  for (let index = 0; index < targets.length; index++) {
    checkDeadline(cache.deadlineMs);
    const node=targets[index]!,a=node.attraction,target=node.point;
    const next:State[]=[];
    for(const state of states){
    const {cursor,clock}=state;
    let routes:RouteEstimate[];
    try{routes=await chooseLegs(cursor,target,pref,cache,state.walkUsed,facts,clock,state.feeUsed,state.localPassUsed,confirmedModes?.[index],strategy);}
    catch(error){if(error instanceof AppError&&error.code===ErrorCode.NO_FEASIBLE_PLAN){lastError=error;continue}throw error}
    for(const route of routes){
    if(!Number.isFinite(route.seconds)||route.seconds<0||!Number.isFinite(route.meters)||route.meters<0||
      (route.walkingMeters!==undefined&&(!Number.isFinite(route.walkingMeters)||route.walkingMeters<0))||
      (route.fare&&(route.fare.amount===undefined ? route.fare.state!=='UNKNOWN' : !Number.isFinite(route.fare.amount)||route.fare.amount<0)))throw new Error('地图候选数据无效');
    const arrive = clock + Math.ceil(route.seconds / 60) * 60000;
    const {alternatives:_family,...selectedOption}=route;
    const publicChoices=route.alternatives && route.alternatives.length>1 && route.routeId ?
      [selectedOption,...route.alternatives.filter(option=>option.routeId!==route.routeId)].slice(0,3)
        .map((option,choiceIndex)=>({...option,routeId:option.routeId!,label:choiceIndex===0 ? '推荐' : `方案${choiceIndex+1}`})) : [];
    const leg: TripLeg = { seq: index + 1, from: cursor, to: target, mode: route.mode, seconds: route.seconds, meters: route.meters,
      source: route.source, plannedDepart: new Date(clock).toISOString(), plannedArrive: new Date(arrive).toISOString(),
      geometryQuality: route.source === 'amap' ? route.geometryQuality ?? 'NONE' : 'NONE',
      geometrySegments: route.source === 'amap' ? route.geometrySegments ?? [] : [],
      gaps: route.gaps ?? [], alternatives: publicChoices,
      ...(route.routeId ? {routeId: route.routeId,label:'推荐'} : {}),
      ...(route.roadSummary ? {roadSummary: route.roadSummary} : {}),
      ...(route.degradationReason ? {degradationReason: route.degradationReason} : {}),
      ...(route.polyline ? { polyline: route.polyline } : {}), ...(route.fallbackReason ? { warnings: [route.fallbackReason] } : {}),
      ...(route.walkingMeters !== undefined ? { walkingMeters: route.walkingMeters } : {}), ...(route.fare ? { fare: route.fare } : {}),
      ...(route.steps ? { steps: route.steps } : {}), ...(route.transitLines ? { transitLines: route.transitLines } : {}),
      ...(route.queriedAt ? { queriedAt: route.queriedAt } : {}),...(route.noMovement?{noMovement:true}: {}) };
    if(stops){leg.stageIndex=node.stageIndex;leg.fromStopId=cursor.stopId;leg.toStopId=target.stopId;}
    if(route.queryDepart)leg.queryDepart=route.queryDepart;
    const branch:State={...state,activities:[...state.activities],stayEvents:[...state.stayEvents],legs:[...state.legs,leg],clock:arrive,cursor:target,
      walkUsed:state.walkUsed+walking(route),feeUsed:state.feeUsed+(fare(route,pref,state.localPassUsed)??0),
      unknownFares:state.unknownFares+Number(fare(route,pref,state.localPassUsed)===undefined),
      localPassUsed:state.localPassUsed||(!route.noMovement&&route.mode==='BUS'&&route.source==='estimate')};
    if (!a){
      if(node.stop){const previous=targets[index-1]?.attraction;applyStay(branch,node.stop,node.stageIndex!,previous&&sameStopCoord({lat:previous.lat,lng:previous.lng},node.stop.coord)?previous.stayDurationMin:0);}
      next.push(branch);continue;
    }
    let start:number;
    try{start=visitStart(a,arrive,pref)}catch(error){if(error instanceof AppError&&error.code===ErrorCode.NO_FEASIBLE_PLAN){lastError=error;continue}throw error}
    const leave = start + a.stayDurationMin * 60000;
    const notices: string[] = [];
    if (a.openInfo?.state !== 'KNOWN' || !a.openInfo.windows) notices.push('开放时间待核实');
    if (a.feeInfo?.state !== 'KNOWN') notices.push('费用待核实；请核实实际金额并预留预算');
    if (a.verifyStatus !== 'VERIFIED') notices.push('景点信息待现场核验');
    branch.activities.push({ seq: branch.activities.length + 1, ...(stops?{stageIndex:node.stageIndex}:{}), attractionId: a.attractionId, attractionName: a.name,
      plannedArrive: new Date(start).toISOString(), plannedLeave: new Date(leave).toISOString(), stayDurationMin: a.stayDurationMin,
      estFee: amount(a, pref), legRouteTime: route.seconds, legMode: route.mode, legMeters: route.meters, legSource: route.source,
      waitMinutes: (start - arrive) / 60000, feeState: a.feeInfo?.state ?? 'UNKNOWN', notices,
      reason: pref.mustVisit.includes(a.attractionId) || pref.mustVisit.includes(a.name) ? '按必去要求安排' : '按顺路程度与完整行程约束安排' });
    branch.clock=leave;next.push(branch);
    }}
    if(!next.length)throw lastError??new AppError(ErrorCode.NO_FEASIBLE_PLAN,'有界候选中暂未找到完整可行路径');
    // Keep a small Pareto frontier across time, walking and known money. A slower
    // early leg may be necessary to leave walking/fare capacity for later legs.
    next.sort(rank);
    const frontier=next.filter((s,i)=>!next.some((o,j)=>j!==i&&o.localPassUsed===s.localPassUsed&&o.clock<=s.clock&&o.walkUsed<=s.walkUsed&&o.feeUsed<=s.feeUsed&&o.unknownFares<=s.unknownFares&&
      (o.clock<s.clock||o.walkUsed<s.walkUsed||o.feeUsed<s.feeUsed||o.unknownFares<s.unknownFares||j<i)));
    const byWalk=[...frontier].sort((x,y)=>penalty(x)-penalty(y)||x.walkUsed-y.walkUsed||x.clock-y.clock);
    const byFee=[...frontier].sort((x,y)=>penalty(x)-penalty(y)||x.feeUsed-y.feeUsed||x.clock-y.clock);
    const known=[...frontier].sort((x,y)=>penalty(x)-penalty(y)||x.unknownFares-y.unknownFares||x.clock-y.clock);
    states=[...new Set([frontier[0]!,byWalk[0]!,byFee[0]!,known[0]!,...frontier])].slice(0,8);
  }
  states.sort(rank);
  const best=states.find(s=>validate(s.activities,pref,{attractions:[...facts.values()],legs:s.legs,origin,destination,routeStops:stops,stayEvents:s.stayEvents}).passed)??states[0]!;
  return { activities:best.activities, legs:best.legs, origin, destination, routeComplete: true, timeZone: 'Asia/Shanghai',waypointMode:pref.waypointMode??'MANUAL',...(stops?{routeStops:stops,stayEvents:best.stayEvents}:{}) };
}

/** Server-owned route, time and fee rebuilding, including the final destination leg. */
export async function rebuildJourney(pref: Preference, spots: Attraction[], origin: RoutePoint, destination: RoutePoint,
  provider: MapProvider, confirmedModes?: TravelMode[], deadlineMs = Date.now() + 5000, attractions: Attraction[] = spots): Promise<RebuiltJourney> {
  return buildJourney(pref, spots, origin, destination, new RouteCache(provider, deadlineMs), new Map(attractions.map(a => [a.attractionId, a])), confirmedModes);
}
/** Transitional wrapper. Saving code must use rebuildJourney plus full-context validation. */
export async function rebuildActivities(pref: Preference, spots: Attraction[], origin: Coord, provider: MapProvider, confirmedModes: TravelMode[]): Promise<PlannedActivity[]> {
  const deadlineMs = Date.now() + 5000;
  const destination = await resolveRoutePoint(pref.destination, spots, provider, deadlineMs);
  if (!destination) throw new AppError(ErrorCode.VALIDATION_FAILED, '无法识别终点');
  return (await rebuildJourney(pref, spots, asPoint(origin, pref.origin, spots), destination, provider, confirmedModes, deadlineMs)).activities;
}

function nearby(start: RoutePoint, spots: Attraction[]): Attraction[] {
  const remaining = [...spots], out: Attraction[] = []; let cursor = start.coord;
  while (remaining.length) {
    remaining.sort((a, b) => haversineMeters(cursor, a) - haversineMeters(cursor, b));
    const next = remaining.shift(); if (!next) break; out.push(next); cursor = next;
  }
  return out;
}
function variants(spots: Attraction[]): Attraction[][] {
  const candidates = [spots, [...spots].reverse()];
  for (let i = 1; i < Math.min(spots.length, 5); i++) candidates.push([...spots.slice(i), ...spots.slice(0, i)]);
  return candidates.filter((seq, i, all) => all.findIndex(other => other.map(a => a.attractionId).join('|') === seq.map(a => a.attractionId).join('|')) === i);
}

export async function order(input: OrderInput): Promise<OrderResult> {
  const { pref, provider, deadlineMs } = input;
  const all = input.attractions ?? input.candidates, facts = new Map(all.map(a => [a.attractionId, a]));
  const origin = asPoint(input.origin, pref.origin, all), destination = asPoint(input.destination, pref.destination, all);
  const reserve=provider.kind==='amap' ? Math.min(100,Math.max(1,Math.floor((deadlineMs-Date.now())*.15))) : 0;
  const onlineDeadline=deadlineMs-reserve;
  const cache = new RouteCache(provider, onlineDeadline), excluded = new Map<string, ExcludedSpot>();
  const matches = (a: Attraction, refs: string[]) => refs.includes(a.attractionId) || refs.includes(a.name);
  const mandatory = input.candidates.filter(a => matches(a, pref.mustVisit));
  const first=mandatory.find(a=>a.attractionId===origin.attractionId),last=mandatory.find(a=>a.attractionId===destination.attractionId&&a!==first);
  const middle=mandatory.filter(a=>a!==first&&a!==last);
  const anchors=preferenceStops(pref,all);
  const optional = input.candidates.filter(a => !matches(a, pref.mustVisit) && !matches(a, pref.avoidVisit)&&a.attractionId!==origin.attractionId&&a.attractionId!==destination.attractionId &&
    !anchors?.some(s=>s.attractionId===a.attractionId||sameStopCoord(s.coord,{lat:a.lat,lng:a.lng})));
  let selected: Attraction[] = [], best: RebuiltJourney | undefined, fallback: RebuiltJourney | undefined, timedOut = false;
  let estimateSeed:RebuiltJourney|undefined;
  if(provider.kind==='amap' && reserve>0){
    // The existing local solver builds a full, validated fallback; it never calls an online service.
    const seed=await order({...input,provider:estimateProvider,deadlineMs:Math.min(onlineDeadline,Date.now()+reserve)});
    if(seed.routeComplete && (seed.activities.length||pref.routeStops) && validate(seed.activities,pref,{...seed,attractions:all}).passed)estimateSeed=seed;
  }
  const record = (a: Attraction, reason: string) => excluded.set(a.attractionId, { attractionId: a.attractionId, name: a.name, reason });
  async function attempt(spots: Attraction[]): Promise<RebuiltJourney | undefined> {
    let lastReason = '完整行程不满足当前约束';
    for (const strategy of ['normal', 'fast', 'cheap'] as const) {
      checkDeadline(onlineDeadline);
      try {
        const journey = await buildJourney(pref, spots, origin, destination, cache, facts, undefined, strategy);
        fallback ??= journey;
        const result = validate(journey.activities, pref, { ...journey, attractions: all });
        if (result.passed) return journey;
        lastReason = result.violations.map(v => v.message).join('；');
      } catch (error) {
        if (!(error instanceof AppError) || error.code !== ErrorCode.NO_FEASIBLE_PLAN) throw error;
        lastReason = error.message;
      }
    }
    for (const a of spots) record(a, lastReason);
    return undefined;
  }
  try {
    for (const middleOrder of variants(nearby(origin, middle))) {
      const seq=[...(first?[first]:[]),...middleOrder,...(last?[last]:[])];
      const candidate = await attempt(seq);
      if (candidate) { selected = seq; best = candidate; break; }
    }
    if (best) {
      const remaining = [...optional];
      while (remaining.length) {
        checkDeadline(onlineDeadline);
        const last = selected[selected.length - 1], cursor = last ? point(last) : origin;
        remaining.sort((a, b) => haversineMeters(cursor.coord, a) - haversineMeters(cursor.coord, b));
        let added = false;
        for (let i = 0; i < remaining.length; i++) {
          const a = remaining[i]; if (!a) continue;
          const next=last?[...selected.slice(0,-1),a,last]:[...selected,a];
          const candidate = await attempt(next);
          if (candidate) { selected=next; best = candidate; remaining.splice(i, 1); added = true; break; }
        }
        if (!added) break;
      }
    }
  } catch (error) {
    if (!(error instanceof SolveDeadlineError)) throw error;
    timedOut = true;
  }
  if(timedOut && !best && !fallback && estimateSeed){
    const seedSpots=estimateSeed.activities.map(activity=>facts.get(activity.attractionId)!).filter(Boolean);
    try {
      const recovered=await buildJourney(pref,seedSpots,origin,destination,new RouteCache(cache.recoveryProvider(),deadlineMs),facts);
      if(validate(recovered.activities,pref,{...recovered,attractions:all}).passed)fallback=recovered;
    } catch(error) {
      if(!(error instanceof SolveDeadlineError) && !(error instanceof AppError && error.code===ErrorCode.NO_FEASIBLE_PLAN))throw error;
      fallback={...estimateSeed,legs:estimateSeed.legs.map(leg=>leg.noMovement ? leg : {...leg,degradationReason:'TIMEOUT',warnings:['查询已超时；路线待查询，本段仅为估算']})};
    }
  }
  // Recovery makes no online requests and cannot turn estimates into solid road geometry.
  const result = best ?? fallback ?? { activities: [], legs: [], origin, destination, routeComplete: false, timeZone: 'Asia/Shanghai' as const };
  for (const a of result.activities) excluded.delete(a.attractionId);
  const estimated = result.legs.some(l => l.source === 'estimate'&&!l.noMovement);
  const warnings = [...new Set(result.legs.flatMap(l => l.warnings ?? []))];
  if (estimated) warnings.push('路线采用合理估算，请为现场路况、等待和接驳预留余量');
  if (timedOut) warnings.push('求解已在截止时间停止，返回截止前构建的完整候选');
  return { ...result, excluded: [...excluded.values()], timedOut, estimated, warnings };
}
