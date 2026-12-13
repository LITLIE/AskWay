/**
 * modules/map/geo.ts —— 地理计算工具（Haversine 等）
 *
 * 供 LocalMapProvider 使用；纯函数，无副作用。
 */

import type { Coord } from '../../shared/types.js';

/** 地球平均半径（米）。 */
const EARTH_RADIUS_M = 6_371_000;

/**
 * 将角度转弧度。
 * @param deg 角度
 * @returns 弧度
 */
function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Haversine 直线距离（米）。
 * @param a 坐标 A（GCJ-02）
 * @param b 坐标 B（GCJ-02）
 * @returns 大圆直线距离（米）
 */
export function haversineMeters(a: Coord, b: Coord): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * 解析高德 "lng,lat" 坐标串。
 * @param location 形如 "113.587851,22.260232"
 * @returns Coord 或 null
 */
export function parseAmapLocation(location: unknown): Coord | null {
  if (typeof location!=='string' || !location) return null;
  const parts = location.split(',');
  if (parts.length !== 2) return null;
  if(parts.some(p=>!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(p.trim())))return null;
  const lng = Number(parts[0]);
  const lat = Number(parts[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng)>180 || Math.abs(lat)>90) return null;
  return { lat, lng };
}

/**
 * 拼接高德 "lng,lat" 坐标串。
 * @param c 坐标
 * @returns 形如 "113.587851,22.260232" 的字符串
 */
export function toAmapLocation(c: Coord): string {
  return `${c.lng},${c.lat}`;
}
