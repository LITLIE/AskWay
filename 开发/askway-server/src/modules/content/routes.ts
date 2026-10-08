/**
 * modules/content/routes.ts —— 内容路由
 *
 * 端点（公开，无需认证）：
 *   GET /api/attractions                 景点列表
 *   GET /api/attractions/:id             景点详情
 *   GET /api/guides?attractionId=ZS-001  讲解内容（可按景点过滤）
 */

import { Router } from 'express';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { asyncHandler } from '../../shared/response.js';
import { getAttraction, getGuide, listAttractions, listGuides } from './service.js';

/** 内容路由。 */
export const contentRouter = Router();

contentRouter.get(
  '/attractions',
  asyncHandler(async (_req, res) => {
    const list = listAttractions();
    res.success({ total: list.length, items: list });
  })
);

contentRouter.get(
  '/attractions/:id',
  asyncHandler(async (req, res) => {
    const id = req.params.id ?? '';
    const attraction = getAttraction(id);
    if (!attraction) {
      throw new AppError(ErrorCode.NOT_FOUND, `景点不存在：${id}`);
    }
    res.success(attraction);
  })
);

contentRouter.get(
  '/guides',
  asyncHandler(async (req, res) => {
    const attractionId = typeof req.query.attractionId === 'string' ? req.query.attractionId : undefined;
    const list = listGuides(attractionId);
    res.success({ total: list.length, items: list });
  })
);

contentRouter.get(
  '/guides/:attractionId',
  asyncHandler(async (req, res) => {
    const attractionId = req.params.attractionId ?? '';
    const guide = getGuide(attractionId);
    if (!guide) {
      throw new AppError(ErrorCode.NOT_FOUND, `该景点暂无讲解内容：${attractionId}`);
    }
    res.success(guide);
  })
);
