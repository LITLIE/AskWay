import type { Attraction, JourneyView, RouteStop } from '../api/types';

/** Validate explicit user choices; the server independently verifies library facts and proof. */
export function routeStopsBlockReason(stops: RouteStop[], attractions?: Attraction[]): string | null {
  if (!Array.isArray(stops) || stops.length < 2 || stops.length > 7) return '请设置起点、终点和最多五个途经点。';
  const ids = new Set<string>();
  const sameCoord = (a: RouteStop, b: RouteStop) => Math.abs(a.coord.lat - b.coord.lat) < 0.000001 && Math.abs(a.coord.lng - b.coord.lng) < 0.000001;
  for (let index = 0; index < stops.length; index++) {
    const stop = stops[index];
    if (!stop || stop.role !== (index === 0 ? 'ORIGIN' : index === stops.length - 1 ? 'DESTINATION' : 'WAYPOINT')) return '路线点角色或顺序不合法。';
    if (typeof stop.stopId !== 'string' || !stop.stopId.trim() || stop.stopId.length > 64 || ids.has(stop.stopId)) return '路线点身份缺失或重复，请重新设置。';
    ids.add(stop.stopId);
    if (typeof stop.name !== 'string' || !stop.name.trim() || stop.name.trim().length > 64) return '每个地点需要 1–64 字的名称。';
    if (!stop.coord || !Number.isFinite(stop.coord.lat) || !Number.isFinite(stop.coord.lng) || Math.abs(stop.coord.lat) > 90 || Math.abs(stop.coord.lng) > 180 || stop.system !== 'GCJ02') return '请为每个地点填写合法的 GCJ02 经纬度坐标。';
    if (!['LIBRARY', 'POI_SEARCH', 'MAP_PICK', 'MY_LOCATION', 'USER_TEXT'].includes(stop.source) || stop.verified !== false) return '地点来源或核验状态不合法。';
    if (stop.source === 'LIBRARY') {
      if (!stop.attractionId) return '库内地点必须来自真实库内选项。';
      if (attractions && !attractions.some(spot => spot.attractionId === stop.attractionId && spot.name === stop.name.trim() && spot.lat === stop.coord.lat && spot.lng === stop.coord.lng)) return '库内地点资料已变化，请重新选择。';
    } else if (stop.attractionId != null) return '库外地点不能引用库内身份。';
    if (!Number.isInteger(stop.stayMinutes ?? 0) || (stop.stayMinutes ?? 0) < 0 || (stop.stayMinutes ?? 0) > 1440) return '停留分钟必须是 0–1440 的整数。';
    if (stop.note != null && (typeof stop.note !== 'string' || stop.note.length > 256)) return '备注最多 256 字。';
  }
  if (sameCoord(stops[0], stops[stops.length - 1])) return '起点和终点坐标不能相同。';
  for (let index = 0; index < stops.length; index++) for (let other = 0; other < index; other++) {
    if (sameCoord(stops[index], stops[other]) && (stops[index].stayMinutes ?? 0) === (stops[other].stayMinutes ?? 0) && (stops[index].note ?? '') === (stops[other].note ?? '')) return '存在同址且停留、备注相同的重复点，请明确删除或调整。';
  }
  return null;
}

/** Saved cross-device routes must be rebuildable from the owned attraction catalog. */
export function tripSaveBlockReason(journey?: JourneyView | null): string | null {
  if (!journey) return null;
  if (journey.waypointMode !== undefined && !['MANUAL','AUTO','MIXED'].includes(journey.waypointMode)) return '未知途经模式，请重新确认条件。';
  if (journey.routeStops != null) {
    return routeStopsBlockReason(journey.routeStops);
  }
  if (!journey.origin || !journey.destination) {
    return '当前方案缺少起终点信息，暂时无法跨端保存。请在出行条件中选择景点库内的起终点，确认后重新生成；原方案仍可查看。';
  }
  const outside = [
    !journey.origin.attractionId ? `起点「${journey.origin.name}」` : null,
    !journey.destination.attractionId ? `终点「${journey.destination.name}」` : null,
  ].filter(Boolean);
  return outside.length
    ? `${outside.join('和')}不在自有景点库中，当前方案暂不支持跨端保存，可继续在线预览。请在出行条件中改选景点库内的起终点，确认后重新生成。`
    : null;
}
