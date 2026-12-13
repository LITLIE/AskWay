/**
 * modules/map/local.ts —— LocalMapProvider（无 Key / 降级兜底）
 *
 * 依据系统设计 §1.3 / §3.2 L2：
 *   直线距离（Haversine）× 绕行系数 × 经验速度（步行 5 / 骑行 15 / 巴士 20 km/h）。
 *   所有结果 `source='estimate'` 且**必须标注「估算」**。
 *
 * 坐标来源：本项目自有数据（ATTRACTION 表，GCJ-02）。
 * 合规：仅读取自有数据，绝不落库任何高德字段。
 */

import type { Coord, TravelMode } from '../../shared/types.js';
import { getDb } from '../../db/index.js';
import { estimateRoute } from './estimate.js';
import { matchesOwnedPlace } from './place-names.js';
import type { GeocodeResult, MapProvider, MapRequestOptions, Poi, PoiSearchResult, RouteEstimate } from './provider.js';
import type { AroundPoiResult } from './along-route-types.js';

/** 本地地点记录（名称 + 坐标）。 */
interface PlaceRecord {
  id: string;
  name: string;
  type: string;
  coord: Coord;
}

/**
 * LocalMapProvider —— 基于自有景点数据的估算实现。
 */
export class LocalMapProvider implements MapProvider {
  /** Provider 类型标识。 */
  public readonly kind = 'local' as const;

  /** Owned catalog facts only; the corridor service performs real-segment filtering. */
  public async poiAround(_coord: Coord, options?: MapRequestOptions): Promise<AroundPoiResult> {
    options?.signal?.throwIfAborted();
    return {status:'LOCAL',reasonCode:'LOCAL_MODE',pageLimited:false,items:this.loadPlaces().slice(0,1000).map(p=>({
      id:p.id,attractionId:p.id,name:p.name,coord:{...p.coord},source:'owned' as const,typecode:/公园/.test(p.type)?'110100':'110000',
    }))};
  }

  /** 缓存的本地地点列表（进程内，仅来自自有 DB）。 */
  private places: PlaceRecord[] | null = null;

  /**
   * 读取自有景点数据作为本地地名库（懒加载，进程内缓存）。
   * @returns 地点记录列表
   */
  private loadPlaces(): PlaceRecord[] {
    if (this.places) return this.places;
    const db = getDb();
    const rows = db
      .prepare('SELECT attraction_id, name, type, lat, lng FROM ATTRACTION')
      .all() as Array<{ attraction_id: string; name: string; type: string | null; lat: number; lng: number }>;
    this.places = rows.map((r) => ({
      id: r.attraction_id,
      name: r.name,
      type: r.type ?? '',
      coord: { lat: r.lat, lng: r.lng },
    }));
    return this.places;
  }

  /**
   * 估算两点耗时：Haversine × 绕行系数 ÷ 经验速度。
   * @param from 起点
   * @param to 终点
   * @param mode 交通方式
   * @returns 估算结果（source=estimate）
   */
  public async routeTime(from: Coord, to: Coord, mode: TravelMode): Promise<RouteEstimate> {
    return estimateRoute(from,to,mode);
  }

  /**
   * 本地地理编码：按景点 ID、名称或已有明确别名匹配。
   * @param text 地点名
   * @returns 坐标结果或 null
   */
  public async geocode(text: string): Promise<GeocodeResult | null> {
    const places = this.loadPlaces();
    const hit = places.find((p) => matchesOwnedPlace(text, p.id, p.name));
    if (!hit) return null;
    return {
      coord: hit.coord,
      attractionId: hit.id,
      formattedAddress: `珠海市·${hit.name}`,
      source: 'estimate',
      fallbackReason: '使用本地景点库匹配（非高德在线地理编码）',
    };
  }

  /**
   * 本地 POI 检索：按景点名匹配。
   * @param keyword 关键字
   * @returns POI 列表
   */
  public async poiSearch(keyword: string): Promise<Poi[]> {
    const places = this.loadPlaces();
    const kw = keyword.trim();
    return places
      .filter((p) => p.name.includes(kw) || kw.includes(p.name))
      .map((p) => ({
        id: p.id,
        attractionId: p.id,
        name: p.name,
        type: p.type,
        coord: p.coord,
        address: `珠海市·${p.name}`,
        tel: '',
        rating: '',
        openTime: '',
        source: 'estimate' as const,
      }));
  }

  public async poiSearchWithStatus(keyword: string, _region?: string, options?: MapRequestOptions): Promise<PoiSearchResult> {
    options?.signal?.throwIfAborted();
    const items = await this.poiSearch(keyword);
    return { total: items.length, items, searchStatus: 'LOCAL', reasonCode: 'LOCAL_MODE' };
  }

  /** 本地 Provider 恒为「离线估算」。 */
  public isOnline(): boolean {
    return false;
  }
}
