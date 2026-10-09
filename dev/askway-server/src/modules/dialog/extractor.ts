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
export async function extract(text: string, attractions: Attraction[]): Promise<ExtractResult> {
  const ruleFields = extractByRules(text, attractions);

  if (modelService.isAvailable()) {
    try {
      const { fields: modelFields, modelUsed } = await modelService.extractWithMeta(text);
      const merged = mergeFields(modelFields, ruleFields);
      return { fields: merged, source: 'hybrid', modelUsed };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      logger.warn(`模型抽取失败，降级为规则引擎：${reason}`);
    }
  }

  return { fields: ruleFields, source: 'rules' };
}
