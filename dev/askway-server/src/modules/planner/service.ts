/**
 * modules/planner/service.ts —— 规划编排 + 超时控制
 *
 * 依据系统设计 §6 / §9-T03：
 *   1. 取已确认条件集
 *   2. 候选筛选 → 排序（order）→ **独立校验**（validator）→ 解释生成
 *   3. 求解超时阈值 5s：有通过校验候选 → 返回并标注（code 3003）；否则 code 3002
 *   4. 无解 → 返回冲突说明 + ≥1 条调整建议（code 3001）
 */

import { randomUUID } from 'node:crypto';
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

/** 求解超时阈值（毫秒）。 */
const SOLVE_TIMEOUT_MS = 5000;

export interface ActivitySelection { seq: number; attractionId: string; legMode: TravelMode }
export interface RecomputeInput {
  addMust?: string[]; addAvoid?: string[]; removeAvoid?: string[]; removeMust?: string[];
  replace?: { fromAttractionId: string; toAttractionId: string };
  baseActivities?: ActivitySelection[]; basePreference?: unknown; destinationLegMode?: TravelMode;
}
export interface RecomputeResult {
  before: Itinerary; after: Itinerary; changes: string[];
  beforePreference: Preference; afterPreference: Preference; undoToken?: string;
}
interface UndoRecord {
  userId: string; expiresAt: number; beforePreference: Preference; afterPreference: Preference;
  beforeSelection: ActivitySelection[]; afterSelection: ActivitySelection[];
  beforeDestinationMode?: TravelMode; afterDestinationMode?: TravelMode;
}
// Only owned IDs/modes and condition snapshots are kept, never provider geometry or route metrics.
const undoRecords = new Map<string, UndoRecord>();
const preferenceKeys = ['prefId', 'userId', 'status', 'updatedAt', 'tripDate', 'departTime', 'durationLimit', 'origin',
  'destination', 'budgetScope', 'budgetAmount', 'partySize', 'walkLimit', 'mustVisit', 'avoidVisit', 'petNeed', 'allowedModes', 'unresolvedPlaces'] as const;
function fingerprint(pref: unknown): string {
  const value = pref as Record<string, unknown>;
  return JSON.stringify(preferenceKeys.map(key => value?.[key] ?? (key === 'allowedModes' ? ['WALK', 'BIKE', 'BUS'] : key === 'unresolvedPlaces' ? { mustVisit: [], avoidVisit: [] } : null)));
}
function assertCurrent(expected: unknown, current: Preference): void {
  if (fingerprint(expected) !== fingerprint(current)) throw new AppError(ErrorCode.VERSION_CONFLICT, '条件已改变或不属于当前账号，请刷新行程后重试');
}
function selectionOf(plan: Itinerary): ActivitySelection[] {
  return plan.activities.map(({ seq, attractionId, legMode }) => ({ seq, attractionId, legMode }));
}
function rememberUndo(userId: string, before: Itinerary, after: Itinerary, beforePreference: Preference, afterPreference: Preference): string {
  for (const [token, record] of undoRecords) if (record.expiresAt <= Date.now() || record.userId === userId) undoRecords.delete(token);
  if (undoRecords.size >= 1000) undoRecords.delete(undoRecords.keys().next().value!);
  const token = randomUUID();
  undoRecords.set(token, { userId, expiresAt: Date.now() + 15 * 60000, beforePreference, afterPreference,
    beforeSelection: selectionOf(before), afterSelection: selectionOf(after),
    beforeDestinationMode: before.legs?.at(-1)?.mode, afterDestinationMode: after.legs?.at(-1)?.mode });
  return token;
}

/** Reconstruct just this selection. No optional filling, reordering, or client metrics are used. */
async function rebuildSelection(pref: Preference, selection: ActivitySelection[], destinationMode: TravelMode | undefined, deadlineMs: number): Promise<Itinerary> {
  const all = listAttractions(), facts = new Map(all.map(a => [a.attractionId, a]));
  const seen = new Set<string>();
  const validated = selection.map((raw, index) => {
    const row = validateInput(activitySelectionSchema, raw);
    if (row.seq !== index + 1 || seen.has(row.attractionId) || !facts.has(row.attractionId)) {
      throw new AppError(ErrorCode.VALIDATION_FAILED, '景点必须存在、不能重复且序号需与显示顺序连续一致');
    }
    seen.add(row.attractionId); return row;
  });
  try {
    const origin = await resolveRoutePoint(pref.origin, all, mapProvider, deadlineMs);
    const destination = await resolveRoutePoint(pref.destination, all, mapProvider, deadlineMs);
    if (!origin || !destination) throw new AppError(ErrorCode.VALIDATION_FAILED, '无法识别行程起点或终点');
    const selectedModes = validated.map(a => a.legMode);
    if (destinationMode) selectedModes.push(destinationMode);
    const journey = await rebuildJourney(pref, validated.map(a => facts.get(a.attractionId)!), origin, destination, mapProvider, selectedModes, deadlineMs, all);
    const validation = validate(journey.activities, pref, { attractions: all, legs: journey.legs, origin, destination });
    if (!validation.passed) throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, `调整未提交：${validation.violations.map(v => v.message).join('；')}。原条件已保留`);
    const warnings = [...journey.legs.flatMap(l => l.warnings ?? []), ...buildNoonShadeNotes(journey.activities, facts),
      ...buildTransportSuggestions(journey.activities, journey.legs), ...(validation.uncertainties ?? []).map(v => v.message)];
    return { ...journey, status: journey.activities.length ? 'OK' : 'NO_FEASIBLE', validation,
      summary: buildSummary(journey.activities, validation, journey.legs), explanations: buildExplanations(journey.activities, []),
      warnings: [...new Set(warnings)], estimated: validation.verdict === 'ESTIMATED',
      adjustments: journey.activities.length ? [] : ['已移除全部景点，可重新选择景点后生成行程'] };
  } catch (error) {
    if (error instanceof SolveDeadlineError) throw new AppError(ErrorCode.SOLVE_TIMEOUT_NO_CANDIDATE, '调整已达到共同截止时间，原条件已保留，请重试');
    throw error;
  }
}

function commitSelectionPreference(userId: string, expected: Preference, next: Preference): Preference {
  return getDb().transaction(() => {
    assertCurrent(expected, getConfirmedPreference(userId));
    updatePreference(userId, { mustVisit: next.mustVisit, avoidVisit: next.avoidVisit });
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
    origin = await resolveRoutePoint(pref.origin, all, provider, deadlineMs);
    if (origin) destination = await resolveRoutePoint(pref.destination, all, provider, deadlineMs);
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
  const validation = validate(ordered.activities, pref, { attractions: all, legs: ordered.legs, origin, destination });

  // 解释与提示
  const explanations = buildExplanations(ordered.activities, ordered.excluded);
  const warnings = [...ordered.warnings];
  warnings.push(...buildNoonShadeNotes(ordered.activities, byId));
  warnings.push(...buildTransportSuggestions(ordered.activities, ordered.legs));
  warnings.push(...(validation.uncertainties ?? []).map(v => v.message));
  if (detectBacktracking(ordered.activities)) {
    warnings.push('行程存在折返路段，可能存在更省时的顺序');
  }

  const summary = buildSummary(ordered.activities, validation, ordered.legs);
  const adjustments = validation.passed ? [] : buildAdjustments(validation, pref);

  // 状态判定
  let status: Itinerary['status'];
  if (ordered.timedOut) {
    status = validation.passed && ordered.activities.length > 0
      ? 'TIMEOUT_WITH_CANDIDATE'
      : 'TIMEOUT_NO_CANDIDATE';
  } else if (validation.passed && ordered.activities.length > 0) {
    status = 'OK';
  } else {
    status = 'NO_FEASIBLE';
  }
  if ((status === 'NO_FEASIBLE' || status === 'TIMEOUT_NO_CANDIDATE') && adjustments.length === 0) {
    adjustments.push('当前没有可安排的景点，请减少不去项、选择其他景点或调整出行范围');
  }

  const estimated = ordered.estimated || validation.verdict === 'ESTIMATED';

  logger.info(
    `规划完成：user${userIdSuffix(pref)} spots=${ordered.activities.length} status=${status} ` +
      `elapsed=${Date.now() - started}ms`
  );

  return {
    status,
    activities: ordered.activities,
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
  };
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
  const basePref = getConfirmedPreference(userId);
  if (overrides.basePreference) assertCurrent(overrides.basePreference, basePref);
  const before = overrides.baseActivities
    ? await rebuildSelection(basePref, overrides.baseActivities, overrides.destinationLegMode, deadlineMs)
    : await generateFromPreference(basePref, { deadlineMs });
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
    if (overrides.baseActivities && before.activities.some(a => a.attractionId === to)) {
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
  if (overrides.baseActivities) {
    const selected = selectionOf(before).map(row => replacement && row.attractionId === replacement.from ? { ...row, attractionId: replacement.to } : row)
      .filter(row => !nextAvoid.includes(row.attractionId));
    for (const attractionId of normalized.addMust) {
      if (!selected.some(a => a.attractionId === attractionId)) selected.push({ seq: selected.length + 1, attractionId, legMode: before.activities.at(-1)?.legMode ?? basePref.allowedModes?.[0] ?? 'WALK' });
    }
    after = await rebuildSelection(nextPref, selected.map((row, index) => ({ ...row, seq: index + 1 })), overrides.destinationLegMode, deadlineMs);
  } else after = await generateFromPreference(nextPref, { deadlineMs });
  if (after.status === 'TIMEOUT_NO_CANDIDATE') throw new AppError(ErrorCode.SOLVE_TIMEOUT_NO_CANDIDATE, '重算已达到共同截止时间，原条件已保留，请重试');
  if (overrides.replace && (!after.validation.passed || after.activities.length === 0)) {
    throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, `调整未提交：${after.validation.violations.map(v => v.message).join('；') || '没有可用活动方案'}。原条件已保留`);
  }
  const afterPreference = commitSelectionPreference(userId, basePref, nextPref);

  const changes = diffActivities(before.activities, after.activities);
  changes.push(...metricChanges(before, after));
  const undoToken = rememberUndo(userId, before, after, basePref, afterPreference);
  return { before, after, changes, beforePreference: basePref, afterPreference, undoToken };
}

/** Undo only the latest server-recorded change; arbitrary client preference restoration is impossible. */
export async function undoRecomputeItinerary(userId: string, input: { undoToken: string; basePreference: unknown }): Promise<RecomputeResult> {
  const body = validateInput(undoRecomputeSchema, input);
  const record = undoRecords.get(body.undoToken), current = getConfirmedPreference(userId);
  if (!record || record.userId !== userId || record.expiresAt <= Date.now()) {
    throw new AppError(ErrorCode.VERSION_CONFLICT, '撤销记录已过期或不属于当前账号，请重新生成行程');
  }
  assertCurrent(body.basePreference, current);
  assertCurrent(record.afterPreference, current);
  const deadlineMs = Date.now() + SOLVE_TIMEOUT_MS;
  const before = await rebuildSelection(current, record.afterSelection, record.afterDestinationMode, deadlineMs);
  const restored = { ...current, mustVisit: record.beforePreference.mustVisit, avoidVisit: record.beforePreference.avoidVisit };
  const after = await rebuildSelection(restored, record.beforeSelection, record.beforeDestinationMode, deadlineMs);
  const afterPreference = commitSelectionPreference(userId, current, restored);
  undoRecords.delete(body.undoToken);
  return { before, after, beforePreference: current, afterPreference,
    changes: [...diffActivities(before.activities, after.activities), ...metricChanges(before, after)] };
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

function metricChanges(before: Itinerary, after: Itinerary): string[] {
  return ([['总时长', 'totalMinutes', '分钟'], ['费用估计', 'totalFee', '元'], ['步行距离', 'walkMeters', '米']] as const).map(([name, key, unit]) => {
    const previous = before.summary[key], next = after.summary[key], delta = Math.round((next - previous) * 100) / 100;
    return `${name}：${previous} → ${next} ${unit}（${delta > 0 ? '+' : ''}${delta} ${unit}）`;
  });
}
