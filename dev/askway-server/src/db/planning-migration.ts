import type Database from 'better-sqlite3';

/** Legacy accounts have no reliable trip grouping: preserve all their versions in one explicit history group. */
export function migratePlanningJourneys(db: Database.Database): void {
  const migrationId = 'planning-journeys-v1';
  if (db.prepare('SELECT 1 FROM DATA_MIGRATION WHERE migration_id=?').get(migrationId)) return;
  const now = new Date().toISOString();
  const users = db.prepare('SELECT user_id FROM USER').all() as { user_id: string }[];
  for (const { user_id: userId } of users) {
    const current = db.prepare('SELECT pref_id FROM PREFERENCE WHERE user_id=? ORDER BY updated_at DESC, rowid DESC LIMIT 1')
      .get(userId) as { pref_id: string } | undefined;
    const hasVersions = Boolean(db.prepare('SELECT 1 FROM TRIP_VERSION WHERE user_id=? AND journey_id IS NULL LIMIT 1').get(userId));
    if (!hasVersions && !current) continue;
    const journeyId = `${hasVersions ? 'J-history-' : 'J-initial-'}${userId}`;
    const title = hasVersions ? '历史行程' : '新的旅行';
    db.prepare('INSERT INTO JOURNEY_GROUP(journey_id,user_id,pref_id,title,created_at,updated_at) VALUES(?,?,?,?,?,?)')
      .run(journeyId, userId, current?.pref_id ?? null, title, now, now);
    if (hasVersions) {
      const versions = db.prepare('SELECT version_id,summary FROM TRIP_VERSION WHERE user_id=? AND journey_id IS NULL')
        .all(userId) as { version_id: string; summary: string }[];
      for (const version of versions) {
        const summary = { ...JSON.parse(version.summary || '{}'), journeyId, journeyTitle: title };
        db.prepare('UPDATE TRIP_VERSION SET journey_id=?,summary=? WHERE version_id=? AND user_id=?')
          .run(journeyId, JSON.stringify(summary), version.version_id, userId);
      }
    }
    if (current) db.prepare('INSERT INTO PLANNING_DRAFT(user_id,journey_id) VALUES(?,?)').run(userId, journeyId);
  }
  db.prepare('INSERT INTO DATA_MIGRATION(migration_id,applied_at) VALUES(?,?)').run(migrationId, now);
}
