/**
 * modules/auth/routes.ts —— 认证路由 /api/auth/*
 *
 * 端点：
 *   POST /api/auth/register  注册
 *   POST /api/auth/login     登录
 *   GET  /api/auth/me        当前用户（需认证）
 */

import { Router } from 'express';
import { asyncHandler } from '../../shared/response.js';
import { registerSchema, loginSchema, validate } from '../../shared/validation.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { requireAuth } from './middleware.js';
import { getUserById, login, register } from './service.js';

/** 认证路由。 */
export const authRouter = Router();

authRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = validate(registerSchema, req.body);
    const session = await register(body.account, body.password, body.nickname);
    res.success(session, '注册成功');
  })
);

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const body = validate(loginSchema, req.body);
    const session = await login(body.account, body.password);
    res.success(session, '登录成功');
  })
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId;
    if (!userId) throw new AppError(ErrorCode.UNAUTHORIZED, '未登录', 401);
    const user = getUserById(userId);
    if (!user) throw new AppError(ErrorCode.NOT_FOUND, '用户不存在');
    res.success(user);
  })
);
