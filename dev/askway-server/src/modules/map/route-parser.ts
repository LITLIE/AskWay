import { createHash } from 'node:crypto';
import type { Coord, Maneuver, RouteAlternative, RouteFare, TravelMode } from '../../shared/types.js';
import type { RouteEstimate, RouteStep } from './provider.js';
import { segmentRouteGeometry } from './route-geometry.js';

type ProviderObject = Record<string, unknown>;

function object(value: unknown): ProviderObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as ProviderObject : {};
}

/** Empty values, booleans and non-finite/negative metrics are not provider totals. */
function metric(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  if (typeof value === 'string' && !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

// Navigation actions are provider fields. Free-text instructions never select a maneuver.
const ACTIONS: Readonly<Record<string, Maneuver>> = {
  '直行': 'STRAIGHT',
  '左转': 'LEFT',
  '右转': 'RIGHT',
  '向左前方行驶': 'KEEP_LEFT',
  '向右前方行驶': 'KEEP_RIGHT',
  '靠左': 'KEEP_LEFT',
  '靠右': 'KEEP_RIGHT',
  '掉头': 'UTURN',
  '调头': 'UTURN',
  '左转掉头': 'UTURN',
  '左转调头': 'UTURN',
  '右转掉头': 'UTURN',
  '右转调头': 'UTURN',
  '合流': 'MERGE',
  '汇入': 'MERGE',
  '进入主路': 'ENTER_MAIN_ROAD',
  '进入辅路': 'ENTER_SIDE_ROAD',
  '进入环岛': 'ROUNDABOUT',
  '到达目的地': 'ARRIVE',
};

export function maneuver(action: unknown, assistantAction: unknown): Maneuver {
  for (const value of [action, assistantAction]) {
    const key = text(value).trim();
    if (Object.hasOwn(ACTIONS, key)) return ACTIONS[key]!;
  }
  return 'UNKNOWN';
}

/** Hash only normalized route content; query time does not change a route selection. */
function routeId(route: RouteEstimate, strategy: string): string {
  const content = {
    mode: route.mode,
    strategy,
    seconds: route.seconds,
    meters: route.meters,
    fare: route.fare,
    walkingMeters: route.walkingMeters,
    steps: route.steps,
    geometry: {
      geometryQuality: route.geometryQuality,
      geometrySegments: route.geometrySegments,
      gaps: route.gaps,
      polyline: route.polyline,
    },
  };
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

/** Parse one actual v3 walking, v4 bicycling or v5 driving/taxi path. */
export function parseRoadRoute(
  value: unknown,
  mode: TravelMode,
  taxiCost: unknown,
  bounds: { from: Coord; to: Coord },
  strategy: string = 'normal',
): RouteEstimate | null {
  if (mode === 'BUS') return null;
  const path = object(value);
  const driving = mode === 'DRIVE' || mode === 'TAXI';
  const meters = metric(path.distance);
  const seconds = metric(driving ? object(path.cost).duration : path.duration);
  if (meters === undefined || seconds === undefined) return null;

  // Array.from preserves malformed and empty slots as unknown steps at their original indexes.
  const providerSteps: unknown[] = Array.isArray(path.steps) ? Array.from(path.steps) : [];
  const steps: RouteStep[] = providerSteps.map(value => {
    const step = object(value);
    const navigation = driving ? object(step.navi) : step;
    const road = text(driving ? step.road_name : step.road);
    return {
      instruction: text(step.instruction),
      road,
      roadName: road,
      maneuver: maneuver(navigation.action, navigation.assistant_action),
      distanceMeters: metric(driving ? step.step_distance : step.distance) ?? 0,
      durationSeconds: metric(driving ? object(step.cost).duration : step.duration) ?? 0,
    };
  });
  const pieces = providerSteps.map(value => {
    const step = object(value);
    return { polyline: step.polyline, distance: driving ? step.step_distance : step.distance };
  });
  const geometry = segmentRouteGeometry(pieces, bounds);
  let fare: RouteFare | undefined;
  if (driving) {
    const amount = mode === 'TAXI' ? metric(taxiCost) : undefined;
    fare = amount === undefined
      ? { state: 'UNKNOWN', scope: 'PER_GROUP', source: 'amap' }
      : { amount, scope: 'PER_GROUP', source: 'amap' };
  }
  const roadSummary = [...new Set(steps.map(step => step.road.trim()).filter(Boolean))].join(' → ');
  const route: RouteEstimate = {
    seconds,
    meters,
    mode,
    source: 'amap',
    steps,
    walkingMeters: mode === 'WALK' ? meters : 0,
    roadSummary,
    ...(fare ? { fare } : {}),
    ...geometry,
    ...(geometry.geometryQuality === 'FULL' ? {} : { degradationReason: 'GEOMETRY_GAP' as const }),
    queriedAt: new Date().toISOString(),
  };
  return { ...route, routeId: routeId(route, strategy) };
}

/** Preserve provider order and expose up to three real choices, including the recommendation. */
export function withRouteChoices(routes: RouteEstimate[], limit = 3): RouteEstimate | undefined {
  const count = Number.isNaN(limit) ? 3 : Math.max(1, Math.min(3, Math.trunc(limit)));
  const choices: RouteAlternative[] = routes.slice(0, count).map((route, index) => {
    const { alternatives: _alternatives, ...choice } = route;
    return {
      ...choice,
      routeId: typeof route.routeId === 'string' && route.routeId.length > 0 ? route.routeId : routeId(route, 'normal'),
      label: index === 0 ? '推荐' : `方案${index + 1}`,
    };
  });
  const primary = choices[0];
  return primary ? { ...primary, alternatives: choices.length > 1 ? choices : [] } : undefined;
}
