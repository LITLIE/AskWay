/**
 * modules/condition/routes.ts —— 条件路由 /api/condition/*
 *
 * 端点（均需认证）：
 *   GET   /api/condition           读取当前条件集（含缺失/冲突）
 *   PATCH /api/condition           批量更新字段
 *   POST  /api/condition/merge     字段级合并（供对话抽取使用）
 *   POST  /api/condition/confirm   确认条件集（DRAFT→CONFIRMED）
 */

import { Router } from 'express';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { asyncHandler } from '../../shared/response.js';
import { conditionPatchSchema, mergeFieldSchema, validate } from '../../shared/validation.js';
import { requireAuth } from '../auth/middleware.js';
import {
  buildView,
  confirmPreference,
  getPreference,
  mergeField,
  updatePreference,
  type ConditionPatch,
} from './service.js';

/** 条件路由。 */
export const conditionRouter = Router();

conditionRouter.use(requireAuth);

/** 取当前用户 ID（requireAuth 保证非空）。 */
function currentUserId(req: { userId?: string }): string {
  if (!req.userId) throw new AppError(ErrorCode.UNAUTHORIZED, '未登录', 401);
  return req.userId;
}

conditionRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    res.success(buildView(getPreference(userId)));
  })
);

conditionRouter.patch(
  '/',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const patch = validate(conditionPatchSchema, req.body) as ConditionPatch;
    res.success(updatePreference(userId, patch), '条件已更新');
  })
);

conditionRouter.post(
  '/merge',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const body = validate(mergeFieldSchema, req.body);
    const pref = mergeField(userId, body.field, body.value);
    res.success(buildView(pref), '字段已合并');
  })
);

conditionRouter.post(
  '/confirm',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    res.success(confirmPreference(userId), '条件已确认');
  })
);
