/**
 * modules/dialog/routes.ts —— 对话路由 /api/dialog/*
 *
 * 端点（需认证）：
 *   POST /api/dialog/message   发送一条自然语言消息，抽取并回显条件
 *   POST /api/dialog/field     直接字段级编辑（条件卡片）
 */

import { Router } from 'express';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { asyncHandler } from '../../shared/response.js';
import { dialogMessageSchema, mergeFieldSchema, validate } from '../../shared/validation.js';
import { requireAuth } from '../auth/middleware.js';
import { applyFieldEdit, handleMessage } from './service.js';
import { rateLimit, withOperationLimit } from '../../shared/resource-limits.js';

/** 对话路由。 */
export const dialogRouter = Router();

dialogRouter.use(requireAuth, rateLimit(30));

/** 取当前用户 ID。 */
function currentUserId(req: { userId?: string }): string {
  if (!req.userId) throw new AppError(ErrorCode.UNAUTHORIZED, '未登录', 401);
  return req.userId;
}

dialogRouter.post(
  '/message',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const body = validate(dialogMessageSchema, req.body);
    const reply = await withOperationLimit(userId, () => handleMessage(userId, body.text));
    res.success(reply);
  })
);

dialogRouter.post(
  '/field',
  asyncHandler(async (req, res) => {
    const userId = currentUserId(req);
    const body = validate(mergeFieldSchema, req.body);
    const reply = applyFieldEdit(userId, body.field, body.value);
    res.success(reply, '字段已更新');
  })
);
