/**
 * logger.ts —— 日志封装（基于 pino）
 *
 * 提供 info/warn/error/debug 四个级别；dev 环境启用易读格式。
 */

import pino, { type Logger } from 'pino';
import { appConfig, isProduction } from '../config.js';

const level = isProduction() ? 'info' : 'debug';

/** 全局日志实例（输出纯 JSON，避免额外依赖 pino-pretty）。 */
export const logger: Logger = pino({
  level: process.env.LOG_LEVEL || level,
  base: { service: 'askway-server' },
  timestamp: pino.stdTimeFunctions.isoTime,
});

/**
 * 记录启动时的配置摘要（脱敏，不打印 Key 明文）。
 */
export function logConfigSummary(): void {
  logger.info(
    {
      port: appConfig.port,
      env: appConfig.nodeEnv,
      mapProvider: appConfig.mapProvider,
      dbPath: appConfig.dbPath,
      trustedProxyCount: appConfig.trustedProxyIps.length,
      llmConfigured: appConfig.llmApiKey !== '',
      amapConfigured: appConfig.amapWebKey !== '',
    },
    '配置摘要'
  );
}
