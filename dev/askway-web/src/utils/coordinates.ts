import type { Coord } from '../api/types';
export interface SystemCoordinate extends Coord { system: 'WGS84' | 'GCJ02' }
/** Same explicit conversion and conventional bounds as the existing Android CoordinateTransform. */
export function toGcj02(coordinate: SystemCoordinate): SystemCoordinate {
  if (coordinate.system === 'GCJ02') return coordinate;
  const { lat, lng } = coordinate;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 0.8293 || lat > 55.8271 || lng < 72.004 || lng > 137.8347) return coordinate;
  const x = lng - 105, y = lat - 35, pi = Math.PI;
  let dLat = -100 + 2 * x + 3 * y + .2 * y * y + .1 * x * y + .2 * Math.sqrt(Math.abs(x));
  dLat += (20 * Math.sin(6 * x * pi) + 20 * Math.sin(2 * x * pi)) * 2 / 3;
  dLat += (20 * Math.sin(y * pi) + 40 * Math.sin(y * pi / 3)) * 2 / 3;
  dLat += (160 * Math.sin(y * pi / 12) + 320 * Math.sin(y * pi / 30)) * 2 / 3;
  let dLng = 300 + x + 2 * y + .1 * x * x + .1 * x * y + .1 * Math.sqrt(Math.abs(x));
  dLng += (20 * Math.sin(6 * x * pi) + 20 * Math.sin(2 * x * pi)) * 2 / 3;
  dLng += (20 * Math.sin(x * pi) + 40 * Math.sin(x * pi / 3)) * 2 / 3;
  dLng += (150 * Math.sin(x * pi / 12) + 300 * Math.sin(x * pi / 30)) * 2 / 3;
  const rad = lat * pi / 180, magic = 1 - .00669342162296594323 * Math.sin(rad) ** 2, root = Math.sqrt(magic);
  dLat = dLat * 180 / ((6378245 * (1 - .00669342162296594323)) / (magic * root) * pi);
  dLng = dLng * 180 / (6378245 / root * Math.cos(rad) * pi);
  return { lat: lat + dLat, lng: lng + dLng, system: 'GCJ02' };
}
