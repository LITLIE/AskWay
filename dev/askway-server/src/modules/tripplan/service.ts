/**
 * modules/tripplan/service.ts —— 行程版本化服务
 *
 * 依据系统设计 §9-T03 实现要点 5：
 *   - 保存前**先跑独立校验**（validator），不通过不落库
 *   - 版本号 `version_no` 递增；乐观锁防覆盖（客户端带 expectedVersionNo 时校验，失败 code 4001）
 *   - 幂等：与最新版本内容一致则不新建版本，返回既有版本
 *   - 归属校验：读取他用户的版本 → 1003
 */

import { createHash, randomUUID } from 'node:crypto';
import { getDb } from '../../db/index.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import type { Attraction, Itinerary, Journey, JourneyGroup, OnlineJourney, PlannedActivity, Preference, RoutePoint, RouteStop, StopStayEvent, TripLeg, TripStatus, TripVersion, TravelMode, ValidationResult } from '../../shared/types.js';
import { TRAVEL_MODES, type WaypointMode } from '../../shared/types.js';
import { getConfirmedPreference, TRACKED_FIELDS } from '../condition/service.js';
import { listAttractions } from '../content/service.js';
import { LocalMapProvider } from '../map/local.js';
import { mapProvider } from '../map/index.js';
import type { MapProvider } from '../map/provider.js';
import { buildSummary } from '../planner/explain.js';
import { rebuildJourney, resolveRoutePoint } from '../planner/order.js';
import { ensureOwnership } from '../auth/service.js';
import { validate } from '../validator/service.js';
import { canonicalJson, conditionKey, planChanges, planKey, readTicket, receiptFor, receiptPreference, signTicket, withoutReceipt } from '../planner/receipt.js';
import { ensureCurrentJourney } from '../planning/store.js';
import { preferenceStops, normalizeRouteStops, routeStopPoint } from '../../shared/route-stops.js';

/** 内容哈希所需的最小活动形状。 */
interface HashableActivity {
  seq: number;
  attractionId: string;
  legMode: TravelMode;
}

/** TRIP_VERSION 表行结构。 */
interface VersionRow {
  version_id: string;
  user_id: string;
  journey_id: string | null;
  version_no: number;
  status: string;
  summary: string;
  confirmed_pref_snapshot: string;
  created_at: string;
  updated_at: string;
  journey_snapshot: string;
}

/** TRIP_ACTIVITY 连接景点后的读取视图。 */
export interface TripActivityView {
  waitMinutes?: number;
  feeState?: 'KNOWN' | 'UNKNOWN';
  notices?: string[];
  activityId: string;
  seq: number;
  attractionId: string;
  attractionName: string;
  lat: number;
  lng: number;
  plannedArrive: string | null;
  plannedLeave: string | null;
  stayDurationMin: number;
  estFee: number;
  legRouteTime: number;
  legMode: TravelMode;
  reason: string;
}

/** 行程详情。 */
export interface TripDetail {
  routeStops?: RouteStop[];
  waypointMode?: WaypointMode;
  stayEvents?: StopStayEvent[];
  version: TripVersion;
  activities: TripActivityView[];
  origin?: RoutePoint;
  destination?: RoutePoint;
  legs?: TripLeg[];
  routeComplete?: boolean;
  timeZone?: 'Asia/Shanghai';
  warnings?: string[];
  validation?: ValidationResult;
  onlineJourney?: OnlineJourney;
  onlineStatus?: 'available' | 'unavailable';
}

/** 保存参数。 */
export interface SaveOptions {
  planReceipt?: string;
  reviewToken?: string;
  /** 待保存的活动序列；缺省则依据已确认条件重新生成。 */
  activities?: PlannedActivity[];
  /** 最后一个景点到终点的交通方式；不包含客户端路线或费用数据。 */
  destinationLegMode?: TravelMode;
  /** 乐观锁：客户端基于的版本号。 */
  expectedVersionNo?: number;
  /** Internal injection for contract tests; never accepted from HTTP request bodies. */
  provider?: MapProvider;
}

/** 保存结果。 */
export interface SavedResult {
  status:'SAVED';
  versionId: string;
  versionNo: number;
  /** 是否新建（false=幂等命中既有版本）。 */
  created: boolean;
  warnings?: string[];
  onlineJourney?: OnlineJourney;
}
export interface SaveReview {status:'REVIEW_REQUIRED';refreshedPlan:Itinerary;changes:string[];canSave:boolean;reviewToken?:string}
export type SaveResult = SavedResult | SaveReview;

/** 数据库行 → 领域 TripVersion。 */
function toVersion(row: VersionRow): TripVersion {
  return {
    versionId: row.version_id,
    userId: row.user_id,
    versionNo: row.version_no,
    status: row.status as TripStatus,
    summary: JSON.parse(row.summary) as Record<string, unknown>,
    confirmedPrefSnapshot: JSON.parse(row.confirmed_pref_snapshot) as Record<string, unknown>,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * 计算活动序列内容哈希（用于幂等去重）。
 *
 * 说明：以「序号 + 景点 + 各段交通方式（含终点末段）+ 已确认条件」为内容指纹，**不纳入** plannedArrive/plannedLeave
 * 等派生时间。原因：到达时间由「出行基准 + 实时路线耗时」推导，实时路况会使同一
 * 行程在两次生成间产生分钟级漂移；若不排除，将导致「同内容被误判为新版本」。
 * 版本号反映日期、出发时间、预算等确认条件及行程内容变化，忽略路况抖动。
 * @param activities 活动序列
 * @returns sha256 十六进制摘要
 */
function contentHash(activities: HashableActivity[], pref: Partial<Preference>, destinationLegMode: TravelMode, legModes?: TravelMode[]): string {
  const canonical = JSON.stringify({
    activities: activities.map((a) => [a.seq, a.attractionId, a.legMode]),
    destinationLegMode,
    preference: preferenceFingerprint(pref),
    ...(pref.routeStops?{legModes}:{}),
  });
  return createHash('sha256').update(canonical).digest('hex');
}

/** Ignore timestamps/status metadata, but retain every confirmed user condition. */
function preferenceFingerprint(pref: Partial<Preference>): string {
  return JSON.stringify(TRACKED_FIELDS.map((field) => {
    const value = pref[field] ?? (field==='waypointMode'?'MANUAL':null);
    return [field, ['mustVisit','avoidVisit','allowedModes'].includes(field)&&Array.isArray(value) ? [...value].sort() : value];
  }));
}

/** Client supplies selection/order only; authoritative facts come from server sources. */
async function rebuildSubmittedJourney(pref: Preference, submitted: PlannedActivity[], destinationLegMode?: TravelMode, provider: MapProvider = new LocalMapProvider(), legModes?: TravelMode[]): Promise<Journey> {
  const deadlineMs = Date.now() + 5000;
  const all = listAttractions();
  const byId = new Map(all.map((a) => [a.attractionId, a]));
  const seen = new Set<string>();
  const spots = submitted.map((a, index) => {
    const spot = byId.get(a.attractionId);
    if (!spot || seen.has(a.attractionId) || a.seq !== index + 1 || !TRAVEL_MODES.includes(a.legMode)) {
      throw new AppError(ErrorCode.VALIDATION_FAILED, '行程包含未知/重复景点或不连续的活动序号');
    }
    seen.add(a.attractionId);
    return spot;
  });
  // Persistent place identities remain self-owned; route metrics can be queried online.
  const local = new LocalMapProvider();
  const stops=preferenceStops(pref,all);
  const origin = stops?routeStopPoint(stops[0]!):await resolveRoutePoint(pref.origin, all, local, deadlineMs);
  const destination = stops?routeStopPoint(stops.at(-1)!):await resolveRoutePoint(pref.destination, all, local, deadlineMs);
  if (!origin || !destination) throw new AppError(ErrorCode.VALIDATION_FAILED, '离线可保存的行程需使用自有景点库内的起终点，请先修正出行条件');
  const confirmedModes = stops&&legModes ? [...legModes] : submitted.map((a) => a.legMode);
  if (!(stops&&legModes) && destinationLegMode !== undefined) confirmedModes.push(destinationLegMode);
  return rebuildJourney(pref, spots, origin, destination, provider, confirmedModes, deadlineMs, all);
}

function onlineView(journey: Journey, pref: Preference): OnlineJourney {
  const validation = validate(journey.activities, pref, { ...journey, attractions: listAttractions() });
  return { ...journey, summary: buildSummary(journey.activities, validation, journey.legs,journey.routeStops), validation,
    warnings: [...new Set([...(validation.uncertainties ?? []).map(v => v.message), ...journey.legs.flatMap(l => l.warnings ?? [])])],
    queriedAt: new Date().toISOString() };
}

function attachActivityIdentity(online: OnlineJourney | undefined, stored: TripActivityView[]): OnlineJourney | undefined {
  if (!online) return undefined;
  const byId = new Map(stored.map(a => [a.attractionId, a]));
  return { ...online, activities: online.activities.map(a => ({ ...byId.get(a.attractionId), ...a })) };
}

/** When no local schedule exists, retain selection only. Zero-valued storage columns are not displayed as route facts. */
function ownedSelectionOnly(journey: Journey): Journey {
  return { origin:journey.origin,destination:journey.destination,waypointMode:journey.waypointMode??'MANUAL',...(journey.routeStops?{routeStops:normalizeRouteStops(journey.routeStops),stayEvents:journey.stayEvents?.map(e=>({...e,plannedArrive:null,plannedLeave:null}))}:{}),timeZone:'Asia/Shanghai',routeComplete: false, legs: [], activities: journey.activities.map(a => ({
    ...(journey.routeStops?{stageIndex:a.stageIndex}:{}),
    seq: a.seq, attractionId: a.attractionId, attractionName: a.attractionName, plannedArrive: null, plannedLeave: null,
    stayDurationMin: a.stayDurationMin, estFee: a.estFee, feeState: a.feeState, legMode: a.legMode,
    legRouteTime: 0, legMeters: 0, legSource: 'estimate' as const, reason: '按已保存的出行选择保留',
    notices: ['离线仅保留景点顺序与停留安排，交通信息请联网更新'],
  })) };
}

/** Immutable user-owned/open-licensed facts; never include route-provider fields. */
type OwnedFact=Pick<Attraction,'attractionId'|'name'|'lat'|'lng'|'stayDurationMin'|'openInfo'|'feeInfo'|'petPolicy'|'verifyStatus'|'sourceRefs'|'coordinateReference'>;
function ownedFactsFor(journey:Pick<Journey,'activities'|'origin'|'destination'|'routeStops'>,all:Attraction[]):OwnedFact[]{
  const ids=new Set([...journey.activities.map(a=>a.attractionId),journey.origin.attractionId,journey.destination.attractionId,...(journey.routeStops??[]).map(s=>s.attractionId)]);
  return all.filter(a=>ids.has(a.attractionId)).map(({attractionId,name,lat,lng,stayDurationMin,openInfo,feeInfo,petPolicy,verifyStatus,sourceRefs,coordinateReference})=>
    ({attractionId,name,lat,lng,stayDurationMin,openInfo,feeInfo,petPolicy,verifyStatus,sourceRefs,coordinateReference})).sort((a,b)=>a.attractionId.localeCompare(b.attractionId));
}
function ownedFactsMatch(snapshot:Partial<Journey>&{ownedFacts?:OwnedFact[]},current:OwnedFact[]):boolean{
  if(snapshot.ownedFacts)return canonicalJson(snapshot.ownedFacts)===canonicalJson(current);
  // 0.3.0 stored all visited facts and endpoint locations. Preserve those old
  // snapshots; compare available owned fields, never rebuild them from current joins.
  if(!snapshot.activities||!snapshot.origin||!snapshot.destination)return false;
  for(const fact of current){
    const a=snapshot.activities.find(a=>a.attractionId===fact.attractionId) as (PlannedActivity&Partial<OwnedFact>)|undefined;
    if(a){
      if(a.lat!==fact.lat||a.lng!==fact.lng||a.attractionName!==fact.name||a.stayDurationMin!==fact.stayDurationMin||
        canonicalJson(a.openInfo)!==canonicalJson(fact.openInfo)||canonicalJson(a.feeInfo)!==canonicalJson(fact.feeInfo)||a.petPolicy!==fact.petPolicy)return false;
    }else{
      const point=[snapshot.origin,snapshot.destination].find(p=>p?.attractionId===fact.attractionId);
      if(!point||point.name!==fact.name||point.coord.lat!==fact.lat||point.coord.lng!==fact.lng)return false;
    }
  }
  return true;
}

function detailFromRow(row: VersionRow): TripDetail {
  const activities = readActivities(row.version_id);
  const snapshot = JSON.parse(row.journey_snapshot || '{}') as Partial<Journey> & { warnings?: string[]; validation?: ValidationResult };
  if (snapshot.timeZone !== 'Asia/Shanghai') return { version: toVersion(row), activities, warnings: ['历史版本未记录完整末段与信息来源，建议按当前条件重新生成'] };
  return {
    version: toVersion(row),
    activities: activities.map((a, i) => ({ ...a, ...snapshot.activities?.[i], activityId: a.activityId })),
    origin: snapshot.origin, destination: snapshot.destination, legs: snapshot.legs,
    routeStops: snapshot.routeStops, waypointMode: snapshot.waypointMode, stayEvents: snapshot.stayEvents,
    routeComplete: snapshot.routeComplete, timeZone: snapshot.timeZone,
    warnings: snapshot.warnings ?? [], validation: snapshot.validation,
  };
}

/** 取用户最新版本行。 */
function latestVersionRow(userId: string): VersionRow | undefined {
  const db = getDb();
  return db
    .prepare('SELECT * FROM TRIP_VERSION WHERE user_id = ? ORDER BY version_no DESC LIMIT 1')
    .get(userId) as VersionRow | undefined;
}

/** Authenticate the client ticket before calling; recover only its still-current committed version. */
function committedSave(userId:string,pref:Preference,tokenId:string):SavedResult|undefined {
  if(conditionKey(receiptPreference(userId))!==conditionKey(pref))throw new AppError(ErrorCode.VERSION_CONFLICT,'保存期间条件已改变，请重新生成');
  const replay=getDb().prepare('SELECT version_id,condition_key FROM TRIP_SAVE_RECEIPT WHERE token_id=? AND user_id=? AND expires_at>?')
    .get(tokenId,userId,Date.now()) as {version_id:string;condition_key:string}|undefined;
  if(!replay)return undefined;
  if(replay.condition_key!==conditionKey(pref))throw new AppError(ErrorCode.VERSION_CONFLICT,'保存条件已改变，请重新生成');
  const latest=latestVersionRow(userId);
  if(!latest||latest.version_id!==replay.version_id)throw new AppError(ErrorCode.VERSION_CONFLICT,'此保存操作之后已有其他行程版本，请刷新后查看最新行程',undefined,'VERSION_CONFLICT');
  const snapshot=JSON.parse(latest.journey_snapshot||'{}') as {warnings?:string[]};
  return {status:'SAVED',versionId:latest.version_id,versionNo:latest.version_no,created:false,warnings:snapshot.warnings??[]};
}

/** Called in the same transaction as the version commit (or same-content acknowledgement). */
function rememberSave(userId:string,pref:Preference,tokenId:string,versionId:string):void {
  const db=getDb(),now=Date.now();
  db.prepare('DELETE FROM TRIP_SAVE_RECEIPT WHERE expires_at<=?').run(now);
  db.prepare('INSERT INTO TRIP_SAVE_RECEIPT(token_id,user_id,version_id,condition_key,issued_at,expires_at) VALUES(?,?,?,?,?,?)')
    .run(tokenId,userId,versionId,conditionKey(pref),now,now+15*60000);
  db.prepare('DELETE FROM TRIP_SAVE_RECEIPT WHERE token_id IN (SELECT token_id FROM TRIP_SAVE_RECEIPT ORDER BY issued_at DESC LIMIT -1 OFFSET 10000)').run();
}

/** 读取某版本的活动序列（连接景点名与坐标）。 */
function readActivities(versionId: string): TripActivityView[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT a.activity_id, a.seq, a.attraction_id, t.name AS attraction_name, t.lat, t.lng,
              a.planned_arrive, a.planned_leave, a.stay_duration_min, a.est_fee,
              a.leg_route_time, a.leg_mode, a.reason
         FROM TRIP_ACTIVITY a
         LEFT JOIN ATTRACTION t ON t.attraction_id = a.attraction_id
        WHERE a.version_id = ?
        ORDER BY a.seq ASC`
    )
    .all(versionId) as Array<{
      activity_id: string;
      seq: number;
      attraction_id: string;
      attraction_name: string | null;
      lat: number | null;
      lng: number | null;
      planned_arrive: string | null;
      planned_leave: string | null;
      stay_duration_min: number;
      est_fee: number;
      leg_route_time: number;
      leg_mode: string;
      reason: string;
    }>;

  return rows.map((r) => ({
    activityId: r.activity_id,
    seq: r.seq,
    attractionId: r.attraction_id,
    attractionName: r.attraction_name ?? r.attraction_id,
    lat: r.lat ?? 0,
    lng: r.lng ?? 0,
    plannedArrive: r.planned_arrive,
    plannedLeave: r.planned_leave,
    stayDurationMin: r.stay_duration_min,
    estFee: r.est_fee,
    legRouteTime: r.leg_route_time,
    legMode: r.leg_mode as TravelMode,
    reason: r.reason,
  }));
}

/**
 * 保存行程（版本化 + 乐观锁 + 幂等）。
 * @param userId 用户 ID
 * @param options 保存参数
 * @returns 保存结果
 * @throws {AppError} 无可行方案(3001) / 版本冲突(4001)
 */
export async function saveTrip(userId: string, options: SaveOptions = {}): Promise<SaveResult> {
  const pref = receiptPreference(userId);
  if(options.planReceipt && options.reviewToken) throw new AppError(ErrorCode.VERSION_CONFLICT,'保存需选择当前方案或已确认的新报价，请重新生成后重试');
  const reviewing=Boolean(options.reviewToken);
  const {plan:displayed}=readTicket<{plan:Itinerary}>(options.reviewToken ?? options.planReceipt,reviewing?'save-review':'plan',userId,pref);
  const choice=(rows:PlannedActivity[])=>JSON.stringify(rows.map(a=>[a.seq,a.attractionId,a.legMode]));
  if((options.activities && choice(options.activities)!==choice(displayed.activities)) ||
    (options.destinationLegMode && options.destinationLegMode!==displayed.legs?.at(-1)?.mode)) {
    throw new AppError(ErrorCode.VERSION_CONFLICT,'活动选择与方案凭证不一致，请重新生成');
  }
  const tokenId=createHash('sha256').update((options.reviewToken??options.planReceipt)!).digest('hex');
  const previous=committedSave(userId,pref,tokenId);
  if(previous)return previous;
  const destinationLegMode=displayed.legs?.at(-1)?.mode;
  let authoritative:Journey;
  if(reviewing){
    if(!displayed.origin || !displayed.destination || !displayed.legs || !displayed.routeComplete) throw new AppError(ErrorCode.VERSION_CONFLICT,'报价不完整，请重新生成');
    authoritative={activities:displayed.activities,origin:displayed.origin,destination:displayed.destination,legs:displayed.legs,routeComplete:true,timeZone:'Asia/Shanghai',...(displayed.routeStops?{routeStops:displayed.routeStops,waypointMode:displayed.waypointMode,stayEvents:displayed.stayEvents}:{})};
  } else {
    try{authoritative=await rebuildSubmittedJourney(pref,displayed.activities,destinationLegMode,options.provider ?? mapProvider,displayed.legs?.map(l=>l.mode));}
    catch(error){
      const concurrent=committedSave(userId,pref,tokenId);
      if(concurrent)return concurrent;
      const message=error instanceof AppError?error.message:'交通查询暂时无法完成，请重试';
      return {status:'REVIEW_REQUIRED',canSave:false,changes:[message],refreshedPlan:{status:'NO_FEASIBLE',activities:[],legs:[],routeComplete:false,timeZone:'Asia/Shanghai',
        summary:{totalMinutes:0,totalFee:0,walkMeters:0,spotCount:0,travelModes:[],feeComplete:false,walkComplete:false},explanations:[],warnings:[message],estimated:true,adjustments:['重新查询交通或调整方案'],
        validation:{passed:false,verdict:'INFEASIBLE',violations:[{code:'ROUTE_QUERY_FAILED',message,field:'legs'}],metrics:{totalMinutes:0,totalFee:0,walkMeters:0,busFee:0,mustVisitMissing:[],avoidVisitHit:[]}}}};
    }
  }
  const concurrent=committedSave(userId,pref,tokenId);
  if(concurrent)return concurrent;
  const checked = onlineView(authoritative, pref);
  if(conditionKey(getConfirmedPreference(userId))!==conditionKey(pref))throw new AppError(ErrorCode.VERSION_CONFLICT,'查询期间条件已改变，请重新生成');
  const refreshed=receiptFor(pref,{...authoritative,status:checked.validation.passed?'OK':'NO_FEASIBLE',summary:checked.summary,validation:checked.validation,
    explanations:displayed.explanations,warnings:checked.warnings,estimated:checked.validation.verdict==='ESTIMATED',adjustments:checked.validation.passed?[]:['按最新交通调整条件后重新生成']});
  if(!reviewing && (!checked.validation.passed || planKey(displayed)!==planKey(refreshed))){
    // The caller sees the entire fresh quote before any database version is created.
    return {status:'REVIEW_REQUIRED',refreshedPlan:refreshed,changes:[...planChanges(displayed,refreshed),...checked.validation.violations.map(v=>v.message)],canSave:checked.validation.passed,
      ...(checked.validation.passed?{reviewToken:signTicket('save-review',userId,pref,{plan:withoutReceipt(refreshed)},5*60000)}:{})};
  }
  const online = authoritative.legs.some(l => l.source === 'amap') ? checked : undefined;
  if (!checked.validation.passed) {
    throw new AppError(ErrorCode.VERSION_CONFLICT, '确认期间景点或条件资料已改变，请重新生成');
  }
  if(reviewing && canonicalJson(checked.validation)!==canonicalJson(displayed.validation)) throw new AppError(ErrorCode.VERSION_CONFLICT,'确认期间景点资料已改变，请重新生成');
  let activities = authoritative.activities;
  let journey = authoritative;
  if (online) {
    try { journey = await rebuildSubmittedJourney(pref, activities, authoritative.legs.at(-1)?.mode, new LocalMapProvider(), authoritative.legs.map(l=>l.mode)); }
    catch (error) {
      if (!(error instanceof AppError) || error.code !== ErrorCode.NO_FEASIBLE_PLAN) throw error;
      journey = ownedSelectionOnly(authoritative);
    }
  }
  activities = journey.activities;
  const allAttractions = listAttractions();
  const stillQuoted=validate(authoritative.activities,pref,{...authoritative,attractions:allAttractions});
  if(canonicalJson(stillQuoted)!==canonicalJson(checked.validation))throw new AppError(ErrorCode.VERSION_CONFLICT,'保存期间地点资料发生变化，请重新生成');
  const ownedFacts=ownedFactsFor(journey,allAttractions);

  // 2) 保存前独立校验
  const validation = validate(activities, pref, {...journey,attractions:allAttractions});
  if (!validation.passed && !online) {
    throw new AppError(
      ErrorCode.NO_FEASIBLE_PLAN,
      `保存被拒绝：行程未通过硬约束校验 → ${validation.violations.map((v) => v.message).join('；')}`
    );
  }

  const db = getDb();
  return db.transaction(():SavedResult=>{
    const completed=committedSave(userId,pref,tokenId);
    if(completed)return completed;
    const latest = latestVersionRow(userId);
    const group = ensureCurrentJourney(userId, pref.prefId);
    const groupLatest = db.prepare('SELECT * FROM TRIP_VERSION WHERE user_id=? AND journey_id=? ORDER BY version_no DESC LIMIT 1')
      .get(userId, group.journeyId) as VersionRow | undefined;
    const terminalMode = authoritative.legs.at(-1)!.mode;
    const hash = contentHash(activities, pref, terminalMode,authoritative.legs.map(l=>l.mode));
    const warnings = [...new Set([
      online ? '已保存景点与交通方式选择；在线交通信息按查询时间更新，离线显示独立的自有参考估算' : '已保存自有数据估算安排，时间和距离可能与当次在线路线不同；导航请实时查询',
      ...(!validation.passed && online ? ['离线参考无法确认当前时间或交通约束，请联网查看最新交通方案后执行'] : []),
      ...(validation.uncertainties ?? []).map(v => v.message),
    ])];

    // 4) 幂等：与最新版本内容一致 → 直接返回
    if (groupLatest) {
      const latestActivities: HashableActivity[] = readActivities(groupLatest.version_id).map((a) => ({
        seq: a.seq,
        attractionId: a.attractionId,
        legMode: a.legMode,
      }));
      const snapshot = JSON.parse(groupLatest.journey_snapshot || '{}') as Partial<Journey> & { selectionTerminalMode?: TravelMode;selectionLegModes?:TravelMode[];ownedFacts?:OwnedFact[] };
      const terminalLeg = snapshot.legs?.at(-1);
      // Missing historical terminal data cannot establish equality with a complete current journey.
      const hasRecordedTerminal = snapshot.routeComplete === true &&
        snapshot.legs?.length === latestActivities.length + (snapshot.routeStops?snapshot.routeStops.length-1:1) &&
        terminalLeg?.seq === snapshot.legs?.length && TRAVEL_MODES.includes(terminalLeg.mode);
      const selectionOnly = snapshot.routeComplete === false && JSON.parse(groupLatest.summary).routeSnapshotKind === 'SELECTION_ONLY';
      const recordedMode = hasRecordedTerminal ? terminalLeg?.mode : selectionOnly ? snapshot.selectionTerminalMode : undefined;
      if (recordedMode && ownedFactsMatch(snapshot,ownedFacts) && contentHash(latestActivities, JSON.parse(groupLatest.confirmed_pref_snapshot) as Preference, recordedMode,snapshot.selectionLegModes) === hash) {
        rememberSave(userId,pref,tokenId,groupLatest.version_id);
        return { status:'SAVED',versionId: groupLatest.version_id, versionNo: groupLatest.version_no, created: false, warnings,
          onlineJourney: attachActivityIdentity(online, readActivities(groupLatest.version_id)) };
      }
    }

    // An acknowledged same-content retry remains idempotent even if the first response was lost.
    if (latest && options.expectedVersionNo !== undefined && latest.version_no !== options.expectedVersionNo) {
      throw new AppError(ErrorCode.VERSION_CONFLICT,
        `版本冲突：当前最新版本为 V${latest.version_no}，您基于 V${options.expectedVersionNo} 提交，请刷新后重试`,undefined,'VERSION_CONFLICT');
    }

    // 5) 新建版本
    const now = new Date().toISOString();
    const versionId = `V-${randomUUID()}`;
    const versionNo = (latest?.version_no ?? 0) + 1;
    const summary = {
      journeyId: group.journeyId,
      journeyTitle: group.title,
      totalMinutes: validation.metrics.totalMinutes,
      totalFee: validation.metrics.totalFee,
      walkMeters: validation.metrics.walkMeters,
      walkComplete: buildSummary(activities,validation,journey.legs,journey.routeStops).walkComplete,
      spotCount: activities.length,
      travelModes: [...new Set(journey.legs.map(leg => leg.mode))],
      feeComplete: !(validation.uncertainties ?? []).some(v => v.field === 'feeInfo'),
      timeZone: 'Asia/Shanghai',
      routeSnapshotKind: journey.routeComplete ? 'LOCAL_ESTIMATE' : 'SELECTION_ONLY',
      onlineRefreshRequired: Boolean(online),
    };

    const byId = new Map(allAttractions.map(a => [a.attractionId,a]));
    const point=(p:RoutePoint):RoutePoint=>({name:p.name,coord:{lat:p.coord.lat,lng:p.coord.lng},...(p.attractionId?{attractionId:p.attractionId}:{}),...(p.stopId?{stopId:p.stopId}:{})});
    const storedJourney = {schema:2,origin:point(journey.origin),destination:point(journey.destination),legs:journey.legs.map(l=>({
      seq:l.seq,from:point(l.from),to:point(l.to),mode:l.mode,seconds:l.seconds,meters:l.meters,source:'estimate',plannedDepart:l.plannedDepart,plannedArrive:l.plannedArrive,
      ...(l.noMovement?{noMovement:true}:{}),...(l.walkingMeters!==undefined?{walkingMeters:l.walkingMeters}:{}),
      ...(journey.routeStops?{stageIndex:l.stageIndex,fromStopId:l.fromStopId,toStopId:l.toStopId}:{}),
    })),routeComplete:journey.routeComplete,timeZone:journey.timeZone,
      waypointMode:journey.waypointMode??'MANUAL',...(journey.routeStops?{routeStops:normalizeRouteStops(journey.routeStops),stayEvents:journey.stayEvents?.map(({stopId,stageIndex,stayMinutes,plannedArrive,plannedLeave})=>({stopId,stageIndex,stayMinutes,plannedArrive,plannedLeave})),selectionLegModes:authoritative.legs.map(l=>l.mode)}:{}),
      ownedFacts, selectionTerminalMode: terminalMode, warnings, validation, activities: activities.map(a => {
      const fact = byId.get(a.attractionId)!;
      return {...a,lat:fact.lat,lng:fact.lng,openInfo:fact.openInfo,feeInfo:fact.feeInfo,petPolicy:fact.petPolicy};
    })};

    db.prepare(
      `INSERT INTO TRIP_VERSION
        (version_id, user_id, journey_id, version_no, status, summary, confirmed_pref_snapshot, journey_snapshot, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'CONFIRMED', ?, ?, ?, ?, ?)`
    ).run(versionId, userId, group.journeyId, versionNo, JSON.stringify(summary), JSON.stringify(pref), JSON.stringify(storedJourney), now, now);

    const insertActivity = db.prepare(
      `INSERT INTO TRIP_ACTIVITY
        (activity_id, version_id, seq, attraction_id, planned_arrive, planned_leave,
         stay_duration_min, est_fee, leg_route_time, leg_mode, reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const a of activities ?? []) {
      insertActivity.run(
        `A-${randomUUID()}`,
        versionId,
        a.seq,
        a.attractionId,
        a.plannedArrive,
        a.plannedLeave,
        a.stayDurationMin,
        a.estFee,
        a.legRouteTime,
        a.legMode,
        a.reason
      );
    }
    rememberSave(userId,pref,tokenId,versionId);

    logger.info(`行程已保存：user=${userId.slice(-6)} versionNo=V${versionNo} spots=${activities.length}`);
    return { status:'SAVED',versionId, versionNo, created: true, warnings, onlineJourney: attachActivityIdentity(online, readActivities(versionId)) };
  }).immediate();
}

/** Re-query traffic for an immutable saved selection. Never mutate its owned baseline or persist provider content. */
export async function refreshTripRoutes(userId: string, versionId: string, options: { provider?: MapProvider } = {}): Promise<TripDetail> {
  const detail = getTripById(userId, versionId); // Check ownership before making any external call.
  const pref = detail.version.confirmedPrefSnapshot as unknown as Preference;
  const row = getDb().prepare('SELECT journey_snapshot FROM TRIP_VERSION WHERE version_id=?').get(versionId) as { journey_snapshot: string };
  const snapshot = JSON.parse(row.journey_snapshot || '{}') as Partial<Journey> & { selectionTerminalMode?: TravelMode;selectionLegModes?:TravelMode[];ownedFacts?:OwnedFact[] };
  if(!snapshot.origin||!snapshot.destination||!ownedFactsMatch(snapshot,ownedFactsFor({activities:snapshot.activities??[],origin:snapshot.origin,destination:snapshot.destination,routeStops:snapshot.routeStops},listAttractions()))){
    return {...detail,onlineStatus:'unavailable',warnings:[...(detail.warnings??[]),'地点资料已变化或历史地点快照不完整，请重新生成新版本；旧执行基准保留，未混用新的地图路线与旧导航点']};
  }
  const terminalMode = snapshot.selectionTerminalMode ?? detail.legs?.at(-1)?.mode;
  if (!terminalMode) return { ...detail, onlineStatus: 'unavailable', warnings: [...(detail.warnings ?? []), '历史版本未记录完整交通选择，请重新规划后查询在线路线'] };
  try {
    const submitted = detail.activities.map(a => ({ ...a, legMeters: 0, legSource: 'estimate' as const }));
    const journey = await rebuildSubmittedJourney(pref, submitted, terminalMode, options.provider ?? mapProvider,snapshot.selectionLegModes);
    if (!journey.legs.some(l => l.source === 'amap')) throw new Error('当前路线服务仅能提供本地估算');
    const online = onlineView(journey, pref);
    if (!online.validation.passed) online.warnings.unshift('最新交通查询已不满足原定约束，请查看冲突并调整；已保存的选择未被改写');
    return { ...detail, onlineStatus: 'available', onlineJourney: attachActivityIdentity(online, detail.activities) };
  } catch (error) {
    const reason = error instanceof AppError ? error.message : '暂时无法取得完整在线路线';
    return { ...detail, onlineStatus: 'unavailable', warnings: [...(detail.warnings ?? []), `在线交通更新未完成：${reason}。已保存的行程仍保留。`] };
  }
}

/**
 * 读取用户最新行程。
 * @param userId 用户 ID
 * @returns 行程详情或 null
 */
export function getLatestTrip(userId: string): TripDetail | null {
  const latest = latestVersionRow(userId);
  if (!latest) return null;
  return detailFromRow(latest);
}

/**
 * 按版本 ID 读取行程（含归属校验）。
 * @param userId 当前用户 ID
 * @param versionId 版本 ID
 * @returns 行程详情
 * @throws {AppError} 不存在(1004) / 越权(1003)
 */
export function getTripById(userId: string, versionId: string): TripDetail {
  const db = getDb();
  const row = db.prepare('SELECT * FROM TRIP_VERSION WHERE version_id = ?').get(versionId) as VersionRow | undefined;
  if (!row) {
    throw new AppError(ErrorCode.NOT_FOUND, `行程版本不存在：${versionId}`);
  }
  ensureOwnership(row.user_id, userId);
  return detailFromRow(row);
}

/**
 * 列出用户的全部行程版本。
 * @param userId 用户 ID
 * @returns 版本列表（按 version_no 降序）
 */
export function listTrips(userId: string): TripVersion[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM TRIP_VERSION WHERE user_id = ? ORDER BY version_no DESC')
    .all(userId) as VersionRow[];
  return rows.map(toVersion);
}

/** Saved journeys only: empty current planning lives in the separate draft endpoint. */
export function listJourneys(userId: string): JourneyGroup[] {
  const db = getDb();
  const rows = db.prepare(`SELECT j.journey_id,j.title FROM JOURNEY_GROUP j
    JOIN TRIP_VERSION v ON v.journey_id=j.journey_id AND v.user_id=j.user_id
    WHERE j.user_id=? GROUP BY j.journey_id ORDER BY MAX(v.version_no) DESC`).all(userId) as { journey_id: string; title: string }[];
  return rows.map(row => {
    const versions = (db.prepare('SELECT * FROM TRIP_VERSION WHERE user_id=? AND journey_id=? ORDER BY version_no DESC')
      .all(userId, row.journey_id) as VersionRow[]).map(toVersion);
    const latest = versions[0]!;
    return { journeyId: row.journey_id,
      title: typeof latest.summary.journeyTitle === 'string' ? latest.summary.journeyTitle : row.title,
      tripDate: typeof latest.confirmedPrefSnapshot.tripDate === 'string' ? latest.confirmedPrefSnapshot.tripDate : null,
      versions, latestVersionId: latest.versionId, latestVersionNo: latest.versionNo };
  });
}
