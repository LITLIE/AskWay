/**
 * modules/planner/service.ts —— 规划编排 + 超时控制
 *
 * 依据系统设计 §6 / §9-T03：
 *   1. 取已确认条件集
 *   2. 候选筛选 → 排序（order）→ **独立校验**（validator）→ 解释生成
 *   3. 求解超时阈值 5s：有通过校验候选 → 返回并标注（code 3003）；否则 code 3002
 *   4. 无解 → 返回冲突说明 + ≥1 条调整建议（code 3001）
 */

import { createHash } from 'node:crypto';
import type { Attraction, Itinerary, PlannedActivity, Preference, TravelMode } from '../../shared/types.js';
import { activitySelectionSchema, recomputeSchema, undoRecomputeSchema, validate as validateInput } from '../../shared/validation.js';
import { getDb } from '../../db/index.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import { confirmPreference, getConfirmedPreference, getPreference, normalizeRefs, updatePreference } from '../condition/service.js';
import { detectConflicts } from '../condition/conflict.js';
import { listAttractions } from '../content/service.js';
import { mapProvider } from '../map/index.js';
import type { MapProvider } from '../map/provider.js';
import { filterCandidates } from './candidate.js';
import {
  buildAdjustments,
  buildExplanations,
  buildNoonShadeNotes,
  buildSummary,
  buildTransportSuggestions,
  detectBacktracking,
} from './explain.js';
import { order, rebuildJourney, resolveRoutePoint } from './order.js';
import { validate } from '../validator/service.js';
import { SolveDeadlineError } from './deadline.js';
import { canonicalJson, conditionKey, planChanges, planKey, readTicket, readPlanReceipt, receiptFor, receiptPreference, signTicket } from './receipt.js';
import { findRouteQuote, queryRouteWithBudget } from '../map/route-query.js';
import { selectJourneyRoutes } from './route-selection.js';
import type { RouteSelection } from '../../shared/types.js';
import type { TripLeg } from '../../shared/types.js';
import { preferenceStops, routeStopPoint } from '../../shared/route-stops.js';
import { visitTargets } from './waypoint-stages.js';
import {buildWaypointSuggestions,insertSuggestion,type WaypointSuggestionSelection,type WaypointSuggestionSet} from './waypoint-recommendations.js';
import {waypointSuggestionStore} from './waypoint-suggestion-store.js';

/** 求解超时阈值（毫秒）。 */
const SOLVE_TIMEOUT_MS = 5000;

export interface ActivitySelection { seq: number; attractionId: string; legMode: TravelMode }
export interface RecomputeInput {
  basePlanReceipt?: string;
  waypointSuggestion?:WaypointSuggestionSelection;
  addMust?: string[]; addAvoid?: string[]; removeAvoid?: string[]; removeMust?: string[];
  replace?: { fromAttractionId: string; toAttractionId: string };
  baseActivities?: ActivitySelection[]; basePreference?: unknown; destinationLegMode?: TravelMode;
  routeSelection?: RouteSelection;
  routeSelections?: RouteSelection[];
  routeRefresh?: {legSeq:number};
}
export interface RecomputeResult {
  before: Itinerary; after: Itinerary; changes: string[];
  beforePreference: Preference; afterPreference: Preference; proposalToken?: string; undoToken?: string; planReceipt?: string;
}
const preferenceKeys = ['prefId', 'userId', 'status', 'updatedAt', 'tripDate', 'departTime', 'durationLimit', 'origin',
  'destination', 'budgetScope', 'budgetAmount', 'partySize', 'walkLimit', 'mustVisit', 'avoidVisit', 'petNeed', 'allowedModes', 'unresolvedPlaces', 'routeStops', 'waypointMode'] as const;
function fingerprint(pref: unknown): string {
  const value = pref as Record<string, unknown>;
  return JSON.stringify(preferenceKeys.map(key => value?.[key] ?? (key === 'waypointMode' ? 'MANUAL' : key === 'allowedModes' ? ['WALK', 'BIKE', 'BUS'] : key === 'unresolvedPlaces' ? { mustVisit: [], avoidVisit: [] } : null)));
}
function assertCurrent(expected: unknown, current: Preference): void {
  if (fingerprint(expected) !== fingerprint(current)) throw new AppError(ErrorCode.VERSION_CONFLICT, '条件已改变或不属于当前账号，请刷新行程后重试');
}
function selectionOf(plan: Itinerary): ActivitySelection[] {
  return plan.activities.map(({ seq, attractionId, legMode }) => ({ seq, attractionId, legMode }));
}

/** Reconstruct just this selection. No optional filling, reordering, or client metrics are used. */
async function rebuildSelection(pref: Preference, selection: ActivitySelection[], destinationMode: TravelMode | undefined, deadlineMs: number, baseLegs?:TripLeg[]): Promise<Itinerary> {
  const all = listAttractions(), facts = new Map(all.map(a => [a.attractionId, a]));
  const seen = new Set<string>();
  let validated = selection.map((raw, index) => {
    const row = validateInput(activitySelectionSchema, raw);
    if (row.seq !== index + 1 || seen.has(row.attractionId) || !facts.has(row.attractionId)) {
      throw new AppError(ErrorCode.VALIDATION_FAILED, '景点必须存在、不能重复且序号需与显示顺序连续一致');
    }
    seen.add(row.attractionId); return row;
  });
  try {
    const stops=preferenceStops(pref,all);
    const origin = stops?routeStopPoint(stops[0]!):await resolveRoutePoint(pref.origin, all, mapProvider, deadlineMs);
    const destination = stops?routeStopPoint(stops.at(-1)!):await resolveRoutePoint(pref.destination, all, mapProvider, deadlineMs);
    if (!origin || !destination) throw new AppError(ErrorCode.VALIDATION_FAILED, '无法识别行程起点或终点');
    const first=validated.find(a=>a.attractionId===origin.attractionId&&pref.mustVisit.includes(a.attractionId));
    const last=validated.find(a=>a!==first&&a.attractionId===destination.attractionId&&pref.mustVisit.includes(a.attractionId));
    validated=[...(first?[first]:[]),...validated.filter(a=>a!==first&&a!==last),...(last?[last]:[])].map((a,i)=>({...a,seq:i+1}));
    let selectedModes = validated.map(a => a.legMode);
    if(stops){
      const identity=(p:NonNullable<Itinerary['origin']>)=>p.stopId?`stop:${p.stopId}`:p.attractionId?`visit:${p.attractionId}`:`coord:${p.coord.lat}:${p.coord.lng}`;
      let from=origin;
      selectedModes=visitTargets(pref,validated.map(a=>facts.get(a.attractionId)!),destination).map(node=>{
        const previous=baseLegs?.find(l=>identity(l.from)===identity(from)&&identity(l.to)===identity(node.point));
        const mode=previous?.mode ?? (node.attraction?validated.find(a=>a.attractionId===node.attraction!.attractionId)?.legMode:baseLegs?.find(l=>l.toStopId===node.stop!.stopId)?.mode) ?? destinationMode ?? pref.allowedModes?.[0] ?? 'WALK';
        from=node.point;return mode;
      });
    }else if (destinationMode) selectedModes.push(destinationMode);
    const journey = await rebuildJourney(pref, validated.map(a => facts.get(a.attractionId)!), origin, destination, mapProvider, selectedModes, deadlineMs, all);
    const validation = validate(journey.activities, pref, { ...journey, attractions: all });
    if (!validation.passed) throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, `调整未提交：${validation.violations.map(v => v.message).join('；')}。原条件已保留`);
    const warnings = [...journey.legs.flatMap(l => l.warnings ?? []), ...buildNoonShadeNotes(journey.activities, facts),
      ...buildTransportSuggestions(journey.activities, journey.legs), ...(validation.uncertainties ?? []).map(v => v.message)];
    return { ...journey, status: journey.activities.length || stops ? 'OK' : 'NO_FEASIBLE', validation,
      summary: buildSummary(journey.activities, validation, journey.legs,journey.routeStops), explanations: buildExplanations(journey.activities, []),
      warnings: [...new Set(warnings)], estimated: validation.verdict === 'ESTIMATED',
      adjustments: journey.activities.length || stops ? [] : ['已移除全部景点，可重新选择景点后生成行程'] };
  } catch (error) {
    if (error instanceof SolveDeadlineError) throw new AppError(ErrorCode.SOLVE_TIMEOUT_NO_CANDIDATE, '调整已达到共同截止时间，原条件已保留，请重试');
    throw error;
  }
}

function commitSelectionPreference(userId: string, expected: Preference, next: Preference): Preference {
  return getDb().transaction(() => {
    assertCurrent(expected, getConfirmedPreference(userId));
    const stops=preferenceStops(next,listAttractions());
    updatePreference(userId, { mustVisit: next.mustVisit, avoidVisit: next.avoidVisit,
      routeStops:stops??null,waypointMode:next.waypointMode??'MANUAL',
      origin:stops?.[0]?.name??next.origin,destination:stops?.at(-1)?.name??next.destination });
    confirmPreference(userId);
    return getConfirmedPreference(userId);
  })();
}

/** 求解状态 → 业务错误码。 */
export function statusToCode(status: Itinerary['status']): number {
  switch (status) {
    case 'OK':
      return 0;
    case 'NO_FEASIBLE':
      return 3001;
    case 'TIMEOUT_WITH_CANDIDATE':
      return 3003;
    case 'TIMEOUT_NO_CANDIDATE':
      return 3002;
  }
}

/**
 * 依据条件集生成可行行程。
 * @param userId 用户 ID
 * @returns 行程结果（含状态、汇总、解释、校验、调整建议）
 */
export async function generateItinerary(userId: string): Promise<Itinerary> {
  const pref = getConfirmedPreference(userId);
  const result = await generateFromPreference(pref);
  if (JSON.stringify(getPreference(userId)) !== JSON.stringify(pref)) {
    throw new AppError(ErrorCode.VERSION_CONFLICT, '生成期间出行条件已改变，请核对后重新生成');
  }
  return receiptFor(pref, result);
}
/** User-requested, independently bounded recommendation task; main route/save stay available. */
export async function waypointSuggestions(userId:string,basePlanReceipt:string):Promise<WaypointSuggestionSet>{
 const pref=receiptPreference(userId),{plan,expiresAt}=readPlanReceipt(basePlanReceipt,userId,pref);
 assertSignedPlanValid(plan,pref);
 const result=await waypointSuggestionStore.create({owner:userId,conditionKey:conditionKey(pref),basePlanKey:planKey(plan),expiresAt},async (deadline,report)=>{
  // A solver deadline can finish before an uncooperative provider. Keep that work leased.
  const pending=new Set<Promise<unknown>>();
  const track=<T>(operation:Promise<T>):Promise<T>=>{pending.add(operation);operation.then(()=>pending.delete(operation),()=>pending.delete(operation));return operation;};
  const provider:MapProvider={kind:mapProvider.kind,isOnline:()=>mapProvider.isOnline(),
    routeTime:(...args)=>track(mapProvider.routeTime(...args)),geocode:(...args)=>track(mapProvider.geocode(...args)),
    poiSearch:(...args)=>mapProvider.poiSearch(...args)};
  try{const built=await buildWaypointSuggestions(pref,plan,listAttractions(),deadline,(next,options)=>generateFromPreference(next,{...options,provider}),report);report(built);return built;}
  finally{await Promise.allSettled([...pending]);}
 });
 try{assertCurrent(pref,getConfirmedPreference(userId));}catch(error){waypointSuggestionStore.invalidate(userId);throw error;}
 return result;
}

/**
 * 依据显式条件集生成行程（供 recompute / 内部复用）。
 * @param pref 条件集
 * @returns 行程结果
 */
export interface GenerateOptions { provider?: MapProvider; attractions?: Attraction[]; timeoutMs?: number; deadlineMs?: number }
export async function generateFromPreference(pref: Preference, options: GenerateOptions = {}): Promise<Itinerary> {
  const started = Date.now();
  const timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs! : SOLVE_TIMEOUT_MS;
  const deadlineMs = Math.min(started + Math.min(SOLVE_TIMEOUT_MS, Math.max(1, timeoutMs)), options.deadlineMs ?? Infinity);

  const all = options.attractions ?? listAttractions();
  const provider = options.provider ?? mapProvider;
  const byId = new Map<string, Attraction>(all.map((a) => [a.attractionId, a]));
  const candidates = filterCandidates(pref, all);

  // 起终点解析（优先景点库，其次高德地理编码）
  let origin, destination;
  try {
    const stops=preferenceStops(pref,all);
    origin = stops?routeStopPoint(stops[0]!):await resolveRoutePoint(pref.origin, all, provider, deadlineMs);
    if (origin) destination = stops?routeStopPoint(stops.at(-1)!):await resolveRoutePoint(pref.destination, all, provider, deadlineMs);
  } catch (error) {
    if (!(error instanceof SolveDeadlineError)) throw error;
    const validation = validate([], pref);
    return { status: 'TIMEOUT_NO_CANDIDATE', activities: [], legs: [], routeComplete: false, timeZone: 'Asia/Shanghai',
      ...(origin ? { origin } : {}), ...(destination ? { destination } : {}), summary: buildSummary([], validation),
      explanations: [], warnings: ['起终点解析已达到求解截止时间，请重试或使用景点库中的地点'], estimated: true,
      adjustments: ['从景点列表选择起终点后重试'], validation };
  }
  if (!origin) {
    throw new AppError(ErrorCode.VALIDATION_FAILED, '无法识别起点，请从候选景点选择或补充准确地点');
  }
  if (!destination) {
    throw new AppError(ErrorCode.VALIDATION_FAILED, '无法识别终点，请从候选景点选择或补充准确地点');
  }

  // 排序（贪心 + 时间窗剪枝 + 有限回溯）
  const ordered = await order({ pref, candidates, attractions: all, origin, destination, provider, deadlineMs });

  // 独立校验（不复用排序中间态）
  const validation = validate(ordered.activities, pref, { ...ordered, attractions: all });

  // 解释与提示
  const explanations = buildExplanations(ordered.activities, ordered.excluded);
  const warnings = [...ordered.warnings];
  warnings.push(...buildNoonShadeNotes(ordered.activities, byId));
  warnings.push(...buildTransportSuggestions(ordered.activities, ordered.legs));
  warnings.push(...(validation.uncertainties ?? []).map(v => v.message));
  if (detectBacktracking(ordered.activities)) {
    warnings.push('行程存在折返路段，可能存在更省时的顺序');
  }
  if(ordered.routeStops?.some((s,i,rows)=>{
    const before=rows[i-1],after=rows[i+1];if(!before||!after)return false;
    return (s.coord.lat-before.coord.lat)*(after.coord.lat-s.coord.lat)+(s.coord.lng-before.coord.lng)*(after.coord.lng-s.coord.lng)<0;
  }))warnings.push('用户设定的途经顺序包含折返；已按设定顺序编排，可在设点编辑器中自行调整');

  const summary = buildSummary(ordered.activities, validation, ordered.legs,ordered.routeStops);
  const adjustments = validation.passed ? [] : buildAdjustments(validation, pref);

  // 状态判定
  let status: Itinerary['status'];
  if (ordered.timedOut) {
    status = validation.passed && (ordered.activities.length > 0 || !!ordered.routeStops)
      ? 'TIMEOUT_WITH_CANDIDATE'
      : 'TIMEOUT_NO_CANDIDATE';
  } else if (validation.passed && (ordered.activities.length > 0 || !!ordered.routeStops)) {
    status = 'OK';
  } else {
    status = 'NO_FEASIBLE';
  }
  if ((status === 'NO_FEASIBLE' || status === 'TIMEOUT_NO_CANDIDATE') && adjustments.length === 0) {
    adjustments.push('当前没有可安排的景点，请减少不去项、选择其他景点或调整出行范围');
  }
  if(status==='NO_FEASIBLE') warnings.push('当前有界候选中暂未找到可行安排，这不代表所有实际路线都无解；可调整条件或重新探索');

  const estimated = ordered.estimated || validation.verdict === 'ESTIMATED';

  logger.info(
    `规划完成：user${userIdSuffix(pref)} spots=${ordered.activities.length} status=${status} ` +
      `elapsed=${Date.now() - started}ms`
  );

  return receiptFor(pref, {
    status,
    waypointMode:pref.waypointMode??'MANUAL',
    activities: ordered.activities,
    ...(ordered.routeStops?{routeStops:ordered.routeStops,waypointMode:ordered.waypointMode,stayEvents:ordered.stayEvents}:{}),
    legs: ordered.legs,
    origin,
    destination,
    routeComplete: ordered.routeComplete,
    timeZone: 'Asia/Shanghai',
    summary,
    explanations,
    warnings: [...new Set(warnings)],
    estimated,
    adjustments,
    validation,
  });
}

/** 生成日志用的用户后缀（不打印完整 ID）。 */
function userIdSuffix(pref: Preference): string {
  return pref.userId.slice(-6);
}

/**
 * 重算：在已确认条件基础上追加「必去/不去」覆盖，返回新行程与变化清单。
 * @param userId 用户 ID
 * @param overrides 覆盖项
 * @returns 重算结果
 */
export async function recomputeItinerary(
  userId: string,
  overrides: RecomputeInput
): Promise<RecomputeResult> {
  overrides = validateInput(recomputeSchema, overrides);
  const deadlineMs = Date.now() + SOLVE_TIMEOUT_MS;
  const basePref = receiptPreference(userId);
  const {plan:before,expiresAt} = readPlanReceipt(overrides.basePlanReceipt,userId,basePref);
  if (overrides.basePreference) assertCurrent(overrides.basePreference, basePref);
  if(overrides.waypointSuggestion){
    const binding={owner:userId,conditionKey:conditionKey(basePref),basePlanKey:planKey(before),expiresAt};
    const suggestion=waypointSuggestionStore.get(binding,overrides.waypointSuggestion);
    const stops=preferenceStops(basePref,listAttractions());if(!stops)throw new AppError(ErrorCode.VERSION_CONFLICT,'锚点已失效，请重新生成');
    const nextPreference={...basePref,routeStops:insertSuggestion(stops,suggestion)};
    const after=await generateFromPreference(nextPreference,{deadlineMs});assertSignedPlanValid(after,nextPreference);
    assertCurrent(basePref,getConfirmedPreference(userId));
    waypointSuggestionStore.get(binding,overrides.waypointSuggestion);
    const remaining=expiresAt-Date.now();if(remaining<=0)throw new AppError(ErrorCode.VERSION_CONFLICT,'建议已失效，请重新查看建议');
    const proposalToken=signTicket('proposal',userId,basePref,{before,after,nextPreference,waypointSuggestion:overrides.waypointSuggestion},remaining);
    return {before,after,beforePreference:basePref,afterPreference:nextPreference,proposalToken,changes:[`新增途经点「${suggestion.stop.name}」：插入「${stops[suggestion.stageIndex]!.name} → ${stops[suggestion.stageIndex+1]!.name}」，默认仅经过`,...diffActivities(before.activities,after.activities),...planChanges(before,after)]};
  }
  if (overrides.baseActivities && JSON.stringify(overrides.baseActivities) !== JSON.stringify(selectionOf(before))) {
    throw new AppError(ErrorCode.VERSION_CONFLICT,'活动选择与显示方案凭证不一致，请重新生成');
  }
  if (before.status === 'TIMEOUT_NO_CANDIDATE') throw new AppError(ErrorCode.SOLVE_TIMEOUT_NO_CANDIDATE, '原行程求解已超时，调整未提交，请重试');

  const normalized = {
    addMust: normalizeRefs(overrides.addMust ?? []),
    addAvoid: normalizeRefs(overrides.addAvoid ?? []),
    removeAvoid: normalizeRefs(overrides.removeAvoid ?? []),
    removeMust: normalizeRefs(overrides.removeMust ?? []),
  };
  const validIds = new Set(listAttractions().map(a => a.attractionId));
  if (Object.values(normalized).flat().some(id => !validIds.has(id))) {
    throw new AppError(ErrorCode.VALIDATION_FAILED, '调整包含未知景点，请从景点列表选择');
  }

  let replacement: { from: string; to: string } | undefined;

  if (overrides.replace) {
    const from = normalizeRefs([overrides.replace.fromAttractionId])[0];
    const to = normalizeRefs([overrides.replace.toAttractionId])[0];
    const allIds = new Set(listAttractions().map(a => a.attractionId));
    if (!from || !to || from === to || !allIds.has(from) || !allIds.has(to) || !before.activities.some(a => a.attractionId === from)) {
      throw new AppError(ErrorCode.VALIDATION_FAILED, '替换需指定当前行程中的景点和另一个有效景点');
    }
    if (before.activities.some(a => a.attractionId === to)) {
      throw new AppError(ErrorCode.VALIDATION_FAILED, '替换目标已在当前行程中，请选择其他景点');
    }
    replacement = { from, to };
    normalized.addAvoid.push(from); normalized.removeMust.push(from);
    normalized.addMust.push(to); normalized.removeAvoid.push(to);
  }

  const both = normalized.addMust.filter((id) => normalized.addAvoid.includes(id));
  if (both.length > 0) {
    throw new AppError(ErrorCode.CONDITION_CONFLICT, `同一调整同时要求必去和不去：${both.join('、')}`);
  }
  const nextMust = unique([...basePref.mustVisit.filter(id => !normalized.removeMust.includes(id)), ...normalized.addMust])
    .filter((id) => !normalized.addAvoid.includes(id));
  let nextAvoid = unique([...basePref.avoidVisit, ...normalized.addAvoid]);
  nextAvoid = nextAvoid.filter((x) => !normalized.removeAvoid.includes(x));
  // 必去覆盖不去
  nextAvoid = nextAvoid.filter((x) => !nextMust.includes(x));

  const nextPref = { ...basePref, mustVisit: nextMust, avoidVisit: nextAvoid };
  const conflicts = detectConflicts(nextPref);
  if (conflicts.length > 0) {
    throw new AppError(ErrorCode.CONDITION_CONFLICT, conflicts.map((c) => c.message).join('；'));
  }
  // Generate before committing so a provider failure leaves the user's previous state intact.
  let after: Itinerary;
  if (overrides.routeSelection || overrides.routeRefresh || overrides.routeSelections) {
    if (overrides.replace || normalized.addMust.length || normalized.addAvoid.length || normalized.removeMust.length || normalized.removeAvoid.length) {
      throw new AppError(ErrorCode.VALIDATION_FAILED,'单段路线比较不能同时修改景点选择');
    }
    const selections=overrides.routeSelections ?? [overrides.routeSelection ?? overrides.routeRefresh!];
    const choices=[];
    for(const selection of selections){
    const legSeq=selection.legSeq;
    const leg=before.legs?.[legSeq-1];
    if (!leg || leg.seq!==legSeq || leg.noMovement) throw new AppError(ErrorCode.VALIDATION_FAILED,'当前路段无需查询或不存在');
    const localTime=new Date(Date.parse(leg.plannedDepart)+8*3600000).toISOString();
    const calendar={tripDate:localTime.slice(0,10),departTime:localTime.slice(11,16)};
    let option;
    if ('routeId' in selection && typeof selection.routeId==='string') {
      const cached=findRouteQuote(userId,leg.from.coord,leg.to.coord,leg.mode,selection.routeId,Date.now(),calendar);
      const signed=leg.alternatives?.find(choice=>choice.routeId===selection.routeId);
      option=overrides.routeSelections ? cached ?? signed : signed ?? cached;
      if (!option) throw new AppError(ErrorCode.VERSION_CONFLICT,'路线查询结果已过期或不属于当前路段，请重新查询');
      if(overrides.routeSelections && leg.userSelected && option.routeId!==leg.routeId){
        throw new AppError(ErrorCode.VERSION_CONFLICT,'补查未返回当前人工选择的方案；当前路线已保留，请先比较其他候选再采用');
      }
    } else {
      option=await queryRouteWithBudget(userId,mapProvider,leg.from.coord,leg.to.coord,leg.mode,
        {alternatives:3,routePreference:'normal',...calendar});
      if (option.source!=='amap') throw new AppError(ErrorCode.NO_FEASIBLE_PLAN,`路线待查询（${option.degradationReason ?? 'NO_RESULT'}），原方案已保留`);
    }
    choices.push({legSeq,option});
    }
    after=selectJourneyRoutes(nextPref,before,choices,listAttractions());
    if(overrides.routeSelection){const leg=after.legs?.find(item=>item.seq===overrides.routeSelection!.legSeq);if(leg)leg.userSelected=true;}
  } else {
    const selected = selectionOf(before).map(row => replacement && row.attractionId === replacement.from ? { ...row, attractionId: replacement.to } : row)
      .filter(row => !nextAvoid.includes(row.attractionId));
    for (const attractionId of normalized.addMust) {
      if (!selected.some(a => a.attractionId === attractionId)) selected.push({ seq: selected.length + 1, attractionId, legMode: before.activities.at(-1)?.legMode ?? basePref.allowedModes?.[0] ?? 'WALK' });
    }
    after = await rebuildSelection(nextPref, selected.map((row, index) => ({ ...row, seq: index + 1 })), before.legs?.at(-1)?.mode, deadlineMs,before.legs);
  }
  if (after.status === 'TIMEOUT_NO_CANDIDATE') throw new AppError(ErrorCode.SOLVE_TIMEOUT_NO_CANDIDATE, '重算已达到共同截止时间，原条件已保留，请重试');
  if (!after.validation.passed || (after.activities.length === 0 && !after.routeStops)) {
    throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, `调整未提交：${after.validation.violations.map(v => v.message).join('；') || '没有可用活动方案'}。原条件已保留`);
  }
  const changes = diffActivities(before.activities, after.activities);
  changes.push(...planChanges(before, after));
  assertCurrent(basePref,getConfirmedPreference(userId));
  const proposalToken = signTicket('proposal',userId,basePref,{before,after,nextPreference:nextPref});
  return { before, after, changes, beforePreference: basePref, afterPreference:nextPref, proposalToken };
}

/** Adoption authorizes only the exact proposed selection and quote; preview is mutation-free. */
export function adoptItinerary(userId:string,input:{proposalToken:string}): {after:Itinerary;afterPreference:Preference;planReceipt:string;undoToken:string} {
  const current=receiptPreference(userId);
  if(typeof input.proposalToken!=='string')throw new AppError(ErrorCode.VERSION_CONFLICT,'缺少调整凭证，请重新生成');
  const tokenId=createHash('sha256').update(input.proposalToken).digest('hex'),db=getDb();
  const replay=db.prepare('SELECT before_pref,after_pref,issued_at FROM PLAN_ADOPTION WHERE token_id=? AND user_id=? AND expires_at>?').get(tokenId,userId,Date.now()) as {before_pref:string;after_pref:string;issued_at:number}|undefined;
  const base=replay?JSON.parse(replay.before_pref) as Preference:current;
  if(replay&&conditionKey(current)!==conditionKey(JSON.parse(replay.after_pref) as Preference))throw new AppError(ErrorCode.VERSION_CONFLICT,'采用后条件又发生改变，请重新生成');
  const record=readTicket<{before:Itinerary;after:Itinerary;nextPreference:Preference;waypointSuggestion?:WaypointSuggestionSelection}>(input.proposalToken,'proposal',userId,base);
  if(!replay&&record.waypointSuggestion){
    const suggestion=waypointSuggestionStore.get({owner:userId,conditionKey:conditionKey(base),basePlanKey:planKey(record.before),expiresAt:Number.MAX_SAFE_INTEGER},record.waypointSuggestion);
    const stops=preferenceStops(base,listAttractions());
    if(!stops||canonicalJson(insertSuggestion(stops,suggestion))!==canonicalJson(record.nextPreference.routeStops)||record.nextPreference.waypointMode!==base.waypointMode)throw new AppError(ErrorCode.VERSION_CONFLICT,'建议选择已改变，请重新预览');
  }
  assertSignedPlanValid(record.after,record.nextPreference);
  const result=db.transaction(()=>{
    const issuedAt=replay?.issued_at??Date.now();
    const afterPreference=replay?JSON.parse(replay.after_pref) as Preference:commitSelectionPreference(userId,current,record.nextPreference);
    const after=receiptFor(afterPreference,record.after,issuedAt);
    const undoToken=signTicket('undo',userId,afterPreference,{before:record.before,beforePreference:base,afterKey:planKey(after)},15*60000,issuedAt);
    if(!replay){
      db.prepare('DELETE FROM PLAN_ADOPTION WHERE expires_at<=?').run(Date.now());
      db.prepare('INSERT INTO PLAN_ADOPTION(token_id,user_id,before_pref,after_pref,issued_at,expires_at) VALUES(?,?,?,?,?,?)').run(tokenId,userId,JSON.stringify(base),JSON.stringify(afterPreference),issuedAt,issuedAt+15*60000);
      db.prepare('DELETE FROM PLAN_ADOPTION WHERE token_id IN (SELECT token_id FROM PLAN_ADOPTION ORDER BY issued_at DESC LIMIT -1 OFFSET 1000)').run();
    }
    return {after,afterPreference,planReceipt:after.planReceipt!,undoToken};
  })();
  waypointSuggestionStore.invalidate(userId);return result;
}
function assertSignedPlanValid(plan:Itinerary,pref:Preference):void {
  if (!plan.origin || !plan.destination || !plan.legs || (!plan.activities.length&&!plan.routeStops)) throw new AppError(ErrorCode.NO_FEASIBLE_PLAN,'当前方案已不可用，请重新生成');
  const check=validate(plan.activities,pref,{...plan,attractions:listAttractions(),legs:plan.legs,origin:plan.origin,destination:plan.destination});
  if (!check.passed || canonicalJson(check)!==canonicalJson(plan.validation)) throw new AppError(ErrorCode.VERSION_CONFLICT,'景点或条件资料已改变，请重新生成方案');
}
/** The client holds route data; an owned revision record recovers only an identical committed undo. */
export async function undoRecomputeItinerary(userId: string, input: { undoToken: string; basePlanReceipt?:string; basePreference?: unknown }): Promise<RecomputeResult> {
  const body = validateInput(undoRecomputeSchema, input);
  const tokenId=createHash('sha256').update(body.undoToken).update('\0').update(body.basePlanReceipt??'').digest('hex'),db=getDb();
  return db.transaction(()=>{
    const current=receiptPreference(userId);
    const replay=db.prepare('SELECT before_pref,after_pref,issued_at FROM PLAN_UNDO WHERE token_id=? AND user_id=? AND expires_at>?')
      .get(tokenId,userId,Date.now()) as {before_pref:string;after_pref:string;issued_at:number}|undefined;
    const base=replay?JSON.parse(replay.before_pref) as Preference:current;
    const recovered=replay?JSON.parse(replay.after_pref) as Preference:undefined;
    if(recovered&&conditionKey(current)!==conditionKey(recovered))throw new AppError(ErrorCode.VERSION_CONFLICT,'撤销后条件又发生改变，请重新生成');
    const record=readTicket<{before:Itinerary;beforePreference:Preference;afterKey:string}>(body.undoToken,'undo',userId,base);
    const {plan:before}=readTicket<{plan:Itinerary}>(body.basePlanReceipt,'plan',userId,base);
    if(planKey(before)!==record.afterKey) throw new AppError(ErrorCode.VERSION_CONFLICT,'当前显示方案与待撤销调整不一致，请重新生成');
    const restored = { ...base, mustVisit: record.beforePreference.mustVisit, avoidVisit: record.beforePreference.avoidVisit,
      routeStops:record.beforePreference.routeStops,waypointMode:record.beforePreference.waypointMode??'MANUAL',origin:record.beforePreference.origin,destination:record.beforePreference.destination };
    assertSignedPlanValid(record.before,restored);
    const issuedAt=replay?.issued_at??Date.now();
    const afterPreference = recovered??commitSelectionPreference(userId, current, restored);
    const after=receiptFor(afterPreference,record.before,issuedAt);
    if(!replay){
      db.prepare('DELETE FROM PLAN_UNDO WHERE expires_at<=?').run(Date.now());
      db.prepare('INSERT INTO PLAN_UNDO(token_id,user_id,before_pref,after_pref,issued_at,expires_at) VALUES(?,?,?,?,?,?)')
        .run(tokenId,userId,JSON.stringify(base),JSON.stringify(afterPreference),issuedAt,issuedAt+15*60000);
      db.prepare('DELETE FROM PLAN_UNDO WHERE token_id IN (SELECT token_id FROM PLAN_UNDO ORDER BY issued_at DESC LIMIT -1 OFFSET 1000)').run();
    }
    waypointSuggestionStore.invalidate(userId);
    return { before, after, beforePreference: base, afterPreference,planReceipt:after.planReceipt,
      changes: [...diffActivities(before.activities, after.activities), ...planChanges(before, after)] };
  }).immediate();
}

/** 数组去重。 */
function unique(list: string[]): string[] {
  return [...new Set(list)];
}

/**
 * 计算活动序列变化清单（新增/移除）。
 * @param before 调整前
 * @param after 调整后
 * @returns 可读变化清单
 */
export function diffActivities(before: PlannedActivity[], after: PlannedActivity[]): string[] {
  const beforeIds = new Set(before.map((a) => a.attractionId));
  const afterIds = new Set(after.map((a) => a.attractionId));
  const changes: string[] = [];
  for (const a of after) {
    if (!beforeIds.has(a.attractionId)) changes.push(`新增：${a.attractionName}`);
  }
  for (const a of before) {
    if (!afterIds.has(a.attractionId)) changes.push(`移除：${a.attractionName}`);
  }
  const commonBefore = before.filter(a => afterIds.has(a.attractionId)).map(a => a.attractionId);
  const commonAfter = after.filter(a => beforeIds.has(a.attractionId)).map(a => a.attractionId);
  if (commonBefore.join('|') !== commonAfter.join('|')) changes.push(`顺序调整：${after.map(a => a.attractionName).join(' → ')}`);
  if (changes.length === 0) changes.push('行程内容无变化');
  return changes;
}
