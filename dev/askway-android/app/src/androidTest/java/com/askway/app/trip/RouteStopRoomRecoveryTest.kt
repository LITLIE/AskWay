package com.askway.app.trip

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.askway.app.data.SessionScope
import com.askway.app.data.dto.*
import com.askway.app.data.local.AppDatabase
import com.askway.app.data.local.RoomTripCacheStore
import com.askway.app.data.local.TripCacheRepository
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

/** Real disk Room adapter, repository and whitelist codec, closed and reopened between operations. */
@RunWith(AndroidJUnit4::class)
class RouteStopRoomRecoveryTest {
    @Test fun selectedFactsRecoverFromDiskOnlyInsideTheirOriginalScopeAndVersion() = runBlocking {
        val target=InstrumentationRegistry.getInstrumentation().targetContext
        val isolated=IsolatedRoomTestContext(target,File(target.filesDir,"g2-room-recovery-${System.nanoTime()}"))
        val directory=isolated.directory
        // Test-only singleton isolation; production exposes no reset/backdoor and the normal DB stays untouched.
        val singleton=AppDatabase::class.java.getDeclaredField("instance").apply { isAccessible=true }
        val previous=singleton.get(null)
        var opened: AppDatabase?=null
        try {
            singleton.set(null,null)
            val scope=SessionScope.of("https://synthetic.invalid","g2-owner")
            // Same four synthetic anchors/two waypoints/15-minute stop as the shared G2 fixture.
            val selected=listOf(
                RouteStopDto("g2-o","ORIGIN","合成起点",CoordinateDto(22.26,113.54),source="MAP_PICK"),
                RouteStopDto("g2-w1","WAYPOINT","合成停留点",CoordinateDto(22.268,113.548),source="POI_SEARCH",stayMinutes=15,note="合成停留备注"),
                RouteStopDto("g2-w2","WAYPOINT","合成位置点",CoordinateDto(22.26699206607383,113.57504930997735),source="MY_LOCATION",note="保留身份"),
                RouteStopDto("g2-d","DESTINATION","合成终点",CoordinateDto(22.286,113.582),source="USER_TEXT"))
            val snapshot=TripSnapshot("g2-version-7",7,"CONFIRMED",SummaryDto(routeSnapshotKind="SELECTION_ONLY"),emptyList(),
                "2026-11-06T00:00:00Z",1000,userId=scope.userId,routeStops=selected,waypointMode="MANUAL",
                stayEvents=listOf(StayEventDto("g2-w1",0,15)))
            val store=RoomTripCacheStore(isolated); opened=AppDatabase.get(isolated)
            assertEquals(isolated.databaseFile,File(requireNotNull(opened.openHelper.writableDatabase.path)).canonicalFile)
            assertNotEquals(target.getDatabasePath("askway_progress.db").canonicalFile,isolated.databaseFile)
            val repo=TripCacheRepository(store,scope)
            repo.select(snapshot); repo.cacheLatest(snapshot)
            val payload=store.dao.snapshot(scope.key,"g2-version-7")!!.payload
            assertEquals(selected,OwnedSnapshotCodec.decode(payload)!!.routeStops)
            assertFalse(payload.contains("provider")); assertFalse(payload.contains("planReceipt"))
            opened.close(); opened=null; singleton.set(null,null)
            assertTrue(File(directory,"askway_progress.db").isFile)
            val restoredStore=RoomTripCacheStore(isolated); opened=AppDatabase.get(isolated)
            assertEquals(isolated.databaseFile,File(requireNotNull(opened.openHelper.writableDatabase.path)).canonicalFile)
            val restored=TripCacheRepository(restoredStore,scope).restore()
            assertEquals("g2-version-7",restored.execution!!.versionId); assertEquals(7,restored.execution!!.versionNo)
            assertEquals("g2-owner",restored.execution!!.userId); assertEquals(selected,restored.execution!!.routeStops)
            assertEquals(listOf("g2-o","g2-w1","g2-w2","g2-d"),restored.execution!!.routeStops!!.map { it.stopId })
            assertEquals(2,restored.execution!!.routeStops!!.count { it.role=="WAYPOINT" })
            assertEquals(15,restored.execution!!.routeStops!![1].stayMinutes)
            assertEquals("MANUAL",restored.execution!!.waypointMode); assertEquals(snapshot.stayEvents,restored.execution!!.stayEvents)
            assertEquals("g2-version-7",restored.latest!!.versionId)
            assertNull(TripCacheRepository(restoredStore,scope).cached("wrong-version"))
            assertNull(TripCacheRepository(restoredStore,SessionScope.of("https://synthetic.invalid","other-owner")).restore().execution)
            assertNull(TripCacheRepository(restoredStore,SessionScope.of("https://other.invalid","g2-owner")).restore().execution)
        } finally {
            opened?.close(); singleton.set(null,previous)
            // Only the exact test-created directory is removed; never the production database.
            directory.listFiles()?.forEach { require(it.canonicalFile.parentFile==directory); it.delete() }; directory.delete()
        }
    }
}
