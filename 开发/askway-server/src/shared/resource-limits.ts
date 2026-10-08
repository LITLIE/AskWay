import type { RequestHandler } from 'express';
import { AppError, ErrorCode } from './errors.js';

/** Bounded process-local windows. Deploy a shared limiter before using multiple server workers. */
export function rateLimit(max: number, windowMs = 60_000): RequestHandler {
  const windows = new Map<string, { count: number; ends: number }>();
  return (req, res, next) => {
    const key = req.userId ?? req.ip ?? 'unknown';
    const now = Date.now();
    let entry = windows.get(key);
    if (!entry || entry.ends <= now) {
      if (windows.size >= 4096) {
        for (const [id, old] of windows) if (old.ends <= now) windows.delete(id);
        if (windows.size >= 4096) windows.delete(windows.keys().next().value!);
      }
      entry = {count:0, ends:now + windowMs};
      windows.set(key,entry);
    }
    entry.count++;
    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((entry.ends-now)/1000))));
      next(new AppError(ErrorCode.RATE_LIMITED, '请求过于频繁，请稍后重试', 429));
      return;
    }
    next();
  };
}

const running = new Map<string, number>();
/** Release on actual operation completion, including disconnected clients, not response close. */
export async function withOperationLimit<T>(userId: string, operation: () => Promise<T>, limit = 1): Promise<T> {
  const active = running.get(userId) ?? 0;
  if (active >= limit || running.size > 4096) throw new AppError(ErrorCode.RATE_LIMITED, '已有操作正在处理，请等待完成后重试', 429);
  running.set(userId, active + 1);
  try { return await operation(); }
  finally {
    const remaining = (running.get(userId) ?? 1) - 1;
    if (remaining <= 0) running.delete(userId); else running.set(userId,remaining);
  }
}
