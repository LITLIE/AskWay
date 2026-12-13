import { Router } from 'express';
import { z } from 'zod';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { asyncHandler } from '../../shared/response.js';
import { withOperationLimit } from '../../shared/resource-limits.js';
import { validate } from '../../shared/validation.js';
import { requireAuth } from '../auth/middleware.js';
import { listJourneys } from '../tripplan/service.js';
import { getPlanningDraft, newPlanningDraft } from './service.js';

export const planningRouter = Router();
export const journeysRouter = Router();
planningRouter.use(requireAuth);
journeysRouter.use(requireAuth);
const newDraftSchema = z.object({ expectedPrefId: z.string().min(1).max(200) }).strict();
function userId(req: { userId?: string }): string {
  if (!req.userId) throw new AppError(ErrorCode.UNAUTHORIZED, '未登录', 401);
  return req.userId;
}
planningRouter.get('/draft', asyncHandler(async (req, res) => {
  res.success(getPlanningDraft(userId(req)));
}));
planningRouter.post('/new', asyncHandler(async (req, res) => {
  const id = userId(req), body = validate(newDraftSchema, req.body);
  res.success(await withOperationLimit(id, async () => newPlanningDraft(id, body.expectedPrefId)), '已开始新的旅行规划');
}));
journeysRouter.get('/', asyncHandler(async (req, res) => {
  const items = listJourneys(userId(req));
  res.success({ total: items.length, items });
}));
