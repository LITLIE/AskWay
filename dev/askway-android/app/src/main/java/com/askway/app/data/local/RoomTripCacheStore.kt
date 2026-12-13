package com.askway.app.data.local

import android.content.Context
import androidx.room.withTransaction

/** Actual Android persistence keeps the original Room transaction and account-scoped progress. */
internal class RoomTripCacheStore(context: Context) : TripCacheStore {
    private val db = AppDatabase.get(context)
    override val dao = db.tripCacheDao()
    override suspend fun <T> transaction(block: suspend () -> T): T = db.withTransaction { block() }
    override suspend fun progressCount(scopeKey: String,versionId: String): Int =
        db.progressDao().getByVersion(scopeKey,versionId).count { it.arrived || it.played }
}
