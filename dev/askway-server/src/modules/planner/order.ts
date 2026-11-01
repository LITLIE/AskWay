/** Complete, bounded journey construction. Every retained candidate already reaches the destination. */
import type { Attraction, Coord, PlannedActivity, Preference, RoutePoint, TravelMode, TripLeg } from '../../shared/types.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { haversineMeters } from '../map/geo.js';
import { matchesOwnedPlace } from '../map/place-names.js';
import type { MapProvider, RouteEstimate } from '../map/provider.js';
import { validate } from '../validator/service.js';
import { checkDeadline, SolveDeadlineError, withinDeadline } from './deadline.js';

export interface OrderInput {
  pref: Preference; candidates: Attraction[]; origin: Coord | RoutePoint; destination: Coord | RoutePoint;
  provider: MapProvider; deadlineMs: number;
  /** Includes excluded attractions when they identify a route endpoint. */
  attractions?: Attraction[];
}
export interface ExcludedSpot { attractionId: string; name: string; reason: string }
export interface RebuiltJourney {
  activities: PlannedActivity[]; legs: TripLeg[]; origin: RoutePoint; destination: RoutePoint;
  routeComplete: boolean; timeZone: 'Asia/Shanghai';
}
export interface OrderResult extends RebuiltJourney {
  excluded: ExcludedSpot[]; timedOut: boolean; estimated: boolean; warnings: string[];
}
const modes: TravelMode[] = ['WALK', 'BIKE', 'BUS'];
function point(a: Attraction): RoutePoint { return { name: a.name, attractionId: a.attractionId, coord: { lat: a.lat, lng: a.lng } }; }
function asPoint(value: Coord | RoutePoint, name: string | null, all: Attraction[]): RoutePoint {
  if ('coord' in value) return value;
  const hit = all.find(a => (a.attractionId === name || a.name === name) && Math.abs(a.lat - value.lat) < 0.000001 && Math.abs(a.lng - value.lng) < 0.000001);
  return hit ? point(hit) : { name: name ?? '地点', coord: value };
}
function departure(pref: Preference): number {
  const ms = Date.parse(`${pref.tripDate}T${pref.departTime}:00+08:00`);
  if (!Number.isFinite(ms)) throw new AppError(ErrorCode.VALIDATION_FAILED, '请提供有效出行日期和出发时间');
  return ms;
}
function amount(a: Attraction, pref: Preference): number {
  const fee = a.feeInfo;
  return (Number.isFinite(fee?.amount) && fee.amount >= 0 ? fee.amount : 0) * (fee?.scope === 'PER_PERSON' ? pref.partySize ?? 1 : 1);
}
function minute(value: string): number | null {
  if (value === '24:00') return 1440;
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [h, m] = value.split(':').map(Number); return (h ?? 0) * 60 + (m ?? 0);
}
/** Unknown opening facts impose no invented restriction; known windows must contain the whole stay. */
function visitStart(a: Attraction, arrival: number, pref: Preference): number {
  const open = a.openInfo;
  if (open?.state !== 'KNOWN') return arrival;
  if (open.closedDates?.includes(pref.tripDate ?? '')) throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, `「${a.name}」当日闭馆`);
  if (!Array.isArray(open.windows)) return arrival;
  const dayStart = Date.parse(`${pref.tripDate}T00:00:00+08:00`);
  const weekday = new Date(`${pref.tripDate}T12:00:00+08:00`).getUTCDay();
  const windows = open.windows.filter(w => !w.days || w.days.includes(weekday)).map(w => ({ start: minute(w.start), end: minute(w.end) }));
  if (windows.some(w => w.start === null || w.end === null || w.start >= w.end)) return arrival;
  for (const w of windows.sort((x, y) => (x.start ?? 0) - (y.start ?? 0))) {
    const start = Math.max(arrival, dayStart + (w.start ?? 0) * 60000);
    if (start + a.stayDurationMin * 60000 <= dayStart + (w.end ?? 0) * 60000) return start;
  }
  throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, `「${a.name}」无法在开放时段内完成 ${a.stayDurationMin} 分钟停留`);
}

class RouteCache {
  private readonly routes = new Map<string, RouteEstimate>();
  constructor(private readonly provider: MapProvider, readonly deadlineMs: number) {}
  async get(from: Coord, to: Coord, mode: TravelMode): Promise<RouteEstimate> {
    checkDeadline(this.deadlineMs);
    const key = `${from.lat},${from.lng}->${to.lat},${to.lng}:${mode}`;
    const hit = this.routes.get(key); if (hit) return hit;
    const route = await withinDeadline(this.deadlineMs, signal => this.provider.routeTime(from, to, mode, { signal, deadlineMs: this.deadlineMs }));
    if (!Number.isFinite(route.seconds) || route.seconds < 0 || !Number.isFinite(route.meters) || route.meters < 0 || route.mode !== mode) throw new Error('地图服务返回了无效路线数据');
    this.routes.set(key, route); return route;
  }
}

export async function resolveRoutePoint(token: string | null, attractions: Attraction[], provider: MapProvider, deadlineMs = Date.now() + 5000): Promise<RoutePoint | null> {
  checkDeadline(deadlineMs);
  if (!token) return null;
  const hit = attractions.find(a => matchesOwnedPlace(token, a.attractionId, a.name));
  if (hit) return point(hit);
  const geo = await withinDeadline(deadlineMs, signal => provider.geocode(token, undefined, { signal, deadlineMs }));
  if (geo?.source === 'estimate' && geo.attractionId) {
    const owned = attractions.find(a => a.attractionId === geo.attractionId);
    if (owned) return point(owned);
  }
  return geo ? { name: token, coord: geo.coord } : null;
}
export async function resolvePlace(token: string | null, attractions: Attraction[], provider: MapProvider, deadlineMs = Date.now() + 5000): Promise<Coord | null> {
  return (await resolveRoutePoint(token, attractions, provider, deadlineMs))?.coord ?? null;
}

async function chooseLeg(from: RoutePoint, to: RoutePoint, pref: Preference, cache: RouteCache, walkUsed: number,
  facts: Map<string, Attraction>, fixedMode?: TravelMode, strategy: 'normal' | 'fast' | 'cheap' = 'normal'): Promise<RouteEstimate> {
  const distance = haversineMeters(from.coord, to.coord);
  const normal: TravelMode[] = distance < 1500 ? ['WALK', 'BIKE', 'BUS'] : distance <= 5000 ? ['BIKE', 'WALK', 'BUS'] : ['BUS', 'BIKE', 'WALK'];
  const preferred = strategy === 'fast' ? (distance < 1500 ? ['BIKE', 'BUS', 'WALK'] : ['BUS', 'BIKE', 'WALK']) as TravelMode[] : strategy === 'cheap' ? ['WALK', 'BIKE', 'BUS'] as TravelMode[] : normal;
  const allowed = pref.allowedModes ?? modes;
  const candidateModes = fixedMode ? [fixedMode] : preferred.filter(m => allowed.includes(m));
  let last: RouteEstimate | undefined;
  for (const mode of candidateModes) {
    if (!allowed.includes(mode)) throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, `行程交通方式 ${mode} 不在允许列表中`);
    if (mode === 'BUS' && [from, to].some(p => p.attractionId && facts.get(p.attractionId)?.busReachable === false)) {
      if (fixedMode) throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, `「${from.name}」到「${to.name}」不具备巴士接驳条件`);
      continue;
    }
    const leg = await cache.get(from.coord, to.coord, mode); last = leg;
    if (fixedMode || mode !== 'WALK' || pref.walkLimit === null || walkUsed + leg.meters <= pref.walkLimit) return leg;
  }
  if (last) return last; // Preserve the real walking-only conflict for independent validation.
  throw new AppError(ErrorCode.NO_FEASIBLE_PLAN, `「${from.name}」到「${to.name}」没有允许且可用的交通方式`);
}

async function buildJourney(pref: Preference, spots: Attraction[], origin: RoutePoint, destination: RoutePoint,
  cache: RouteCache, facts: Map<string, Attraction>, confirmedModes?: TravelMode[], strategy: 'normal' | 'fast' | 'cheap' = 'normal'): Promise<RebuiltJourney> {
  const activities: PlannedActivity[] = [], legs: TripLeg[] = [];
  let cursor = origin, clock = departure(pref), walkUsed = 0;
  for (let index = 0; index <= spots.length; index++) {
    checkDeadline(cache.deadlineMs);
    const a = spots[index], target = a ? point(a) : destination;
    const route = await chooseLeg(cursor, target, pref, cache, walkUsed, facts, confirmedModes?.[index], strategy);
    const arrive = clock + Math.ceil(route.seconds / 60) * 60000;
    const leg: TripLeg = { seq: index + 1, from: cursor, to: target, mode: route.mode, seconds: route.seconds, meters: route.meters,
      source: route.source, plannedDepart: new Date(clock).toISOString(), plannedArrive: new Date(arrive).toISOString(),
      ...(route.polyline ? { polyline: route.polyline } : {}), ...(route.fallbackReason ? { warnings: [route.fallbackReason] } : {}) };
    legs.push(leg); if (route.mode === 'WALK') walkUsed += route.meters;
    if (!a) break;
    const start = visitStart(a, arrive, pref), leave = start + a.stayDurationMin * 60000;
    const notices: string[] = [];
    if (a.openInfo?.state !== 'KNOWN' || !a.openInfo.windows) notices.push('开放时间待核实');
    if (a.feeInfo?.state !== 'KNOWN') notices.push('费用待核实；请核实实际金额并预留预算');
    if (a.verifyStatus !== 'VERIFIED') notices.push('景点信息待现场核验');
    activities.push({ seq: index + 1, attractionId: a.attractionId, attractionName: a.name,
      plannedArrive: new Date(start).toISOString(), plannedLeave: new Date(leave).toISOString(), stayDurationMin: a.stayDurationMin,
      estFee: amount(a, pref), legRouteTime: route.seconds, legMode: route.mode, legMeters: route.meters, legSource: route.source,
      waitMinutes: (start - arrive) / 60000, feeState: a.feeInfo?.state ?? 'UNKNOWN', notices,
      reason: pref.mustVisit.includes(a.attractionId) || pref.mustVisit.includes(a.name) ? '按必去要求安排' : '按顺路程度与完整行程约束安排' });
    clock = leave; cursor = target;
  }
  return { activities, legs, origin, destination, routeComplete: true, timeZone: 'Asia/Shanghai' };
}

/** Server-owned route, time and fee rebuilding, including the final destination leg. */
export async function rebuildJourney(pref: Preference, spots: Attraction[], origin: RoutePoint, destination: RoutePoint,
  provider: MapProvider, confirmedModes?: TravelMode[], deadlineMs = Date.now() + 5000, attractions: Attraction[] = spots): Promise<RebuiltJourney> {
  return buildJourney(pref, spots, origin, destination, new RouteCache(provider, deadlineMs), new Map(attractions.map(a => [a.attractionId, a])), confirmedModes);
}
/** Transitional wrapper. Saving code must use rebuildJourney plus full-context validation. */
export async function rebuildActivities(pref: Preference, spots: Attraction[], origin: Coord, provider: MapProvider, confirmedModes: TravelMode[]): Promise<PlannedActivity[]> {
  const deadlineMs = Date.now() + 5000;
  const destination = await resolveRoutePoint(pref.destination, spots, provider, deadlineMs);
  if (!destination) throw new AppError(ErrorCode.VALIDATION_FAILED, '无法识别终点');
  return (await rebuildJourney(pref, spots, asPoint(origin, pref.origin, spots), destination, provider, confirmedModes, deadlineMs)).activities;
}

function nearby(start: RoutePoint, spots: Attraction[]): Attraction[] {
  const remaining = [...spots], out: Attraction[] = []; let cursor = start.coord;
  while (remaining.length) {
    remaining.sort((a, b) => haversineMeters(cursor, a) - haversineMeters(cursor, b));
    const next = remaining.shift(); if (!next) break; out.push(next); cursor = next;
  }
  return out;
}
function variants(spots: Attraction[]): Attraction[][] {
  const candidates = [spots, [...spots].reverse()];
  for (let i = 1; i < Math.min(spots.length, 5); i++) candidates.push([...spots.slice(i), ...spots.slice(0, i)]);
  return candidates.filter((seq, i, all) => all.findIndex(other => other.map(a => a.attractionId).join('|') === seq.map(a => a.attractionId).join('|')) === i);
}

export async function order(input: OrderInput): Promise<OrderResult> {
  const { pref, provider, deadlineMs } = input;
  const all = input.attractions ?? input.candidates, facts = new Map(all.map(a => [a.attractionId, a]));
  const origin = asPoint(input.origin, pref.origin, all), destination = asPoint(input.destination, pref.destination, all);
  const cache = new RouteCache(provider, deadlineMs), excluded = new Map<string, ExcludedSpot>();
  const matches = (a: Attraction, refs: string[]) => refs.includes(a.attractionId) || refs.includes(a.name);
  const mandatory = input.candidates.filter(a => matches(a, pref.mustVisit));
  const optional = input.candidates.filter(a => !matches(a, pref.mustVisit) && !matches(a, pref.avoidVisit));
  let selected: Attraction[] = [], best: RebuiltJourney | undefined, fallback: RebuiltJourney | undefined, timedOut = false;
  const record = (a: Attraction, reason: string) => excluded.set(a.attractionId, { attractionId: a.attractionId, name: a.name, reason });
  async function attempt(spots: Attraction[]): Promise<RebuiltJourney | undefined> {
    let lastReason = '完整行程不满足当前约束';
    for (const strategy of ['normal', 'fast', 'cheap'] as const) {
      checkDeadline(deadlineMs);
      try {
        const journey = await buildJourney(pref, spots, origin, destination, cache, facts, undefined, strategy);
        fallback ??= journey;
        const result = validate(journey.activities, pref, { attractions: all, legs: journey.legs, origin, destination });
        if (result.passed) return journey;
        lastReason = result.violations.map(v => v.message).join('；');
      } catch (error) {
        if (!(error instanceof AppError) || error.code !== ErrorCode.NO_FEASIBLE_PLAN) throw error;
        lastReason = error.message;
      }
    }
    for (const a of spots) record(a, lastReason);
    return undefined;
  }
  try {
    for (const seq of variants(nearby(origin, mandatory))) {
      const candidate = await attempt(seq);
      if (candidate) { selected = seq; best = candidate; break; }
    }
    if (best) {
      const remaining = [...optional];
      while (remaining.length) {
        checkDeadline(deadlineMs);
        const last = selected[selected.length - 1], cursor = last ? point(last) : origin;
        remaining.sort((a, b) => haversineMeters(cursor.coord, a) - haversineMeters(cursor.coord, b));
        let added = false;
        for (let i = 0; i < remaining.length; i++) {
          const a = remaining[i]; if (!a) continue;
          const candidate = await attempt([...selected, a]);
          if (candidate) { selected.push(a); best = candidate; remaining.splice(i, 1); added = true; break; }
        }
        if (!added) break;
      }
    }
  } catch (error) {
    if (!(error instanceof SolveDeadlineError)) throw error;
    timedOut = true;
  }
  // No further provider calls occur after the deadline; only an already complete candidate is returned.
  const result = best ?? fallback ?? { activities: [], legs: [], origin, destination, routeComplete: false, timeZone: 'Asia/Shanghai' as const };
  for (const a of result.activities) excluded.delete(a.attractionId);
  const estimated = result.legs.some(l => l.source === 'estimate');
  const warnings = [...new Set(result.legs.flatMap(l => l.warnings ?? []))];
  if (estimated) warnings.push('路线采用合理估算，请为现场路况、等待和接驳预留余量');
  if (timedOut) warnings.push('求解已在截止时间停止，返回截止前构建的完整候选');
  return { ...result, excluded: [...excluded.values()], timedOut, estimated, warnings };
}
