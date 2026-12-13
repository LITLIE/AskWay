/**
 * utils/labels.ts —— 字段与枚举的中文文案映射（统一 UI 用语）
 */

import type { FieldState, TravelMode } from '../api/types';

/** 条件字段中文名。 */
export const FIELD_LABELS: Record<string, string> = {
  tripDate: '出行日期',
  departTime: '出发时间',
  durationLimit: '可用时长',
  origin: '起点',
  destination: '终点',
  routeStops: '路线点',
  waypointMode: '路线点模式',
  budgetScope: '预算口径',
  budgetAmount: '预算金额',
  partySize: '同行人数',
  walkLimit: '步行上限',
  mustVisit: '必去景点',
  avoidVisit: '不去景点',
  petNeed: '携带宠物',
  allowedModes: '允许交通',
};

/** 硬字段（缺失则不允许确认）——与后端 REQUIRED_FIELDS 对齐。 */
export const REQUIRED_FIELDS = ['tripDate', 'departTime', 'durationLimit', 'origin', 'destination', 'partySize'];

/** 全部受控字段（展示顺序）。 */
export const TRACKED_FIELDS = [
  'origin',
  'destination',
  'tripDate',
  'departTime',
  'durationLimit',
  'partySize',
  'budgetAmount',
  'budgetScope',
  'walkLimit',
  'allowedModes',
  'mustVisit',
  'avoidVisit',
  'petNeed',
];

/** 字段状态 → 中文 + 颜色。 */
export const FIELD_STATE_META: Record<FieldState, { label: string; color: 'default' | 'warning' | 'success' | 'error' }> = {
  MISSING: { label: '缺失', color: 'error' },
  PENDING: { label: '待确认', color: 'warning' },
  CONFIRMED: { label: '已确认', color: 'success' },
  CONFLICT: { label: '冲突', color: 'error' },
};

/** 交通方式 → 中文。 */
export const TRAVEL_MODE_LABELS: Record<TravelMode, string> = {
  WALK: '步行',
  BIKE: '骑行',
  BUS: '公共交通',
  DRIVE: '驾车',
  TAXI: '打车',
};

/** 数据来源 → 中文。 */
export const SOURCE_LABELS: Record<string, string> = {
  amap: '地图查询',
  estimate: '估算',
};

/** 取字段中文名（兜底返回原字段名）。 */
export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}
