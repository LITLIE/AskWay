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
export type TravelMode = 'WALK' | 'BIKE' | 'BUS';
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
  name: string;
  coord: Coord;
  attractionId?: string;
}

export interface TripLeg {
  seq: number;
  from: RoutePoint;
  to: RoutePoint;
  mode: TravelMode;
  seconds: number;
  meters: number;
  source: ResultSource;
  plannedDepart: string;
  plannedArrive: string;
  polyline?: string;
  warnings?: string[];
  walkingMeters?: number;
  fare?: { amount: number; scope: BudgetScope; source: ResultSource };
  steps?: { instruction: string; road: string; distanceMeters: number; durationSeconds: number }[];
  transitLines?: { name: string; departureStop: string; arrivalStop: string; viaStops: number }[];
  queriedAt?: string;
}

export interface JourneyView {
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
