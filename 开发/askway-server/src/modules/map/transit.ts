/** Parse only the public-transit fields used by the product. No provider response is persisted. */
import type { RouteEstimate, RouteStep } from './provider.js';
import type { TransitLine } from '../../shared/types.js';

type ObjectValue = Record<string, unknown>;
function object(value: unknown): ObjectValue { return value && typeof value === 'object' && !Array.isArray(value) ? value as ObjectValue : {}; }
function list(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }
function text(value: unknown): string { return typeof value === 'string' ? value : ''; }
function polyline(value: unknown): string { return text(value) || text(object(value).polyline); }
function number(value: unknown): number | undefined {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim()))) return undefined;
  const result = Number(value); return Number.isFinite(result) && result >= 0 ? result : undefined;
}

export function parseTransit(value: unknown): RouteEstimate | null {
  const transit = object(value), cost = object(transit.cost);
  const seconds = number(cost.duration), meters = number(transit.distance);
  if (seconds === undefined || meters === undefined) return null;
  const walkingMeters = number(transit.walking_distance);
  const fare = number(cost.transit_fee);
  const steps: RouteStep[] = [], transitLines: TransitLine[] = [], geometry: string[] = [];
  for (const rawSegment of list(transit.segments)) {
    const segment = object(rawSegment), walking = object(segment.walking);
    for (const rawStep of list(walking.steps)) {
      const step = object(rawStep), stepCost = object(step.cost);
      steps.push({ instruction: text(step.instruction), road: text(step.road),
        distanceMeters: number(step.distance) ?? 0, durationSeconds: number(stepCost.duration ?? step.duration) ?? 0 });
      if (polyline(step.polyline)) geometry.push(polyline(step.polyline));
    }
    // buslines may list alternatives for the same segment; the first line is the selected option.
    const busLine = object(list(object(segment.bus).buslines)[0]);
    if (text(busLine.name)) {
      const line: TransitLine = { name: text(busLine.name), departureStop: text(object(busLine.departure_stop).name),
        arrivalStop: text(object(busLine.arrival_stop).name), viaStops: number(busLine.via_num) ?? list(busLine.via_stops).length };
      transitLines.push(line);
      steps.push({ instruction: `乘坐${line.name}：${line.departureStop || '上车站待确认'} → ${line.arrivalStop || '下车站待确认'}`,
        road: line.name, distanceMeters: number(busLine.distance) ?? 0, durationSeconds: number(object(busLine.cost).duration ?? busLine.duration) ?? 0 });
      if (polyline(busLine.polyline)) geometry.push(polyline(busLine.polyline));
    }
    const railway = object(segment.railway);
    if (text(railway.name)) {
      const line: TransitLine = { name: text(railway.name), departureStop: text(object(railway.departure_stop).name),
        arrivalStop: text(object(railway.arrival_stop).name), viaStops: list(railway.via_stops).length };
      transitLines.push(line);
      steps.push({ instruction: `乘坐${line.name}：${line.departureStop} → ${line.arrivalStop}`, road: line.name,
        distanceMeters: number(railway.distance) ?? 0, durationSeconds: number(railway.time) ?? 0 });
    }
  }
  return { seconds, meters, mode: 'BUS', source: 'amap', queriedAt: new Date().toISOString(),
    ...(walkingMeters === undefined ? {} : { walkingMeters }),
    ...(fare === undefined ? {} : { fare: { amount: fare, scope: 'PER_PERSON', source: 'amap' } }),
    steps, transitLines, ...(geometry.length ? { polyline: geometry.join(';') } : {}) };
}
