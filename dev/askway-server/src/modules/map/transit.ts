/** Parse only the public-transit fields used by the product. No provider response is persisted. */
import type { RouteEstimate, RouteStep } from './provider.js';
import type { TransitLine, Coord } from '../../shared/types.js';
import { segmentRouteGeometry, type GeometryPiece } from './route-geometry.js';
import { maneuver } from './route-parser.js';

type ObjectValue = Record<string, unknown>;
function object(value: unknown): ObjectValue { return value && typeof value === 'object' && !Array.isArray(value) ? value as ObjectValue : {}; }
function list(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }
function text(value: unknown): string { return typeof value === 'string' ? value : ''; }
function hasComponent(value: unknown): boolean {
  if (typeof value === 'string') return !['', '[]', '{}'].includes(value.trim());
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'boolean') return value;
  return Array.isArray(value) ? value.length > 0 : Object.keys(object(value)).length > 0;
}
function number(value: unknown): number | undefined {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim()))) return undefined;
  const result = Number(value); return Number.isFinite(result) && result >= 0 ? result : undefined;
}

export function parseTransit(value: unknown,bounds?:{from:Coord;to:Coord}): RouteEstimate | null {
  const transit = object(value), cost = object(transit.cost);
  const seconds = number(cost.duration), meters = number(transit.distance);
  if (seconds === undefined || meters === undefined) return null;
  const walkingMeters = number(transit.walking_distance);
  const fare = number(cost.transit_fee);
  const steps: RouteStep[] = [], transitLines: TransitLine[] = [], geometry: GeometryPiece[] = [];
  for (const rawSegment of list(transit.segments)) {
    const segment = object(rawSegment), walking = object(segment.walking);
    const before = geometry.length;
    const walkingSteps = list(walking.steps);
    // A positive walking component without steps is still a traversed section.
    if (hasComponent(segment.walking) && !walkingSteps.length) {
      geometry.push({ polyline: walking.polyline, distance: walking.distance,stepIndex:-1 });
    }
    for (const rawStep of walkingSteps) {
      const step = object(rawStep), stepCost = object(step.cost);
      steps.push({ instruction: text(step.instruction), road: text(step.road),
        roadName:text(step.road),maneuver:maneuver(object(step.navi).action ?? step.action,object(step.navi).assistant_action ?? step.assistant_action),
        distanceMeters: number(step.distance) ?? 0, durationSeconds: number(stepCost.duration ?? step.duration) ?? 0 });
      geometry.push({ polyline: step.polyline, distance: step.distance,stepIndex:steps.length-1 });
    }
    // buslines may list alternatives for the same segment; the first line is the selected option.
    const bus = object(segment.bus), busLines = list(bus.buslines);
    const busLine = object(busLines[0]);
    if (busLines.length) geometry.push({ polyline: busLine.polyline, distance: busLine.distance,stepIndex:text(busLine.name) ? steps.length : -1 });
    else if (hasComponent(segment.bus) && (!Object.keys(bus).length || hasComponent(bus.buslines))) {
      // Nonempty scalar/array components and malformed buslines are unknown
      // movement, even if normalization produced an empty object/list.
      geometry.push({stepIndex:-1,reason:'UNSUPPORTED_COMPONENT'});
    }
    else if (Object.entries(bus).some(([key, value]) => key !== 'buslines' && value !== undefined && value !== null)) {
      geometry.push({ distance: bus.distance,stepIndex:-1 });
    }
    if (text(busLine.name)) {
      const line: TransitLine = { name: text(busLine.name), departureStop: text(object(busLine.departure_stop).name),
        arrivalStop: text(object(busLine.arrival_stop).name), viaStops: number(busLine.via_num) ?? list(busLine.via_stops).length };
      transitLines.push(line);
      steps.push({ instruction: `乘坐${line.name}：${line.departureStop || '上车站待确认'} → ${line.arrivalStop || '下车站待确认'}`,
        road: line.name,roadName:line.name,maneuver:'UNKNOWN', distanceMeters: number(busLine.distance) ?? 0, durationSeconds: number(object(busLine.cost).duration ?? busLine.duration) ?? 0 });
    }
    const railway = object(segment.railway);
    if (hasComponent(segment.railway)) geometry.push({ polyline: railway.polyline, distance: railway.distance,stepIndex:text(railway.name) ? steps.length : -1 });
    if (text(railway.name)) {
      const line: TransitLine = { name: text(railway.name), departureStop: text(object(railway.departure_stop).name),
        arrivalStop: text(object(railway.arrival_stop).name), viaStops: list(railway.via_stops).length };
      transitLines.push(line);
      steps.push({ instruction: `乘坐${line.name}：${line.departureStop} → ${line.arrivalStop}`, road: line.name,roadName:line.name,maneuver:'UNKNOWN',
        distanceMeters: number(railway.distance) ?? 0, durationSeconds: number(railway.time) ?? 0 });
    }
    // Entrance/exit objects are station metadata. Other non-empty components
    // have no supported movement geometry and must not be silently skipped.
    const supported = new Set(['walking', 'bus', 'railway', 'entrance', 'exit', 'distance', 'duration', 'cost']);
    if (Object.entries(segment).some(([key, value]) => !supported.has(key) && hasComponent(value))) {
      geometry.push({stepIndex:-1,reason:'UNSUPPORTED_COMPONENT'});
    }
    if (geometry.length === before) geometry.push({ distance: segment.distance,stepIndex:-1 });
  }
  const routeGeometry = segmentRouteGeometry(geometry,bounds);
  return { seconds, meters, mode: 'BUS', source: 'amap', queriedAt: new Date().toISOString(),
    ...(walkingMeters === undefined ? {} : { walkingMeters }),
    ...(fare === undefined ? {} : { fare: { amount: fare, scope: 'PER_PERSON', source: 'amap' } }),
    steps, transitLines,roadSummary: [...new Set(steps.map(step=>step.road).filter(Boolean))].join(' → '),...routeGeometry,
    ...(routeGeometry.geometryQuality==='FULL' ? {} : {degradationReason:'GEOMETRY_GAP'}) };
}
