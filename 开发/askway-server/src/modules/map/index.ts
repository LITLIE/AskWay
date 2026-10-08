/**
 * modules/map/index.ts —— Provider 工厂（按配置切换）
 *
 * 依据系统设计 §1.3 / §3.3：
 *   - `MAP_PROVIDER=local` → LocalMapProvider
 *   - `MAP_PROVIDER=amap` 且已配置 Key → AmapMapProvider（内部含 Local 降级兜底）
 *   - `MAP_PROVIDER=amap` 但无 Key → 退回 LocalMapProvider（并告警）
 *
 * 业务层只取 `mapProvider` 单例，不感知具体实现。
 */

import { appConfig } from '../../config.js';
import { logger } from '../../shared/logger.js';
import { AmapMapProvider } from './amap.js';
import { LocalMapProvider } from './local.js';
import type { MapProvider } from './provider.js';

export type { MapProvider, RouteEstimate, GeocodeResult, Poi, RouteStep, ResultSource } from './provider.js';
export { LocalMapProvider } from './local.js';
export { AmapMapProvider } from './amap.js';

/**
 * 创建 MapProvider 实例。
 * @returns 依据配置装配的 Provider
 */
export function createMapProvider(): MapProvider {
  const local = new LocalMapProvider();
  if (appConfig.mapProvider === 'amap') {
    if (appConfig.amapWebKey === '') {
      logger.warn('MAP_PROVIDER=amap 但未配置 AMAP_WEB_KEY，已退回 LocalMapProvider');
      return local;
    }
    logger.info('MapProvider = AmapMapProvider（含本地降级兜底）');
    return new AmapMapProvider(local, {
      apiKey: appConfig.amapWebKey,
      baseUrl: appConfig.amapWebBase,
    });
  }
  logger.info('MapProvider = LocalMapProvider（估算模式）');
  return local;
}

/** 全局 MapProvider 单例（进程内复用）。 */
export const mapProvider: MapProvider = createMapProvider();
