/**
 * modules/auth/middleware.ts —— 认证中间件（requireAuth / optionalAuth）
 *
 * 解析 Authorization: Bearer <token>，校验后将 userId 挂到 req.userId。
 */

import type { NextFunction, Request, Response } from 'express';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { requireActiveAccount } from '../experience/access.js';
import { verifyToken } from './service.js';

// 扩展 Express Request，携带已认证用户 ID。
declare module 'express-serve-static-core' {
  interface Request {
    userId?: string;
  }
}

/**
 * 从请求头解析 Bearer token。
 * @param req 请求
 * @returns token 字符串或 null
 */
function extractToken(req: Request): string | null {
  const header = req.header('authorization') ?? req.header('Authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? null;
}

/**
 * 强制认证中间件：无有效 token 直接返回 1002。
 * @param req 请求
 * @param _res 响应
 * @param next 下一个中间件
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    next(new AppError(ErrorCode.UNAUTHORIZED, '未登录或缺少会话 token', 401));
    return;
  }
  try {
    const userId = verifyToken(token);
    requireActiveAccount(userId);
    req.userId = userId;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * 可选认证中间件：有 token 则解析，无则放行。
 * @param req 请求
 * @param _res 响应
 * @param next 下一个中间件
 */
export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (token) {
    try {
      const userId = verifyToken(token);
    requireActiveAccount(userId);
    req.userId = userId;
    } catch {
      // 可选认证失败不阻断
    }
  }
  next();
}
