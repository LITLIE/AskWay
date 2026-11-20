/** Stateless, authenticated client-held plans. Provider data is never cached by this module. */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { appConfig } from '../../config.js';
import type { Itinerary, Preference } from '../../shared/types.js';
import { TRAVEL_MODES } from '../../shared/types.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { getConfirmedPreference, TRACKED_FIELDS } from '../condition/service.js';
import { z } from 'zod';
import { preferenceGuardSchema, waypointSuggestionSelectionSchema } from '../../shared/validation.js';
import { routeStopsSchema, waypointModeSchema } from '../../shared/route-stops.js';

type Purpose = 'plan' | 'proposal' | 'undo' | 'save-review';
const MAX_BYTES = 768 * 1024;
const MAX_TOKEN = 900 * 1024;
export const RECEIPT_LIFETIME_MS = 15 * 60000;
const recovery = () => new AppError(ErrorCode.VERSION_CONFLICT, '方案凭证缺失、过期或条件已改变，请核对当前条件并重新生成行程');
export function receiptPreference(userId:string):Preference {
  try{return getConfirmedPreference(userId)}catch(error){
    if(error instanceof AppError&&[ErrorCode.CONDITION_MISSING,ErrorCode.CONDITION_CONFLICT].includes(error.code))throw recovery();
    throw error;
  }
}
const metric=z.number().finite().nonnegative();
const mode=z.enum(TRAVEL_MODES);
const point=z.object({name:z.string(),stopId:z.string().max(64).optional(),attractionId:z.string().optional(),coord:z.object({lat:z.number().finite().min(-90).max(90),lng:z.number().finite().min(-180).max(180)})});
const planSchema=z.object({status:z.enum(['OK','TIMEOUT_WITH_CANDIDATE']),routeComplete:z.literal(true),origin:point,destination:point,
  routeStops:routeStopsSchema.optional(),waypointMode:waypointModeSchema.optional(),
  stayEvents:z.array(z.object({stopId:z.string().max(64),stageIndex:z.number().int().min(0).max(5),stayMinutes:z.number().int().positive().max(1440),plannedArrive:z.string().nullable(),plannedLeave:z.string().nullable()})).max(7).optional(),
  activities:z.array(z.object({seq:z.number().int().positive(),attractionId:z.string(),legMode:mode,stayDurationMin:metric,legRouteTime:metric,legMeters:metric}).passthrough()).max(100),
  legs:z.array(z.object({seq:z.number().int().positive(),from:point,to:point,mode,seconds:metric,meters:metric,source:z.enum(['amap','estimate'])}).passthrough()).min(1).max(107),
  summary:z.object({totalMinutes:metric,totalFee:metric,walkMeters:metric,spotCount:z.number().int().nonnegative(),travelModes:z.array(mode)}).passthrough(),
  validation:z.object({passed:z.literal(true),violations:z.array(z.unknown()).length(0),metrics:z.object({totalMinutes:metric,totalFee:metric,walkMeters:metric,busFee:metric}).passthrough()}).passthrough(),
  explanations:z.array(z.unknown()).max(200),warnings:z.array(z.string()).max(1000),adjustments:z.array(z.string()).max(100),estimated:z.boolean()}).passthrough()
  .refine(plan=>!!plan.routeStops||(plan.activities.length>0&&plan.legs.length>=2&&plan.summary.spotCount>0),'旧协议仍需非空库内活动');
const dataSchemas={plan:z.object({plan:planSchema}), 'save-review':z.object({plan:planSchema}),
  proposal:z.object({before:planSchema,after:planSchema,nextPreference:preferenceGuardSchema,waypointSuggestion:waypointSuggestionSelectionSchema.optional()}),
  undo:z.object({before:planSchema,beforePreference:preferenceGuardSchema,afterKey:z.string().length(64)})};
export function canonicalJson(value:unknown):string {
  const sorted=(v:unknown):unknown=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,sorted(x)])):v;
  return JSON.stringify(sorted(value));
}
export function conditionKey(pref: Preference): string {
  return createHash('sha256').update(JSON.stringify([pref.prefId,pref.userId,pref.status,pref.updatedAt,
    ...TRACKED_FIELDS.map(k=>pref[k]),pref.unresolvedPlaces ?? {mustVisit:[],avoidVisit:[]}])).digest('hex');
}
export function withoutReceipt(plan: Itinerary): Itinerary {
  const { planReceipt: _receipt, ...result } = plan; return result;
}
export function signTicket<T>(purpose: Purpose, userId: string, pref: Preference, data: T, lifetime = RECEIPT_LIFETIME_MS, issuedAt=Date.now()): string {
  dataSchemas[purpose].parse(data);
  const raw = Buffer.from(JSON.stringify({purpose,userId,condition:conditionKey(pref),expiresAt:issuedAt+lifetime,data}));
  if (raw.length > MAX_BYTES) throw new AppError(ErrorCode.VALIDATION_FAILED, '方案详情过大，请减少景点后重新生成');
  const body = deflateRawSync(raw).toString('base64url');
  const signature = createHmac('sha256',appConfig.jwtSecret).update(`askway-plan-v1.${body}`).digest('base64url');
  const token=`${body}.${signature}`;
  if(token.length>MAX_TOKEN)throw new AppError(ErrorCode.VALIDATION_FAILED,'方案凭证过大，请减少景点后重新生成');
  return token;
}
export function readTicket<T>(token: unknown, purpose: Purpose, userId: string, pref: Preference): T {
  try {
    if (typeof token !== 'string' || token.length > MAX_TOKEN) throw recovery();
    const [body, signature, extra] = token.split('.');
    if (!body || !signature || extra || !/^[\w-]+$/.test(body) || !/^[\w-]+$/.test(signature)) throw recovery();
    const expected = createHmac('sha256',appConfig.jwtSecret).update(`askway-plan-v1.${body}`).digest();
    const supplied = Buffer.from(signature,'base64url');
    if (supplied.length !== expected.length || !timingSafeEqual(supplied,expected)) throw recovery();
    const value = JSON.parse(inflateRawSync(Buffer.from(body,'base64url'),{maxOutputLength:MAX_BYTES}).toString('utf8'));
    if (value.purpose !== purpose || value.userId !== userId || value.condition !== conditionKey(pref) ||
      !Number.isFinite(value.expiresAt) || value.expiresAt <= Date.now()) throw recovery();
    return dataSchemas[purpose].parse(value.data) as T;
  } catch { throw recovery(); }
}
export function receiptFor(pref: Preference, plan: Itinerary, issuedAt=Date.now()): Itinerary {
  if (!plan.validation.passed || (!plan.activities.length&&!plan.routeStops) || !['OK','TIMEOUT_WITH_CANDIDATE'].includes(plan.status)) return withoutReceipt(plan);
  return {...plan,planReceipt:signTicket('plan',pref.userId,pref,{plan:withoutReceipt(plan)},RECEIPT_LIFETIME_MS,issuedAt)};
}
/** Only return expiry from an envelope whose signature, owner, condition and plan were verified. */
export function readPlanReceipt(token:string|undefined,userId:string,pref:Preference):{plan:Itinerary;expiresAt:number}{
  const data=readTicket<{plan:Itinerary}>(token,'plan',userId,pref);
  const envelope=JSON.parse(inflateRawSync(Buffer.from(token!.split('.')[0]!,'base64url'),{maxOutputLength:MAX_BYTES}).toString('utf8'));
  return {...data,expiresAt:envelope.expiresAt as number};
}
/** Query timestamps do not change a quote; route geometry/instructions, source and every numerical choice do. */
export function planKey(plan: Itinerary): string {
  return createHash('sha256').update(canonicalJson({activities:plan.activities,origin:plan.origin,destination:plan.destination,
    routeStops:plan.routeStops,waypointMode:plan.waypointMode,stayEvents:plan.stayEvents,
    legs:plan.legs?.map(({queriedAt:_queriedAt,warnings:_warnings,...leg})=>leg),summary:plan.summary,validation:plan.validation,
    routeComplete:plan.routeComplete})).digest('hex');
}
export function planChanges(before: Itinerary, after: Itinerary): string[] {
  const changes: string[] = [];
  for (const [key,label,unit] of [['totalMinutes','总时长','分钟'],['totalFee','费用估计','元'],['walkMeters','步行距离','米']] as const) {
    const old=before.summary[key],next=after.summary[key],delta=next-old;
    if (delta) changes.push(`${label}：${old} → ${next} ${unit}（${delta>0?'+':''}${delta} ${unit}）`);
  }
  if (planKey(before)!==planKey(after) && !changes.length) changes.push('交通方式、线路、来源、时刻或信息完整性已改变，请核对最新方案');
  return changes;
}
