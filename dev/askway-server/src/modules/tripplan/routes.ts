/**
 * modules/tripplan/routes.ts —— 行程路由 /api/trips/*
 *
 * 端点（需认证）：
 *   POST /api/trips/save     保存为版本（乐观锁 + 幂等；保存前校验）
 *   GET  /api/trips/latest   读取最新行程（安卓端使用）
 *   GET  /api/trips          列出全部版本
 *   GET  /api/trips/:id      读取指定版本（含归属校验）
 */

import { Router } from 'express';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { asyncHandler } from '../../shared/response.js';
import { tripSaveSchema, alongRouteRefreshIntentSchema, validate } from '../../shared/validation.js';
import type { PlannedActivity } from '../../shared/types.js';
import { requireAuth } from '../auth/middleware.js';
import { withOperationLimit } from '../../shared/resource-limits.js';
import { getLatestTrip, getTripById, listTrips, saveTrip, refreshTripRoutes } from './service.js';
import { rateLimit } from '../../shared/resource-limits.js';
import {alongRoutePoiService} from '../map/along-route-service.js';

/** 行程路由。 */
export const tripRouter = Router();
tripRouter.use((_req,res,next)=>{res.setHeader('Cache-Control','no-store');next();});

tripRouter.use(requireAuth);

/** 取当前用户 ID。 */
function currentUserId(req: { userId?: string }): string {
  if (!req.userId) throw new AppError(ErrorCode.UNAUTHORIZED, '未登录', 401);
  return req.userId;
}

/** Invalid supplied values fail closed rather than silently become a passive read. */
function refreshIntent(value:unknown):string|undefined {
  return value===undefined?undefined:typeof value==='string'&&value.length<=128?value:'';
}

tripRouter.post('/:id/along-route-refresh-intent', rateLimit(30), asyncHandler(async (req,res)=>{
  const userId=currentUserId(req);validate(alongRouteRefreshIntentSchema,req.body);
  const id=req.params.id??'';getTripById(userId,id);
  res.success(alongRoutePoiService.prepareVersionRefresh(userId,id));
}));

tripRouter.post(
  '/save',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const body = validate(tripSaveSchema, req.body);
    const activities = (body.activities ?? []).map((a) => ({
      seq: a.seq,
      attractionId: a.attractionId,
      attractionName: a.attractionName ?? a.attractionId,
      plannedArrive: a.plannedArrive ?? null,
      plannedLeave: a.plannedLeave ?? null,
      stayDurationMin: a.stayDurationMin,
      estFee: a.estFee ?? 0,
      legRouteTime: a.legRouteTime ?? 0,
      legMode: a.legMode ?? 'WALK',
      legMeters: a.legMeters ?? 0,
      legSource: a.legSource ?? 'estimate',
      reason: a.reason ?? '',
    })) as PlannedActivity[];

    const result = await withOperationLimit(userId, () => saveTrip(userId, {
      planReceipt:body.planReceipt,reviewToken:body.reviewToken,
      activities: activities.length > 0 ? activities : undefined,
      destinationLegMode: body.destinationLegMode,
      expectedVersionNo: body.expectedVersionNo,
    }));
    const savedContext=result.status==='SAVED'?alongRoutePoiService.registerVersion(userId,result.versionId,body.planReceipt,result.created):undefined;
    const alongRouteContext=savedContext&&result.status==='SAVED'&&result.onlineJourney?alongRoutePoiService.bind(userId,savedContext.contextId,result.onlineJourney):savedContext;
    res.success({...result,...(alongRouteContext?{alongRouteContext}:{})}, result.status==='REVIEW_REQUIRED'?'交通信息发生变化，请先核对':result.created ? '已保存为新版本' : '内容无变化，返回既有版本');
  })
);

tripRouter.get(
  '/latest',
  rateLimit(30),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const trip = getLatestTrip(userId);
    if (!trip) {
      res.business(ErrorCode.NOT_FOUND, '尚无已保存的行程', null);
      return;
    }
    const result=req.query.refreshRoute === 'true'?await withOperationLimit(userId,()=>refreshTripRoutes(userId,trip.version.versionId)):trip;
    const alongRouteContext=req.query.refreshRoute === 'true'&&result.onlineJourney?alongRoutePoiService.refreshVersion(userId,trip.version.versionId,result.onlineJourney,refreshIntent(req.query.alongRouteRefreshIntent)):undefined;
    res.success({...result,...(alongRouteContext?{alongRouteContext}:{})});
  })
);

tripRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const list = listTrips(userId);
    res.success({ total: list.length, items: list });
  })
);

tripRouter.get(
  '/:id',
  rateLimit(30),
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const id = req.params.id ?? '';
    const result=req.query.refreshRoute === 'true'?await withOperationLimit(userId,()=>refreshTripRoutes(userId,id)):getTripById(userId,id);
    const alongRouteContext=req.query.refreshRoute === 'true'&&result.onlineJourney?alongRoutePoiService.refreshVersion(userId,id,result.onlineJourney,refreshIntent(req.query.alongRouteRefreshIntent)):undefined;
    res.success({...result,...(alongRouteContext?{alongRouteContext}:{})});
  })
);
