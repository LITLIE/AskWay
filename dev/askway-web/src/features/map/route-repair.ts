import type { RouteAlternative, RouteDegradationReason, RouteOption, TripLeg } from '../../api/types';
import { routeGeometryQuality } from './types';

export interface RouteRepairResult {
  kind: 'repaired' | 'changed' | 'failed';
  leg: TripLeg;
  /** Account/endpoint/calendar-bound quote returned by the server. Kept in memory only. */
  quote?: RouteOption;
  autoEligible?: boolean;
}
export type RouteRepairResponse = RouteOption & { alternatives?: RouteAlternative[] };

function fareIdentity(route: RouteOption): string {
  const fare = route.fare;
  return fare ? [fare.state ?? (fare.amount == null ? 'UNKNOWN' : 'KNOWN'), fare.amount ?? '', fare.scope, fare.source].join('|') : '';
}

/** Geometry repair never mutates the signed plan's times, prices, walking metrics or selected route. */
export function mergeRouteGeometry(leg: TripLeg, response: RouteRepairResponse): RouteRepairResult {
  if (!response || (response.source !== 'amap' && response.source !== 'estimate') || !Number.isFinite(response.seconds) || !Number.isFinite(response.meters) || response.seconds < 0 || response.meters < 0 || (response.alternatives != null && !Array.isArray(response.alternatives))) {
    return {kind:'failed',leg:{...leg,degradationReason:'PARSE_FAILED'}};
  }
  const candidates = [response, ...(response.alternatives ?? [])];
  const matched = leg.routeId ? candidates.find(route => route.routeId === leg.routeId && route.mode === leg.mode) : undefined;
  const route = matched ?? response;
  const autoEligible = !(leg.userSelected && !matched);
  if (routeGeometryQuality(route) === 'NONE') return { kind: 'failed', leg: { ...leg, degradationReason: route.degradationReason ?? (route.geometryQuality === 'FULL' || route.geometryQuality === 'PARTIAL' ? 'PARSE_FAILED' : 'NO_RESULT') } };
  if (!matched || leg.source !== 'amap' || route.seconds !== leg.seconds || route.meters !== leg.meters || route.walkingMeters !== leg.walkingMeters || fareIdentity(route) !== fareIdentity(leg)) {
    return { kind: 'changed', leg, quote: route, autoEligible };
  }
  return { kind: 'repaired', quote: route, autoEligible, leg: {
    ...leg, geometryQuality: route.geometryQuality, geometrySegments: route.geometrySegments, gaps: route.gaps,
    polyline: route.geometryQuality === 'FULL' ? route.polyline : undefined,
    steps: route.steps, transitLines: route.transitLines, queriedAt: route.queriedAt, degradationReason: route.degradationReason,
  } };
}

/** Use the signed leg's departure, including Shanghai calendar rollover, for every mode. */
export function routeQueryCalendar(leg: TripLeg): {tripDate:string;departTime:string} {
  const timestamp = Date.parse(leg.plannedDepart);
  if (!Number.isFinite(timestamp)) throw new Error('路线出发时刻解析失败');
  const shanghai = new Date(timestamp + 8 * 60 * 60 * 1000).toISOString();
  return {tripDate:shanghai.slice(0,10),departTime:shanghai.slice(11,16)};
}

function failureReason(error: unknown): RouteDegradationReason {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  if (/Timeout|Abort|超时/i.test(text)) return 'TIMEOUT';
  if (/INVALID.*KEY|认证|Key.*失效/i.test(text)) return 'INVALID_KEY';
  if (/解析|parse/i.test(text)) return 'PARSE_FAILED';
  return 'NETWORK_ERROR';
}

/** Separate 3s per-leg budget; three workers; one request per incomplete leg. No provider values are logged. */
export async function repairRouteGeometry(
  legs: TripLeg[],
  query: (leg: TripLeg, signal: AbortSignal) => Promise<RouteRepairResponse>,
  onResult: (seq: number, result: RouteRepairResult) => void,
  signal: AbortSignal,
): Promise<void> {
  const pending = legs.filter(leg => !leg.noMovement && leg.degradationReason !== 'OFFLINE_GEOMETRY' && routeGeometryQuality(leg) !== 'FULL');
  let cursor = 0;
  const worker = async () => {
    while (!signal.aborted && cursor < pending.length) {
      const leg = pending[cursor++]!;
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      let rejectDeadline: (reason: Error) => void = () => {};
      const deadline = new Promise<never>((_resolve, reject) => { rejectDeadline = reject; });
      const abort = () => { controller.abort(); rejectDeadline(new Error('AbortError')); };
      signal.addEventListener('abort', abort, {once:true});
      timer = setTimeout(() => { controller.abort(); rejectDeadline(new Error('TimeoutError')); }, 3000);
      try {
        const response = await Promise.race([query(leg,controller.signal),deadline]);
        if (!signal.aborted) onResult(leg.seq,mergeRouteGeometry(leg,response));
      } catch (error) {
        if (!signal.aborted) onResult(leg.seq,{ kind:'failed',leg:{...leg,degradationReason:failureReason(error)} });
      } finally {
        clearTimeout(timer); signal.removeEventListener('abort',abort);
      }
    }
  };
  await Promise.all(Array.from({length:Math.min(3,pending.length)},worker));
}
