/** Independent final-journey validation; no planner or provider dependency. */
import type { Attraction, PlannedActivity, Preference, RoutePoint, RouteStop, StopStayEvent, TripLeg, ValidationResult, Violation, WaypointMode } from '../../shared/types.js';
import { normalizeRouteStops, routeStopPoint, sameStopCoord, waypointModeSchema } from '../../shared/route-stops.js';

export const BUS_DAY_PASS_FEE = 20;
export interface ValidationContext { attractions: Attraction[]; legs: TripLeg[]; origin: RoutePoint; destination: RoutePoint; routeStops?: RouteStop[]; waypointMode?: WaypointMode; stayEvents?: StopStayEvent[] }
function budget(pref: Preference): number | null {
  return pref.budgetAmount === null ? null : pref.budgetAmount * (pref.budgetScope === 'PER_PERSON' ? pref.partySize ?? 1 : 1);
}
function finite(value: number): boolean { return Number.isFinite(value) && value >= 0; }
function clockMinute(value: string): number | null {
  if (value === '24:00') return 1440;
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [h, m] = value.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}
function samePoint(a: RoutePoint | undefined, b: RoutePoint): boolean {
  return !!a && !!a.coord && Number.isFinite(a.coord.lat) && Number.isFinite(a.coord.lng) &&
    Math.abs(a.coord.lat) <= 90 && Math.abs(a.coord.lng) <= 180 &&
    Math.abs(a.coord.lat - b.coord.lat) < 0.000001 && Math.abs(a.coord.lng - b.coord.lng) < 0.000001 &&
    (!b.attractionId || a.attractionId === b.attractionId) && (!b.stopId || a.stopId===b.stopId);
}

/** Independently consume each leg target as either the next activity or next authoritative anchor. */
function manualChain(activities:PlannedActivity[],stops:RouteStop[],context:ValidationContext,base:number,dayEnd:number,facts:Map<string,Attraction>,add:(code:string,message:string,field:string)=>void){
  const points:RoutePoint[]=[routeStopPoint(stops[0]!)],incoming:number[]=[],prior:number[]=[],departures:number[]=[];
  let clock=base,nextStop=1,nextActivity=0,eventIndex=0,userMinutes=0,previousActivity:PlannedActivity|undefined;
  const events=context.stayEvents??[];
  const stay=(stop:RouteStop,stage:number,absorbed=0)=>{
    const minutes=Math.max(0,stop.stayMinutes-absorbed);
    if(!minutes)return;
    const e=events[eventIndex++],leave=clock+minutes*60000;
    if(!e||e.stopId!==stop.stopId||e.stageIndex!==stage||e.stayMinutes!==minutes||Date.parse(e.plannedArrive??'')!==clock||Date.parse(e.plannedLeave??'')!==leave)
      add('USER_STAY_INVALID',`「${stop.name}」用户停留事件与确认条件或时刻不符`,'stayEvents');
    userMinutes+=minutes;clock=leave;
    if(clock>=dayEnd)add('SINGLE_DAY_EXCEEDED','用户停留未能在出行当日内完成','durationLimit');
  };
  const first=activities[0],firstFact=first?facts.get(first.attractionId):undefined;
  const absorbsOrigin=firstFact&&sameStopCoord({lat:firstFact.lat,lng:firstFact.lng},stops[0]!.coord)&&context.legs[0]?.to.attractionId===firstFact.attractionId;
  stay(stops[0]!,0,absorbsOrigin?firstFact.stayDurationMin:0);
  context.legs.forEach((leg,index)=>{
    const stage=nextStop-1,expectedStop=stops[nextStop];
    departures[index]=clock;
    const next=activities[nextActivity],fact=next?facts.get(next.attractionId):undefined;
    let target:RoutePoint;
    if(leg.toStopId!==undefined){
      target=expectedStop?routeStopPoint(expectedStop):context.destination;
      if(!expectedStop||leg.toStopId!==expectedStop.stopId||!samePoint(leg.to,target))add('WAYPOINT_ORDER_INVALID',`第 ${index+1} 段没有按确认顺序到达下一个锚点`,'routeStops');
      if(expectedStop){nextStop++;}
    }else if(next&&fact){
      target={name:fact.name,attractionId:fact.attractionId,coord:{lat:fact.lat,lng:fact.lng}};
      incoming[nextActivity]=index;prior[nextActivity]=clock;nextActivity++;
      if(next.stageIndex!==stage)add('STAGE_INDEX_INVALID',`「${fact.name}」活动区间与锚点访问顺序不符`,'activities');
    }else{target=context.destination;add('ROUTE_DISCONNECTED',`第 ${index+1} 段不是下一个活动或用户锚点`,'legs');}
    const from=points.at(-1)!;
    if(leg.stageIndex!==stage)add('STAGE_INDEX_INVALID',`第 ${index+1} 段区间与实际锚点顺序不符`,'legs');
    if(leg.fromStopId!==from.stopId||leg.toStopId!==target.stopId||leg.from.stopId!==from.stopId||leg.to.stopId!==target.stopId||
      leg.to.attractionId!==target.attractionId||leg.from.attractionId!==from.attractionId)add('STOP_REFERENCE_INVALID',`第 ${index+1} 段锚点身份与端点投影不符`,'legs');
    points.push(target);
    clock+=finite(leg.seconds)?Math.ceil(leg.seconds/60)*60000:0;
    if(leg.toStopId!==undefined&&expectedStop){
      const previousFact=previousActivity?facts.get(previousActivity.attractionId):undefined;
      const absorbed=previousFact&&leg.noMovement&&sameStopCoord({lat:previousFact.lat,lng:previousFact.lng},expectedStop.coord)?previousFact.stayDurationMin:0;
      stay(expectedStop,stage,absorbed);previousActivity=undefined;
    }else if(next&&fact){
      clock+=(finite(next.waitMinutes??0)?next.waitMinutes??0:0)*60000+(finite(fact.stayDurationMin)?fact.stayDurationMin:0)*60000;
      if(clock>=dayEnd)add('SINGLE_DAY_EXCEEDED','库内活动未能在出行当日内完成','durationLimit');
      previousActivity=next;
    }
  });
  if(nextStop!==stops.length)add('WAYPOINT_ORDER_INVALID','路线未按序覆盖全部用户锚点并抵达终点','routeStops');
  if(nextActivity!==activities.length)add('ROUTE_INCOMPLETE','路线未覆盖全部库内游览活动','activities');
  if(eventIndex!==events.length)add('USER_STAY_INVALID','存在未绑定用户选择的额外停留事件','stayEvents');
  return {points,incoming,prior,departures,userMinutes};
}

/** Missing context is a hard failure, including for legacy two-argument callers. */
export function validate(activities: PlannedActivity[], pref: Preference, context?: ValidationContext): ValidationResult {
  const violations: Violation[] = [], uncertainties: Violation[] = [];
  const add = (code: string, message: string, field: string) => violations.push({ code, message, field });
  const uncertain = (code: string, message: string, field: string) => uncertainties.push({ code, message, field });
  const legs = context?.legs ?? [];
  const facts = new Map((context?.attractions ?? []).map(a => [a.attractionId, a]));
  const allowed = pref.allowedModes ?? ['WALK', 'BIKE', 'BUS'];
  let stops:RouteStop[]|undefined;
  const prefMode=pref.waypointMode===undefined?'MANUAL':pref.waypointMode;
  const planMode=context?.waypointMode===undefined?'MANUAL':context.waypointMode;
  if(!waypointModeSchema.safeParse(prefMode).success || !waypointModeSchema.safeParse(planMode).success || prefMode!==planMode) add('WAYPOINT_MODE_INVALID','方案途经模式未知或与确认条件不一致','waypointMode');
  if(pref.routeStops){
    try{stops=normalizeRouteStops(pref.routeStops,context?.attractions);}catch{add('ROUTE_STOPS_INVALID','用户锚点角色、坐标、数量或库内身份无效','routeStops');}
    if(stops&&context){
      const key=(rows:RouteStop[])=>JSON.stringify(rows.map(s=>[s.stopId,s.role,s.name,s.coord.lat,s.coord.lng,s.system,s.source,s.verified,s.attractionId??null,s.stayMinutes,s.note??'']));
      if(!context.routeStops||key(context.routeStops)!==key(stops))add('WAYPOINT_ORDER_INVALID','方案锚点与权威确认条件不一致','routeStops');
      if(!samePoint(context.origin,routeStopPoint(stops[0]!))||!samePoint(context.destination,routeStopPoint(stops.at(-1)!)))add('ENDPOINT_CHANGED','路线起终点与确认锚点坐标或身份不符','routeStops');
    }
  }else if(context?.routeStops)add('ROUTE_STOPS_UNBOUND','方案锚点未绑定确认条件','routeStops');
  if(context)for(const endpoint of [context.origin,context.destination]){
    if(endpoint.attractionId){
      const fact=facts.get(endpoint.attractionId);
      if(!fact||!samePoint(endpoint,{name:fact.name,attractionId:fact.attractionId,coord:{lat:fact.lat,lng:fact.lng}}))add('ENDPOINT_CHANGED','起终点资料与当前景点目录不一致，请重新生成','legs');
    }
  }
  if (pref.budgetAmount !== null && pref.budgetScope === null) uncertain('BUDGET_SCOPE_UNKNOWN', '预算口径尚未确认，暂按全组总额保守估计', 'budgetScope');
  if (pref.budgetAmount === null) uncertain('BUDGET_UNKNOWN', '尚未设置预算上限，请结合费用估计自行确认', 'budgetAmount');
  const base = Date.parse(`${pref.tripDate}T${pref.departTime}:00+08:00`);
  const dayStart = Date.parse(`${pref.tripDate}T00:00:00+08:00`), dayEnd = dayStart + 86400000;
  if (!Number.isFinite(base) || !Number.isFinite(dayStart)) add('INVALID_TIME_BASE', '日期或出发时间缺失/无效', 'departTime');
  if (!context || legs.length !== activities.length + (stops?stops.length-1:1)) add('ROUTE_INCOMPLETE', '路线必须连续覆盖起点、所有活动和锚点并抵达终点', 'destination');
  const chain=stops&&context?manualChain(activities,stops,context,base,dayEnd,facts,add):undefined;
  if (allowed.length === 0) add('NO_ALLOWED_MODE', '至少允许一种交通方式', 'allowedModes');
  const visited = new Set<string>();
  let stayMinutes = 0, waitMinutes = 0, admissionFee = 0, previousLeave = base;
  const expectedPoints: RoutePoint[] = chain?chain.points:context ? [context.origin] : [];

  activities.forEach((activity, index) => {
    const fact = facts.get(activity.attractionId);
    if (activity.seq !== index + 1 || visited.has(activity.attractionId)) add('ACTIVITY_SEQUENCE_INVALID', '活动序号不连续或包含重复景点', 'activities');
    visited.add(activity.attractionId);
    if (!fact) { add('ATTRACTION_UNKNOWN', `没有景点 ${activity.attractionId} 的服务端事实`, 'activities'); return; }
    if(!chain)expectedPoints.push({ name: fact.name, attractionId: fact.attractionId, coord: { lat: fact.lat, lng: fact.lng } });
    if (!finite(fact.stayDurationMin) || !finite(activity.stayDurationMin) || activity.stayDurationMin !== fact.stayDurationMin) add('STAY_DURATION_INVALID', `「${fact.name}」停留时长与服务端事实不符`, 'activities');
    stayMinutes += finite(fact.stayDurationMin) ? fact.stayDurationMin : 0;
    const waiting = activity.waitMinutes ?? 0;
    if (!finite(waiting)) add('WAIT_INVALID', `「${fact.name}」等待时长无效`, 'activities');
    waitMinutes += finite(waiting) ? waiting : 0;
    const arrive = Date.parse(activity.plannedArrive ?? ''), leave = Date.parse(activity.plannedLeave ?? '');
    const leg = legs[chain?chain.incoming[index]!:index], travel = leg && finite(leg.seconds) ? Math.ceil(leg.seconds / 60) * 60000 : 0;
    const priorLeave=chain?chain.prior[index]:previousLeave;
    if (!Number.isFinite(arrive) || !Number.isFinite(leave) || arrive !== priorLeave! + travel + waiting * 60000 || leave !== arrive + fact.stayDurationMin * 60000) add('ACTIVITY_TIME_INVALID', `「${fact.name}」到达、等待、停留与前序时间不连续`, 'activities');
    if (leg && (activity.legMode !== leg.mode || activity.legRouteTime !== leg.seconds || activity.legMeters !== leg.meters || activity.legSource !== leg.source)) add('ACTIVITY_LEG_MISMATCH', `「${fact.name}」入段数据与完整路线不一致`, 'activities');
    previousLeave = leave;

    const open = fact.openInfo;
    if (open?.state === 'KNOWN' && open.closedDates?.includes(pref.tripDate ?? '')) add('ATTRACTION_CLOSED', `「${fact.name}」在出行日期不开放`, 'tripDate');
    else if (open?.state === 'KNOWN' && Array.isArray(open.windows)) {
      const weekday = new Date(`${pref.tripDate}T12:00:00+08:00`).getUTCDay();
      const parsed = open.windows.filter(w => !w.days || w.days.includes(weekday)).map(w => ({ start: clockMinute(w.start), end: clockMinute(w.end) }));
      const malformed = parsed.some(w => w.start === null || w.end === null || w.start >= w.end);
      const fits = parsed.some(w => w.start !== null && w.end !== null && arrive >= dayStart + w.start * 60000 && leave <= dayStart + w.end * 60000);
      if (malformed) uncertain('OPEN_INFO_UNKNOWN', `「${fact.name}」开放时段格式不完整，需核实`, 'openInfo');
      else if (!fits) add('OUTSIDE_OPEN_WINDOW', `「${fact.name}」不能在已知开放时段内完成全部停留`, 'openInfo');
    } else uncertain('OPEN_INFO_UNKNOWN', `「${fact.name}」开放时间未核实，先按计划时段可进入估算`, 'openInfo');

    const fee = fact.feeInfo, amount = fee && finite(fee.amount) ? fee.amount : 0;
    admissionFee += amount * (fee?.scope === 'PER_PERSON' ? pref.partySize ?? 1 : 1);
    if (!fee || fee.state !== 'KNOWN') uncertain('FEE_UNKNOWN', `「${fact.name}」费用未知，${amount === 0 ? '此项费用待核实，请预留预算' : `暂按 ${amount} 元估算`}`, 'feeInfo');
    if (fee?.scope !== 'PER_PERSON' && fee?.scope !== 'PER_GROUP') uncertain('FEE_SCOPE_UNKNOWN', `「${fact.name}」收费人数口径未核实，暂按整组计入`, 'feeInfo');
    if (fee && !finite(fee.amount)) uncertain('FEE_UNKNOWN', `「${fact.name}」缺少有效收费金额，暂未计入费用`, 'feeInfo');
    if (fact.verifyStatus !== 'VERIFIED') uncertain('ATTRACTION_UNVERIFIED', `「${fact.name}」的现场信息尚未完成核验`, 'verifyStatus');
    if (pref.petNeed) {
      if (fact.petPolicy === 'FORBIDDEN') add('PET_FORBIDDEN', `「${fact.name}」明确不允许携宠`, 'petNeed');
      else if (fact.petPolicy !== 'ALLOWED') uncertain('PET_POLICY_UNKNOWN', `「${fact.name}」携宠规则未知，请出行前核实`, 'petNeed');
    }
  });
  if (context&&!chain) expectedPoints.push(context.destination);
  if(context){
    const used=new Set([...visited,context.origin.attractionId,context.destination.attractionId]);
    for(const fact of context.attractions)if(used.has(fact.attractionId)&&fact.coordinateReference){
      const ref=fact.coordinateReference;
      uncertain('COORDINATE_REFERENCE_ONLY',`「${fact.name}」使用公开参考点，入口未核实；${ref.attribution}（${ref.licence}）：${ref.entityUrl}；许可 ${ref.licenceUrl}`,'coordinates');
    }
  }

  let routeMinutes = 0, walkMeters = 0, busFee = 0, otherTransportFee = 0;
  legs.forEach((leg, index) => {
    if(leg.noMovement && (leg.seconds!==0||leg.meters!==0||!samePoint(leg.from,{...leg.to,attractionId:undefined,stopId:undefined}))) add('NO_MOVEMENT_INVALID','零移动路段必须位于同一点且距离与用时为零','legs');
    if (leg.source !== 'amap' && leg.source !== 'estimate') add('ROUTE_SOURCE_INVALID', `第 ${index + 1} 段路线来源无效`, 'legs');
    if (!finite(leg.seconds) || !finite(leg.meters)) add('ROUTE_METRIC_INVALID', `第 ${index + 1} 段路线耗时或距离无效`, 'legs');
    routeMinutes += finite(leg.seconds) ? Math.ceil(leg.seconds / 60) : 0;
    if (leg.mode === 'WALK') walkMeters += finite(leg.meters) ? leg.meters : 0;
    if (leg.walkingMeters !== undefined && !finite(leg.walkingMeters)) add('ROUTE_WALK_INVALID', `第 ${index + 1} 段接驳步行距离无效`, 'legs');
    if (leg.mode !== 'WALK' && leg.walkingMeters !== undefined && finite(leg.walkingMeters)) walkMeters += leg.walkingMeters;
    if (!leg.noMovement && leg.mode === 'BUS' && leg.walkingMeters === undefined) uncertain('TRANSIT_WALK_UNKNOWN', `第 ${index + 1} 段公交接驳步行距离未返回，步行合计尚不完整`, 'legs');
    const knownFare = typeof leg.fare?.amount === 'number';
    if (leg.fare && ((knownFare ? !finite(leg.fare.amount!) : leg.fare.state !== 'UNKNOWN') ||
      !['PER_PERSON', 'PER_GROUP'].includes(leg.fare.scope) || !['amap', 'estimate'].includes(leg.fare.source) ||
      leg.mode === 'TAXI' && leg.fare.scope !== 'PER_GROUP')) {
      add('ROUTE_FARE_INVALID', `第 ${index + 1} 段交通票价数据无效`, 'feeInfo');
    } else if (leg.fare && knownFare && !(leg.mode === 'BUS' && leg.source === 'estimate')) {
      const fare = leg.fare.amount! * (leg.fare.scope === 'PER_PERSON' ? pref.partySize ?? 1 : 1);
      if (leg.mode === 'BUS') busFee += fare;
      else otherTransportFee += fare;
      if (leg.fare.source === 'estimate') uncertain('TRANSIT_FARE_ESTIMATED', `第 ${index + 1} 段票价为估算，实际收费请向运营方核实`, 'feeInfo');
    } else if (!leg.noMovement && leg.mode === 'BUS' && leg.source === 'amap') {
      uncertain('TRANSIT_FARE_UNKNOWN', `第 ${index + 1} 段公交票价未返回，暂未计入费用，不代表免费`, 'feeInfo');
    }
    if (!leg.noMovement && leg.mode === 'DRIVE') uncertain('DRIVE_COST_UNKNOWN', '驾车油费与停车费未知，暂未计入完整费用，不代表免费；请考虑停车', 'feeInfo');
    if (!leg.noMovement && leg.mode === 'TAXI' && !knownFare) uncertain('TAXI_FARE_UNKNOWN', '本段打车费用未返回，按车计费金额待核实，暂未计入费用，不代表免费', 'feeInfo');
    if (!allowed.includes(leg.mode)) add('MODE_NOT_ALLOWED', `第 ${index + 1} 段使用了未允许的交通方式 ${leg.mode}`, 'allowedModes');
    const from = expectedPoints[index], to = expectedPoints[index + 1];
    if (leg.seq !== index + 1 || !from || !to || !samePoint(leg.from, from) || !samePoint(leg.to, to)) add('ROUTE_DISCONNECTED', `第 ${index + 1} 段起终点与活动链不一致`, 'legs');
    const depart = chain?chain.departures[index]:index === 0 ? base : Date.parse(activities[index - 1]?.plannedLeave ?? '');
    const legDepart = Date.parse(leg.plannedDepart), legArrive = Date.parse(leg.plannedArrive);
    if (!Number.isFinite(legDepart) || !Number.isFinite(legArrive) || legDepart !== depart || legArrive !== legDepart + Math.ceil(leg.seconds / 60) * 60000) add('ROUTE_TIME_INVALID', `第 ${index + 1} 段时间与前后行程不连续`, 'legs');
    if (legArrive >= dayEnd || legDepart < dayStart) add('SINGLE_DAY_EXCEEDED', '行程未能在上海时区的出行当日内完成', 'durationLimit');
    if (leg.source === 'estimate'&&!leg.noMovement) uncertain('ROUTE_ESTIMATED', `第 ${index + 1} 段为路线估算，非实时路况`, 'legs');
    if (!leg.noMovement && leg.mode==='BUS' && leg.source==='amap' && leg.queryDepart &&
      Date.parse(leg.queryDepart)!==Date.parse(leg.plannedDepart)) {
      uncertain('TRANSIT_QUERY_TIME_CHANGED',`第 ${index + 1} 段公交计划出发时刻已变化；线路与耗时沿用前次查询，班次需重新核实，当前到达时间按该次耗时估算`,'legs');
    }
    if (!leg.noMovement&&leg.mode === 'BUS' && leg.source === 'estimate') for (const point of [from, to]) {
      const fact = point?.attractionId ? facts.get(point.attractionId) : undefined;
      if (fact?.busReachable === false) add('BUS_UNREACHABLE', `「${fact.name}」没有可用巴士接驳`, 'allowedModes');
      else if (!fact || fact.busSchedule?.known !== true) uncertain('BUS_SCHEDULE_UNKNOWN', `「${point?.name ?? '站点'}」巴士接驳与班次需核实`, 'allowedModes');
    }
  });
  const usesLocalBus = legs.some(l => !l.noMovement&&l.mode === 'BUS' && l.source === 'estimate');
  if (usesLocalBus) {
    busFee += BUS_DAY_PASS_FEE * (pref.partySize ?? 1);
    uncertain('BUS_FARE_ESTIMATED', '本地巴士估算按一日票约20元/人计一次，价格与适用线路需以运营方为准', 'feeInfo');
  }
  if (legs.some(l => !l.noMovement&&l.mode === 'BIKE')) uncertain('BIKE_COST_UNKNOWN', '骑行按可使用自行车估算；租赁费用未计入，请核实车辆和收费', 'feeInfo');
  const totalFee = admissionFee + busFee + otherTransportFee, totalMinutes = stayMinutes + waitMinutes + routeMinutes + (chain?.userMinutes??0);
  const resolve = (ref: string) => context?.attractions.find(a => a.attractionId === ref || a.name === ref)?.attractionId ?? ref;
  const mustVisitMissing = pref.mustVisit.filter(ref => !visited.has(resolve(ref))), avoidVisitHit = pref.avoidVisit.filter(ref => visited.has(resolve(ref)));
  if (mustVisitMissing.length) add('MUST_VISIT_MISSING', `必去景点未覆盖：${mustVisitMissing.join('、')}`, 'mustVisit');
  if (avoidVisitHit.length) add('AVOID_VISIT_HIT', `行程包含不去景点：${avoidVisitHit.join('、')}`, 'avoidVisit');
  if (pref.mustVisit.some(ref => pref.avoidVisit.map(resolve).includes(resolve(ref)))) add('MUST_AVOID_OVERLAP', '同一景点同时要求必去和不去', 'mustVisit');
  if (pref.durationLimit !== null && totalMinutes > pref.durationLimit) add('TIME_LIMIT_EXCEEDED', `总时长 ${totalMinutes} 分钟超过上限 ${pref.durationLimit} 分钟`, 'durationLimit');
  if (pref.walkLimit !== null && walkMeters > pref.walkLimit) add('WALK_LIMIT_EXCEEDED', `步行总距离 ${walkMeters} 米超过上限 ${pref.walkLimit} 米`, 'walkLimit');
  const limit = budget(pref);
  if (limit !== null && totalFee > limit) add('BUDGET_EXCEEDED', `总费用 ${totalFee} 元超过预算 ${limit} 元`, 'budgetAmount');
  return { passed: violations.length === 0, violations,
    uncertainties: uncertainties.filter((v, i, all) => all.findIndex(x => x.code === v.code && x.message === v.message) === i),
    verdict: violations.length ? 'INFEASIBLE' : uncertainties.length ? 'ESTIMATED' : 'FEASIBLE',
    metrics: { totalMinutes, totalFee, walkMeters, busFee, mustVisitMissing, avoidVisitHit } };
}

/** Legacy dimension helpers never constitute complete journey acceptance. */
export function checkTimeLimit(activities: PlannedActivity[], pref: Preference): boolean {
  return pref.durationLimit === null || activities.reduce((n, a) => n + a.stayDurationMin + Math.ceil(a.legRouteTime / 60) + (a.waitMinutes ?? 0), 0) <= pref.durationLimit;
}
export function checkBudget(activities: PlannedActivity[], pref: Preference): boolean {
  const limit = budget(pref);
  return limit === null || activities.reduce((n, a) => n + a.estFee, 0) + (activities.some(a => a.legMode === 'BUS') ? BUS_DAY_PASS_FEE * (pref.partySize ?? 1) : 0) <= limit;
}
export function checkMustVisit(activities: PlannedActivity[], pref: Preference): boolean { return pref.mustVisit.every(id => activities.some(a => a.attractionId === id)); }
export function checkAvoidVisit(activities: PlannedActivity[], pref: Preference): boolean { return pref.avoidVisit.every(id => activities.every(a => a.attractionId !== id)); }
