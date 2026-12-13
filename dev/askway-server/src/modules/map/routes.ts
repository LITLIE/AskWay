/**
 * modules/map/routes.ts —— 地图能力探测路由 /api/map/*
 *
 * 端点（公开）：
 *   GET  /api/map/status            当前 Provider 状态
 *   POST /api/map/route             路线耗时探测（含来源标记）
 *   POST /api/map/geocode           地理编码探测
 *   POST /api/map/poi               POI 检索探测
 *
 * 说明：本文件为 T02 新增的**诊断/联调**端点，便于验证 Provider 在线/降级行为；
 *       规划流程内部直接调用 `mapProvider` 单例，不经过本路由。
 */

import { Router } from 'express';
import { appConfig } from '../../config.js';
import { asyncHandler } from '../../shared/response.js';
import { mapGeocodeSchema, mapPoiSchema, mapRouteSchema, mapAlongRoutePoiSchema, validate } from '../../shared/validation.js';
import { mapProvider } from './index.js';
import { requireAuth } from '../auth/middleware.js';
import { rateLimit, withOperationLimit } from '../../shared/resource-limits.js';
import { queryRouteWithBudget } from './route-query.js';
import { searchPoiWithStatus } from './provider.js';
import { alongRoutePoiService, queryAlongRoutePois } from './along-route-service.js';

/** 地图探测路由。 */
export const mapRouter = Router();
mapRouter.use((_req,res,next)=>{res.setHeader('Cache-Control','no-store');next();});
const meteredLimit = rateLimit(60);

mapRouter.get(
  '/status',
  asyncHandler(async (_req, res) => {
    const provider = mapProvider as unknown as { cacheStats?: () => unknown };
    res.success({
      provider: mapProvider.kind,
      configured: appConfig.mapProvider,
      online: mapProvider.isOnline(),
      hasKey: appConfig.amapWebKey !== '',
      cache: typeof provider.cacheStats === 'function' ? provider.cacheStats() : null,
    });
  })
);

mapRouter.post(
  '/route',
  requireAuth,
  meteredLimit,
  asyncHandler(async (req, res) => {
    const body = validate(mapRouteSchema, req.body);
    const mode = body.mode ?? 'WALK';
    const result = await queryRouteWithBudget(req.userId!, mapProvider, body.from, body.to, mode, {
      routePreference:body.strategy,alternatives:body.alternatives,tripDate:body.tripDate,departTime:body.departTime,
    });
    const alongRouteContext=body.alongRouteContextId?alongRoutePoiService.repair(req.userId!,body.alongRouteContextId,body.from,body.to,result):undefined;
    res.success({...result,...(alongRouteContext?{alongRouteContext}:{})});
  })
);

mapRouter.post('/along-route-poi',requireAuth,meteredLimit,asyncHandler(async(req,res)=>{
  const body=validate(mapAlongRoutePoiSchema,req.body),abort=new AbortController();
  const onDisconnect=()=>{if(!res.writableEnded)abort.abort();};res.once('close',onDisconnect);
  try{res.success(await queryAlongRoutePois(req.userId!,body,{signal:abort.signal}));}
  finally{res.removeListener('close',onDisconnect);}
}));

mapRouter.post(
  '/geocode',
  requireAuth,
  meteredLimit,
  asyncHandler(async (req, res) => {
    const body = validate(mapGeocodeSchema, req.body);
    const result = await withOperationLimit(req.userId!, () => mapProvider.geocode(body.text, body.city));
    res.success(result);
  })
);

mapRouter.post(
  '/poi',
  requireAuth,
  meteredLimit,
  asyncHandler(async (req, res) => {
    const body = validate(mapPoiSchema, req.body);
    const abort = new AbortController();
    const onDisconnect = () => { if (!res.writableEnded) abort.abort(); };
    res.once('close', onDisconnect);
    try {
      const result = await withOperationLimit(req.userId!, () => searchPoiWithStatus(mapProvider, body.keyword, body.region, { signal: abort.signal }));
      // The factory deliberately keeps its old local kind when an online key is absent.
      const status = appConfig.mapProvider === 'amap' && !appConfig.amapWebKey
        ? { ...result, searchStatus: 'DEGRADED' as const, reasonCode: 'UNCONFIGURED' as const } : result;
      res.success(status);
    } finally { res.removeListener('close', onDisconnect); }
  })
);
