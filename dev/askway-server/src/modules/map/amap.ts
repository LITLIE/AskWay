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

import type { Coord, TravelMode, RouteDegradationReason } from '../../shared/types.js';
import { logger } from '../../shared/logger.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { parseTransit } from './transit.js';
import { parseAmapLocation, toAmapLocation } from './geo.js';
import { parseRoadRoute, withRouteChoices } from './route-parser.js';
import { LruCache } from './cache.js';
import type { GeocodeResult, MapProvider, MapRequestOptions, Poi, PoiSearchReasonCode, PoiSearchResult, RouteEstimate } from './provider.js';
import type { AlongRouteCandidate, AroundPoiResult, PoiReason } from './along-route-types.js';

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

class ProviderFailure extends Error {
  constructor(readonly reasonCode:RouteDegradationReason, readonly poiReasonCode?: PoiSearchReasonCode){super('路线服务调用失败');}
}
function failureCode(error:unknown):RouteDegradationReason {
  if(error instanceof ProviderFailure)return error.reasonCode;
  if(error instanceof Error && ['AbortError','TimeoutError'].includes(error.name))return 'TIMEOUT';
  if(error instanceof SyntaxError)return 'PARSE_FAILED';
  if(error instanceof TypeError)return 'NETWORK_ERROR';
  return 'PARSE_FAILED';
}
const REASON_TEXT:Record<RouteDegradationReason,string>={
  UNCONFIGURED:'路线服务未配置',TIMEOUT:'路线查询超时',NO_RESULT:'路线服务未返回方案',GEOMETRY_GAP:'道路几何存在缺口',
  PARSE_FAILED:'路线数据解析失败',NETWORK_ERROR:'网络连接失败',INVALID_KEY:'路线服务认证失败',OFFLINE_GEOMETRY:'离线无路线几何',
};
const MODE_ENDPOINTS:Partial<Record<TravelMode,string>>={WALK:'/v3/direction/walking',BIKE:'/v4/direction/bicycling',
  BUS:'/v5/direction/transit/integrated',DRIVE:'/v5/direction/driving',TAXI:'/v5/direction/driving'};
const poiText = (value: unknown): string => typeof value === 'string' ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';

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
      throw new ProviderFailure(res.status===401 || res.status===403 ? 'INVALID_KEY' : 'NETWORK_ERROR', res.status===429 ? 'RATE_LIMITED' : undefined);
    }
    const json = (await res.json()) as T;
    if (path.startsWith('/v4/') ? Number(json.errcode) !== 0 : json.status !== '1') {
      const code=String(json.infocode ?? json.errcode ?? '');
      throw new ProviderFailure(['10001','10002','10004','10005','10006','10007','10008','10009','10012','10013','10016','10017'].includes(code) ? 'INVALID_KEY' : 'NO_RESULT', ['10003','10004'].includes(code) ? 'RATE_LIMITED' : undefined);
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
      return this.degrade(from, to, mode, 'UNCONFIGURED');
    }

    // 进程内缓存命中直接返回（仅缓存高德成功结果）
    const calendar=mode==='BUS' ? `${options?.tripDate ?? ''}:${options?.departTime ?? ''}` : '';
    const cacheKey = `${mode}:${toAmapLocation(from)}->${toAmapLocation(to)}:${calendar}:${options?.routePreference ?? 'normal'}:${options?.alternatives ?? 3}`;
    const cached = this.cacheEnabled ? this.routeCache.get(cacheKey) : undefined;
    if (cached) return cached;

    const path=MODE_ENDPOINTS[mode];
    if(!path)return this.degrade(from,to,mode,'UNCONFIGURED');
    const alternatives=options?.alternatives ?? 3;
    try {
      if (mode === 'BUS') {
        const json = await this.getJson<AmapBaseResponse & { route?: { transits?: unknown[] } }>('/v5/direction/transit/integrated', {
          origin: toAmapLocation(from), destination: toAmapLocation(to), city1: '0756', city2: '0756',
          show_fields: 'cost,polyline,navi', AlternativeRoute: String(alternatives), strategy: '0',
          ...(options?.tripDate ? { date: options.tripDate } : {}), ...(options?.departTime ? { time: options.departTime } : {}),
        }, options);
        if (!json.route?.transits?.length) throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, '高德未找到本段可用的公共交通方案，请选择其他允许方式');
        const routes = json.route.transits.map(value=>parseTransit(value,{from,to})).filter((r): r is RouteEstimate => r !== null);
        routes.sort((a, b) => (options?.routePreference === 'cheap' ? (a.fare?.amount ?? Infinity) - (b.fare?.amount ?? Infinity) : 0)
          || a.seconds - b.seconds || (a.walkingMeters ?? Infinity) - (b.walkingMeters ?? Infinity));
        let route=withRouteChoices(routes,alternatives);
        if (!route) throw new ProviderFailure('PARSE_FAILED');
        if(options?.tripDate && options.departTime){
          const queryDepart=new Date(`${options.tripDate}T${options.departTime}:00+08:00`).toISOString();
          route={...route,queryDepart,alternatives:(route.alternatives ?? []).map(choice=>({...choice,queryDepart}))};
        }
        if(route.geometryQuality!=='FULL')logger.warn({event:'route-geometry-degraded',reasonCode:'GEOMETRY_GAP',mode});
        if (this.cacheEnabled && route.geometryQuality==='FULL') this.routeCache.set(cacheKey, route);
        return route;
      }
      const json = await this.getJson<AmapBaseResponse & {
        route?: { paths?: unknown[];taxi_cost?:unknown };
        data?: { paths?: unknown[] };
      }>(path, {
        origin: toAmapLocation(from),
        destination: toAmapLocation(to),
        ...(['DRIVE','TAXI'].includes(mode) ? {show_fields:'cost,polyline,navi,tmcs',strategy:options?.routePreference==='fast' ? '38' : options?.routePreference==='cheap' ? '36' : '32'} : {}),
      }, options);

      const paths=(mode==='BIKE' ? json.data : json.route)?.paths;
      if (!Array.isArray(paths) || !paths.length) {
        throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, '高德未找到本段可用路径，请选择其他允许方式');
      }
      const routes=paths.map(value=>parseRoadRoute(value,mode,json.route?.taxi_cost,{from,to},options?.routePreference ?? 'normal'))
        .filter((route):route is RouteEstimate=>route!==null);
      const estimate=withRouteChoices(routes,alternatives);
      if(!estimate)throw new ProviderFailure('PARSE_FAILED');
      if(estimate.geometryQuality!=='FULL')logger.warn({event:'route-geometry-degraded',reasonCode:'GEOMETRY_GAP',mode});
      // 仅缓存高德成功结果；降级值不缓存，便于后续重试高德
      if (this.cacheEnabled && estimate.geometryQuality==='FULL') this.routeCache.set(cacheKey, estimate);
      return estimate;
    } catch (err) {
      options?.signal?.throwIfAborted();
      if (options?.deadlineMs && Date.now() >= options.deadlineMs) throw err;
      if (err instanceof AppError && err.code === ErrorCode.NO_FEASIBLE_PLAN) {logger.warn({event:'route-query-degraded',reasonCode:'NO_RESULT',mode});throw err;}
      return this.degrade(from,to,mode,failureCode(err));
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
  private async degrade(from: Coord, to: Coord, mode: TravelMode, reason: RouteDegradationReason): Promise<RouteEstimate> {
    const est = await this.fallback.routeTime(from, to, mode);
    logger.warn({event:'route-query-degraded',reasonCode:reason,mode});
    return { ...est, source: 'estimate', fallbackReason:`${REASON_TEXT[reason]}，路线待查询；当前为本地估算`,degradationReason:reason,
      geometryQuality:'NONE',geometrySegments:[],gaps:[],alternatives:[],polyline:undefined,steps:[],transitLines:[],
      ...(['DRIVE','TAXI'].includes(mode) ? {fare:{state:'UNKNOWN',scope:'PER_GROUP',source:'estimate'}} : {})};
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
      const reason = failureCode(err);
      logger.warn({event:'geocode-degraded',reasonCode:reason});
      const local = await this.fallback.geocode(text);
      if (!local) return null;
      return { ...local, fallbackReason: `${REASON_TEXT[reason]}，已使用本地点匹配` };
    }
  }

  /**
   * POI 关键字检索；失败降级为本地景点检索。
   * @param keyword 关键字
   * @param region 可选区域限定（如「珠海」）
   * @returns POI 列表
   */
  public async poiSearch(keyword: string, region?: string, options?: MapRequestOptions): Promise<Poi[]> {
    return (await this.poiSearchWithStatus(keyword, region, options)).items;
  }

  /** Fixed v5 request; no provider logging, paging, retry, details fetch or raw cache. */
  public async poiAround(coord: Coord, options?: MapRequestOptions): Promise<AroundPoiResult> {
    if (!this.apiKey) return {items:[],status:'DEGRADED',reasonCode:'UNCONFIGURED',pageLimited:false};
    try {
      const json=await this.getJson<AmapBaseResponse & {pois?:unknown;count?:unknown}>('/v5/place/around',{
        location:toAmapLocation(coord),radius:'300',types:'110000|110100|060000|061000|050000',sortrule:'distance',page_size:'10',show_fields:'business',
      },options);
      if(!Array.isArray(json.pois))throw new ProviderFailure('PARSE_FAILED');
      const text=(v:unknown)=>typeof v==='string'?v.trim():'';
      const items:AlongRouteCandidate[]=json.pois.slice(0,10).flatMap(value=>{
        if(!value||typeof value!=='object')return [];
        const p=value as Record<string,unknown>,name=text(p.name),location=parseAmapLocation(p.location);
        if(!name||!location)return [];
        const business=p.business&&typeof p.business==='object'&&!Array.isArray(p.business)?p.business as Record<string,unknown>:{};
        const rawRating=business.rating??(p.biz_ext as Record<string,unknown>|undefined)?.rating;
        const rating=typeof rawRating==='number'?rawRating:typeof rawRating==='string'&&/^\d+(?:\.\d+)?$/.test(rawRating.trim())?Number(rawRating):undefined;
        const summary=text(business.tag)||text(business.rectag)||text(business.keytag)||text(p.tag);
        return [{id:text(p.id),name:name.slice(0,128),typecode:text(p.typecode).slice(0,128),coord:location,source:'amap' as const,
          ...(rating!==undefined&&Number.isFinite(rating)&&rating>0&&rating<=5?{rating}:{}),...(summary?{summary:summary.slice(0,256)}:{})}];
      });
      return {items,status:'ONLINE',pageLimited:json.pois.length>=10||Number(json.count)>10};
    } catch(error) {
      const cancelled=options?.signal?.aborted&&options.signal.reason?.name!=='TimeoutError';
      const code=error instanceof ProviderFailure?error.poiReasonCode??error.reasonCode:failureCode(error);
      const reasonCode:PoiReason=cancelled?'CANCELLED':code==='NO_RESULT'?'PARSE_FAILED':code as PoiReason;
      return {items:[],status:'DEGRADED',reasonCode,pageLimited:false};
    }
  }

  public async poiSearchWithStatus(keyword: string, region?: string, options?: MapRequestOptions): Promise<PoiSearchResult> {
    options?.signal?.throwIfAborted();
    if (this.apiKey === '') {
      const items = await this.fallback.poiSearch(keyword, region, options);
      return { total: items.length, items, searchStatus: 'DEGRADED', reasonCode: 'UNCONFIGURED' };
    }
    const cacheKey = `${region ?? ''}|${keyword}`;
    const cached = this.cacheEnabled ? this.poiCache.get(cacheKey) : undefined;
    if (cached) return { total: cached.length, items: cached, searchStatus: 'ONLINE' };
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

      if (!Array.isArray(json.pois)) throw new ProviderFailure('PARSE_FAILED');
      const pois: Poi[] = json.pois.flatMap((p) => {
        if (!p || typeof p.name !== 'string' || !p.name.trim()) return [];
        const coord = parseAmapLocation(p.location);
        if(!coord)return [];
        return [{
          id: poiText(p.id),
          name: p.name,
          type: poiText(p.type),
          coord,
          address: poiText(p.address),
          tel: poiText(p.tel),
          rating: poiText(p.biz_ext?.rating),
          openTime: poiText(p.biz_ext?.open_time),
          source: 'amap' as const,
        }];
      });
      if (this.cacheEnabled) this.poiCache.set(cacheKey, pois);
      return { total: pois.length, items: pois, searchStatus: 'ONLINE' };
    } catch (err) {
      options?.signal?.throwIfAborted();
      if (options?.deadlineMs && Date.now() >= options.deadlineMs) throw err;
      const reasonCode = err instanceof ProviderFailure ? err.poiReasonCode ?? err.reasonCode as PoiSearchReasonCode : failureCode(err) as PoiSearchReasonCode;
      logger.warn({event:'poi-search-degraded',reasonCode});
      const items = await this.fallback.poiSearch(keyword, region, options);
      return { total: items.length, items, searchStatus: 'DEGRADED', reasonCode };
    }
  }
}
