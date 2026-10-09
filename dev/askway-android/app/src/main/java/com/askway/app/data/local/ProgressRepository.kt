package com.askway.app.data.local

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

class ProgressRepository(context: Context, private val scopeKey: String) {
    private val dao = AppDatabase.get(context).progressDao()
    private val mutex = Mutex()
    private val state = MutableStateFlow<Map<String, ProgressEntity>>(emptyMap())
    val progress = state.asStateFlow()
    suspend fun markCompleted(versionId: String, activityId: String, completed: Boolean) = mutex.withLock {
        dao.markCompleted(scopeKey,versionId,activityId,completed,System.currentTimeMillis())
        refresh(versionId)
    }
    suspend fun load(versionId: String) = mutex.withLock { refresh(versionId) }
    suspend fun markArrived(versionId: String, activityId: String, arrived: Boolean) = mutex.withLock {
        dao.markArrived(scopeKey,versionId,activityId,arrived,System.currentTimeMillis())
        refresh(versionId)
    }
    suspend fun markPlayed(versionId: String, activityId: String, cooldownMillis: Long) = mutex.withLock {
        val now = System.currentTimeMillis()
        dao.markPlayed(scopeKey,versionId,activityId,now,now + cooldownMillis)
        refresh(versionId)
    }
    fun playedIds(): Set<String> = state.value.filterValues { it.played }.keys
    fun cooldownMap(): Map<String, Long> = state.value.mapValues { it.value.cooldownUntil }
    fun arrivedCount() = state.value.count { it.value.arrived }
    private suspend fun refresh(versionId: String) {
        state.value = dao.getByVersion(scopeKey,versionId).associateBy { it.activityId }
    }
}
