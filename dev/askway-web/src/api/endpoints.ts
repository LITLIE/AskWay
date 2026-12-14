/**
 * api/endpoints.ts —— 后端接口的类型化封装（与 T03 报告 §8 契约一致）
 *
 * 所有函数直接返回解包后的 data；失败抛 ApiError（含中文可读 message）。
 */

import { api } from './client';
import type {
  Attraction,
  ConditionView,
  DialogReply,
  GuideContent,
  HealthData,
  Itinerary,
  RecomputeResult,
  SaveResponse,
  AdoptResult,
  TripDetail,
  TripVersion,
  User,
  Coord,
  RouteOption,
  RouteAlternative,
  RouteSelection,
  TravelMode,
  MapPoiResponse,
  AlongRouteContext, AlongRoutePoiResult, AlongRouteRefreshIntent,
  WaypointSuggestionSet, WaypointSuggestionSelection,
  PlanningDraft,
} from './types';

// ============ 认证 ============
export interface AuthResult {
  token: string;
  userId: string;
  account: string;
  nickname?: string;
}

/** 注册。 */
export function register(account: string, password: string, nickname: string): Promise<AuthResult> {
  return api.post<AuthResult>('/api/auth/register', { account, password, nickname });
}

/** 登录。 */
export function login(account: string, password: string): Promise<AuthResult> {
  return api.post<AuthResult>('/api/auth/login', { account, password });
}

/** 当前用户。 */
export function getMe(): Promise<User> {
  return api.get<User>('/api/auth/me');
}

// ============ 健康/地图诊断 ============
export function checkHealth(): Promise<HealthData> {
  return api.get<HealthData>('/api/health');
}

export interface MapStatus {
  provider: string;
  configured: string;
  online: boolean;
  hasKey: boolean;
  cache?: { route: number; geocode: number; poi: number } | null;
}

export function getMapStatus(): Promise<MapStatus> {
  return api.get<MapStatus>('/api/map/status');
}

export function searchPlaces(keyword: string, options?: { signal?: AbortSignal }): Promise<MapPoiResponse> {
  return api.post<MapPoiResponse>('/api/map/poi', { keyword, region: '珠海' }, options);
}

export function queryRouteGeometry(payload: {from:Coord;to:Coord;mode:TravelMode;strategy?:'normal'|'fast'|'cheap';alternatives?:1|2|3;tripDate?:string;departTime?:string;alongRouteContextId?:string},options?:{signal?:AbortSignal}): Promise<RouteOption & {alternatives?:RouteAlternative[];alongRouteContext?:AlongRouteContext}> {
  return api.post('/api/map/route',payload,options);
}

// ============ 内容 ============
export interface ListResult<T> {
  total: number;
  items: T[];
}

export function listAttractions(): Promise<ListResult<Attraction>> {
  return api.get<ListResult<Attraction>>('/api/attractions');
}

export function listGuides(): Promise<ListResult<GuideContent>> {
  return api.get<ListResult<GuideContent>>('/api/guides');
}

// ============ 条件 ============
export function getCondition(): Promise<ConditionView> {
  return api.get<ConditionView>('/api/condition');
}

export function getPlanningDraft(options: { limit?: number; before?: number } = {}): Promise<PlanningDraft> {
  const query = new URLSearchParams();
  if (options.limit !== undefined) query.set('limit', String(options.limit));
  if (options.before !== undefined) query.set('before', String(options.before));
  return api.get<PlanningDraft>(`/api/planning/draft${query.size ? `?${query}` : ''}`);
}

export function patchCondition(patch: Record<string, unknown>): Promise<ConditionView> {
  return api.patch<ConditionView>('/api/condition', patch);
}

export function mergeField(field: string, value: unknown): Promise<ConditionView> {
  return api.post<ConditionView>('/api/condition/merge', { field, value });
}

export function confirmCondition(): Promise<ConditionView> {
  return api.post<ConditionView>('/api/condition/confirm', {});
}

// ============ 对话 ============
export function sendDialogMessage(text: string, options?: { signal?: AbortSignal }): Promise<DialogReply> {
  return api.post<DialogReply>('/api/dialog/message', { text }, options);
}

export function editDialogField(field: string, value: unknown): Promise<DialogReply> {
  return api.post<DialogReply>('/api/dialog/field', { field, value });
}

// ============ 规划 ============
export function generateItinerary(): Promise<Itinerary> {
  return api.post<Itinerary>('/api/plan/generate', {});
}

export interface RecomputeOverrides {
  waypointSuggestion?: WaypointSuggestionSelection;
  addMust?: string[];
  addAvoid?: string[];
  removeAvoid?: string[];
  removeMust?: string[];
  replace?: { fromAttractionId: string; toAttractionId: string };
  routeSelection?: RouteSelection;
  routeSelections?: RouteSelection[];
  routeRefresh?: { legSeq: number };
}

/** Read-only recommendation side channel; cancellation never owns the save/adopt busy gate. */
export function queryWaypointSuggestions(payload: { basePlanReceipt: string }, options?: { signal?: AbortSignal }): Promise<WaypointSuggestionSet> {
  return api.post('/api/plan/waypoint-suggestions', payload, options);
}

export function recomputeItinerary(overrides: RecomputeOverrides & { basePlanReceipt: string }, options?: { signal?: AbortSignal }): Promise<RecomputeResult> {
  return api.post<RecomputeResult>('/api/plan/recompute', overrides, options);
}

export function adoptAdjustment(proposalToken: string, alongRouteContextId?: string): Promise<AdoptResult> {
  return api.post<AdoptResult>('/api/plan/adopt', { proposalToken, ...(alongRouteContextId ? {alongRouteContextId} : {}) });
}

export function undoRecompute(payload: { undoToken: string; basePlanReceipt: string; alongRouteContextId?:string }): Promise<RecomputeResult> {
  return api.post<RecomputeResult>('/api/plan/undo', payload);
}

// ============ 行程 ============
export type SaveTripPayload = ({ planReceipt: string; reviewToken?: never } | { reviewToken: string; planReceipt?: never }) & {
  expectedVersionNo?: number;
}

export function saveTrip(payload: SaveTripPayload): Promise<SaveResponse> {
  return api.post<SaveResponse>('/api/trips/save', payload);
}

export function getLatestTrip(refreshRoute = false): Promise<TripDetail> {
  return api.get<TripDetail>(`/api/trips/latest${refreshRoute ? '?refreshRoute=true' : ''}`);
}

export function listTrips(): Promise<ListResult<TripVersion>> {
  return api.get<ListResult<TripVersion>>('/api/trips');
}

export function getTripById(versionId: string, refreshRoute = false, alongRouteRefreshIntent?:string): Promise<TripDetail> {
  const query=refreshRoute?new URLSearchParams({refreshRoute:'true',...(alongRouteRefreshIntent?{alongRouteRefreshIntent}:{})}).toString():'';
  return api.get<TripDetail>(`/api/trips/${encodeURIComponent(versionId)}${query?'?'+query:''}`);
}

export function prepareAlongRouteRefreshIntent(versionId:string):Promise<AlongRouteRefreshIntent> {
  return api.post(`/api/trips/${encodeURIComponent(versionId)}/along-route-refresh-intent`,{});
}

export function queryAlongRoutePois(context: Pick<AlongRouteContext,'contextId'|'geometryRevision'>):Promise<AlongRoutePoiResult> {
  return api.post('/api/map/along-route-poi',{contextId:context.contextId,geometryRevision:context.geometryRevision});
}

export function applyEditorialRoute(id:string,payload:{expectedPrefId:string;expectedUpdatedAt:string;clientRequestId:string;stops:{attractionId:string;stayMinutes:number}[]}):Promise<ConditionView>{return api.post('/api/discover/'+encodeURIComponent(id)+'/apply',payload);}

export function newPlanningDraft(expectedPrefId:string):Promise<PlanningDraft>{return api.post('/api/planning/new',{expectedPrefId});}
