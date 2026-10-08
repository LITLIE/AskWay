/**
 * response.ts —— 统一响应封装与中间件（系统设计 §5.2）
 *
 * 约定：{ code, message, data }
 *   - code = 0 成功；非 0 为业务/系统错误码
 *   - HTTP 状态码与 code 语义分离
 */

import type { NextFunction, Request, RequestHandler, Response } from 'express';

/** 统一响应体。 */
export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T | null;
}

/** 在 res 上挂载的统一响应辅助方法。 */
export interface ResponseHelpers {
  /** 返回成功响应（code=0，HTTP 200）。 */
  success: <T>(data: T, message?: string) => void;
  /** 返回业务错误响应。 */
  error: (code: number, message: string, httpStatus?: number) => void;
  /** 返回业务码响应（code≠0，HTTP 200，可携带 data，用于 3001/3002/3003 等）。 */
  business: <T>(code: number, message: string, data: T) => void;
}

// 扩展 Express Response 类型，提供 success/error/business 类型提示。
declare module 'express-serve-static-core' {
  interface Response {
    success: <T>(data: T, message?: string) => void;
    error: (code: number, message: string, httpStatus?: number) => void;
    business: <T>(code: number, message: string, data: T) => void;
  }
}

/**
 * 构造成功响应体。
 * @param data 业务数据
 * @param message 提示信息
 * @returns 统一响应体
 */
export function ok<T>(data: T, message = 'ok'): ApiResponse<T> {
  return { code: 0, message, data };
}

/**
 * 构造失败响应体。
 * @param code 业务错误码（§5.3）
 * @param message 可读错误信息
 * @returns 统一响应体（data 恒为 null）
 */
export function fail(code: number, message: string): ApiResponse<null> {
  return { code, message, data: null };
}

/**
 * 统一响应中间件：为 res 注入 `success` / `error` 辅助方法。
 * @param _req 请求
 * @param res 响应
 * @param next 下一个中间件
 */
export function responseMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.success = <T>(data: T, message = 'ok'): void => {
    res.status(200).json(ok(data, message));
  };
  res.error = (code: number, message: string, httpStatus = 200): void => {
    res.status(httpStatus).json(fail(code, message));
  };
  res.business = <T>(code: number, message: string, data: T): void => {
    res.status(200).json({ code, message, data });
  };
  next();
}

/**
 * 异步路由包装器：自动捕获 Promise 拒绝并转交全局错误处理中间件。
 * @param fn 异步路由处理函数
 * @returns Express 兼容的请求处理函数
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
