/**
 * app.ts —— 进程入口：装配模块、挂载路由、启动监听
 *
 * 职责：
 *   - 统一响应中间件 { code, data, message }（§5.2）
 *   - 挂载各模块路由（§2.2）
 *   - SQLite 初始化建表（schema.sql）
 *
 * T02 已挂载：auth / condition / content(attractions,guides) / map(诊断)
 * T03 待挂载：dialog / planner / tripplan
 */

import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { rateLimit } from './shared/resource-limits.js';
import { appConfig } from './config.js';
import { initDatabase, closeDatabase } from './db/index.js';
import { logger, logConfigSummary } from './shared/logger.js';
import { AppError, ErrorCode } from './shared/errors.js';
import { ok, fail, responseMiddleware } from './shared/response.js';
import { discoverRouter, communityRouter, adminRouter } from './modules/experience/routes.js';
import { requireAuth } from './modules/auth/middleware.js';
import { authRouter } from './modules/auth/routes.js';
import { conditionRouter } from './modules/condition/routes.js';
import { contentRouter } from './modules/content/routes.js';
import { mapProvider } from './modules/map/index.js';
import { mapRouter } from './modules/map/routes.js';
import { dialogRouter } from './modules/dialog/routes.js';
import { plannerRouter } from './modules/planner/routes.js';
import { tripRouter } from './modules/tripplan/routes.js';
import { planningRouter, journeysRouter } from './modules/planning/routes.js';
import { getModelStatus } from './modules/model/status.js';
import { getBreakerSnapshot, getModelChain } from './modules/model/adapter.js';

/**
 * 创建并装配 Express 应用（不启动监听，便于测试）。
 * @returns {Express} 已装配中间件与路由的应用实例
 */
export function createApp(): Express {
  const app = express();
  // Only explicitly configured proxy peers may contribute X-Forwarded-For.
  // An empty list keeps Express's direct socket address as the client identity.
  app.set('trust proxy', appConfig.trustedProxyIps);

  app.use(cors({ origin: appConfig.corsOrigin, credentials: true }));
  app.post('/api/community/media', requireAuth, rateLimit(30, 3600_000), express.json({ limit: '6mb' }));
  app.use(express.json({ limit: '1mb' }));

  // 统一响应中间件：注入 res.success / res.error
  app.use(responseMiddleware);

  // 简易请求日志
  app.use((req: Request, _res: Response, next: NextFunction) => {
    // Query values can contain ephemeral refresh intents; log only the route path.
    logger.debug(`${req.method} ${req.path}`);
    next();
  });

  // 健康检查（统一响应格式，§5.2）
  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json(
      ok({
        status: 'up',
        service: 'askway-server',
        version: '0.5.0',
        nodeEnv: appConfig.nodeEnv,
        mapProvider: mapProvider.kind,
        modelAvailable: getModelStatus().available,
        // 模型降级链与熔断诊断（T06）：便于排查「为何走了规则引擎」
        modelChain: getModelChain(),
        modelBreakers: getBreakerSnapshot(),
        timestamp: new Date().toISOString(),
      })
    );
  });

  // ---- 模块路由（T02） ----
  app.use('/api/auth', authRouter);
  app.use('/api/condition', conditionRouter);
  app.use('/api', contentRouter); // /api/attractions, /api/guides
  app.use('/api/map', mapRouter);

  // ---- 模块路由（T03） ----
  app.use('/api/dialog', dialogRouter);
  app.use('/api/plan', plannerRouter);
  app.use('/api/trips', tripRouter);
  app.use('/api/planning', planningRouter);
  app.use('/api/journeys', journeysRouter);
  app.use('/api/discover', discoverRouter);
  app.use('/api/community', communityRouter);
  app.use('/api/admin', adminRouter);

  // 404 兜底
  app.use((_req: Request, res: Response) => {
    res.status(404).json(fail(ErrorCode.NOT_FOUND, '资源不存在'));
  });

  // 全局错误处理（统一响应格式，§5.2）
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const bodyError = err as { type?: string } | null;
    if (bodyError?.type === 'entity.parse.failed' || bodyError?.type === 'entity.too.large') {
      const tooLarge = bodyError.type === 'entity.too.large';
      res.status(tooLarge ? 413 : 400).json(fail(ErrorCode.VALIDATION_FAILED,
        tooLarge ? '请求体超过大小限制' : '请求体不是有效的 JSON'));
      return;
    }
    if (err instanceof AppError) {
      logger.warn(`AppError[${err.code}]: ${err.message}`);
      res.status(err.httpStatus).json({...fail(err.code, err.message), ...(err.reason ? {data:{reason:err.reason}} : {})});
      return;
    }
    const message = err instanceof Error ? err.message : '服务器内部错误';
    logger.error(`未捕获异常：${message}`);
    res.status(500).json(fail(ErrorCode.INTERNAL_ERROR, '服务器内部错误'));
  });

  return app;
}

/**
 * 启动服务：初始化数据库 → 创建应用 → 监听端口。
 */
function bootstrap(): void {
  initDatabase();
  const app = createApp();
  logConfigSummary();
  const server = app.listen(appConfig.port, appConfig.host, () => {
    logger.info(`AskWay 后端已启动 → http://${appConfig.host}:${appConfig.port}`);
    logger.info(`健康检查 → http://${appConfig.host}:${appConfig.port}/api/health`);
    logger.info(`MapProvider = ${appConfig.mapProvider}`);
  });

  const shutdown = (signal: string): void => {
    logger.info(`收到 ${signal}，正在优雅关闭…`);
    server.close(() => {
      closeDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

// 仅在直接被运行时启动（被 import 时不启动，便于将来单测）
const isMain = process.argv[1]?.replace(/\\/g, '/').endsWith('app.ts') === true
  || process.argv[1]?.replace(/\\/g, '/').endsWith('app.js') === true;
if (isMain) {
  bootstrap();
}
