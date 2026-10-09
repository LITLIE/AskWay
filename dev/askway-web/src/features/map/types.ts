import type { Attraction, Coord, JourneyView, PlannedActivity, ResultSource, TravelMode, TripActivityView, TripLeg } from '../../api/types';

/** A point plus the incoming segment; missing geometry never implies a road. */
export interface MapPoint {
  seq: number;
  id: string;
  name: string;
  lat: number;
  lng: number;
  role?: 'origin' | 'attraction' | 'destination';
  legMode: TravelMode | null;
  legSource: ResultSource | null;
  estimated: boolean;
  path?: Coord[];
}

function validCoord(point: Coord): boolean {
  return Number.isFinite(point.lat) && Number.isFinite(point.lng) && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180;
}

export function parsePolyline(polyline?: string): Coord[] {
  if (!polyline) return [];
  const points = polyline.split(';').map((pair) => {
    const parts = pair.split(',');
    return parts.length === 2 && parts.every((value) => value.trim() !== '') ? { lng: Number(parts[0]), lat: Number(parts[1]) } : { lat: NaN, lng: NaN };
  });
  return points.length > 1 && points.every(validCoord) ? points : [];
}

function withJourney(points: MapPoint[], journey?: JourneyView): MapPoint[] {
  if (journey?.legs?.length && (journey.routeComplete || journey.legs.length === points.length + 1)) {
    const first = journey.origin ?? journey.legs[0]!.from;
    return [
      { seq: 0, id: 'journey-origin', name: first.name, ...first.coord, role: 'origin' as const, legMode: null, legSource: null, estimated: false },
      ...journey.legs.map((leg, index) => ({
        seq: index + 1, id: `leg-${leg.seq}-${leg.to.attractionId ?? 'destination'}`, name: leg.to.name, ...leg.to.coord,
        role: index === journey.legs!.length - 1 && journey.destination ? 'destination' as const : 'attraction' as const,
        legMode: leg.mode, legSource: leg.source, estimated: leg.source === 'estimate',
        path: leg.source === 'amap' ? parsePolyline(leg.polyline) : [],
      })),
    ].filter(validCoord);
  }
  const result = [...points];
  if (journey?.origin) result.unshift({ seq: 0, id: 'journey-origin', name: journey.origin.name, ...journey.origin.coord, role: 'origin', legMode: null, legSource: null, estimated: false });
  if (journey?.destination) {
    const last = journey.legs?.find((leg) => leg.to.name === journey.destination!.name);
    result.push({ seq: points.length + 1, id: 'journey-destination', name: journey.destination.name, ...journey.destination.coord, role: 'destination', legMode: last?.mode ?? null, legSource: last?.source ?? null, estimated: last?.source === 'estimate', path: last?.source === 'amap' ? parsePolyline(last.polyline) : [] });
  }
  return result.filter(validCoord);
}

export function buildPointsFromPlan(activities: PlannedActivity[], attractions: Attraction[], journey?: JourneyView): MapPoint[] {
  const byId = new Map(attractions.map((a) => [a.attractionId, a]));
  const points: MapPoint[] = activities.flatMap((activity) => {
    const spot = byId.get(activity.attractionId);
    return spot ? [{ seq: activity.seq, id: activity.attractionId, name: activity.attractionName, lat: spot.lat, lng: spot.lng, role: 'attraction' as const, legMode: activity.legMode, legSource: activity.legSource, estimated: activity.legSource === 'estimate' }] : [];
  });
  return withJourney(points, journey);
}

export function buildPointsFromTrip(activities: TripActivityView[], journey?: JourneyView): MapPoint[] {
  return withJourney(activities.map((a) => ({ seq: a.seq, id: a.attractionId, name: a.attractionName, lat: a.lat, lng: a.lng, role: 'attraction', legMode: a.legMode, legSource: a.legSource ?? null, estimated: a.legSource === 'estimate' })), journey);
}

export function pointLabel(point: MapPoint): string {
  return point.role === 'origin' ? '起' : point.role === 'destination' ? '终' : String(point.seq);
}

/** Query navigation only after the traveler deliberately opens this link. */
export function navigationUrl(leg: TripLeg): string | null {
  if (!validCoord(leg.from.coord) || !validCoord(leg.to.coord)) return null;
  const modes = { WALK: 'walk', BIKE: 'ride', BUS: 'bus' };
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
