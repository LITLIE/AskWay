import type { WaypointMode, WaypointSuggestion, WaypointSuggestionSelection, WaypointSuggestionSet } from '../../api/types';

export const WAYPOINT_MODE_LABELS: Record<WaypointMode, string> = { MANUAL: '手动', AUTO: '自动建议', MIXED: '混合' };
export const WAYPOINT_MODE_DESCRIPTIONS: Record<WaypointMode, string> = {
  MANUAL: '按你确认的路线点顺序出行。',
  AUTO: '在起终点与已确认路线点之间推荐0–3个自有地点；逐项查看调整后再采用。',
  MIXED: '保留你设置的途经点与顺序，建议会标明插入哪个相邻锚点区间；逐项采用。',
};
export function isWaypointMode(value: unknown): value is WaypointMode { return value === 'MANUAL' || value === 'AUTO' || value === 'MIXED'; }

export interface WaypointSuggestionIdentity {
  ownerEpoch: number;
  /** Local planning identity plus the authoritative condition revision; opaque server keys stay in the set. */
  conditionKey: string;
  basePlanReceipt: string;
  mode: WaypointMode;
}
export interface WaypointSuggestionState {
  status: 'IDLE' | 'LOADING' | 'READY' | 'UNAVAILABLE' | 'DISMISSED';
  result: WaypointSuggestionSet | null;
  error: string | null;
}
type Fetcher = (payload: { basePlanReceipt: string }, options: { signal: AbortSignal }) => Promise<WaypointSuggestionSet>;
const failure = '建议暂不可用或已失效，请重新查看；当前路线仍可使用。';
const id = (value: unknown) => typeof value === 'string' && value.trim().length > 0 && value.length <= 128;
const text = (value: unknown, max: number) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const finiteCoord = (coord: WaypointSuggestion['stop']['coord']) => coord && Number.isFinite(coord.lat) && Number.isFinite(coord.lng) && Math.abs(coord.lat) <= 90 && Math.abs(coord.lng) <= 180;

/** Strict projection keeps recommendations ephemeral and drops transport fields outside the contract. */
export function normalizeWaypointSuggestions(value: WaypointSuggestionSet): WaypointSuggestionSet {
  if (!value || !id(value.suggestionSetId) || !id(value.conditionKey) || !id(value.basePlanKey) || !(Date.parse(value.expiresAt) > Date.now()) ||
    !Array.isArray(value.items) || value.items.length > 3 || typeof value.complete !== 'boolean' || !Array.isArray(value.reasons) ||
    value.reasons.some(reason => !['LIMIT_REACHED', 'NO_CANDIDATE', 'CONSTRAINT_CONFLICT', 'TIMEOUT'].includes(reason)) ||
    !Number.isInteger(value.coarseCandidates) || value.coarseCandidates < 0 || value.coarseCandidates > 12 ||
    !Number.isInteger(value.attemptedTrials) || value.attemptedTrials < 0 || value.attemptedTrials > 3) throw new Error(failure);
  const suggestionIds = new Set<string>(), stopIds = new Set<string>();
  const items = value.items.map(item => {
    const stop = item?.stop;
    if (!item || !id(item.suggestionId) || suggestionIds.has(item.suggestionId) || !id(item.afterStopId) || !id(item.beforeStopId) || item.afterStopId === item.beforeStopId ||
      !Number.isInteger(item.stageIndex) || item.stageIndex < 0 || item.stageIndex > 5 || !text(item.reason, 256) || !Number.isFinite(item.deltaMinutes) || typeof item.estimated !== 'boolean' ||
      !Array.isArray(item.warnings) || item.warnings.length > 32 || item.warnings.some(warning => !text(warning, 512)) ||
      !stop || !id(stop.stopId) || stop.stopId.length > 64 || stopIds.has(stop.stopId) || !text(stop.name, 64) || stop.role !== 'WAYPOINT' || stop.system !== 'GCJ02' ||
      stop.source !== 'LIBRARY' || stop.verified !== false || !id(stop.attractionId) || !finiteCoord(stop.coord) || (stop.stayMinutes ?? 0) !== 0 ||
      (stop.note !== undefined && (typeof stop.note !== 'string' || stop.note.length > 256))) throw new Error(failure);
    suggestionIds.add(item.suggestionId); stopIds.add(stop.stopId);
    return { suggestionId: item.suggestionId, afterStopId: item.afterStopId, beforeStopId: item.beforeStopId, stageIndex: item.stageIndex,
      reason: item.reason, deltaMinutes: item.deltaMinutes, estimated: item.estimated, warnings: [...item.warnings],
      stop: { stopId: stop.stopId, role: 'WAYPOINT' as const, name: stop.name, coord: { lat: stop.coord.lat, lng: stop.coord.lng }, system: 'GCJ02' as const,
        source: 'LIBRARY' as const, verified: false as const, attractionId: stop.attractionId, stayMinutes: 0, ...(stop.note ? { note: stop.note } : {}) } };
  });
  return { suggestionSetId: value.suggestionSetId, conditionKey: value.conditionKey, basePlanKey: value.basePlanKey, expiresAt: value.expiresAt,
    items, complete: value.complete, reasons: [...value.reasons], coarseCandidates: value.coarseCandidates, attemptedTrials: value.attemptedTrials };
}

/** One bounded query per identity, owned by AppProvider memory, never by page lifetime or storage. */
export class WaypointSuggestionController {
  state: WaypointSuggestionState = { status: 'IDLE', result: null, error: null };
  private identity: WaypointSuggestionIdentity | null = null;
  private generation = 0;
  private flight: { controller: AbortController; promise: Promise<boolean> } | null = null;
  constructor(private notify: (state: WaypointSuggestionState) => void = () => {}) {}
  private publish(state: WaypointSuggestionState) { this.state = state; this.notify(state); }
  bind(identity: WaypointSuggestionIdentity | null) {
    const same = identity && this.identity && identity.ownerEpoch === this.identity.ownerEpoch && identity.conditionKey === this.identity.conditionKey &&
      identity.basePlanReceipt === this.identity.basePlanReceipt && identity.mode === this.identity.mode;
    if (same || (!identity && !this.identity)) return;
    this.invalidate(); this.identity = identity ? { ...identity } : null;
  }
  cancelQuery() { this.generation++; const flight = this.flight; this.flight = null; flight?.controller.abort(); }
  invalidate() { this.cancelQuery(); this.identity = null; this.publish({ status: 'IDLE', result: null, error: null }); }
  dismiss() { this.cancelQuery(); this.publish({ status: 'DISMISSED', result: null, error: null }); }
  remove(suggestionId: string): boolean {
    const result = this.state.result;
    if (!result?.items.some(item => item.suggestionId === suggestionId)) return false;
    this.cancelQuery(); const items = result.items.filter(item => item.suggestionId !== suggestionId);
    this.publish(items.length ? { ...this.state, result: { ...result, items } } : { status: 'DISMISSED', result: null, error: null }); return true;
  }
  expire() {
    if (this.state.result && !(Date.parse(this.state.result.expiresAt) > Date.now())) {
      this.cancelQuery(); this.publish({ status: 'UNAVAILABLE', result: null, error: failure });
    }
  }
  selection(suggestionId: string): WaypointSuggestionSelection | null {
    this.expire(); const result = this.state.result;
    if (!this.identity || this.identity.mode === 'MANUAL' || !result?.items.some(item => item.suggestionId === suggestionId)) return null;
    return { suggestionSetId: result.suggestionSetId, suggestionId };
  }
  load(fetcher: Fetcher, onFailure: (error: unknown) => void = () => {}): Promise<boolean> {
    if (!this.identity || this.identity.mode === 'MANUAL') return Promise.resolve(false);
    if (this.flight) return this.flight.promise;
    const identity = this.identity, generation = this.generation, controller = new AbortController();
    const current = () => identity === this.identity && generation === this.generation;
    this.publish({ status: 'LOADING', result: null, error: null });
    let timer: ReturnType<typeof setTimeout>;
    const cancelled = new Promise<never>((_resolve, reject) => controller.signal.addEventListener('abort', () => reject(new Error(failure)), { once: true }));
    const bounded = new Promise<never>((_resolve, reject) => { timer = setTimeout(() => { reject(new Error(failure)); controller.abort(); }, 6500); });
    const actual = Promise.resolve().then(() => controller.signal.aborted ? Promise.reject(new Error(failure)) : fetcher({ basePlanReceipt: identity.basePlanReceipt }, { signal: controller.signal }));
    const flight = { controller, promise: Promise.resolve(false) };
    flight.promise = Promise.race([actual, bounded, cancelled]).then(value => {
      if (!current()) return false;
      const result = normalizeWaypointSuggestions(value);
      this.publish({ status: 'READY', result, error: null }); return true;
    }).catch(error => {
      if (current()) { this.publish({ status: 'UNAVAILABLE', result: null, error: failure }); onFailure(error); }
      return false;
    }).finally(() => { clearTimeout(timer); if (this.flight === flight) this.flight = null; });
    this.flight = flight; return flight.promise;
  }
}
