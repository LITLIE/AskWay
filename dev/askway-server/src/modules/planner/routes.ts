/**
 * modules/planner/routes.ts —— 规划路由 /api/plan/*
 *
 * 端点（需认证）：
 *   POST /api/plan/generate    依据已确认条件生成行程
 *   POST /api/plan/recompute   追加必去/不去后重算，返回变化清单
 *
 * 业务码（§5.3）：0 成功；3001 无可行行程；3002 超时且无候选；3003 超时但有候选。
 * 其中 3001/3002/3003 仍返回 HTTP 200 并携带 data（解释 + 调整建议）。
 */

import { Router } from 'express';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { asyncHandler } from '../../shared/response.js';
import { adoptPlanSchema, recomputeSchema, undoRecomputeSchema, waypointSuggestionsSchema, validate } from '../../shared/validation.js';
import { requireAuth } from '../auth/middleware.js';
import { adoptItinerary, generateItinerary, recomputeItinerary, undoRecomputeItinerary, statusToCode, waypointSuggestions } from './service.js';
import { rateLimit, withOperationLimit } from '../../shared/resource-limits.js';
import {alongRoutePoiService,createAlongRouteContext} from '../map/along-route-service.js';

/** 规划路由。 */
export const plannerRouter = Router();
plannerRouter.use((_req,res,next)=>{res.setHeader('Cache-Control','no-store');next();});

plannerRouter.use(requireAuth, rateLimit(20));

/** 取当前用户 ID。 */
function currentUserId(req: { userId?: string }): string {
  if (!req.userId) throw new AppError(ErrorCode.UNAUTHORIZED, '未登录', 401);
  return req.userId;
}

plannerRouter.post(
  '/generate',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const itinerary = await withOperationLimit(userId, () => generateItinerary(userId));
    const data={...itinerary,...(itinerary.planReceipt?{alongRouteContext:createAlongRouteContext(userId,itinerary,itinerary.planReceipt)}:{})};
    const code = statusToCode(itinerary.status);
    if (code === 0) {
      res.success(data, '行程生成成功');
      return;
    }
    res.business(code, businessMessage(itinerary.status), data);
  })
);

plannerRouter.post(
  '/recompute',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const body = validate(recomputeSchema, req.body);
    const result = await withOperationLimit(userId, () => recomputeItinerary(userId, {
      basePlanReceipt:body.basePlanReceipt,
      waypointSuggestion:body.waypointSuggestion,
      addMust: body.addMust,
      addAvoid: body.addAvoid,
      removeAvoid: body.removeAvoid,
      removeMust: body.removeMust,
      replace: body.replace,
      baseActivities: body.baseActivities,
      basePreference: body.basePreference,
      destinationLegMode: body.destinationLegMode,
      routeSelection:body.routeSelection,
      routeSelections:body.routeSelections,
      routeRefresh:body.routeRefresh,
    }));
    alongRoutePoiService.rememberPreview(userId,body.basePlanReceipt,result.proposalToken);
    const code = statusToCode(result.after.status);
    if (code === 0) {
      res.success(result, '调整预览已生成，采用后才会更新当前方案');
      return;
    }
    res.business(code, businessMessage(result.after.status), result);
  })
);
plannerRouter.post('/waypoint-suggestions',asyncHandler(async(req,res)=>{
 const userId=currentUserId(req),body=validate(waypointSuggestionsSchema,req.body);
 res.success(await waypointSuggestions(userId,body.basePlanReceipt),'建议尚未采用，请逐项查看调整');
}));

plannerRouter.post('/adopt',asyncHandler(async(req,res)=>{
  const userId=currentUserId(req),body=validate(adoptPlanSchema,req.body);
  const result=await withOperationLimit(userId,async()=>adoptItinerary(userId,body));
  const alongRouteContext=alongRoutePoiService.adopt(userId,body.proposalToken,result.after,{receipt:result.planReceipt,undoToken:result.undoToken,contextId:body.alongRouteContextId});
  res.success({...result,...(alongRouteContext?{alongRouteContext}:{})},'已采用调整');
}));

plannerRouter.post('/undo', asyncHandler(async (req, res) => {
  const userId = currentUserId(req), body = validate(undoRecomputeSchema, req.body);
  const result = await withOperationLimit(userId, () => undoRecomputeItinerary(userId, body));
  const alongRouteContext=alongRoutePoiService.undo(userId,body.undoToken,result.after,result.planReceipt,body.alongRouteContextId);
  const data={...result,...(alongRouteContext?{alongRouteContext}:{})};
  const code = statusToCode(result.after.status);
  if (code === 0) res.success(data, '已撤销上次调整');
  else res.business(code, businessMessage(result.after.status), data);
}));

/** 状态 → 提示信息。 */
function businessMessage(status: string): string {
  switch (status) {
    case 'NO_FEASIBLE':
      return '无可行行程，请查看冲突说明与调整建议';
    case 'TIMEOUT_WITH_CANDIDATE':
      return '求解超时，已返回当前候选（未找到更优解）';
    case 'TIMEOUT_NO_CANDIDATE':
      return '求解超时，暂无通过校验的方案，请调整条件后重试';
    default:
      return 'ok';
  }
}
