/**
 * modules/planner/explain.ts —— 取舍解释 / 无解说明 / 变化清单
 *
 * 依据系统设计 §6.1 Step 4 / §9-T03 实现要点 3：
 *   - 入选/淘汰原因、是否折返、正午避晒、交通方式建议
 *   - 无解时给出 **≥1 条** 可执行的调整建议
 */

import type {
  Attraction,
  Explanation,
  ItinerarySummary,
  PlannedActivity,
  Preference,
  TravelMode,
  TripLeg,
  RouteStop,
  ValidationResult,
} from '../../shared/types.js';
import type { ExcludedSpot } from './order.js';

/**
 * 生成取舍解释（入选 + 淘汰）。
 * @param activities 入选活动
 * @param excluded 被淘汰景点
 * @returns 解释列表
 */
export function buildExplanations(
  activities: PlannedActivity[],
  excluded: ExcludedSpot[]
): Explanation[] {
  const included: Explanation[] = activities.map((a) => ({
    attractionId: a.attractionId,
    name: a.attractionName,
    included: true,
    reason: a.reason,
  }));
  const omitted: Explanation[] = excluded.map((e) => ({
    attractionId: e.attractionId,
    name: e.name,
    included: false,
    reason: e.reason,
  }));
  return [...included, ...omitted];
}

/**
 * 判断行程是否存在明显折返（某段距离显著大于相邻段）。
 * @param activities 活动序列
 * @returns 是否存在折返
 */
export function detectBacktracking(activities: PlannedActivity[]): boolean {
  for (let i = 1; i < activities.length; i++) {
    const cur = activities[i];
    const prev = activities[i - 1];
    if (!cur || !prev) continue;
    const prevDist = activities[i - 2]?.legMeters ?? 0;
    if (cur.legMeters > 3000 && cur.legMeters > prevDist * 2 + 500) {
      return true;
    }
  }
  return false;
}

/**
 * 正午避晒提示：11:00–14:00 到达且周边无遮阴的景点给出提醒。
 * @param activities 活动序列
 * @param byId 景点索引
 * @returns 提示列表
 */
export function buildNoonShadeNotes(
  activities: PlannedActivity[],
  byId: Map<string, Attraction>
): string[] {
  const notes: string[] = [];
  for (const a of activities) {
    if (!a.plannedArrive) continue;
    const hour = new Date(Date.parse(a.plannedArrive) + 8 * 60 * 60 * 1000).getUTCHours();
    const attraction = byId.get(a.attractionId);
    if (hour >= 11 && hour < 14 && attraction && !attraction.shadeNearby) {
      notes.push(`「${a.attractionName}」正午时段（约 ${String(hour).padStart(2, '0')}:00）到达，周边遮阴情况未核实，请注意防晒`);
    }
  }
  return notes;
}

/**
 * 交通方式建议。
 * @param activities 活动序列
 * @returns 建议列表
 */
export function buildTransportSuggestions(activities: PlannedActivity[], legs: TripLeg[] = []): string[] {
  const suggestions: string[] = [];
  const localBus = legs.some(l => l.mode === 'BUS' && l.source === 'estimate') ||
    (legs.length === 0 && activities.some(a => a.legMode === 'BUS' && a.legSource === 'estimate'));
  if (localBus) {
    suggestions.push('本地巴士路段采用观光巴士接驳与日票估算（约 20 元/人），适用线路及班次需向运营方核实');
  }
  if (legs.some(l => l.mode === 'BUS' && l.source === 'amap')) {
    suggestions.push('公交路段依据地图返回的线路、站点与换乘方案安排，含接驳步行；出行前请再次核实班次与票价');
  }
  const longWalk = activities.some((a) => a.legMode === 'WALK' && a.legMeters > 1200);
  if (longWalk) {
    suggestions.push('存在较长步行段，建议穿舒适的鞋并携带饮水');
  }
  return suggestions;
}

/**
 * 依据校验结果生成调整建议（无解时至少 1 条）。
 * @param validation 校验结果
 * @param pref 条件集
 * @returns 调整建议列表
 */
export function buildAdjustments(validation: ValidationResult, pref: Preference): string[] {
  const out: string[] = [];
  for (const v of validation.violations) {
    switch (v.code) {
      case 'TIME_LIMIT_EXCEEDED':
        out.push(`将可用时长上限从 ${pref.durationLimit ?? '未设'} 分钟适当提高，或减少必去景点`);
        break;
      case 'BUDGET_EXCEEDED':
        out.push(`提高预算上限，或选择费用更低的交通方式与景点`);
        break;
      case 'MUST_VISIT_MISSING':
        out.push(`移除部分必去景点（${validation.metrics.mustVisitMissing.join('、')}），或放宽时长/步行限制`);
        break;
      case 'AVOID_VISIT_HIT':
        out.push(`检查「不去」清单是否与必去项冲突（${validation.metrics.avoidVisitHit.join('、')}）`);
        break;
      case 'WALK_LIMIT_EXCEEDED':
        out.push(`将步行上限提高到约 ${validation.metrics.walkMeters} 米，或允许骑行以替代长距离步行`);
        break;
      default:
        out.push(v.message);
    }
  }
  if (out.length === 0) {
    out.push('当前条件下未找到可行方案，请尝试放宽时长、预算或步行上限');
  }
  return out;
}

/**
 * 汇总行程指标。
 * @param activities 活动序列
 * @param validation 校验结果（提供总时长/费用/步行）
 * @returns 行程汇总
 */
export function buildSummary(
  activities: PlannedActivity[],
  validation: ValidationResult,
  legs: TripLeg[] = [],
  routeStops?: RouteStop[]
): ItinerarySummary {
  const modes = new Set<TravelMode>();
  for (const a of activities) modes.add(a.legMode);
  for (const leg of legs) modes.add(leg.mode);
  return {
    totalMinutes: validation.metrics.totalMinutes,
    totalFee: validation.metrics.totalFee,
    walkMeters: validation.metrics.walkMeters,
    walkComplete: legs.length === activities.length + (routeStops?routeStops.length-1:1) && !(validation.uncertainties ?? []).some(v => v.code === 'TRANSIT_WALK_UNKNOWN'),
    spotCount: activities.length,
    travelModes: [...modes],
    feeComplete: !(validation.uncertainties ?? []).some(v => v.field === 'feeInfo'),
    timeZone: 'Asia/Shanghai',
  };
}
