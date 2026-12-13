import { randomUUID } from 'node:crypto';
import { getDb } from '../../db/index.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import type { PlanningMessage, Preference } from '../../shared/types.js';

export interface CurrentJourney { journeyId: string; title: string; prefId: string }
export function currentJourney(userId: string): CurrentJourney | undefined {
  return getDb().prepare(`SELECT j.journey_id AS journeyId,j.title,j.pref_id AS prefId
    FROM PLANNING_DRAFT d JOIN JOURNEY_GROUP j ON j.journey_id=d.journey_id AND j.user_id=d.user_id
    WHERE d.user_id=?`).get(userId) as CurrentJourney | undefined;
}

/** Called by the existing condition service too, so legacy clients share the same current draft. */
export function ensureCurrentJourney(userId: string, prefId: string): CurrentJourney {
  const existing = currentJourney(userId);
  if (existing) {
    if (existing.prefId !== prefId) throw new AppError(ErrorCode.VERSION_CONFLICT, '当前旅行已改变，请刷新草稿后重试');
    return existing;
  }
  return getDb().transaction(() => {
    const journeyId = `J-${randomUUID()}`, now = new Date().toISOString(), title = '新的旅行';
    getDb().prepare('INSERT INTO JOURNEY_GROUP(journey_id,user_id,pref_id,title,created_at,updated_at) VALUES(?,?,?,?,?,?)')
      .run(journeyId, userId, prefId, title, now, now);
    getDb().prepare('INSERT INTO PLANNING_DRAFT(user_id,journey_id) VALUES(?,?)').run(userId, journeyId);
    return { journeyId, prefId, title };
  })();
}

export function titleForPreference(pref: Preference): string {
  const place = pref.origin && pref.destination && pref.origin !== pref.destination
    ? `${pref.origin}至${pref.destination}` : pref.origin ?? pref.destination ?? '';
  return [pref.tripDate, place ? `${place}旅行` : '旅行'].filter(Boolean).join(' ') || '新的旅行';
}

export function updateJourneyTitle(pref: Preference): void {
  const journey = ensureCurrentJourney(pref.userId, pref.prefId);
  // The migration label makes legacy grouping explicit and must not imply guessed individual trips.
  if (journey.journeyId.startsWith('J-history-')) return;
  const title = pref.tripDate || pref.origin || pref.destination ? titleForPreference(pref) : '新的旅行';
  getDb().prepare('UPDATE JOURNEY_GROUP SET title=?,updated_at=? WHERE journey_id=? AND user_id=?')
    .run(title, pref.updatedAt, journey.journeyId, pref.userId);
}

/** Must run inside the same SQLite transaction as the successful condition patch. */
export function appendDialogMessages(userId: string, capturedPrefId: string, text: string, replies: string[]): void {
  const journey = currentJourney(userId);
  if (!journey || journey.prefId !== capturedPrefId) throw new AppError(ErrorCode.VERSION_CONFLICT, '当前旅行已改变，请刷新草稿后重试');
  const now = new Date().toISOString();
  const insert = getDb().prepare('INSERT INTO PLANNING_MESSAGE(message_id,user_id,journey_id,pref_id,role,text,created_at) VALUES(?,?,?,?,?,?,?)');
  insert.run(`M-${randomUUID()}`, userId, journey.journeyId, capturedPrefId, 'user', text, now);
  for (const reply of replies) insert.run(`M-${randomUUID()}`, userId, journey.journeyId, capturedPrefId, 'assistant', reply, now);
}

export function readDraftMessages(userId: string, journeyId: string, prefId: string): PlanningMessage[] {
  return getDb().prepare(`SELECT message_id AS id,role,text,created_at AS createdAt FROM PLANNING_MESSAGE
    WHERE user_id=? AND journey_id=? AND pref_id=? ORDER BY message_order`).all(userId, journeyId, prefId) as PlanningMessage[];
}
