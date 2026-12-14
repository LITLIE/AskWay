/**
 * modules/dialog/extractor.ts —— 对话抽取（LLM 优先 + 规则引擎降级）
 *
 * 依据系统设计 §4 序列图：
 *   有模型 Key → ModelService.extract；无 Key/失败 → RulesEngine.extract。
 *   本模块进一步做**融合**：规则引擎对显式数值更可靠，模型对模糊语义更强；
 *   二者合并时规则结果优先覆盖同名字段（避免模型臆造数字）。
 */

import type { Attraction } from '../../shared/types.js';
import { logger } from '../../shared/logger.js';
import { modelService, type PartialPreferenceFields } from '../model/adapter.js';
import { extractByRules } from './rules-engine.js';
import type { PlanningMessage, Preference } from '../../shared/types.js';

/** 抽取来源。 */
export type ExtractSource = 'model' | 'rules' | 'hybrid';

/** 抽取结果。 */
export interface ExtractResult {
  /** 抽取到的字段。 */
  fields: PartialPreferenceFields;
  /** 使用的来源。 */
  source: ExtractSource;
  /** 实际命中的模型名（source!=='rules' 时给出；用于可观测性）。 */
  modelUsed?: string;
}

export interface ExtractContext {
  /** Server-owned current preference; never supplied by the client. */
  preference: Preference;
  /** Server-owned recent messages for this user's current journey. */
  recentMessages: PlanningMessage[];
}

/**
 * 合并两组字段（rule 覆盖 model 的同名字段）。
 * @param fromModel 模型结果
 * @param fromRules 规则结果
 * @returns 合并后的字段
 */
function mergeFields(
  fromModel: PartialPreferenceFields,
  fromRules: PartialPreferenceFields
): PartialPreferenceFields {
  return { ...fromModel, ...fromRules };
}

/**
 * 从文本抽取条件字段（模型优先，规则兜底/融合）。
 * @param text 用户输入
 * @param attractions 全部景点
 * @returns 抽取结果（含来源标记与实际模型名）
 */
export async function extract(text: string, attractions: Attraction[], context?: ExtractContext): Promise<ExtractResult> {
  const ruleFields = extractByRules(text, attractions);

  if (modelService.isAvailable()) {
    try {
      const { fields: modelFields, modelUsed } = await modelService.extractWithMeta(text, context);
      const merged = mergeFields(modelFields, ruleFields);
      // Negative evidence also belongs to the common contract: a model cannot
      // reintroduce facts which the scoped rules deliberately excluded.
      if(ruleFields.walkLimit===undefined&&/距离|路程|骑行|骑车|开车|打车|海拔|半径/.test(text)) delete merged.walkLimit;
      if(ruleFields.budgetAmount===undefined&&/票价|门票|车费|打车|出租|收费|价格|租赁/.test(text)){delete merged.budgetAmount;delete merged.budgetScope;}
      if(ruleFields.departTime===undefined&&/关门|闭馆|开门|开放|营业|演出|到达|抵达|结束|末班|首班/.test(text)) delete merged.departTime;
      if(ruleFields.partySize===undefined&&attractions.some(a=>text.includes(a.name))) delete merged.partySize;
      return { fields: merged, source: 'hybrid', modelUsed };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      logger.warn(`模型抽取失败，降级为规则引擎：${reason}`);
    }
  }

  return { fields: ruleFields, source: 'rules' };
}
