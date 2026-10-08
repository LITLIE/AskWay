package com.askway.app.data.local

import androidx.room.Entity

@Entity(tableName = "exec_progress", primaryKeys = ["scopeKey", "versionId", "activityId"])
data class ProgressEntity(
    val scopeKey: String, val versionId: String, val activityId: String,
    val arrived: Boolean = false, val played: Boolean = false, val playedAt: Long = 0L,
    val cooldownUntil: Long = 0L, val updatedAt: Long = 0L
)
