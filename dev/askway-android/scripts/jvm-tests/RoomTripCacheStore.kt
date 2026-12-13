package com.askway.app.data.local

import android.content.Context

/** JVM has no Room runtime. Fail if a test accidentally requests the Android constructor. */
internal class RoomTripCacheStore(@Suppress("UNUSED_PARAMETER") context: Context) : TripCacheStore {
    init { error("Android Room requires a device; JVM tests must inject the DAO boundary") }
    override val dao: TripCacheDao get() = error("No Android Room in JVM tests")
    override suspend fun <T> transaction(block: suspend () -> T): T = error("No Android Room in JVM tests")
    override suspend fun progressCount(scopeKey: String,versionId: String): Int = error("No Android Room in JVM tests")
}
