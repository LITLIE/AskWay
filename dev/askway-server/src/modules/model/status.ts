/**
 * modules/model/status.ts —— 模型可用性探测与降级开关
 *
 * 依据系统设计 §9-T02 实现要点 4：
 *   - 无 Key 时 `isAvailable() = false`，触发 T03 的 RulesEngine 降级（RK7）
 *   - 仅依据配置判定，不做网络探测（避免启动期阻塞）；真实可用性由调用方按需降级。
 */

import { appConfig } from '../../config.js';

/** 模型状态快照。 */
export interface ModelStatus {
  /** 是否具备调用条件（已配置 Key 与基址）。 */
  available: boolean;
  /** 不可用原因（available=false 时给出）。 */
  reason: string;
  /** 模型名。 */
  model: string;
  /** 服务基址。 */
  baseUrl: string;
}

/**
 * 读取当前模型可用性状态。
 * @returns 模型状态
 */
export function getModelStatus(): ModelStatus {
  const hasKey = appConfig.llmApiKey !== '';
  const hasBase = appConfig.llmBaseUrl !== '';
  const available = hasKey && hasBase;
  let reason = '';
  if (!hasKey) reason = '未配置 LLM_API_KEY，将使用规则引擎降级（简易模式）';
  else if (!hasBase) reason = '未配置 LLM_BASE_URL，将使用规则引擎降级（简易模式）';
  return {
    available,
    reason,
    model: appConfig.llmModel,
    baseUrl: appConfig.llmBaseUrl,
  };
}

/**
 * 模型是否可用。
 * @returns true=可调用模型；false=应降级为规则引擎
 */
export function isModelAvailable(): boolean {
  return getModelStatus().available;
}
