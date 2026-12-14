import { randomUUID } from 'node:crypto';
import { getDb } from '../../db/index.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import type { PlanningMessage } from '../../shared/types.js';
import { buildView, createPreference, getPreference, type ConditionView } from '../condition/service.js';
import { currentJourney, ensureCurrentJourney, readDraftMessages, type DraftMessagePage } from './store.js';

export interface PlanningDraft {
  journeyId: string;
  title: string;
  condition: ConditionView;
  messages: PlanningMessage[];
  messagesTotal: number;
  messagesHasMore: boolean;
  messagesBefore?: number;
}

export function getPlanningDraft(userId: string, options: { limit?: number; before?: number } = {}): PlanningDraft {
  const preference = getPreference(userId);
  const journey = ensureCurrentJourney(userId, preference.prefId);
  const page: DraftMessagePage = readDraftMessages(userId, journey.journeyId, preference.prefId, options);
  return { journeyId: journey.journeyId, title: journey.title, condition: buildView(preference),
    messages: page.items, messagesTotal: page.total, messagesHasMore: page.hasMore, ...(page.before !== undefined ? { messagesBefore: page.before } : {}) };
}

/** The route uses the same per-account operation lock as dialogs, proposals and saves. */
export function newPlanningDraft(userId: string, expectedPrefId: string): PlanningDraft {
  return getDb().transaction(() => {
    const current = getPreference(userId);
    if (current.prefId !== expectedPrefId) throw new AppError(ErrorCode.VERSION_CONFLICT, '当前草稿已改变，请刷新后再新建规划');
    const preference = createPreference(userId), journeyId = `J-${randomUUID()}`, now = new Date().toISOString();
    getDb().prepare('INSERT INTO JOURNEY_GROUP(journey_id,user_id,pref_id,title,created_at,updated_at) VALUES(?,?,?,?,?,?)')
      .run(journeyId, userId, preference.prefId, '新的旅行', now, now);
    getDb().prepare('UPDATE PLANNING_DRAFT SET journey_id=? WHERE user_id=?').run(journeyId, userId);
    if (currentJourney(userId)?.prefId !== preference.prefId) throw new AppError(ErrorCode.VERSION_CONFLICT, '未能切换当前草稿，请重试');
    return getPlanningDraft(userId);
  }).immediate();
}
