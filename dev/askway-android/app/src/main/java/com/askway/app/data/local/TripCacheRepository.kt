package com.askway.app.data.local

import android.content.Context
import androidx.room.*
import com.askway.app.data.SessionScope
import com.askway.app.trip.OwnedSnapshotCodec
import com.askway.app.trip.TripSnapshot

@Entity(tableName = "owned_snapshots", primaryKeys = ["scopeKey","versionId"])
data class OwnedSnapshotEntity(val scopeKey: String, val versionId: String, val payload: String)

@Entity(tableName = "trip_state", primaryKeys = ["scopeKey"])
data class TripStateEntity(val scopeKey: String, val executionVersionId: String? = null, val latestVersionId: String? = null)

@Dao
interface TripCacheDao {
    @Query("SELECT * FROM owned_snapshots WHERE scopeKey=:scopeKey")
    suspend fun snapshots(scopeKey: String): List<OwnedSnapshotEntity>
    @Query("SELECT * FROM trip_state WHERE scopeKey=:scopeKey LIMIT 1")
    suspend fun state(scopeKey: String): TripStateEntity?
    @Query("SELECT * FROM owned_snapshots WHERE scopeKey=:scopeKey AND versionId=:versionId LIMIT 1")
    suspend fun snapshot(scopeKey: String, versionId: String): OwnedSnapshotEntity?
    @Upsert suspend fun putSnapshot(row: OwnedSnapshotEntity)
    @Upsert suspend fun putState(row: TripStateEntity)
}

class TripCacheRepository(context: Context, private val scope: SessionScope) {
    data class Saved(val execution: TripSnapshot?, val latest: TripSnapshot?)
    private val db = AppDatabase.get(context)
    private val dao = db.tripCacheDao()
    suspend fun history(): List<TripSnapshot> = dao.snapshots(scope.key).mapNotNull {
        OwnedSnapshotCodec.decode(it.payload)?.takeIf { snapshot -> snapshot.userId == scope.userId && snapshot.versionId == it.versionId }
    }.sortedWith(compareByDescending<TripSnapshot> { it.versionNo }.thenByDescending { it.fetchedAtMillis })
    suspend fun restore(): Saved = db.withTransaction {
        val row = dao.state(scope.key)
        Saved(read(row?.executionVersionId),read(row?.latestVersionId))
    }
    suspend fun cached(versionId: String): TripSnapshot? = read(versionId)
    suspend fun cacheLatest(snapshot: TripSnapshot?) = db.withTransaction {
        val state = dao.state(scope.key) ?: TripStateEntity(scope.key)
        val accepted = snapshot?.let { write(it) }
        dao.putState(state.copy(latestVersionId = accepted?.versionId))
        accepted
    }
    suspend fun select(snapshot: TripSnapshot) = db.withTransaction {
        val accepted = write(snapshot)
        val state = dao.state(scope.key) ?: TripStateEntity(scope.key)
        dao.putState(state.copy(executionVersionId = accepted.versionId))
        accepted
    }
    suspend fun progressCount(versionId: String): Int =
        db.progressDao().getByVersion(scope.key,versionId).count { it.arrived || it.played }
    private suspend fun write(snapshot: TripSnapshot): TripSnapshot {
        require(snapshot.userId == scope.userId) { "不能保存其他账号的行程" }
        val previous = read(snapshot.versionId)
        require(previous == null || previous.sameSelectionAs(snapshot)) { "同一版本返回了不同活动，请重新读取行程" }
        // Selection and a network refresh can finish in either order. A delayed old
        // selection must not overwrite a newer same-version download already on disk.
        val accepted = if (previous != null && previous.fetchedAtMillis > snapshot.fetchedAtMillis) previous else snapshot
        dao.putSnapshot(OwnedSnapshotEntity(scope.key,accepted.versionId,OwnedSnapshotCodec.encode(accepted)))
        return accepted
    }
    private suspend fun read(versionId: String?): TripSnapshot? {
        if (versionId == null) return null
        val row = dao.snapshot(scope.key,versionId) ?: return null
        return OwnedSnapshotCodec.decode(row.payload)?.takeIf { it.userId == scope.userId && it.versionId == versionId }
    }
}
