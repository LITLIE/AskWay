/**
 * shared/types.ts —— 全局 TS 类型与可扩展方式注册表
 *
 * 前后端/安卓三端必须保持一致。
 */

// ============ 状态枚举（§5.1） ============
/** 条件字段状态。 */
export type FieldState = 'MISSING' | 'PENDING' | 'CONFIRMED' | 'CONFLICT';
/** 条件集整体状态。 */
export type PrefStatus = 'DRAFT' | 'CONFIRMED';
/** 行程版本状态。 */
export type TripStatus = 'DRAFT' | 'CONFIRMED' | 'READ';
/** 交通方式。 */
export const TRAVEL_MODES = ['WALK', 'BIKE', 'BUS', 'DRIVE', 'TAXI'] as const;
export type TravelMode = (typeof TRAVEL_MODES)[number];
/** Old preferences keep their original three-mode default. Extend the registry, not UI counts. */
export const DEFAULT_TRAVEL_MODES: TravelMode[] = ['WALK', 'BIKE', 'BUS'];
export const TRAVEL_MODE_DETAILS: Record<TravelMode, {label: string; scenario: string}> = {
  WALK: {label: '步行', scenario: '适合短距离游览，请留意步行上限'},
  BIKE: {label: '骑行', scenario: '适合中短距离，需核实车辆和骑行条件'},
  BUS: {label: '巴士', scenario: '适合公共交通出行，需留意班次与接驳步行'},
  DRIVE: {label: '驾车', scenario: '适合自驾，需考虑停车；油费与停车费待核实'},
  TAXI: {label: '打车', scenario: '适合按车出行，费用按车计；需考虑人数与行李'},
};
/** 预算口径。 */
export type BudgetScope = 'PER_PERSON' | 'PER_GROUP';
/** 坐标系（全项目统一 GCJ-02）。 */
export type CoordSystem = 'GCJ02';
/** 核验状态。 */
export type VerifyStatus = 'UNVERIFIED' | 'VERIFIED';
/** 开放/费用信息已知性。 */
export type InfoState = 'KNOWN' | 'UNKNOWN';

// ============ 领域类型 ============
/** 经纬度坐标（GCJ-02）。 */
export interface Coord {
  lat: number;
  lng: number;
}

export const WAYPOINT_MODES = ['MANUAL', 'AUTO', 'MIXED'] as const;
export type WaypointMode = (typeof WAYPOINT_MODES)[number];
export type RouteStopRole = 'ORIGIN' | 'WAYPOINT' | 'DESTINATION';
export type RouteStopSource = 'LIBRARY' | 'POI_SEARCH' | 'MAP_PICK' | 'MY_LOCATION' | 'USER_TEXT';
export interface RouteStop {
  stopId: string; role: RouteStopRole; name: string; coord: Coord; system: 'GCJ02';
  source: RouteStopSource; verified: false; attractionId?: string; stayMinutes: number; note?: string;
}
/** Applied user stay, after subtracting a co-located library visit at this arrival. */
export interface StopStayEvent {
  stopId: string; stageIndex: number; stayMinutes: number; plannedArrive: string | null; plannedLeave: string | null;
}
export interface RoutePoint { name: string; coord: Coord; attractionId?: string; stopId?: string }
export type GeometryQuality = 'FULL' | 'PARTIAL' | 'NONE';
export type GeometryGapReason = 'MISSING_POLYLINE' | 'INVALID_COORDINATE' | 'DISCONNECTED_STEPS' | 'INSUFFICIENT_POINTS' | 'UNSUPPORTED_COMPONENT';
export type RouteDegradationReason = 'UNCONFIGURED' | 'TIMEOUT' | 'NO_RESULT' | 'GEOMETRY_GAP' | 'PARSE_FAILED' | 'NETWORK_ERROR' | 'INVALID_KEY' | 'OFFLINE_GEOMETRY';
export type Maneuver = 'STRAIGHT' | 'LEFT' | 'RIGHT' | 'KEEP_LEFT' | 'KEEP_RIGHT' | 'UTURN' | 'MERGE' | 'ENTER_MAIN_ROAD' | 'ENTER_SIDE_ROAD' | 'ROUNDABOUT' | 'ARRIVE' | 'UNKNOWN';
/** Each segment contains only adjacent valid coordinates supplied by the provider. */
export interface RouteGeometrySegment { points: Coord[]; stepIndexes: number[] }
/** Gap endpoints use known provider coordinates or the requested endpoints, never invented points. */
export interface RouteGeometryGap { from: Coord; to: Coord; reason: GeometryGapReason; stepIndex?: number }
export interface RouteInstruction {
  instruction: string; road: string; roadName?: string; maneuver?: Maneuver;
  distanceMeters: number; durationSeconds: number;
}
export interface TransitLine { name: string; departureStop: string; arrivalStop: string; viaStops: number }
export interface RouteFare { amount?: number; state?: InfoState; scope: BudgetScope; source: 'amap' | 'estimate' }
export interface RouteOption {
  routeId?: string;
  label?: string;
  roadSummary?: string;
  mode: TravelMode;
  seconds: number;
  meters: number;
  source: 'amap' | 'estimate';
  /** Missing on a legacy/offline snapshot means NONE, never implicit FULL. */
  geometryQuality?: GeometryQuality;
  geometrySegments?: RouteGeometrySegment[];
  gaps?: RouteGeometryGap[];
  degradationReason?: RouteDegradationReason;
  /** Compatibility field only for a fully valid route; never used to bridge a gap. */
  polyline?: string;
  walkingMeters?: number;
  fare?: RouteFare;
  steps?: RouteInstruction[];
  transitLines?: TransitLine[];
  queriedAt?: string;
  /** Request metadata for BUS: duration/line choices reference this departure, not a future navigation promise. */
  queryDepart?: string;
  noMovement?: boolean;
}
export interface RouteAlternative extends RouteOption { routeId: string; label: string }
export interface RouteSelection { legSeq: number; routeId: string }
export interface TripLeg extends RouteOption {
  stageIndex?: number;
  fromStopId?: string;
  toStopId?: string;
  /** Same trusted point; no provider request, transfer, fare or transport is required. */
  noMovement?: boolean;
  seq: number;
  from: RoutePoint;
  to: RoutePoint;
  plannedDepart: string;
  plannedArrive: string;
  warnings?: string[];
  /** Up to three actual choices including the recommendation; empty when unsupported/single. */
  alternatives?: RouteAlternative[];
  /** Explicit adoption of this route; geometry repair may not silently choose another quote. */
  userSelected?: boolean;
}
export interface Journey {
  routeStops?: RouteStop[];
  waypointMode?: WaypointMode;
  stayEvents?: StopStayEvent[];
  activities: PlannedActivity[];
  legs: TripLeg[];
  origin: RoutePoint;
  destination: RoutePoint;
  routeComplete: boolean;
  timeZone: 'Asia/Shanghai';
}

/** 用户。 */
export interface User {
  role?: 'USER' | 'ADMIN';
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
  unresolvedPlaces?: { mustVisit: string[]; avoidVisit: string[] };
  fieldStates: Record<string, FieldState>;
  status: PrefStatus;
  createdAt: string;
  updatedAt: string;
}

/** 景点。 */
export interface Attraction {
  coordinateReference?: {status:'PUBLIC_REFERENCE_ONLY';entranceVerified:false;attribution:string;licence:string;licenceUrl:string;entityUrl:string;checkedAt:string};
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

/** 行程活动项。 */
export interface TripActivity {
  activityId: string;
  versionId: string;
  seq: number;
  attractionId: string;
  plannedArrive: string | null;
  plannedLeave: string | null;
  stayDurationMin: number;
  estFee: number;
  legRouteTime: number;
  legMode: TravelMode;
  reason: string;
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

/** Owned conversation text only; online plans and signed credentials remain in process memory. */
export interface PlanningMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}

export interface JourneyGroup {
  journeyId: string;
  title: string;
  tripDate: string | null;
  versions: TripVersion[];
  latestVersionId: string;
  latestVersionNo: number;
}

// ============ 规划 / 校验 领域类型（供 planner 与 validator 共享，保证 validator 为叶模块） ============

/**
 * 规划后的活动项（规划内部完整形态；保存时映射为 TripActivity）。
 */
export interface PlannedActivity {
  stageIndex?: number;
  waitMinutes?: number;
  feeState?: InfoState;
  notices?: string[];
  /** 序号，从 1 开始。 */
  seq: number;
  /** 景点 ID。 */
  attractionId: string;
  /** 景点名（便于展示）。 */
  attractionName: string;
  /** 计划到达（ISO8601，UTC）。 */
  plannedArrive: string | null;
  /** 计划离开（ISO8601，UTC）。 */
  plannedLeave: string | null;
  /** 停留时长（分钟）。 */
  stayDurationMin: number;
  /** 预估费用（元，本段，含门票等）。 */
  estFee: number;
  /** 从上一站到此站的路线耗时（秒）。 */
  legRouteTime: number;
  /** 到本站的交通方式。 */
  legMode: TravelMode;
  /** 从上一站到此站的距离（米）。 */
  legMeters: number;
  /** 该段耗时来源。 */
  legSource: 'amap' | 'estimate';
  /** 入选理由。 */
  reason: string;
}

/** 单条校验违规。 */
export interface Violation {
  /** 违规码（稳定标识）。 */
  code: string;
  /** 可读说明。 */
  message: string;
  /** 涉及字段/维度。 */
  field: string;
}

/** 校验指标（独立重算，不复用生成中间态）。 */
export interface ValidationMetrics {
  /** 总时长（分钟，含停留与在途）。 */
  totalMinutes: number;
  /** 总费用（元）。 */
  totalFee: number;
  /** 步行总距离（米，仅 WALK 段）。 */
  walkMeters: number;
  /** 巴士费用（元）。 */
  busFee: number;
  /** 未覆盖的必去景点。 */
  mustVisitMissing: string[];
  /** 被命中的不去景点。 */
  avoidVisitHit: string[];
}

/** 校验结果。 */
export interface ValidationResult {
  uncertainties?: Violation[];
  verdict?: 'FEASIBLE' | 'ESTIMATED' | 'INFEASIBLE';
  /** 是否通过全部硬约束。 */
  passed: boolean;
  /** 违规列表。 */
  violations: Violation[];
  /** 独立重算的指标。 */
  metrics: ValidationMetrics;
}

/** 行程汇总。 */
export interface ItinerarySummary {
  feeComplete?: boolean;
  /** False means walkMeters is only the known subtotal, including missing BUS transfers. */
  walkComplete?: boolean;
  timeZone?: 'Asia/Shanghai';
  /** 总时长（分钟）。 */
  totalMinutes: number;
  /** 总费用（元）。 */
  totalFee: number;
  /** 步行总距离（米）。 */
  walkMeters: number;
  /** 景点数量。 */
  spotCount: number;
  /** 使用到的交通方式。 */
  travelModes: TravelMode[];
}

/** 单条取舍解释。 */
export interface Explanation {
  /** 景点 ID。 */
  attractionId: string;
  /** 景点名。 */
  name: string;
  /** 是否入选。 */
  included: boolean;
  /** 原因。 */
  reason: string;
}

/** 求解状态。 */
export type SolveStatus =
  | 'OK'
  | 'NO_FEASIBLE'
  | 'TIMEOUT_WITH_CANDIDATE'
  | 'TIMEOUT_NO_CANDIDATE';

/** 行程生成结果。 */
export interface Itinerary {
  routeStops?: RouteStop[];
  waypointMode?: WaypointMode;
  stayEvents?: StopStayEvent[];
  /** Short-lived signed receipt; keep in memory only, never persist provider payloads. */
  planReceipt?: string;
  origin?: RoutePoint;
  destination?: RoutePoint;
  legs?: TripLeg[];
  routeComplete?: boolean;
  timeZone?: 'Asia/Shanghai';
  /** 求解状态（映射错误码 0/3001/3003/3002）。 */
  status: SolveStatus;
  /** 活动序列（可能为空）。 */
  activities: PlannedActivity[];
  /** 汇总。 */
  summary: ItinerarySummary;
  /** 取舍解释。 */
  explanations: Explanation[];
  /** 警告/标注（如「含估算」）。 */
  warnings: string[];
  /** 是否含估算数据。 */
  estimated: boolean;
  /** 无解/降级时的调整建议（无解时至少 1 条）。 */
  adjustments: string[];
  /** 独立校验结果。 */
  validation: ValidationResult;
}

/** Fresh provider data lives in responses/session memory only, separate from the owned offline snapshot. */
export interface OnlineJourney extends Journey {
  summary: ItinerarySummary;
  validation: ValidationResult;
  warnings: string[];
  queriedAt: string;
}
