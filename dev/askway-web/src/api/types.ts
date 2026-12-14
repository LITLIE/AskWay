/**
 * api/types.ts —— 与后端共享的类型（系统设计 §5.1）
 *
 * 与 `askway-server/src/shared/types.ts` 保持一致（T04 手工同步）。
 * 约定：所有时间字符串为 ISO8601；坐标为 GCJ-02。
 */

// ============ 状态枚举（§5.1） ============
export type FieldState = 'MISSING' | 'PENDING' | 'CONFIRMED' | 'CONFLICT';
export type PrefStatus = 'DRAFT' | 'CONFIRMED';
export type TripStatus = 'DRAFT' | 'CONFIRMED' | 'READ';
export const TRAVEL_MODES = ['WALK', 'BIKE', 'BUS', 'DRIVE', 'TAXI'] as const;
export type TravelMode = (typeof TRAVEL_MODES)[number];
export const DEFAULT_TRAVEL_MODES: TravelMode[] = ['WALK', 'BIKE', 'BUS'];
export const TRAVEL_MODE_DETAILS: Record<TravelMode, { label: string; scenario: string }> = {
  WALK: { label: '步行', scenario: '适合短距离游览，请留意步行上限' },
  BIKE: { label: '骑行', scenario: '适合中短距离，需核实车辆和骑行条件' },
  BUS: { label: '巴士', scenario: '适合公共交通出行，需留意班次与接驳步行' },
  DRIVE: { label: '驾车', scenario: '适合自驾，需考虑停车；油费与停车费待核实' },
  TAXI: { label: '打车', scenario: '适合按车出行，费用按车计；需考虑人数与行李' },
};
export type BudgetScope = 'PER_PERSON' | 'PER_GROUP';
export type CoordSystem = 'GCJ02';
export type VerifyStatus = 'UNVERIFIED' | 'VERIFIED';
export type InfoState = 'KNOWN' | 'UNKNOWN';
export type ResultSource = 'amap' | 'estimate';
export type SolveStatus = 'OK' | 'NO_FEASIBLE' | 'TIMEOUT_WITH_CANDIDATE' | 'TIMEOUT_NO_CANDIDATE';

// ============ 统一响应（§5.2） ============
export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T | null;
}

// ============ 领域类型 ============
export interface Coord {
  lat: number;
  lng: number;
}

export interface RoutePoint {
  stopId?: string;
  name: string;
  coord: Coord;
  attractionId?: string;
}

export type WaypointMode = 'MANUAL' | 'AUTO' | 'MIXED';
export interface RouteStop extends RoutePoint {
  stopId: string;
  role: 'ORIGIN' | 'WAYPOINT' | 'DESTINATION';
  system: 'GCJ02';
  source: 'LIBRARY' | 'POI_SEARCH' | 'MAP_PICK' | 'MY_LOCATION' | 'USER_TEXT';
  verified: false;
  stayMinutes?: number;
  note?: string;
}
export interface WaypointSuggestion {
  suggestionId: string;
  stop: RouteStop;
  afterStopId: string;
  beforeStopId: string;
  stageIndex: number;
  reason: string;
  /** Total plan duration difference from a complete trial; not a straight-line detour estimate. */
  deltaMinutes: number;
  estimated: boolean;
  warnings: string[];
}
export type WaypointSuggestionReason = 'LIMIT_REACHED' | 'NO_CANDIDATE' | 'CONSTRAINT_CONFLICT' | 'TIMEOUT';
export interface WaypointSuggestionSet {
  suggestionSetId: string;
  conditionKey: string;
  basePlanKey: string;
  expiresAt: string;
  items: WaypointSuggestion[];
  complete: boolean;
  reasons: WaypointSuggestionReason[];
  coarseCandidates: number;
  attemptedTrials: number;
}
export interface WaypointSuggestionSelection { suggestionSetId: string; suggestionId: string }
export interface StayEvent {
  stopId: string;
  stageIndex: number;
  stayMinutes: number;
  plannedArrive: string | null;
  plannedLeave: string | null;
}

export type GeometryQuality = 'FULL' | 'PARTIAL' | 'NONE';
export type GeometryGapReason = 'MISSING_POLYLINE' | 'INVALID_COORDINATE' | 'DISCONNECTED_STEPS' | 'INSUFFICIENT_POINTS' | 'UNSUPPORTED_COMPONENT';
export type RouteDegradationReason = 'UNCONFIGURED' | 'TIMEOUT' | 'NO_RESULT' | 'GEOMETRY_GAP' | 'PARSE_FAILED' | 'NETWORK_ERROR' | 'INVALID_KEY' | 'OFFLINE_GEOMETRY';
export type Maneuver = 'STRAIGHT' | 'LEFT' | 'RIGHT' | 'KEEP_LEFT' | 'KEEP_RIGHT' | 'UTURN' | 'MERGE' | 'ENTER_MAIN_ROAD' | 'ENTER_SIDE_ROAD' | 'ROUNDABOUT' | 'ARRIVE' | 'UNKNOWN';
export interface RouteGeometrySegment { points: Coord[]; stepIndexes: number[] }
export interface RouteGeometryGap { from: Coord; to: Coord; reason: GeometryGapReason; stepIndex?: number }
export interface RouteInstruction {
  instruction: string; road: string; roadName?: string; maneuver?: Maneuver;
  distanceMeters: number; durationSeconds: number;
}
export interface TransitLine { name: string; departureStop: string; arrivalStop: string; viaStops: number }
export interface RouteFare { amount?: number; state?: InfoState; scope: BudgetScope; source: ResultSource }
export interface RouteOption {
  routeId?: string;
  label?: string;
  roadSummary?: string;
  mode: TravelMode;
  seconds: number;
  meters: number;
  source: ResultSource;
  geometryQuality?: GeometryQuality;
  geometrySegments?: RouteGeometrySegment[];
  gaps?: RouteGeometryGap[];
  degradationReason?: RouteDegradationReason;
  polyline?: string;
  walkingMeters?: number;
  fare?: RouteFare;
  steps?: RouteInstruction[];
  transitLines?: TransitLine[];
  queriedAt?: string;
  /** UTC request departure for BUS queries; server metadata, separate from provider fields. */
  queryDepart?: string;
  noMovement?: boolean;
}
export interface RouteAlternative extends RouteOption { routeId: string; label: string }
export interface RouteSelection { legSeq: number; routeId: string }
export interface TripLeg extends RouteOption {
  stageIndex?: number;
  fromStopId?: string;
  toStopId?: string;
  /** Explicitly chosen by the traveler; unmatched recommendations cannot replace it automatically. */
  userSelected?: boolean;
  seq: number;
  from: RoutePoint;
  to: RoutePoint;
  plannedDepart: string;
  plannedArrive: string;
  warnings?: string[];
  alternatives?: RouteAlternative[];
}

export interface JourneyView {
  routeStops?: RouteStop[] | null;
  waypointMode?: WaypointMode;
  stayEvents?: StayEvent[];
  origin?: RoutePoint;
  destination?: RoutePoint;
  legs?: TripLeg[];
  routeComplete?: boolean;
  timeZone?: 'Asia/Shanghai';
}

export interface User {
  userId: string;
  account: string;
  nickname: string;
  createdAt: string;
}

/** 条件集（偏好）。 */
export interface Preference {
  routeStops?: RouteStop[] | null;
  waypointMode?: WaypointMode;
  prefId: string;
  userId: string;
  tripDate: string | null;
  departTime: string | null;
  durationLimit: number | null;
  origin: string | null;
  destination: string | null;
  budgetScope: BudgetScope | null;
  budgetAmount: number | null;
  partySize: number | null;
  walkLimit: number | null;
  mustVisit: string[];
  avoidVisit: string[];
  petNeed: boolean;
  allowedModes?: TravelMode[];
  fieldNotes?: Record<string, string>;
  fieldStates: Record<string, FieldState>;
  status: PrefStatus;
  createdAt: string;
  updatedAt: string;
}

/** 条件冲突。 */
export interface Conflict {
  code: string;
  message: string;
  fields: string[];
}

/** 条件视图（条件集 + 缺失 + 冲突）。 */
export interface ConditionView {
  preference: Preference;
  missing: string[];
  conflicts: Conflict[];
}

/** 景点。 */
export interface Attraction {
  attractionId: string;
  name: string;
  type: string | null;
  lat: number;
  lng: number;
  coordSystem: CoordSystem;
  stayDurationMin: number;
  openInfo: { state: InfoState; text: string; windows?: { start: string; end: string; days?: number[] }[]; closedDates?: string[] };
  feeInfo: { state: InfoState; amount: number; text: string; scope?: BudgetScope };
  petPolicy?: 'ALLOWED' | 'FORBIDDEN' | 'UNKNOWN';
  coastlineSide: string | null;
  shadeNearby: boolean;
  safetyNote: string;
  busReachable: boolean;
  busSchedule: { known: boolean; text: string };
  verifyStatus: VerifyStatus;
  sourceRefs: string[];
}

/** 讲解内容。 */
export interface GuideContent {
  contentId: string;
  attractionId: string;
  text: string;
  audioUrl: string;
  triggerRadius: number;
  sourceRefs: string[];
}

/** 规划后的活动项。 */
export interface PlannedActivity {
  stageIndex?: number;
  seq: number;
  attractionId: string;
  attractionName: string;
  plannedArrive: string | null;
  plannedLeave: string | null;
  stayDurationMin: number;
  estFee: number;
  legRouteTime: number;
  legMode: TravelMode;
  legMeters: number;
  legSource: ResultSource;
  reason: string;
  waitMinutes?: number;
  feeState?: InfoState;
  notices?: string[];
}

/** 单条校验违规。 */
export interface Violation {
  code: string;
  message: string;
  field: string;
}

/** 校验指标（独立重算）。 */
export interface ValidationMetrics {
  totalMinutes: number;
  totalFee: number;
  walkMeters: number;
  busFee: number;
  mustVisitMissing: string[];
  avoidVisitHit: string[];
}

/** 校验结果。 */
export interface ValidationResult {
  passed: boolean;
  violations: Violation[];
  metrics: ValidationMetrics;
  uncertainties?: Violation[];
  verdict?: 'FEASIBLE' | 'ESTIMATED' | 'INFEASIBLE';
}

/** 行程汇总。 */
export interface ItinerarySummary {
  totalMinutes: number;
  totalFee: number;
  walkMeters: number;
  /** False when transit connection walking is still unknown; legacy BUS summaries are incomplete. */
  walkComplete?: boolean;
  spotCount: number;
  travelModes: TravelMode[];
  feeComplete?: boolean;
  timeZone?: 'Asia/Shanghai';
}

/** 取舍解释。 */
export interface Explanation {
  attractionId: string;
  name: string;
  included: boolean;
  reason: string;
}

/** 行程生成结果。 */
export interface Itinerary extends JourneyView {
  alongRouteContext?: AlongRouteContext;
  /** Short-lived server proof bound to this exact displayed plan and conditions. Memory only. */
  planReceipt?: string;
  status: SolveStatus;
  activities: PlannedActivity[];
  summary: ItinerarySummary;
  explanations: Explanation[];
  warnings: string[];
  estimated: boolean;
  adjustments: string[];
  validation: ValidationResult;
}

/** 行程版本。 */
export interface TripVersion {
  versionId: string;
  userId: string;
  versionNo: number;
  status: TripStatus;
  summary: Record<string, unknown>;
  confirmedPrefSnapshot: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

/** 行程活动（读取视图，含景点名与坐标）。 */
export interface TripActivityView {
  stageIndex?: number;
  activityId: string;
  seq: number;
  attractionId: string;
  attractionName: string;
  lat: number;
  lng: number;
  plannedArrive: string | null;
  plannedLeave: string | null;
  stayDurationMin: number;
  estFee: number;
  legRouteTime: number;
  legMode: TravelMode;
  reason: string;
  legMeters?: number;
  legSource?: ResultSource;
  waitMinutes?: number;
  feeState?: InfoState;
  notices?: string[];
}

/** 行程详情。 */
export interface TripDetail extends JourneyView {
  alongRouteContext?: AlongRouteContext;
  version: TripVersion;
  activities: TripActivityView[];
  warnings?: string[];
  validation?: ValidationResult;
  onlineStatus?: 'available' | 'unavailable';
  onlineJourney?: JourneyView & { activities: TripActivityView[]; summary: ItinerarySummary; validation: ValidationResult; warnings: string[]; queriedAt: string };
}

/** 保存结果。 */
export interface SaveResult {
  status: 'SAVED';
  versionId: string;
  versionNo: number;
  created: boolean;
  warnings?: string[];
}

export interface SaveReview {
  status: 'REVIEW_REQUIRED';
  refreshedPlan: Itinerary;
  changes: string[];
  canSave: boolean;
  reviewToken?: string;
}

export type SaveResponse = SaveResult | SaveReview;

/** 重算结果。 */
export interface RecomputeResult {
  alongRouteContext?: AlongRouteContext;
  before: Itinerary;
  after: Itinerary;
  changes: string[];
  beforePreference?: Preference;
  afterPreference?: Preference;
  undoToken?: string;
  proposalToken?: string;
  planReceipt?: string;
}

export interface AdoptResult {
  alongRouteContext?: AlongRouteContext;
  after: Itinerary;
  afterPreference: Preference;
  planReceipt: string;
  undoToken: string;
}

/** 对话回复。 */
export interface DialogReply {
  preference: Preference;
  fieldStates: Record<string, FieldState>;
  missing: string[];
  conflicts: Conflict[];
  messages: string[];
  source: 'model' | 'rules' | 'hybrid';
  /** 实际命中的模型名（source!=='rules' 时给出）。 */
  modelUsed?: string;
  /** 自称必去/不去但景点库无对应的原始提及词（后端会以追问话术呈现）。 */
  unmatched?: { mustVisit: string[]; avoidVisit: string[] };
}

/** 健康检查。 */
export interface HealthData {
  status: string;
  service: string;
  version: string;
  nodeEnv: string;
  mapProvider: string;
  modelAvailable?: boolean;
  timestamp: string;
}

/** 前端聊天消息。 */
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  at: string;
  /** 展示样式提示。 */
  tone?: 'normal' | 'error' | 'conflict' | 'success';
}
export interface PlanningMessageRecord {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}
export interface PlanningDraft {
  journeyId: string;
  title: string;
  condition: ConditionView;
  messages: PlanningMessageRecord[];
  messagesTotal: number;
  messagesHasMore: boolean;
  messagesBefore?: number;
}
/** Keyword results are session memory; only a selected fact may be projected into RouteStop. */
export interface MapPoi {
  id: string; name: string; type: string; coord: Coord; address: string; tel: string; rating: string; openTime: string;
  source: 'amap' | 'estimate'; attractionId?: string;
}
export interface MapPoiResponse {
  total: number; items: MapPoi[]; searchStatus: 'ONLINE' | 'LOCAL' | 'DEGRADED'; reasonCode?: string;
}

/** Online-only query reference. Excluded from preferences, saved versions and offline snapshots. */
export interface AlongRouteContext { contextId:string; geometryRevision:string; expiresAt:string }
/** One explicit version-reference event. Opaque authorization is local memory only. */
export interface AlongRouteRefreshIntent {intentToken:string;expiresAt:string}
export type PoiCategory = 'SCENIC'|'PARK'|'SHOPPING'|'FOOD';
export interface AlongRoutePoi {
  id:string; name:string; category:PoiCategory; typecode:string; coord:Coord; distanceToRouteMeters:number;
  positions:{legSeq:number;segmentIndex:number;offsetMeters:number}[];
  source:'amap'|'owned'; attractionId?:string; rating?:number; summary?:string;
}
export interface AlongRoutePoiResult {
  contextId:string;geometryRevision:string;status:'READY'|'PARTIAL'|'UNAVAILABLE';items:AlongRoutePoi[];
  coverage:{complete:boolean;candidateSamples:number;selectedSamples:number;attemptedRequests:number;succeededRequests:number;failedRequests:number;cacheHitSamples:number;incompleteLegSeqs:number[];reasons:string[]};
}
