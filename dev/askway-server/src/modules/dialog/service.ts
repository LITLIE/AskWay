/**
 * modules/dialog/service.ts —— 对话编排
 *
 * 依据系统设计 §4 序列图 / §9-T03：
 *   输入文本 → 抽取（模型/规则）→ 字段级合并入条件集 → 冲突检测 → 回显 + 追问缺失。
 *   本模块是「商讨偏好」阶段的状态机入口。
 */

import type { Preference, FieldState, TravelMode } from '../../shared/types.js';
import { DEFAULT_TRAVEL_MODES, TRAVEL_MODES, TRAVEL_MODE_DETAILS } from '../../shared/types.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { getDb } from '../../db/index.js';
import { listAttractions } from '../content/service.js';
import {
  buildView,
  getPreference,
  mergeField,
  updatePreference,
  type ConditionPatch,
  type ConditionView,
} from '../condition/service.js';
import type { Conflict } from '../condition/conflict.js';
import { extract, type ExtractSource } from './extractor.js';
import { buildExtractedEcho, buildQuestions, buildUnmatchedQuestions, FIELD_LABELS } from './slot-filling.js';
import type { PartialPreferenceFields } from '../model/adapter.js';
import { applyPlaceIntent } from './intent-edits.js';
import { extractByRules } from './rules-engine.js';
import { appendDialogMessages, currentJourney, readRecentDialogContext } from '../planning/store.js';

/** 对话回复。 */
export interface DialogReply {
  /** 更新后的条件集。 */
  preference: Preference;
  /** 字段状态。 */
  fieldStates: Record<string, FieldState>;
  /** 仍缺失的硬字段。 */
  missing: string[];
  /** 当前冲突。 */
  conflicts: Conflict[];
  /** 助手回复消息（回显 + 冲突 + 追问）。 */
  messages: string[];
  /** 抽取来源。 */
  source: ExtractSource;
  /** 实际命中的模型名（source!=='rules' 时给出；用于可观测性）。 */
  modelUsed?: string;
  /**
   * 自称必去/不去、但景点库中找不到对应景点的原始提及词。
   * **不静默丢弃**：上层应据此向用户追问（而非猜测景点）。
   */
  unmatched?: { mustVisit: string[]; avoidVisit: string[] };
}

/**
 * 处理一条用户消息：抽取 → 合并 → 冲突/缺失 → 生成回复。
 * @param userId 用户 ID
 * @param text 用户输入
 * @returns 对话回复
 */
export async function handleMessage(userId: string, text: string): Promise<DialogReply> {
  const base = getPreference(userId);
  const journey = currentJourney(userId);
  const recentMessages = journey ? readRecentDialogContext(userId, journey.journeyId, journey.prefId) : [];
  const attractions = listAttractions();
  const { fields, source, modelUsed } = await extract(text, attractions, { preference: base, recentMessages });

  return getDb().transaction(() => {
  const current = getPreference(userId);
  if (current.prefId !== base.prefId || JSON.stringify(current) !== JSON.stringify(base)) {
    throw new AppError(ErrorCode.VERSION_CONFLICT, '理解消息期间条件已更新，请核对当前条件后重试');
  }
  const edit = applyPlaceIntent(text, current, buildPatch(fields, current), attractions);
  const patch = edit.patch;
  const rules = extractByRules(text, attractions);
  // A model must not turn a place-list edit into an unrelated endpoint/scalar change.
  if (edit.handled) {
    for (const key of Object.keys(patch)) {
      if (key !== 'mustVisit' && key !== 'avoidVisit' && !(key in rules)) delete (patch as Record<string, unknown>)[key];
    }
  }
  const unresolved = edit.unresolved;
  // Scoped edits already applied both known and unresolved places in sentence
  // order. Re-adding the aggregate extraction would resurrect cancelled intent.
  if (!edit.handled) {
    unresolved.mustVisit = unique([...unresolved.mustVisit, ...(fields.unmatchedMustVisit ?? [])]);
    unresolved.avoidVisit = unique([...unresolved.avoidVisit, ...(fields.unmatchedAvoidVisit ?? [])]);
  }
  if (/全程步行|只(?:想|能|允许)?步行|只走路/.test(text)) patch.allowedModes = ['WALK'];
  else if (/全程骑行|只(?:想|能|允许)?骑[行车]/.test(text)) patch.allowedModes = ['BIKE'];
  else if (/全程(?:坐)?巴士|只坐(?:公交|巴士)/.test(text)) patch.allowedModes = ['BUS'];
  else if (/全程(?:自驾|驾车|开车)|只(?:想|能|允许)?(?:自驾|驾车|开车)/.test(text)) patch.allowedModes = ['DRIVE'];
  else if (/全程(?:坐)?(?:打车|出租车|网约车)|只(?:想|能|允许)?(?:打车|(?:坐)?(?:出租车|网约车))/.test(text)) patch.allowedModes = ['TAXI'];
  else {
    const aliases: Record<TravelMode, RegExp> = {WALK:/步行|走路/,BIKE:/骑行|骑车/,BUS:/公交|巴士|公共交通/,DRIVE:/自驾|驾车|开车/,TAXI:/打车|出租车|网约车/};
    const positive = text.split(/[，,;；。]/).filter(clause=>/允许|可以|接受|都行|均可/.test(clause) && !/不允许|不可以|不接受/.test(clause));
    const modes = TRAVEL_MODES.filter(mode=>positive.some(clause=>aliases[mode].test(clause)));
    if (modes.length) patch.allowedModes = /也允许|还(?:可以|接受|允许)/.test(text) ? [...new Set([...(current.allowedModes ?? DEFAULT_TRAVEL_MODES),...modes])] : [...modes];
  }
  const refused: Record<TravelMode, RegExp> = {WALK:/不(?:想|要|允许|接受)?(?:步行|走路)/,BIKE:/不(?:想|要|允许|接受)?骑[行车]/,BUS:/不(?:想|要|允许|接受)?(?:坐)?(?:公交|巴士|公共交通)/,DRIVE:/不(?:想|要|允许|接受)?(?:自驾|驾车|开车)/,TAXI:/不(?:想|要|允许|接受)?(?:打车|(?:坐)?(?:出租车|网约车))/};
  const removed = TRAVEL_MODES.filter(mode=>refused[mode].test(text));
  if (removed.length) patch.allowedModes = (patch.allowedModes ?? current.allowedModes ?? DEFAULT_TRAVEL_MODES).filter(mode=>!removed.includes(mode));

  let view: ConditionView;
  if (Object.keys(patch).length > 0 || JSON.stringify(unresolved) !== JSON.stringify(current.unresolvedPlaces)) {
    const notes: Record<string, string> = {};
    if (patch.budgetScope && !/人均|每人|总共|一共|合计|总预算|预算总额/.test(text)) {
      notes.budgetScope = '未明确预算口径，暂按全组总额估算，请确认';
    }
    if (patch.walkLimit && /走路别太多|不想走太多|少走路|腿脚不好/.test(text) && !/\d+\s*(米|公里|千米)/.test(text)) {
      notes.walkLimit = '依据少走路偏好暂设为3000米，可编辑后确认';
    }
    if (source !== 'rules') {
      for (const key of Object.keys(patch)) notes[key] ??= '从本次表述自动识别，请核对后确认';
    }
    view = updatePreference(userId, patch, notes, unresolved);
  } else {
    view = buildView(current);
  }

  const unmatched = {
    mustVisit: unresolved.mustVisit,
    avoidVisit: unresolved.avoidVisit,
  };
  // Echo validated owned conditions rather than retaining model/provider response fields.
  const ownedFields = Object.fromEntries(Object.keys(patch).map(key => [key, view.preference[key as keyof Preference]])) as PartialPreferenceFields;
  const messages = composeMessages(ownedFields, view, unmatched);
  messages.unshift(...edit.changes);
  if (patch.allowedModes) {
    messages.unshift(`允许交通方式：${patch.allowedModes.map(mode=>TRAVEL_MODE_DETAILS[mode].label).join('、') || '无，请至少选择一种'}`);
    for (const mode of patch.allowedModes.filter(mode=>mode==='DRIVE'||mode==='TAXI')) messages.push(TRAVEL_MODE_DETAILS[mode].scenario);
  }
  appendDialogMessages(userId, base.prefId, text, messages);

  return {
    preference: view.preference,
    fieldStates: view.preference.fieldStates,
    missing: view.missing,
    conflicts: view.conflicts,
    messages,
    source,
    modelUsed,
    unmatched,
  };
  }).immediate();
}

/**
 * 将抽取字段转为条件补丁；数组合并为并集（避免覆盖用户历史输入）。
 * @param fields 抽取字段
 * @param current 当前条件集
 * @returns 条件补丁
 */
function buildPatch(fields: PartialPreferenceFields, current: Preference): ConditionPatch {
  const patch: ConditionPatch = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    // 未匹配的提及词不是可入库的字段，仅用于追问（避免把不存在的景点写进条件集）
    if (key === 'unmatchedMustVisit' || key === 'unmatchedAvoidVisit') continue;
    if (key === 'mustVisit') {
      patch.mustVisit = unique([...current.mustVisit, ...(value as string[])]);
    } else if (key === 'avoidVisit') {
      patch.avoidVisit = unique([...current.avoidVisit, ...(value as string[])]);
    } else {
      // 其余为标量字段，直接赋值
      (patch as Record<string, unknown>)[key] = value;
    }
  }
  return patch;
}

/** 数组去重。 */
function unique(list: string[]): string[] {
  return [...new Set(list)];
}

/**
 * 组装助手回复消息。
 * @param fields 本次抽取字段
 * @param view 条件视图
 * @param unmatched 未匹配的提及词
 * @returns 消息列表
 */
function composeMessages(
  fields: PartialPreferenceFields,
  view: ConditionView,
  unmatched: { mustVisit: string[]; avoidVisit: string[] }
): string[] {
  const messages: string[] = [];
  messages.push(...buildExtractedEcho(fields));

  // 未匹配的景点提及：明确告知「没找到」，引导用户澄清，绝不猜测
  if (unmatched.mustVisit.length > 0 || unmatched.avoidVisit.length > 0) {
    messages.push(...buildUnmatchedQuestions(unmatched));
  }

  if (view.conflicts.length > 0) {
    messages.push(`⚠️ 条件存在冲突：${view.conflicts.map((c) => c.message).join('；')}`);
  }
  if (view.missing.length > 0) {
    messages.push(...buildQuestions(view.missing));
  } else if (view.conflicts.length === 0) {
    messages.push('✅ 条件已齐全且无冲突，可确认并生成行程。');
  }
  return messages;
}

/**
 * 字段级合并（直接指定字段与值，供前端条件卡片编辑使用）。
 * @param userId 用户 ID
 * @param field 字段名
 * @param value 值
 * @returns 对话回复
 */
export function applyFieldEdit(userId: string, field: string, value: unknown): DialogReply {
  const pref = mergeField(userId, field, value);
  const view = buildView(pref);
  const label = FIELD_LABELS[field] ?? field;
  const shown=field==='routeStops'?(pref.routeStops?.map(s=>s.name).join(' → ')??'待解析草稿'):field==='waypointMode'?'手动顺序':formatValue(value);
  return {
    preference: view.preference,
    fieldStates: view.preference.fieldStates,
    missing: view.missing,
    conflicts: view.conflicts,
    messages: [`已将「${label}」更新为：${shown}`],
    source: 'rules',
  };
}

/**
 * 格式化值用于展示。
 * @param v 值
 * @returns 可读字符串
 */
function formatValue(v: unknown): string {
  if (Array.isArray(v)) return v.join('、');
  if (typeof v === 'boolean') return v ? '是' : '否';
  return String(v);
}
