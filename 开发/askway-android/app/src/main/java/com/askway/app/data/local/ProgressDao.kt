package com.askway.app.data.local

import androidx.room.*

@Dao
abstract class ProgressDao {
    @Query("SELECT * FROM exec_progress WHERE scopeKey = :scopeKey AND versionId = :versionId")
    abstract suspend fun getByVersion(scopeKey: String, versionId: String): List<ProgressEntity>

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    abstract suspend fun insertIfAbsent(row: ProgressEntity)

    @Query("UPDATE exec_progress SET arrived=:arrived, completed=CASE WHEN :arrived=0 THEN 0 ELSE completed END, updatedAt=:now WHERE scopeKey=:scopeKey AND versionId=:versionId AND activityId=:activityId")
    abstract suspend fun setArrived(scopeKey: String, versionId: String, activityId: String, arrived: Boolean, now: Long)

    @Query("UPDATE exec_progress SET played=1, playedAt=:now, cooldownUntil=:cooldownUntil, updatedAt=:now WHERE scopeKey=:scopeKey AND versionId=:versionId AND activityId=:activityId")
    abstract suspend fun setPlayed(scopeKey: String, versionId: String, activityId: String, now: Long, cooldownUntil: Long)

    @Query("UPDATE exec_progress SET completed=:completed, arrived=CASE WHEN :completed=1 THEN 1 ELSE arrived END, updatedAt=:now WHERE scopeKey=:scopeKey AND versionId=:versionId AND activityId=:activityId")
    abstract suspend fun setCompleted(scopeKey: String, versionId: String, activityId: String, completed: Boolean, now: Long)

    @Transaction
    open suspend fun markCompleted(scopeKey: String, versionId: String, activityId: String, completed: Boolean, now: Long) {
        insertIfAbsent(ProgressEntity(scopeKey,versionId,activityId))
        setCompleted(scopeKey,versionId,activityId,completed,now)
    }

    @Transaction
    open suspend fun markArrived(scopeKey: String, versionId: String, activityId: String, arrived: Boolean, now: Long) {
        insertIfAbsent(ProgressEntity(scopeKey,versionId,activityId))
        setArrived(scopeKey,versionId,activityId,arrived,now)
    }
    @Transaction
    open suspend fun markPlayed(scopeKey: String, versionId: String, activityId: String, now: Long, cooldownUntil: Long) {
        insertIfAbsent(ProgressEntity(scopeKey,versionId,activityId))
        setPlayed(scopeKey,versionId,activityId,now,cooldownUntil)
    }
}
