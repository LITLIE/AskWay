import type { Attraction, Coord, Preference, RouteStop, WaypointMode } from '../../api/types';
import { routeStopsBlockReason } from '../../utils/tripSave';
import { isWaypointMode } from '../plan/waypoint-suggestion-state';

export interface DraftStop {
  stopId: string; role: RouteStop['role']; name: string; lat: string; lng: string;
  source: RouteStop['source']; attractionId?: string; stayMinutes: string; note: string;
}
export interface PointCandidate {
  targetStopId: string; name: string; coord: Coord; source: RouteStop['source']; attractionId?: string;
}
export interface SelectionTicket {
  scopeKey: string; prefId: string; editSessionId: string; targetStopId: string; requestSeq: number; revision: number;
}
export interface SearchPlace {
  id: string; name: string; coord: Coord; source: 'amap' | 'estimate'; attractionId?: string;
}
const newId = () => `stop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
const finiteCoord = (coord: Coord) => coord && Number.isFinite(coord.lat) && Number.isFinite(coord.lng)
  && coord.lat >= -90 && coord.lat <= 90 && coord.lng >= -180 && coord.lng <= 180;
function toDraft(role: RouteStop['role'], name = '', stop?: RouteStop): DraftStop {
  return { stopId: stop?.stopId ?? newId(), role, name: stop?.name ?? name,
    lat: stop?.coord ? String(stop.coord.lat) : '', lng: stop?.coord ? String(stop.coord.lng) : '',
    source: stop?.source ?? 'USER_TEXT', attractionId: stop?.source === 'LIBRARY' ? stop.attractionId : undefined,
    stayMinutes: String(stop?.stayMinutes ?? 0), note: stop?.note ?? '' };
}

/** Provider data is deliberately projected; equal names or provider ids cannot grant catalog identity. */
export function candidateFromPoi(poi: SearchPlace, catalog: Attraction[], targetStopId: string): PointCandidate | null {
  if (!finiteCoord(poi.coord) || typeof poi.name !== 'string' || !poi.name.trim() || poi.name.trim().length > 64) return null;
  if (poi.source === 'amap') return { targetStopId, name: poi.name.trim(), coord: { lat: poi.coord.lat, lng: poi.coord.lng }, source: 'POI_SEARCH' };
  const owned = poi.attractionId && catalog.find(a => a.attractionId === poi.attractionId && a.name === poi.name
    && a.lat === poi.coord.lat && a.lng === poi.coord.lng);
  return owned ? { targetStopId, name: owned.name, coord: { lat: owned.lat, lng: owned.lng }, source: 'LIBRARY', attractionId: owned.attractionId } : null;
}

/** Local editor transaction: it knows no HTTP API until the explicit apply callback. */
export class RouteStopEditSession {
  readonly scopeKey: string;
  readonly prefId: string;
  readonly editSessionId = newId();
  draft: DraftStop[];
  targetStopId: string;
  candidate: PointCandidate | null = null;
  error: string | null = null;
  applying = false;
  waypointMode: WaypointMode | null;
  private closed = false;
  private revision = 0;
  private lifecycle = 0;
  private requestSeq = 0;
  get revisionKey() { return `${this.editSessionId}:${this.targetStopId}:${this.revision}`; }

  constructor(preference: Pick<Preference, 'prefId' | 'routeStops' | 'origin' | 'destination' | 'waypointMode'>, scopeKey: string) {
    this.scopeKey = scopeKey;
    this.prefId = preference.prefId ?? '';
    const mode = preference.waypointMode === undefined ? 'MANUAL' : preference.waypointMode;
    this.waypointMode = isWaypointMode(mode) ? mode : null;
    this.draft = preference.routeStops?.length ? preference.routeStops.map(stop => toDraft(stop.role, stop.name, stop))
      : [toDraft('ORIGIN', preference.origin ?? ''), toDraft('DESTINATION', preference.destination ?? '')];
    this.targetStopId = this.draft[0]!.stopId;
  }
  private editable() { return !this.closed && !this.applying; }
  setMode(value: unknown): boolean {
    if (!this.editable() || !isWaypointMode(value)) return false;
    this.waypointMode = value; this.changed(); return true;
  }
  invalidatePending() { this.requestSeq++; this.candidate = null; }
  private changed() { this.revision++; this.invalidatePending(); this.error = null; }
  selectTarget(stopId: string): boolean {
    if (!this.editable() || !this.draft.some(stop => stop.stopId === stopId)) return false;
    this.targetStopId = stopId; this.invalidatePending(); return true;
  }
  startRequest(): SelectionTicket {
    return { scopeKey: this.scopeKey, prefId: this.prefId, editSessionId: this.editSessionId,
      targetStopId: this.targetStopId, requestSeq: ++this.requestSeq, revision: this.revision };
  }
  matches(ticket: SelectionTicket): boolean {
    return !this.closed && ticket.scopeKey === this.scopeKey && ticket.prefId === this.prefId
      && ticket.editSessionId === this.editSessionId && ticket.targetStopId === this.targetStopId
      && ticket.requestSeq === this.requestSeq && ticket.revision === this.revision
      && this.draft.some(stop => stop.stopId === ticket.targetStopId);
  }
  offer(candidate: PointCandidate, ticket: SelectionTicket): boolean {
    if (!this.editable() || !this.matches(ticket) || candidate.targetStopId !== ticket.targetStopId
      || !finiteCoord(candidate.coord) || !candidate.name.trim() || candidate.name.trim().length > 64
      || !['LIBRARY', 'POI_SEARCH', 'MAP_PICK', 'MY_LOCATION', 'USER_TEXT'].includes(candidate.source)
      || (candidate.source === 'LIBRARY' && !candidate.attractionId)) return false;
    this.candidate = { targetStopId: candidate.targetStopId, name: candidate.name.trim(),
      coord: { lat: candidate.coord.lat, lng: candidate.coord.lng }, source: candidate.source,
      ...(candidate.source === 'LIBRARY' ? { attractionId: candidate.attractionId } : {}) };
    return true;
  }
  confirmCandidate(): boolean {
    const c = this.candidate;
    if (!this.editable() || !c || c.targetStopId !== this.targetStopId || !this.draft.some(stop => stop.stopId === c.targetStopId)) return false;
    this.draft = this.draft.map(stop => stop.stopId === c.targetStopId ? { ...stop, name: c.name,
      lat: String(c.coord.lat), lng: String(c.coord.lng), source: c.source,
      attractionId: c.source === 'LIBRARY' ? c.attractionId : undefined } : stop);
    this.changed(); return true;
  }
  update(stopId: string, field: 'name' | 'lat' | 'lng' | 'stayMinutes' | 'note', value: string): boolean {
    if (!this.editable()) return false;
    const found = this.draft.some(stop => stop.stopId === stopId);
    if (!found) return false;
    this.draft = this.draft.map(stop => stop.stopId !== stopId ? stop : { ...stop, [field]: value,
      ...((field === 'lat' || field === 'lng' || (field === 'name' && stop.source === 'LIBRARY'))
        ? { source: 'USER_TEXT' as const, attractionId: undefined } : {}) });
    this.changed(); return true;
  }
  addWaypoint(): string | null {
    if (!this.editable() || this.draft.length >= 7) return null;
    const stop = toDraft('WAYPOINT');
    this.draft = [...this.draft.slice(0, -1), stop, this.draft[this.draft.length - 1]!];
    this.targetStopId = stop.stopId; this.changed(); return stop.stopId;
  }
  remove(stopId: string): boolean {
    if (!this.editable() || !this.draft.some(stop => stop.stopId === stopId && stop.role === 'WAYPOINT')) return false;
    this.draft = this.draft.filter(stop => stop.stopId !== stopId);
    if (this.targetStopId === stopId) this.targetStopId = this.draft[0]!.stopId;
    this.changed(); return true;
  }
  move(stopId: string, toStopId: string): boolean {
    if (!this.editable()) return false;
    const from = this.draft.findIndex(stop => stop.stopId === stopId), to = this.draft.findIndex(stop => stop.stopId === toStopId);
    if (from <= 0 || to <= 0 || from >= this.draft.length - 1 || to >= this.draft.length - 1 || from === to) return false;
    const next = [...this.draft], moved = next.splice(from, 1)[0]!; next.splice(to, 0, moved);
    this.draft = next; this.changed(); return true;
  }
  toStops(attractions: Attraction[] = []): RouteStop[] | null {
    if (!this.waypointMode) { this.error = '未知途经模式，请升级客户端后核对条件。'; return null; }
    if (this.draft.some(stop => !stop.lat.trim() || !stop.lng.trim())) {
      this.error = '请补全每个地点的经纬度坐标；未解析地点仍是草稿。'; return null;
    }
    const stops: RouteStop[] = this.draft.map(stop => ({ stopId: stop.stopId, role: stop.role, name: stop.name.trim(),
      coord: { lat: Number(stop.lat), lng: Number(stop.lng) }, system: 'GCJ02', source: stop.source, verified: false,
      ...(stop.source === 'LIBRARY' ? { attractionId: stop.attractionId } : {}),
      stayMinutes: stop.stayMinutes.trim() ? Number(stop.stayMinutes) : NaN, ...(stop.note ? { note: stop.note } : {}) }));
    this.error = routeStopsBlockReason(stops, attractions);
    return this.error ? null : stops;
  }
  async apply(attractions: Attraction[], submit: (stops: RouteStop[], mode: WaypointMode) => Promise<boolean>): Promise<boolean> {
    if (!this.editable()) return false;
    const stops = this.toStops(attractions); if (!stops) return false;
    const revision = this.revision, lifecycle = this.lifecycle; this.applying = true;
    try {
      const saved = await submit(stops, this.waypointMode!);
      if (this.closed || revision !== this.revision || lifecycle !== this.lifecycle) return false;
      if (!saved) this.error = '路线点未保存，已保留本次编辑，请检查提示后重试。';
      return saved;
    } catch {
      if (!this.closed) this.error = '路线点保存失败，已保留本次编辑，请检查提示后重试。';
      return false;
    } finally { this.applying = false; }
  }
  activate() { if (this.closed) { this.closed = false; this.invalidatePending(); } }
  close() { this.closed = true; this.lifecycle++; this.invalidatePending(); }
}
