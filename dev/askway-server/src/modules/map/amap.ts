/**
 * modules/map/amap.ts —— AmapMapProvider（高德 Web 服务 API）
 *
 * 依据系统设计 §3.1 / §5.6：
 *   - 使用「Web 服务」平台 Key（仅服务端持有，绝不下发客户端）
 *   - 步行v3、骑行v4、公共交通v5、地点搜索v3；不同版本使用各自响应结构。
 *
 * 🔴 优雅降级（R5 风险对策，团队硬要求）：
 *   调用超时 / 网络失败 / status≠1 / infocode 异常 / 未配置 Key / 无对应接口，
 *   一律**自动回落**到注入的 LocalMapProvider 估算值，并标记
 *   `source: 'estimate'` + `fallbackReason`，**绝不向上抛出导致规划流程崩溃**。
 *
 * 合规红线：高德返回的数据**仅在线使用，不落库、不持久化缓存**。
 */

import type { Coord, TravelMode } from '../../shared/types.js';
import { logger } from '../../shared/logger.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { parseTransit } from './transit.js';
import { parseAmapLocation, toAmapLocation } from './geo.js';
import { LruCache } from './cache.js';
import type { GeocodeResult, MapProvider, MapRequestOptions, Poi, RouteEstimate, RouteStep } from './provider.js';

/** 进程内缓存容量上限（条）。 */
const CACHE_MAX = 1000;
/** 进程内缓存 TTL（毫秒）：10 分钟。 */
const CACHE_TTL_MS = 10 * 60 * 1000;

/** AmapMapProvider 构造参数。 */
export interface AmapOptions {
  /** 高德 Web 服务 API Key。 */
  apiKey: string;
  /** 高德 Web 服务 API 基址。 */
  baseUrl: string;
  /** 单次请求超时（毫秒）。 */
  timeoutMs?: number;
  /** Only enable after the deployment's provider authorization is confirmed. */
  cacheTtlMs?: number;
}

/** 高德 v3 响应通用结构。 */
interface AmapBaseResponse {
  errcode?: number | string;
  errmsg?: string;
  status?: string;
  info?: string;
  infocode?: string;
}

function validMetric(value: unknown): boolean {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim()))) return false;
  return Number.isFinite(Number(value)) && Number(value) >= 0;
}

/**
 * AmapMapProvider —— 真实高德在线实现，带本地降级兜底。
 */
export class AmapMapProvider implements MapProvider {
  /** Provider 类型标识。 */
  public readonly kind = 'amap' as const;

  /** API Key。 */
  private readonly apiKey: string;
  /** API 基址。 */
  private readonly baseUrl: string;
  /** 请求超时（毫秒）。 */
  private readonly timeoutMs: number;
  /** 降级兜底 Provider。 */
  private readonly fallback: MapProvider;
  private readonly cacheEnabled: boolean;

  /** 路线结果进程内缓存（仅存高德成功结果）。 */
  private readonly routeCache: LruCache<RouteEstimate>;
  /** 地理编码进程内缓存（仅存高德成功结果）。 */
  private readonly geoCache: LruCache<GeocodeResult>;
  /** POI 进程内缓存（仅存高德成功结果）。 */
  private readonly poiCache: LruCache<Poi[]>;

  /**
   * @param fallback 降级兜底 Provider（通常为 LocalMapProvider）
   * @param options 高德配置
   */
  constructor(fallback: MapProvider, options: AmapOptions) {
    this.fallback = fallback;
    this.apiKey = options.apiKey;
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.timeoutMs = options.timeoutMs ?? 6000;
    this.cacheEnabled = (options.cacheTtlMs ?? 0) > 0;
    const ttl = options.cacheTtlMs ?? CACHE_TTL_MS;
    this.routeCache = new LruCache(CACHE_MAX, ttl);
    this.geoCache = new LruCache(CACHE_MAX, ttl);
    this.poiCache = new LruCache(CACHE_MAX, ttl);
  }

  /** 是否具备在线可用性（有 Key 即视为「可尝试在线」）。 */
  public isOnline(): boolean {
    return this.apiKey !== '';
  }

  /**
   * 进程内缓存条目统计（诊断用；不含任何高德数据，仅计数）。
   * @returns 三类缓存的当前条目数
   */
  public cacheStats(): { route: number; geocode: number; poi: number } {
    return { route: this.routeCache.size, geocode: this.geoCache.size, poi: this.poiCache.size };
  }

  /**
   * 调用高德 v3 GET 接口并返回 JSON；失败抛错（由调用方捕获降级）。
   * @param path 接口路径（如 /v3/geocode/geo）
   * @param params 查询参数（不含 key）
   * @returns 解析后的响应体
   */
  private async getJson<T extends AmapBaseResponse>(path: string, params: Record<string, string>, options?: MapRequestOptions): Promise<T> {
    options?.signal?.throwIfAborted();
    const remaining = Math.max(1, Math.min(this.timeoutMs, (options?.deadlineMs ?? Infinity) - Date.now()));
    const timeout = AbortSignal.timeout(Math.ceil(remaining));
    const signal = options?.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
    const search = new URLSearchParams({ ...params, key: this.apiKey }).toString();
    const url = `${this.baseUrl}${path}?${search}`;
    const res = await fetch(url, { signal });
    if (!res.ok) {
      throw new Error(`高德接口 HTTP ${res.status}`);
    }
    const json = (await res.json()) as T;
    if (path.startsWith('/v4/') ? Number(json.errcode) !== 0 : json.status !== '1') {
      throw new Error(`高德接口业务失败：status=${json.status ?? '?'} info=${json.info ?? '?'} infocode=${json.infocode ?? '?'}`);
    }
    return json;
  }

  /**
   * 计算路线耗时；失败自动降级为本地估算。
   * @param from 起点
   * @param to 终点
   * @param mode 交通方式
   * @returns 路线耗时结果
   */
  public async routeTime(from: Coord, to: Coord, mode: TravelMode, options?: MapRequestOptions): Promise<RouteEstimate> {
    options?.signal?.throwIfAborted();
    if (this.apiKey === '') {
      return this.degrade(from, to, mode, '未配置高德 Web 服务 Key');
    }

    // 进程内缓存命中直接返回（仅缓存高德成功结果）
    const cacheKey = `${mode}:${toAmapLocation(from)}->${toAmapLocation(to)}:${options?.tripDate ?? ''}:${options?.departTime ?? ''}:${options?.routePreference ?? 'normal'}`;
    const cached = this.cacheEnabled ? this.routeCache.get(cacheKey) : undefined;
    if (cached) return cached;

    const path = mode === 'WALK' ? '/v3/direction/walking' : '/v4/direction/bicycling';
    try {
      if (mode === 'BUS') {
        const json = await this.getJson<AmapBaseResponse & { route?: { transits?: unknown[] } }>('/v5/direction/transit/integrated', {
          origin: toAmapLocation(from), destination: toAmapLocation(to), city1: '0756', city2: '0756',
          show_fields: 'cost,polyline,navi', AlternativeRoute: '3', strategy: '0',
          ...(options?.tripDate ? { date: options.tripDate } : {}), ...(options?.departTime ? { time: options.departTime } : {}),
        }, options);
        if (!json.route?.transits?.length) throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, '高德未找到本段可用的公共交通方案，请选择其他允许方式');
        const routes = json.route.transits.map(parseTransit).filter((r): r is RouteEstimate => r !== null);
        routes.sort((a, b) => (options?.routePreference === 'cheap' ? (a.fare?.amount ?? Infinity) - (b.fare?.amount ?? Infinity) : 0)
          || a.seconds - b.seconds || (a.walkingMeters ?? Infinity) - (b.walkingMeters ?? Infinity));
        const selected = routes[0];
        const route = selected ? {...selected,alternatives:routes.slice(1,4)} : undefined;
        if (!route) throw new Error('高德公交返回缺少有效距离或耗时');
        if (this.cacheEnabled) this.routeCache.set(cacheKey, route);
        return route;
      }
      const json = await this.getJson<AmapBaseResponse & {
        route?: { paths?: Array<{ distance?: string; duration?: string; steps?: Array<{ instruction?: string; road?: string; distance?: string; duration?: string; polyline?: string }> }> };
        data?: { paths?: Array<{ distance?: string; duration?: string; steps?: Array<{ instruction?: string; road?: string; distance?: string; duration?: string; polyline?: string }> }> };
      }>(path, {
        origin: toAmapLocation(from),
        destination: toAmapLocation(to),
      }, options);

      const path0 = (mode === 'BIKE' ? json.data : json.route)?.paths?.[0];
      if (!path0) {
        throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, '高德未找到本段可用路径，请选择其他允许方式');
      }
      if (!validMetric(path0.duration) || !validMetric(path0.distance)) {
        throw new Error('高德返回路线缺少有效距离或耗时');
      }
      const steps: RouteStep[] = (path0.steps ?? []).map((s) => ({
        instruction: s.instruction ?? '',
        road: s.road ?? '',
        distanceMeters: Number(s.distance ?? '0'),
        durationSeconds: Number(s.duration ?? '0'),
      }));
      const polyline = (path0.steps ?? [])
        .map((s) => s.polyline ?? '')
        .filter((p) => p !== '')
        .join(';');

      const estimate: RouteEstimate = {
        seconds: Number(path0.duration ?? '0'),
        meters: Number(path0.distance ?? '0'),
        mode,
        source: 'amap',
        polyline: polyline || undefined,
        steps,
        walkingMeters: mode === 'WALK' ? Number(path0.distance) : 0,
        queriedAt: new Date().toISOString(),
      };
      // 仅缓存高德成功结果；降级值不缓存，便于后续重试高德
      if (this.cacheEnabled) this.routeCache.set(cacheKey, estimate);
      return estimate;
    } catch (err) {
      options?.signal?.throwIfAborted();
      if (options?.deadlineMs && Date.now() >= options.deadlineMs) throw err;
      if (err instanceof AppError && err.code === ErrorCode.NO_FEASIBLE_PLAN) throw err;
      const reason = err instanceof Error ? err.message : String(err);
      logger.warn(`AmapMapProvider.routeTime 降级：${reason}`);
      return this.degrade(from, to, mode, `高德调用失败，已降级为本地估算（${reason}）`);
    }
  }

  /**
   * 降级到本地估算。
   * @param from 起点
   * @param to 终点
   * @param mode 交通方式
   * @param reason 降级原因
   * @returns 估算结果（source=estimate）
   */
  private async degrade(from: Coord, to: Coord, mode: TravelMode, reason: string): Promise<RouteEstimate> {
    const est = await this.fallback.routeTime(from, to, mode);
    return { ...est, source: 'estimate', fallbackReason: reason };
  }

  /**
   * 地理编码；失败降级为本地景点匹配。
   * @param text 地点名/地址
   * @param city 可选城市限定
   * @returns 坐标结果或 null
   */
  public async geocode(text: string, city?: string, options?: MapRequestOptions): Promise<GeocodeResult | null> {
    options?.signal?.throwIfAborted();
    if (this.apiKey === '') {
      return this.fallback.geocode(text);
    }
    const cacheKey = `${city ?? ''}|${text}`;
    const cached = this.cacheEnabled ? this.geoCache.get(cacheKey) : undefined;
    if (cached) return cached;
    try {
      const params: Record<string, string> = { address: text };
      if (city) params.city = city;
      const json = await this.getJson<AmapBaseResponse & {
        geocodes?: Array<{ formatted_address?: string; location?: string }>;
      }>('/v3/geocode/geo', params, options);

      const first = json.geocodes?.[0];
      const coord = parseAmapLocation(first?.location);
      if (!coord) return this.fallback.geocode(text);
      const result: GeocodeResult = {
        coord,
        formattedAddress: first?.formatted_address ?? text,
        source: 'amap',
      };
      if (this.cacheEnabled) this.geoCache.set(cacheKey, result);
      return result;
    } catch (err) {
      options?.signal?.throwIfAborted();
      if (options?.deadlineMs && Date.now() >= options.deadlineMs) throw err;
      const reason = err instanceof Error ? err.message : String(err);
      logger.warn(`AmapMapProvider.geocode 降级：${reason}`);
      const local = await this.fallback.geocode(text);
      if (!local) return null;
      return { ...local, fallbackReason: `高德调用失败，已降级为本地匹配（${reason}）` };
    }
  }

  /**
   * POI 关键字检索；失败降级为本地景点检索。
   * @param keyword 关键字
   * @param region 可选区域限定（如「珠海」）
   * @returns POI 列表
   */
  public async poiSearch(keyword: string, region?: string, options?: MapRequestOptions): Promise<Poi[]> {
    options?.signal?.throwIfAborted();
    if (this.apiKey === '') {
      return this.fallback.poiSearch(keyword);
    }
    const cacheKey = `${region ?? ''}|${keyword}`;
    const cached = this.cacheEnabled ? this.poiCache.get(cacheKey) : undefined;
    if (cached) return cached;
    try {
      const params: Record<string, string> = { keywords: keyword, offset: '20', page: '1' };
      // v3 text search uses city + citylimit; region belongs to other API versions.
      if (region) { params.city = region; params.citylimit = 'true'; }
      const json = await this.getJson<AmapBaseResponse & {
        pois?: Array<{
          id?: string;
          name?: string;
          type?: string;
          location?: string;
          address?: string;
          tel?: string;
          biz_ext?: { rating?: string; open_time?: string };
        }>;
      }>('/v3/place/text', params, options);

      const pois: Poi[] = (json.pois ?? []).flatMap((p) => {
        const coord = parseAmapLocation(p.location);
        if(!coord)return [];
        return [{
          id: p.id ?? '',
          name: p.name ?? '',
          type: p.type ?? '',
          coord,
          address: p.address ?? '',
          tel: p.tel ?? '',
          rating: p.biz_ext?.rating ?? '',
          openTime: p.biz_ext?.open_time ?? '',
          source: 'amap' as const,
        }];
      });
      if (this.cacheEnabled) this.poiCache.set(cacheKey, pois);
      return pois;
    } catch (err) {
      options?.signal?.throwIfAborted();
      if (options?.deadlineMs && Date.now() >= options.deadlineMs) throw err;
      const reason = err instanceof Error ? err.message : String(err);
      logger.warn(`AmapMapProvider.poiSearch 降级：${reason}`);
      return this.fallback.poiSearch(keyword, region);
    }
  }
}
