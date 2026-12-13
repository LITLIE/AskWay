/**
 * modules/condition/service.ts —— 条件状态机 / 冲突检测 / 持久化
 *
 * 职责（系统设计 §2.2 / §9-T02 / 类图 Preference.mergeField/detectConflict）：
 *   - 条件集（Preference）的读写与字段级合并（mergeField）
 *   - fieldStates 状态维护（MISSING/PENDING/CONFIRMED/CONFLICT）
 *   - 冲突检测（复用 conflict.ts）
 *   - 确认（DRAFT→CONFIRMED），确认前须无缺失硬字段、无冲突
 *
 * 约定（§5.1）：FieldState='MISSING'|'PENDING'|'CONFIRMED'|'CONFLICT'
 *              PrefStatus='DRAFT'|'CONFIRMED'
 */

import { randomUUID } from 'node:crypto';
import { getDb } from '../../db/index.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { conditionPatchSchema, validate as validateInput } from '../../shared/validation.js';
import type {
  BudgetScope,
  FieldState,
  Preference,
  PrefStatus,
  TravelMode,
  RouteStop,
  WaypointMode,
} from '../../shared/types.js';
import { listAttractions } from '../content/service.js';
import { detectConflicts, type Conflict } from './conflict.js';
import { ensureCurrentJourney, updateJourneyTitle } from '../planning/store.js';
import { normalizeRouteStops } from '../../shared/route-stops.js';

/**
 * 将「地点标识」（景点 ID 或名称）归一化为景点 ID。
 * 已知景点 → 其 ID；未知标识原样保留（由 validator 判为未覆盖，不静默放宽）。
 * @param tokens 标识列表
 * @returns 归一化并去重后的列表
 */
export function normalizeRefs(tokens: string[]): string[] {
  if (tokens.length === 0) return [];
  const all = listAttractions();
  const out: string[] = [];
  for (const token of tokens) {
    const hit = all.find((a) => a.attractionId === token || a.name === token);
    out.push(hit ? hit.attractionId : token);
  }
  return [...new Set(out)];
}

/** 参与状态追踪的字段清单。 */
export const TRACKED_FIELDS = [
  'tripDate',
  'departTime',
  'durationLimit',
  'origin',
  'destination',
  'budgetScope',
  'budgetAmount',
  'partySize',
  'walkLimit',
  'mustVisit',
  'avoidVisit',
  'petNeed',
  'allowedModes',
  'routeStops',
  'waypointMode',
] as const;

/** 硬字段：缺失则不允许确认（触发追问流程，code 2001）。 */
export const REQUIRED_FIELDS = [
  'tripDate',
  'departTime',
  'durationLimit',
  'origin',
  'destination',
  'partySize',
] as const;

/** 可控合并的字段名（camelCase）。 */
export type PreferenceField = (typeof TRACKED_FIELDS)[number];

/** PREFERENCE 表行结构。 */
interface PrefRow {
  route_stops: string | null;
  waypoint_mode: WaypointMode;
  pref_id: string;
  user_id: string;
  trip_date: string | null;
  depart_time: string | null;
  duration_limit: number | null;
  origin: string | null;
  destination: string | null;
  budget_scope: string | null;
  budget_amount: number | null;
  party_size: number | null;
  walk_limit: number | null;
  must_visit: string;
  avoid_visit: string;
  pet_need: number;
  allowed_modes: string;
  field_notes: string;
  unresolved_places: string;
  field_states: string;
  status: string;
  created_at: string;
  updated_at: string;
}

/** 条件补丁（部分字段）。 */
export interface ConditionPatch {
  routeStops?: RouteStop[] | null;
  waypointMode?: WaypointMode;
  tripDate?: string | null;
  departTime?: string | null;
  durationLimit?: number | null;
  origin?: string | null;
  destination?: string | null;
  budgetScope?: BudgetScope | null;
  budgetAmount?: number | null;
  partySize?: number | null;
  walkLimit?: number | null;
  mustVisit?: string[];
  avoidVisit?: string[];
  petNeed?: boolean;
  allowedModes?: TravelMode[];
}

/** 条件集视图（含派生的缺失字段与冲突）。 */
export interface ConditionView {
  /** 条件集本体。 */
  preference: Preference;
  /** 缺失的硬字段。 */
  missing: string[];
  /** 当前冲突。 */
  conflicts: Conflict[];
}

/**
 * 把 PREFERENCE 行映射为领域对象。
 * @param row 数据库行
 * @returns Preference
 */
function toPreference(row: PrefRow): Preference {
  return {
    routeStops: row.route_stops ? JSON.parse(row.route_stops) as RouteStop[] : null,
    waypointMode: row.waypoint_mode ?? 'MANUAL',
    prefId: row.pref_id,
    userId: row.user_id,
    tripDate: row.trip_date,
    departTime: row.depart_time,
    durationLimit: row.duration_limit,
    origin: row.origin,
    destination: row.destination,
    budgetScope: (row.budget_scope as BudgetScope | null) ?? null,
    budgetAmount: row.budget_amount,
    partySize: row.party_size,
    walkLimit: row.walk_limit,
    mustVisit: JSON.parse(row.must_visit) as string[],
    avoidVisit: JSON.parse(row.avoid_visit) as string[],
    petNeed: row.pet_need === 1,
    allowedModes: JSON.parse(row.allowed_modes || '["WALK","BIKE","BUS"]') as TravelMode[],
    fieldNotes: JSON.parse(row.field_notes || '{}') as Record<string, string>,
    unresolvedPlaces: JSON.parse(row.unresolved_places || '{"mustVisit":[],"avoidVisit":[]}'),
    fieldStates: JSON.parse(row.field_states) as Record<string, FieldState>,
    status: row.status as PrefStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * 判断某字段当前是否有值。
 * @param pref 条件集
 * @param field 字段名
 * @returns 是否已有值
 */
function hasValue(pref: Preference, field: PreferenceField): boolean {
  const value = pref[field];
  if (value === null || value === undefined) return false;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

/**
 * 依据当前值与冲突，重算字段状态。
 * @param pref 条件集（就地读取）
 * @param conflicts 当前冲突
 * @returns 新的 fieldStates
 */
export function recomputeFieldStates(
  pref: Preference,
  conflicts: Conflict[]
): Record<string, FieldState> {
  const conflictingFields = new Set<string>();
  for (const c of conflicts) {
    for (const f of c.fields) conflictingFields.add(f);
  }

  const states: Record<string, FieldState> = {};
  for (const field of TRACKED_FIELDS) {
    if (conflictingFields.has(field)) {
      states[field] = 'CONFLICT';
    } else if (hasValue(pref, field)) {
      states[field] = pref.status === 'DRAFT' && pref.fieldNotes?.[field] ? 'PENDING' : 'CONFIRMED';
    } else {
      states[field] = 'MISSING';
    }
  }
  return states;
}

/**
 * 计算缺失的硬字段。
 * @param pref 条件集
 * @returns 缺失字段名列表
 */
export function computeMissing(pref: Preference): string[] {
  return REQUIRED_FIELDS.filter((f) => !hasValue(pref, f));
}

/**
 * 获取用户的当前条件集（无则创建空草稿）。
 * @param userId 用户 ID
 * @returns 条件集
 */
export function getPreference(userId: string): Preference {
  const db = getDb();
  const active = db.prepare(`SELECT p.* FROM PREFERENCE p JOIN JOURNEY_GROUP j ON j.pref_id=p.pref_id AND j.user_id=p.user_id
    JOIN PLANNING_DRAFT d ON d.journey_id=j.journey_id AND d.user_id=j.user_id WHERE p.user_id=?`).get(userId) as PrefRow | undefined;
  const row = active ?? db
    .prepare('SELECT * FROM PREFERENCE WHERE user_id = ? ORDER BY updated_at DESC, rowid DESC LIMIT 1')
    .get(userId) as PrefRow | undefined;

  if (row) {
    ensureCurrentJourney(userId, row.pref_id);
    return toPreference(row);
  }

  return db.transaction(() => {
    const pref = createPreference(userId);
    ensureCurrentJourney(userId, pref.prefId);
    return pref;
  })();
}

/** Create a fresh blank condition without selecting or overwriting a historical preference. */
export function createPreference(userId: string): Preference {
  const db = getDb();
  const now = new Date().toISOString();
  const prefId = `P-${randomUUID()}`;
  const emptyStates = recomputeFieldStates(
    {
      prefId,
      userId,
      tripDate: null,
      departTime: null,
      durationLimit: null,
      origin: null,
      destination: null,
      budgetScope: null,
      budgetAmount: null,
      partySize: null,
      walkLimit: null,
      mustVisit: [],
      avoidVisit: [],
      petNeed: false,
      fieldStates: {},
      status: 'DRAFT',
      createdAt: now,
      updatedAt: now,
    },
    []
  );

  db.prepare(
    `INSERT INTO PREFERENCE
      (pref_id, user_id, trip_date, depart_time, duration_limit, origin, destination,
       budget_scope, budget_amount, party_size, walk_limit, must_visit, avoid_visit,
       pet_need, field_states, status, created_at, updated_at)
     VALUES (?, ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]', '[]', 0, ?, 'DRAFT', ?, ?)`
  ).run(prefId, userId, JSON.stringify(emptyStates), now, now);

  return toPreference(db.prepare('SELECT * FROM PREFERENCE WHERE pref_id=? AND user_id=?').get(prefId, userId) as PrefRow);
}

/**
 * 持久化条件集（重算状态与时间戳）。
 * @param pref 条件集
 * @returns 更新后的条件集
 */
function persist(pref: Preference): Preference {
  const db = getDb();
  ensureCurrentJourney(pref.userId, pref.prefId);
  const conflicts = detectConflicts(pref);
  const fieldStates = recomputeFieldStates(pref, conflicts);
  // Every condition transition has a distinct revision, including two actions in one millisecond.
  const updatedAt = new Date(Math.max(Date.now(), (Date.parse(pref.updatedAt) || 0) + 1)).toISOString();

  db.prepare(
    `UPDATE PREFERENCE SET
       trip_date = ?, depart_time = ?, duration_limit = ?, origin = ?, destination = ?,
       budget_scope = ?, budget_amount = ?, party_size = ?, walk_limit = ?,
       must_visit = ?, avoid_visit = ?, pet_need = ?, allowed_modes = ?, route_stops = ?, waypoint_mode = ?, field_notes = ?, unresolved_places = ?, field_states = ?, status = ?, updated_at = ?
     WHERE pref_id = ?`
  ).run(
    pref.tripDate,
    pref.departTime,
    pref.durationLimit,
    pref.origin,
    pref.destination,
    pref.budgetScope,
    pref.budgetAmount,
    pref.partySize,
    pref.walkLimit,
    JSON.stringify(pref.mustVisit),
    JSON.stringify(pref.avoidVisit),
    pref.petNeed ? 1 : 0,
    JSON.stringify(pref.allowedModes ?? ['WALK', 'BIKE', 'BUS']),
    pref.routeStops ? JSON.stringify(normalizeRouteStops(pref.routeStops)) : null,
    pref.waypointMode ?? 'MANUAL',
    JSON.stringify(pref.fieldNotes ?? {}),
    JSON.stringify(pref.unresolvedPlaces ?? { mustVisit: [], avoidVisit: [] }),
    JSON.stringify(fieldStates),
    pref.status,
    updatedAt,
    pref.prefId
  );

  const saved = { ...pref, fieldStates, updatedAt };
  updateJourneyTitle(saved);
  return saved;
}

/**
 * 字段级合并（类图 Preference.mergeField）。
 * 传入 undefined 表示不改动；传入 null 表示清空。
 * @param userId 用户 ID
 * @param field 字段名
 * @param value 字段值
 * @returns 更新后的条件集
 * @throws {AppError} 未知字段（1001）
 */
export function mergeField(userId: string, field: string, value: unknown): Preference {
  if (!(TRACKED_FIELDS as readonly string[]).includes(field)) {
    throw new AppError(ErrorCode.VALIDATION_FAILED, `未知的条件字段：${field}`);
  }
  const pref = getPreference(userId);
  const next = applyPatch(pref, { [field]: value } as ConditionPatch);
  return next;
}

/**
 * 应用条件补丁（批量字段更新）。
 * @param pref 现有条件集
 * @param patch 字段补丁
 * @returns 更新后的条件集
 */
export function applyPatch(pref: Preference, patch: ConditionPatch, fieldNotes: Record<string, string> = {}, unresolvedPlaces?: Preference['unresolvedPlaces']): Preference {
  // All entry points (PATCH, field edit and model extraction) share this boundary.
  patch = validateInput(conditionPatchSchema.strict(),
    Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)));
  const next: Preference = { ...pref, fieldNotes: { ...pref.fieldNotes } };
  if(patch.routeStops){
    const rows=normalizeRouteStops(patch.routeStops,listAttractions());
    if(('origin' in patch && patch.origin!==rows[0]!.name)||('destination' in patch && patch.destination!==rows.at(-1)!.name))
      throw new AppError(ErrorCode.VALIDATION_FAILED,'routeStops: 新旧起终点字段冲突，更新未提交');
    next.routeStops=rows;next.origin=rows[0]!.name;next.destination=rows.at(-1)!.name;
    delete next.fieldNotes!.origin;delete next.fieldNotes!.destination;
  }else if('routeStops' in patch || 'origin' in patch || 'destination' in patch)next.routeStops=null;
  if('waypointMode' in patch)next.waypointMode=patch.waypointMode;
  next.unresolvedPlaces = unresolvedPlaces ?? {
    mustVisit: 'mustVisit' in patch ? [] : [...(pref.unresolvedPlaces?.mustVisit ?? [])],
    avoidVisit: 'avoidVisit' in patch ? [] : [...(pref.unresolvedPlaces?.avoidVisit ?? [])],
  };
  for (const key of Object.keys(patch)) {
    if (fieldNotes[key]) next.fieldNotes![key] = fieldNotes[key];
    else delete next.fieldNotes![key];
  }
  if ('tripDate' in patch) next.tripDate = patch.tripDate ?? null;
  if ('departTime' in patch) next.departTime = patch.departTime ?? null;
  if ('durationLimit' in patch) next.durationLimit = patch.durationLimit ?? null;
  if ('origin' in patch) next.origin = patch.origin ?? null;
  if ('destination' in patch) next.destination = patch.destination ?? null;
  if ('budgetScope' in patch) next.budgetScope = patch.budgetScope ?? null;
  if ('budgetAmount' in patch) next.budgetAmount = patch.budgetAmount ?? null;
  if ('partySize' in patch) next.partySize = patch.partySize ?? null;
  if ('walkLimit' in patch) next.walkLimit = patch.walkLimit ?? null;
  if ('mustVisit' in patch) next.mustVisit = normalizeRefs(patch.mustVisit ?? []);
  if ('avoidVisit' in patch) next.avoidVisit = normalizeRefs(patch.avoidVisit ?? []);
  if ('petNeed' in patch) next.petNeed = patch.petNeed ?? false;
  if ('allowedModes' in patch) next.allowedModes = patch.allowedModes;
  if (TRACKED_FIELDS.some((field) => JSON.stringify(next[field]) !== JSON.stringify(pref[field])) || Object.keys(fieldNotes).length > 0 ||
      JSON.stringify(next.unresolvedPlaces) !== JSON.stringify(pref.unresolvedPlaces ?? { mustVisit: [], avoidVisit: [] })) {
    next.status = 'DRAFT';
  }
  return persist(next);
}

/**
 * 更新条件集（从用户输入补丁），返回含缺失/冲突的视图。
 * @param userId 用户 ID
 * @param patch 补丁
 * @returns 条件视图
 */
export function updatePreference(userId: string, patch: ConditionPatch, fieldNotes: Record<string, string> = {}, unresolvedPlaces?: Preference['unresolvedPlaces']): ConditionView {
  const pref = applyPatch(getPreference(userId), patch, fieldNotes, unresolvedPlaces);
  return buildView(pref);
}

/**
 * 组装条件视图（条件集 + 缺失 + 冲突）。
 * @param pref 条件集
 * @returns 条件视图
 */
export function buildView(pref: Preference): ConditionView {
  const conflicts = detectConflicts(pref);
  return { preference: pref, missing: computeMissing(pref), conflicts };
}

/**
 * 确认条件集（DRAFT→CONFIRMED）。
 * @param userId 用户 ID
 * @returns 确认后的条件视图
 * @throws {AppError} 条件缺失（2001）/ 条件冲突（2002）
 */
export function confirmPreference(userId: string): ConditionView {
  const pref = getPreference(userId);
  const view = buildView(pref);

  if (view.conflicts.length > 0) {
    throw new AppError(
      ErrorCode.CONDITION_CONFLICT,
      `条件存在冲突，无法确认：${view.conflicts.map((c) => c.message).join('；')}`
    );
  }
  if (view.missing.length > 0) {
    throw new AppError(
      ErrorCode.CONDITION_MISSING,
      `条件不完整，仍需补充：${view.missing.join('、')}`
    );
  }

  const confirmed = persist({ ...pref, status: 'CONFIRMED' });
  return buildView(confirmed);
}

/**
 * 取已确认的条件集（供 T03 规划使用）。
 * @param userId 用户 ID
 * @returns 条件集
 * @throws {AppError} 尚未确认（2001）
 */
export function getConfirmedPreference(userId: string): Preference {
  const pref = getPreference(userId);
  validateInput(conditionPatchSchema, pref);
  const view = buildView(pref);
  if (view.conflicts.length > 0) {
    throw new AppError(ErrorCode.CONDITION_CONFLICT, view.conflicts.map((c) => c.message).join('；'));
  }
  if (pref.status !== 'CONFIRMED' || view.missing.length > 0) {
    throw new AppError(
      ErrorCode.CONDITION_MISSING,
      `条件尚未确认（缺失：${view.missing.join('、') || '无'}）`
    );
  }
  return pref;
}
