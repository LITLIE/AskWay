/**
 * modules/planner/candidate.ts —— 候选筛选
 *
 * 依据系统设计 §9-T03 实现要点 1（预处理）：
 *   - 过滤 avoid_visit
 *   - 保留 must_visit（**强制入选**，即使与 avoid 冲突也以 must 为准，
 *     冲突本身已由 condition.conflict 提前拦截）
 */

import type { Attraction, Preference } from '../../shared/types.js';

/**
 * 判断某景点是否命中条件中的地点标识（支持「ID 或 名称」两种写法）。
 * @param a 景点
 * @param tokens 标识集合
 * @returns 是否命中
 */
function matches(a: Attraction, tokens: string[]): boolean {
  return tokens.includes(a.attractionId) || tokens.includes(a.name);
}

/**
 * 过滤候选景点。
 * @param pref 已确认条件集
 * @param all 全部景点
 * @returns 候选景点列表（已去除不去项，必去项必在）
 */
export function filterCandidates(pref: Preference, all: Attraction[]): Attraction[] {
  return all.filter((a) => {
    const isAvoid = matches(a, pref.avoidVisit);
    const isMust = matches(a, pref.mustVisit);
    if (isMust) return true; // 必去优先
    return !isAvoid;
  });
}

/**
 * 将条件中的「地点标识」（ID 或名称）解析为景点 ID。
 * @param tokens 标识集合
 * @param all 全部景点
 * @returns 解析出的景点 ID 列表
 */
export function resolveTokensToIds(tokens: string[], all: Attraction[]): string[] {
  const ids: string[] = [];
  for (const t of tokens) {
    const hit = all.find((a) => a.attractionId === t || a.name === t);
    if (hit) ids.push(hit.attractionId);
  }
  return ids;
}
