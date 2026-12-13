/**
 * modules/dialog/slot-filling.ts —— 缺失追问与确认话术
 *
 * 依据系统设计 §9-T03：槽位缺失追问、字段级合并话术、确认话术。
 */

import type { ConditionView } from '../condition/service.js';
import type { PartialPreferenceFields } from '../model/adapter.js';

/** 字段中文名。 */
export const FIELD_LABELS: Record<string, string> = {
  tripDate: '出行日期',
  departTime: '出发时间',
  durationLimit: '可用时长',
  origin: '起点',
  destination: '终点',
  budgetScope: '预算口径',
  budgetAmount: '预算金额',
  partySize: '同行人数',
  walkLimit: '步行上限',
  mustVisit: '必去景点',
  avoidVisit: '不去景点',
  petNeed: '是否携带宠物',
  allowedModes: '允许的交通方式',
  routeStops: '路线点顺序',
  waypointMode: '途经编排',
};

/** 缺失字段的追问话术。 */
const FIELD_QUESTIONS: Record<string, string> = {
  tripDate: '请问您计划哪一天出行？（格式 YYYY-MM-DD，例如 2026-10-11）',
  departTime: '大约几点出发？（例如 09:00）',
  durationLimit: '本次行程计划可用多长时间？（例如「6 小时」）',
  origin: '起点在哪里？（例如「海滨泳场」）',
  destination: '想到哪里结束/作为终点？（例如「野狸岛」）',
  partySize: '一共几个人同行？',
  budgetScope: '预算是按人均还是总预算计算？',
  budgetAmount: '预算大概是多少元？',
  walkLimit: '步行上限大概多少？（例如「6 公里」）',
};

/**
 * 生成「未匹配景点」的追问话术。
 *
 * 用于用户提到某个景点名、但景点库中找不到对应项的场合：
 * **明确告知未找到并要求澄清，绝不猜测指向某个景点**（符合「信息缺失时标注未知，而非编造」原则）。
 * @param unmatched 未匹配的提及词
 * @returns 追问消息列表
 */
export function buildUnmatchedQuestions(unmatched: {
  mustVisit: string[];
  avoidVisit: string[];
}): string[] {
  const messages: string[] = [];
  if (unmatched.mustVisit.length > 0) {
    const list = unmatched.mustVisit.map((x) => `「${x}」`).join('、');
    messages.push(
      `没有找到叫${list}的景点，暂时无法加入「必去」。请确认名称，或换一个附近的景点？`
    );
  }
  if (unmatched.avoidVisit.length > 0) {
    const list = unmatched.avoidVisit.map((x) => `「${x}」`).join('、');
    messages.push(`没有找到叫${list}的景点，暂时无法加入「不去」。请确认名称。`);
  }
  return messages;
}

/**
 * 依据缺失字段生成追问话术。
 * @param missing 缺失字段名列表
 * @returns 追问消息列表
 */
export function buildQuestions(missing: string[]): string[] {
  return missing.map((f) => FIELD_QUESTIONS[f] ?? `请补充「${FIELD_LABELS[f] ?? f}」`);
}

/**
 * 生成「已识别字段」的回显话术。
 * @param fields 本次识别到的字段
 * @returns 回显消息列表
 */
export function buildExtractedEcho(fields: PartialPreferenceFields): string[] {
  const entries = Object.entries(fields).filter(
    ([k, v]) =>
      v !== undefined &&
      v !== null &&
      !(Array.isArray(v) && v.length === 0) && // 空数组不参与回显（避免「不去景点=」）
      // 未匹配的提及词由专用追问话术呈现，不混入「已识别」回显
      k !== 'unmatchedMustVisit' &&
      k !== 'unmatchedAvoidVisit'
  );
  if (entries.length === 0) return ['暂未从您的描述中识别到明确条件，请补充更多信息。'];
  const parts = entries.map(([k, v]) => `${FIELD_LABELS[k] ?? k}=${formatValue(v)}`);
  return [`已识别：${parts.join('，')}`];
}

/**
 * 格式化字段值用于展示。
 * @param v 值
 * @returns 可读字符串
 */
function formatValue(v: unknown): string {
  if (Array.isArray(v)) return v.join('、');
  if (typeof v === 'boolean') return v ? '是' : '否';
  return String(v);
}

/**
 * 生成条件确认话术（含缺失/冲突提示）。
 * @param view 条件视图
 * @returns 提示消息列表
 */
export function buildConfirmPhrase(view: ConditionView): string[] {
  const messages: string[] = [];
  if (view.conflicts.length > 0) {
    messages.push(`⚠️ 条件存在冲突：${view.conflicts.map((c) => c.message).join('；')}。请调整后再确认。`);
  }
  if (view.missing.length > 0) {
    messages.push(`仍需补充：${view.missing.map((f) => FIELD_LABELS[f] ?? f).join('、')}。`);
  }
  if (view.conflicts.length === 0 && view.missing.length === 0) {
    messages.push('✅ 条件已齐全且无冲突，可以确认并生成行程。');
  }
  return messages;
}
