/**
 * modules/map/provider.ts —— MapProvider 接口与数据类型（系统设计 §1.3 / §3.3）
 *
 * 上层（planner 等）只依赖此接口，业务代码不直接依赖任何高德 SDK/HTTP 细节。
 * 无 Key 时注入 LocalMapProvider；有 Key 时注入 AmapMapProvider。
 *
 * 关键扩展（R5 风险对策）：所有返回值携带 `source` 与可选 `fallbackReason`，
 * 便于上层明确区分「真实高德结果」与「本地估算」，并在界面标注。
 */

import type { Coord, TravelMode, RouteInstruction, RouteOption, RouteAlternative } from '../../shared/types.js';
import type { AroundPoiResult } from './along-route-types.js';

/** 结果来源：真实高德 / 本地估算。 */
export type ResultSource = 'amap' | 'estimate';
export interface MapRequestOptions { signal?: AbortSignal; deadlineMs?: number; tripDate?: string; departTime?: string; routePreference?: 'normal' | 'fast' | 'cheap'; alternatives?: number }

/** 单段路径的引导步骤。 */
export type RouteStep = RouteInstruction;

/**
 * 路线耗时结果。
 * 约定（§5.4）：耗时统一以「秒」为整数单位；距离以「米」。
 */
export interface RouteEstimate extends RouteOption {
  /** Bounded alternatives for the same mode, consumed before joint journey constraints. */
  alternatives?: RouteAlternative[];
  noMovement?: boolean;
  /** 耗时（秒）。 */
  seconds: number;
  /** 距离（米）。 */
  meters: number;
  /** 交通方式。 */
  mode: TravelMode;
  /** 数据来源标记。 */
  source: ResultSource;
  /** 降级原因（source=estimate 且由降级产生时给出；纯本地模式可为一般性说明）。 */
  fallbackReason?: string;
  /** 折线（高德 polyline，分号分隔的坐标串）。 */
  polyline?: string;
  /** 分步引导。 */
  steps?: RouteStep[];
  walkingMeters?: number;
  queriedAt?: string;
}

/** 地理编码结果。 */
export interface GeocodeResult {
  /** Only supplied for an exact self-owned catalog match, never inferred from provider coordinates. */
  attractionId?: string;
  /** GCJ-02 坐标。 */
  coord: Coord;
  /** 格式化地址。 */
  formattedAddress: string;
  /** 数据来源标记。 */
  source: ResultSource;
  /** 降级原因。 */
  fallbackReason?: string;
}

/** POI 检索结果。 */
export interface Poi {
  /** 高德 POI id / 本地景点 id。 */
  id: string;
  /** Only a self-owned catalog search may supply this identity. Provider ids are never catalog ids. */
  attractionId?: string;
  /** 名称。 */
  name: string;
  /** 类型。 */
  type: string;
  /** GCJ-02 坐标。 */
  coord: Coord;
  /** 地址。 */
  address: string;
  /** 电话。 */
  tel: string;
  /** 评分（若有）。 */
  rating: string;
  /** 开放时间（若有）。 */
  openTime: string;
  /** 数据来源标记。 */
  source: ResultSource;
}

export type PoiSearchStatus = 'ONLINE' | 'LOCAL' | 'DEGRADED';
export type PoiSearchReasonCode = 'UNCONFIGURED' | 'LOCAL_MODE' | 'NETWORK_ERROR' | 'TIMEOUT' | 'RATE_LIMITED' | 'INVALID_KEY' | 'PARSE_FAILED' | 'NO_RESULT';
export interface PoiSearchResult {
  total: number;
  items: Poi[];
  searchStatus: PoiSearchStatus;
  reasonCode?: PoiSearchReasonCode;
}

/**
 * MapProvider 接口 —— 地图/路线能力的统一抽象。
 */
export interface MapProvider {
  /** Provider 类型标识。 */
  readonly kind: 'local' | 'amap';

  /**
   * 计算两点间某交通方式的耗时。
   * @param from 起点（GCJ-02）
   * @param to 终点（GCJ-02）
   * @param mode 交通方式
   * @returns 路线耗时结果（含来源标记）
   */
  routeTime(from: Coord, to: Coord, mode: TravelMode, options?: MapRequestOptions): Promise<RouteEstimate>;

  /**
   * 地理编码：地点名 → 坐标。
   * @param text 地点名/地址
   * @param city 可选城市限定
   * @returns 坐标结果；无法解析返回 null
   */
  geocode(text: string, city?: string, options?: MapRequestOptions): Promise<GeocodeResult | null>;

  /**
   * POI 关键字检索。
   * @param keyword 关键字
   * @param region 可选区域限定
   * @returns POI 列表
   */
  poiSearch(keyword: string, region?: string, options?: MapRequestOptions): Promise<Poi[]>;

  /** Status is carried alongside the list, including valid empty online results. Legacy providers stay compatible. */
  poiSearchWithStatus?(keyword: string, region?: string, options?: MapRequestOptions): Promise<PoiSearchResult>;

  /** One bounded, all-category around query. Results remain in session memory. */
  poiAround?(coord: Coord, options?: MapRequestOptions): Promise<AroundPoiResult>;

  /** 是否处于在线可用状态（local 恒 false）。 */
  isOnline(): boolean;
}

export async function searchPoiWithStatus(provider: MapProvider, keyword: string, region?: string, options?: MapRequestOptions): Promise<PoiSearchResult> {
  if (provider.poiSearchWithStatus) return provider.poiSearchWithStatus(keyword, region, options);
  const items = await provider.poiSearch(keyword, region, options);
  return { total: items.length, items, searchStatus: provider.kind === 'local' ? 'LOCAL' : 'ONLINE' };
}
