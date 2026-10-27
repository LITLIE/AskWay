/**
 * request-context.ts —— 请求标识与访问日志（PRS NFR12）
 *
 * - 优先复用安全的入站 X-Request-Id，否则生成 UUID
 * - 响应头回写 X-Request-Id，便于客户端与日志串联
 * - 记录请求起止（method/path/status/duration），不含口令/token
 */

import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { logger } from './logger.js';

declare module 'express-serve-static-core' {
  interface Request {
    /** 本请求的关联标识（也写在响应头 X-Request-Id）。 */
    requestId?: string;
  }
}

/** 响应 / 入站头名称。 */
export const REQUEST_ID_HEADER = 'X-Request-Id';

/** 可回显的请求 ID：可见 ASCII 词字符、点、冒号、短横，最长 128。 */
const SAFE_REQUEST_ID = /^[\w.:-]{1,128}$/;

/**
 * 解析或生成 requestId。
 * @param incoming 入站头值（可空）
 */
export function resolveRequestId(incoming: string | undefined): string {
  const trimmed = incoming?.trim();
  if (trimmed && SAFE_REQUEST_ID.test(trimmed)) return trimmed;
  return randomUUID();
}

/**
 * 请求上下文中间件：分配 requestId、回写响应头、打访问日志。
 */
export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const requestId = resolveRequestId(req.get(REQUEST_ID_HEADER));
  req.requestId = requestId;
  res.setHeader(REQUEST_ID_HEADER, requestId);

  const startedAt = Date.now();
  logger.info(
    { requestId, method: req.method, path: req.originalUrl },
    'request start'
  );

  res.on('finish', () => {
    logger.info(
      {
        requestId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Date.now() - startedAt,
      },
      'request end'
    );
  });

  next();
}
