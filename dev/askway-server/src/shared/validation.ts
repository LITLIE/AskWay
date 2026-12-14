/**
 * shared/validation.ts —— zod 请求校验 schema（系统设计 §5.1 / §5.2）
 */

import { z } from 'zod';
import { AppError, ErrorCode } from './errors.js';
import { TRAVEL_MODES } from './types.js';
import { routeStopsSchema, waypointModeSchema } from './route-stops.js';

/** 通用分页查询参数。 */
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** 注册请求体。 */
const weakRegistrationPasswords = new Set([
  'password', 'password1', 'qwertyuiop', '12345678', '123456789', '1234567890',
  '87654321', 'abcdefgh', 'abcdefghi', 'letmein', 'iloveyou', 'admin123', 'welcome123',
]);
const registrationPasswordSchema = z.string().min(8).max(128).refine((password) => {
  const normalized = password.toLowerCase();
  return password.trim().length > 0 && !weakRegistrationPasswords.has(normalized) && !/^(.)\1+$/su.test(password);
}, '密码不能是常见弱口令、全空白或重复字符');

export const registerSchema = z.object({
  account: z.string().trim().min(3).max(64),
  password: registrationPasswordSchema,
  nickname: z.string().trim().min(1).max(32),
});

/** 登录请求体。 */
export const loginSchema = z.object({
  account: z.string().trim().min(3).max(64),
  password: z.string().min(6).max(128),
});

/** 交通方式枚举。 */
const travelModeSchema = z.enum(TRAVEL_MODES);
/** 预算口径枚举。 */
const budgetScopeSchema = z.enum(['PER_PERSON', 'PER_GROUP']);

/** Validate calendar values, not just their spelling (Date.parse normalizes Feb 30). */
const calendarDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, '日期不存在');

/** 条件字段更新（部分字段可选，供 PATCH 式合并）。 */
export const conditionPatchSchema = z.object({
  routeStops: routeStopsSchema.nullable().optional(),
  waypointMode: waypointModeSchema.optional(),
  tripDate: calendarDateSchema.nullable().optional(),
  departTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  durationLimit: z.number().int().positive().nullable().optional(),
  origin: z.string().trim().min(1).max(64).nullable().optional(),
  destination: z.string().trim().min(1).max(64).nullable().optional(),
  budgetScope: budgetScopeSchema.nullable().optional(),
  budgetAmount: z.number().int().nonnegative().nullable().optional(),
  partySize: z.number().int().positive().nullable().optional(),
  walkLimit: z.number().int().positive().nullable().optional(),
  mustVisit: z.array(z.string().trim().min(1).max(128)).max(100).optional(),
  avoidVisit: z.array(z.string().trim().min(1).max(128)).max(100).optional(),
  petNeed: z.boolean().optional(),
  allowedModes: z.array(travelModeSchema).min(1).max(TRAVEL_MODES.length).transform((modes) => [...new Set(modes)]).optional(),
});

/** 单次按字段合并（供 dialog 使用）。 */
export const mergeFieldSchema = z.object({
  field: z.string().min(1),
  value: z.unknown(),
});

/** 规划/路线探测请求体（T02 提供路线探测以便验证 Provider）。 */
export const mapRouteSchema = z.object({
  from: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  to: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  mode: travelModeSchema.default('WALK'),
  strategy: z.enum(['normal','fast','cheap']).default('normal'),
  alternatives: z.number().int().min(1).max(3).default(3),
  tripDate: calendarDateSchema.optional(),
  departTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional(),
  alongRouteContextId: z.string().min(1).max(128).optional(),
});

/** 地理编码探测请求体。 */
export const mapGeocodeSchema = z.object({
  text: z.string().min(1).max(128),
  city: z.string().min(1).max(32).optional(),
});

/** POI 探测请求体。 */
export const mapPoiSchema = z.object({
  keyword: z.string().min(1).max(128),
  region: z.string().min(1).max(32).optional(),
});

/** Only an owned server-created reference, never arbitrary client geometry or a URL. */
export const mapAlongRoutePoiSchema = z.object({
  contextId:z.string().min(1).max(128),geometryRevision:z.string().min(1).max(128),
}).strict();

/** 对话消息请求体。 */
export const dialogMessageSchema = z.object({
  text: z.string().min(1).max(1000),
});

/** 行程重算请求体（追加必去/不去）。 */
export const activitySelectionSchema = z.object({
  seq: z.number().int().positive().max(100),
  attractionId: z.string().trim().min(1).max(128),
  legMode: travelModeSchema,
});
// A comparison snapshot only. These values never replace the account's stored conditions.
export const preferenceGuardSchema = conditionPatchSchema.required().extend({
  routeStops: routeStopsSchema.nullable().optional(), waypointMode: waypointModeSchema.optional(),
  prefId: z.string().min(1), userId: z.string().min(1), status: z.literal('CONFIRMED'), updatedAt: z.string(),
  unresolvedPlaces: z.object({ mustVisit: z.array(z.string()), avoidVisit: z.array(z.string()) }).optional(),
});
export const waypointSuggestionSelectionSchema=z.object({suggestionSetId:z.string().min(1).max(128),suggestionId:z.string().min(1).max(128)}).strict();
export const waypointSuggestionsSchema=z.object({basePlanReceipt:z.string().min(1).max(900*1024)}).strict();
export const recomputeSchema = z.object({
  basePlanReceipt: z.string().max(900 * 1024).optional(),
  waypointSuggestion:waypointSuggestionSelectionSchema.optional(),
  addMust: z.array(z.string().min(1)).optional(),
  addAvoid: z.array(z.string().min(1)).optional(),
  removeAvoid: z.array(z.string().min(1)).optional(),
  removeMust: z.array(z.string().min(1)).max(100).optional(),
  replace: z.object({fromAttractionId:z.string().min(1),toAttractionId:z.string().min(1)}).optional(),
  baseActivities: z.array(activitySelectionSchema).max(100).optional(),
  basePreference: preferenceGuardSchema.optional(),
  destinationLegMode: travelModeSchema.optional(),
  routeSelection: z.object({legSeq:z.number().int().positive().max(107),routeId:z.string().trim().min(1).max(256)}).optional(),
  routeSelections: z.array(z.object({legSeq:z.number().int().positive().max(107),routeId:z.string().trim().min(1).max(256)})).min(1).max(107)
    .refine(rows=>new Set(rows.map(row=>row.legSeq)).size===rows.length,'不能重复选择同一段').optional(),
  routeRefresh: z.object({legSeq:z.number().int().positive().max(107)}).optional(),
}).refine(body=>!body.waypointSuggestion || (!!body.basePlanReceipt && [body.addMust,body.addAvoid,body.removeMust,body.removeAvoid,body.replace,body.baseActivities,body.destinationLegMode,body.routeSelection,body.routeSelections,body.routeRefresh].every(v=>v===undefined)),{message:'途经建议必须单独预览，不能同时修改其他选择',path:['waypointSuggestion']}).refine(body => !body.baseActivities || !!body.basePreference, {
  message: '局部修改必须携带显示行程对应的条件快照', path: ['basePreference'],
}).refine(body=>[body.routeSelection,body.routeRefresh,body.routeSelections].filter(Boolean).length<=1,{message:'方案切换、批量补拉采用与路线补查不能同时提交',path:['routeSelection']});

export const undoRecomputeSchema = z.object({
  undoToken: z.string().max(900 * 1024),
  basePlanReceipt: z.string().max(900 * 1024).optional(),
  basePreference: preferenceGuardSchema.optional(),
  alongRouteContextId: z.string().min(1).max(128).optional(),
});
export const adoptPlanSchema = z.object({proposalToken:z.string().max(900 * 1024),alongRouteContextId:z.string().min(1).max(128).optional()});

/** 行程活动项（保存入参）。 */
const plannedActivitySchema = z.object({
  seq: z.number().int().positive(),
  attractionId: z.string().min(1),
  attractionName: z.string().optional().default(''),
  plannedArrive: z.string().nullable().optional().default(null),
  plannedLeave: z.string().nullable().optional().default(null),
  stayDurationMin: z.number().int().nonnegative(),
  estFee: z.number().int().nonnegative().default(0),
  legRouteTime: z.number().int().nonnegative().default(0),
  legMode: travelModeSchema.default('WALK'),
  legMeters: z.number().nonnegative().default(0),
  legSource: z.enum(['amap', 'estimate']).default('estimate'),
  reason: z.string().default(''),
});

/** 行程保存请求体。 */
export const tripSaveSchema = z.object({
  planReceipt: z.string().max(900 * 1024).optional(),
  reviewToken: z.string().max(900 * 1024).optional(),
  /** 客户端基于的版本号（乐观锁）；缺省表示「另存新版本」。 */
  expectedVersionNo: z.number().int().nonnegative().optional(),
  /** 待保存的活动序列；缺省则服务端依据已确认条件重新生成。 */
  activities: z.array(plannedActivitySchema).optional(),
  /** 最后一个景点到终点的交通方式；旧调用可省略。 */
  destinationLegMode: travelModeSchema.optional(),
});

/**
 * 校验并返回解析结果；失败抛出 AppError(VALIDATION_FAILED)。
 * @param schema zod schema
 * @param data 待校验数据
 * @returns 解析后的类型安全数据
 * @throws {AppError} 参数校验失败（code 1001）
 */
export const alongRouteRefreshIntentSchema = z.object({}).strict();

export function validate<S extends z.ZodTypeAny>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    throw new AppError(ErrorCode.VALIDATION_FAILED, `参数校验失败 → ${issues}`);
  }
  return result.data;
}
