package com.askway.app.data.local

/** Shared SQL contract, executable against SQLite without Android. */
object LocalSchemaMigration {
    val version2To3 = listOf(
        "ALTER TABLE exec_progress ADD COLUMN completed INTEGER NOT NULL DEFAULT 0"
    )
    val version1To2 = listOf(
        "ALTER TABLE exec_progress RENAME TO exec_progress_legacy",
        "CREATE TABLE IF NOT EXISTS exec_progress (scopeKey TEXT NOT NULL, versionId TEXT NOT NULL, activityId TEXT NOT NULL, arrived INTEGER NOT NULL, played INTEGER NOT NULL, playedAt INTEGER NOT NULL, cooldownUntil INTEGER NOT NULL, updatedAt INTEGER NOT NULL, PRIMARY KEY(scopeKey,versionId,activityId))",
        "INSERT INTO exec_progress SELECT 'legacy-unscoped', versionId, activityId, arrived, played, playedAt, cooldownUntil, updatedAt FROM exec_progress_legacy",
        "DROP TABLE exec_progress_legacy",
        "CREATE TABLE IF NOT EXISTS owned_snapshots (scopeKey TEXT NOT NULL, versionId TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(scopeKey,versionId))",
        "CREATE TABLE IF NOT EXISTS trip_state (scopeKey TEXT NOT NULL, executionVersionId TEXT, latestVersionId TEXT, PRIMARY KEY(scopeKey))"
    )
}
