import type { Attraction, Coord, GeometryQuality, JourneyView, PlannedActivity, ResultSource, RouteDegradationReason, RouteGeometryGap, RouteGeometrySegment, RouteOption, RouteStop, TravelMode, TripActivityView, TripLeg } from '../../api/types';

/** A point plus the incoming segment; missing geometry never implies a road. */
export interface MapPoint {
  seq: number;
  id: string;
  name: string;
  lat: number;
  lng: number;
  role?: 'origin' | 'attraction' | 'waypoint' | 'destination';
  stopId?: string;
  stageIndex?: number;
  stayMinutes?: number;
  stopSource?: RouteStop['source'];
  legMode: TravelMode | null;
  legSource: ResultSource | null;
  estimated: boolean;
  legSeq?: number;
  geometryQuality?: GeometryQuality;
  geometrySegments?: RouteGeometrySegment[];
  gaps?: RouteGeometryGap[];
  degradationReason?: RouteDegradationReason;
  noMovement?: boolean;
  /** Legacy convenience for callers: populated only for one explicitly FULL segment. */
  path?: Coord[];
}

export interface HoveredRouteStep { legSeq: number; stepIndex: number }
export interface MapRouteLine {
  points: Coord[];
  dashed: boolean;
  stepIndexes: number[];
  legSeq?: number;
  mode: TravelMode | null;
  gapReason?: RouteGeometryGap['reason'];
}

export const ROUTE_MODE_COLORS: Record<TravelMode, string> = {
  WALK: '#0b6e99', BIKE: '#287a4a', BUS: '#7b4b9e', DRIVE: '#b04c27', TAXI: '#9b6c00',
};
export const ROUTE_REASON_LABELS: Record<RouteDegradationReason, string> = {
  UNCONFIGURED: '路线服务未配置', TIMEOUT: '路线查询超时', NO_RESULT: '路线服务未返回方案',
  GEOMETRY_GAP: '道路几何存在缺口', PARSE_FAILED: '路线数据解析失败', NETWORK_ERROR: '网络连接失败',
  INVALID_KEY: '路线服务认证失败', OFFLINE_GEOMETRY: '离线无路线几何',
};

function validCoord(point: Coord): boolean {
  return Boolean(point) && Number.isFinite(point.lat) && Number.isFinite(point.lng) && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180;
}

function validSegment(segment: RouteGeometrySegment): boolean {
  return Array.isArray(segment?.points) && segment.points.length > 1 && segment.points.every(validCoord) &&
    segment.points.some(point=>point.lat !== segment.points[0]!.lat || point.lng !== segment.points[0]!.lng);
}

/** Missing quality, legacy polylines and estimated durations never imply a confirmed road. */
export function routeGeometryQuality(route: Pick<RouteOption,'source'|'geometryQuality'|'geometrySegments'|'gaps'|'noMovement'|'degradationReason'>): GeometryQuality {
  if (route.noMovement || route.degradationReason === 'OFFLINE_GEOMETRY' || route.source !== 'amap' || (route.geometryQuality !== 'FULL' && route.geometryQuality !== 'PARTIAL')) return 'NONE';
  const segments = route.geometrySegments ?? [];
  if (!segments.length || !segments.some(validSegment)) return 'NONE';
  if (route.geometryQuality === 'FULL' && (segments.some(segment => !validSegment(segment)) || Boolean(route.gaps?.length))) return 'NONE';
  return route.geometryQuality;
}

function incomingLeg(leg: TripLeg, offline = false): Partial<MapPoint> {
  const isOffline = offline || leg.degradationReason === 'OFFLINE_GEOMETRY';
  const geometryQuality = isOffline ? 'NONE' : routeGeometryQuality(leg);
  const geometrySegments = geometryQuality === 'NONE' ? [] : (leg.geometrySegments ?? []).filter(validSegment);
  const gaps = isOffline ? [] : (leg.gaps ?? []).filter(gap => validCoord(gap.from) && validCoord(gap.to));
  return {
    legSeq: leg.seq, legMode: leg.mode, legSource: leg.source, estimated: leg.source === 'estimate',
    geometryQuality, geometrySegments, gaps, noMovement: leg.noMovement,
    degradationReason: isOffline ? 'OFFLINE_GEOMETRY' : leg.degradationReason ?? (geometryQuality === 'FULL' ? undefined : geometryQuality === 'PARTIAL' ? 'GEOMETRY_GAP' : leg.geometryQuality === 'FULL' ? 'PARSE_FAILED' : 'NO_RESULT'),
    path: geometryQuality === 'FULL' && geometrySegments.length === 1 ? geometrySegments[0]!.points : [],
  };
}

export function routeQualityLabel(point: Pick<MapPoint, 'noMovement' | 'geometryQuality' | 'legSource' | 'degradationReason'>): string {
  if (point.noMovement) return '同一地点，无需交通';
  if (point.geometryQuality === 'FULL' && point.legSource === 'amap') return '完整道路路线';
  const reason = (point.degradationReason ? ROUTE_REASON_LABELS[point.degradationReason] : undefined) ?? '道路几何未取得';
  return `${point.geometryQuality === 'PARTIAL' ? '路线存在缺口 · ' : ''}路线待查询 · ${reason}`;
}

/** Render separate supplied fragments. Never connect fragment tails, remove a bad point or invent a point. */
export function routeLines(from: MapPoint, to: MapPoint): MapRouteLine[] {
  if (to.noMovement || to.degradationReason === 'OFFLINE_GEOMETRY' || !validCoord(from) || !validCoord(to)) return [];
  const geometryQuality=routeGeometryQuality({source:to.legSource ?? 'estimate',geometryQuality:to.geometryQuality,geometrySegments:to.geometrySegments,gaps:to.gaps,noMovement:to.noMovement,degradationReason:to.degradationReason});
  const canDrawRoad = geometryQuality === 'FULL' || geometryQuality === 'PARTIAL';
  const segments = canDrawRoad ? (to.geometrySegments ?? []).filter(validSegment) : [];
  const lines: MapRouteLine[] = segments.map(segment => ({ points: segment.points, dashed: false, stepIndexes: segment.stepIndexes ?? [], legSeq: to.legSeq, mode: to.legMode }));
  if (geometryQuality === 'FULL' && segments.length > 0) return lines;
  const gaps = (to.gaps ?? []).filter(gap => validCoord(gap.from) && validCoord(gap.to));
  if (gaps.length) lines.push(...gaps.map(gap => ({ points: [gap.from,gap.to], dashed: true, stepIndexes: [], legSeq: to.legSeq, mode: to.legMode, gapReason: gap.reason })));
  else lines.push({ points: [{lat:from.lat,lng:from.lng},{lat:to.lat,lng:to.lng}], dashed: true, stepIndexes: [], legSeq: to.legSeq, mode: to.legMode });
  return lines;
}

export function isHighlightedRouteLine(line: MapRouteLine, hovered?: HoveredRouteStep | null): boolean {
  return !line.dashed && Boolean(hovered && line.legSeq === hovered.legSeq && line.stepIndexes.includes(hovered.stepIndex));
}

export function parsePolyline(polyline?: string): Coord[] {
  if (!polyline) return [];
  const points = polyline.split(';').map((pair) => {
    const parts = pair.split(',');
    return parts.length === 2 && parts.every((value) => value.trim() !== '') ? { lng: Number(parts[0]), lat: Number(parts[1]) } : { lat: NaN, lng: NaN };
  });
  return points.length > 1 && points.every(validCoord) ? points : [];
}

function withJourney(points: MapPoint[], journey?: JourneyView, offline = false): MapPoint[] {
  if (journey?.routeStops?.length) {
    const stops = journey.routeStops;
    const anchor = (stop: RouteStop, seq: number): MapPoint => ({ seq, id: stop.stopId, stopId: stop.stopId, name: stop.name, ...stop.coord,
      role: stop.role === 'ORIGIN' ? 'origin' : stop.role === 'DESTINATION' ? 'destination' : 'waypoint',
      stayMinutes: stop.stayMinutes ?? 0, stopSource: stop.source, legMode: null, legSource: null, estimated: false,
      geometryQuality: 'NONE', degradationReason: offline ? 'OFFLINE_GEOMETRY' : 'NO_RESULT' });
    const result: MapPoint[] = [anchor(stops[0], 0)];
    stops.slice(1).forEach((stop, stageIndex) => {
      const stageLegs = (journey.legs ?? []).filter(leg => leg.stageIndex === stageIndex);
      for (const leg of stageLegs) {
        const target = stops.find(item => item.stopId === (leg.toStopId ?? leg.to.stopId));
        result.push({ ...(target ? anchor(target, result.length) : {
          seq: result.length, id: leg.to.attractionId ?? `leg-${leg.seq}-arrival`, name: leg.to.name, ...leg.to.coord,
          role: 'attraction' as const, legMode: null, legSource: null, estimated: false,
        }), ...incomingLeg(leg, offline) });
      }
      if (!stageLegs.length) result.push(...points.filter(point => point.stageIndex === stageIndex));
      if (!result.some(point => point.stopId === stop.stopId)) result.push(anchor(stop, result.length));
    });
    return result.filter(validCoord);
  }
  if (journey?.legs?.length && (journey.routeComplete || journey.legs.length === points.length + 1)) {
    const first = journey.origin ?? journey.legs[0]!.from;
    return [
      { seq: 0, id: 'journey-origin', name: first.name, ...first.coord, role: 'origin' as const, legMode: null, legSource: null, estimated: false },
      ...journey.legs.map((leg, index) => ({
        seq: index + 1, id: leg.to.attractionId ?? `journey-destination`, name: leg.to.name, ...leg.to.coord,
        role: index === journey.legs!.length - 1 && journey.destination ? 'destination' as const : 'attraction' as const,
        legMode: leg.mode, legSource: leg.source, estimated: leg.source === 'estimate', ...incomingLeg(leg, offline),
      })),
    ].filter(validCoord);
  }
  const result = [...points];
  if (journey?.origin) result.unshift({ seq: 0, id: 'journey-origin', name: journey.origin.name, ...journey.origin.coord, role: 'origin', legMode: null, legSource: null, estimated: false });
  if (journey?.destination) {
    const last = journey.legs?.find((leg) => leg.to.name === journey.destination!.name);
    result.push({ seq: points.length + 1, id: 'journey-destination', name: journey.destination.name, ...journey.destination.coord, role: 'destination', legMode: last?.mode ?? null, legSource: last?.source ?? null, estimated: last?.source === 'estimate', ...(last ? incomingLeg(last, offline) : {geometryQuality: 'NONE' as const, degradationReason: offline ? 'OFFLINE_GEOMETRY' as const : 'NO_RESULT' as const}) });
  }
  return result.filter(validCoord);
}

export function buildPointsFromPlan(activities: PlannedActivity[], attractions: Attraction[], journey?: JourneyView): MapPoint[] {
  const byId = new Map(attractions.map((a) => [a.attractionId, a]));
  const points: MapPoint[] = activities.flatMap((activity) => {
    const spot = byId.get(activity.attractionId);
    return spot ? [{ seq: activity.seq, stageIndex: activity.stageIndex, id: activity.attractionId, name: activity.attractionName, lat: spot.lat, lng: spot.lng, role: 'attraction' as const, legMode: activity.legMode, legSource: activity.legSource, estimated: activity.legSource === 'estimate' }] : [];
  });
  return withJourney(points, journey);
}

export function buildPointsFromTrip(activities: TripActivityView[], journey?: JourneyView, offline = true): MapPoint[] {
  return withJourney(activities.map((a) => ({ seq: a.seq, stageIndex: a.stageIndex, id: a.attractionId, name: a.attractionName, lat: a.lat, lng: a.lng, role: 'attraction', legMode: a.legMode, legSource: a.legSource ?? null, estimated: a.legSource === 'estimate', geometryQuality: 'NONE', degradationReason: offline ? 'OFFLINE_GEOMETRY' : 'NO_RESULT' })), journey, offline);
}

export function pointLabel(point: MapPoint): string {
  return point.role === 'origin' ? '起' : point.role === 'destination' ? '终' : String(point.seq);
}

/** Query navigation only after the traveler deliberately opens this link. */
export function navigationUrl(leg: TripLeg): string | null {
  if (!validCoord(leg.from.coord) || !validCoord(leg.to.coord)) return null;
  const modes: Record<TravelMode, string> = { WALK: 'walk', BIKE: 'ride', BUS: 'bus', DRIVE: 'car', TAXI: 'car' };
  if (!modes[leg.mode]) return null;
  const params = new URLSearchParams({
    from: `${leg.from.coord.lng},${leg.from.coord.lat},${leg.from.name}`,
    to: `${leg.to.coord.lng},${leg.to.coord.lat},${leg.to.name}`,
    mode: modes[leg.mode], coordinate: 'gaode', src: '问途', callnative: '0',
  });
  return `https://uri.amap.com/navigation?${params.toString()}`;
}

export function hasEstimatedLeg(points: MapPoint[]): boolean {
  return points.some((point) => point.estimated);
}
