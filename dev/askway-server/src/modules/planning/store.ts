import { randomUUID } from 'node:crypto';
import { getDb } from '../../db/index.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import type { PlanningMessage, Preference } from '../../shared/types.js';

export interface CurrentJourney { journeyId: string; title: string; prefId: string }
export interface DraftMessagePage {
  items: PlanningMessage[];
  total: number;
  hasMore: boolean;
  /** Cursor for the next older page; absent when there are no older messages. */
  before?: number;
}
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

/**
 * Read a bounded page of messages for the UI. The default is the newest 50
 * messages, returned in chronological order. Older pages use the opaque
 * message_order cursor and remain scoped by all three server-owned identities.
 */
export function readDraftMessages(
  userId: string,
  journeyId: string,
  prefId: string,
  options: { limit?: number; before?: number } = {},
): DraftMessagePage {
  const limit = Math.max(1, Math.min(50, Math.trunc(options.limit ?? 50)));
  const before = options.before !== undefined && Number.isInteger(options.before) && options.before > 0
    ? options.before : undefined;
  const db = getDb();
  const total = (db.prepare(`SELECT COUNT(*) AS count FROM PLANNING_MESSAGE
    WHERE user_id=? AND journey_id=? AND pref_id=?`).get(userId, journeyId, prefId) as { count: number }).count;
  const rows = before === undefined
    ? db.prepare(`SELECT message_order AS messageOrder,message_id AS id,role,text,created_at AS createdAt
      FROM PLANNING_MESSAGE WHERE user_id=? AND journey_id=? AND pref_id=?
      ORDER BY message_order DESC LIMIT ?`).all(userId, journeyId, prefId, limit)
    : db.prepare(`SELECT message_order AS messageOrder,message_id AS id,role,text,created_at AS createdAt
      FROM PLANNING_MESSAGE WHERE user_id=? AND journey_id=? AND pref_id=? AND message_order < ?
      ORDER BY message_order DESC LIMIT ?`).all(userId, journeyId, prefId, before, limit);
  const ordered = rows.reverse() as Array<PlanningMessage & { messageOrder: number }>;
  const oldest = ordered[0]?.messageOrder;
  return {
    items: ordered.map(({ messageOrder: _order, ...message }) => message),
    total,
    hasMore: oldest !== undefined && db.prepare(`SELECT 1 FROM PLANNING_MESSAGE
      WHERE user_id=? AND journey_id=? AND pref_id=? AND message_order < ? LIMIT 1`)
      .get(userId, journeyId, prefId, oldest) !== undefined,
    ...(oldest !== undefined ? { before: oldest } : {}),
  };
}

/**
 * Context for the extractor is deliberately separate from the UI page reader.
 * It returns at most six recent messages and never accepts a client supplied
 * user or journey identity.
 */
export function readRecentDialogContext(userId: string, journeyId: string, prefId: string): PlanningMessage[] {
  const db = getDb();
  const rows = db.prepare(`SELECT message_id AS id,role,text,created_at AS createdAt
    FROM PLANNING_MESSAGE WHERE user_id=? AND journey_id=? AND pref_id=?
    ORDER BY message_order DESC LIMIT 6`).all(userId, journeyId, prefId) as PlanningMessage[];
  return rows.reverse();
}
