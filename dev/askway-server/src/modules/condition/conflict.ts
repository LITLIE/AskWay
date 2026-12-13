/**
 * modules/condition/conflict.ts —— 硬冲突规则（系统设计 §1.1 / §9-T02）
 *
 * 职责：在**不依赖生成与 LLM** 的前提下，检测条件集内部的自相矛盾。
 * 这是「硬约束不得静默放宽」的前置守卫。
 */

import type { Preference } from '../../shared/types.js';

/** 冲突条目。 */
export interface Conflict {
  /** 冲突类型码（稳定标识，便于前端映射文案）。 */
  code: ConflictCode;
  /** 可读的冲突说明。 */
  message: string;
  /** 涉及的字段名。 */
  fields: string[];
}

/** 冲突类型码。 */
export type ConflictCode =
  | 'UNRESOLVED_PLACE'
  | 'MUST_AVOID_OVERLAP'
  | 'TIME_NOT_POSITIVE'
  | 'DURATION_NOT_POSITIVE'
  | 'BUDGET_NOT_POSITIVE'
  | 'PARTY_NOT_POSITIVE'
  | 'WALK_LIMIT_TOO_SMALL'
  | 'MUST_VISIT_DUPLICATE';

/**
 * 检测条件集硬冲突。
 * @param pref 条件集
 * @returns 冲突列表（空数组表示无冲突）
 */
export function detectConflicts(pref: Preference): Conflict[] {
  const conflicts: Conflict[] = [];
  for (const field of ['mustVisit', 'avoidVisit'] as const) {
    const unresolved = pref.unresolvedPlaces?.[field] ?? [];
    if (unresolved.length) conflicts.push({ code: 'UNRESOLVED_PLACE', fields: [field],
      message: `还有未识别的${field === 'mustVisit' ? '必去' : '不去'}地点：${unresolved.join('、')}。请在条件卡重新选择，或明确取消该要求` });
  }

  // 1) 必去 ∩ 不去 非空
  const overlap = pref.mustVisit.filter((id) => pref.avoidVisit.includes(id));
  if (overlap.length > 0) {
    conflicts.push({
      code: 'MUST_AVOID_OVERLAP',
      message: `同一景点既被列为必去又被列为不去：${overlap.join('、')}`,
      fields: ['mustVisit', 'avoidVisit'],
    });
  }

  // 2) 必去清单内重复
  const dup = findDuplicates(pref.mustVisit);
  if (dup.length > 0) {
    conflicts.push({
      code: 'MUST_VISIT_DUPLICATE',
      message: `必去清单存在重复项：${dup.join('、')}`,
      fields: ['mustVisit'],
    });
  }

  // 3) 时长上限非正
  if (pref.durationLimit !== null && pref.durationLimit <= 0) {
    conflicts.push({
      code: 'DURATION_NOT_POSITIVE',
      message: '可用时长必须为正数',
      fields: ['durationLimit'],
    });
  }

  // 4) 预算非正
  if (pref.budgetAmount !== null && pref.budgetAmount < 0) {
    conflicts.push({
      code: 'BUDGET_NOT_POSITIVE',
      message: '预算金额不能为负数',
      fields: ['budgetAmount'],
    });
  }

  // 5) 人数非正
  if (pref.partySize !== null && pref.partySize <= 0) {
    conflicts.push({
      code: 'PARTY_NOT_POSITIVE',
      message: '出行人数必须为正整数',
      fields: ['partySize'],
    });
  }

  // A short walking limit or late departure is not inherently contradictory.
  // The full journey validator checks actual travel and the day's final arrival.

  return conflicts;
}

/**
 * 找出数组中的重复元素。
 * @param list 字符串数组
 * @returns 重复项列表（去重）
 */
function findDuplicates(list: string[]): string[] {
  const seen = new Set<string>();
  const dups = new Set<string>();
  for (const item of list) {
    if (seen.has(item)) {
      dups.add(item);
    } else {
      seen.add(item);
    }
  }
  return [...dups];
}
