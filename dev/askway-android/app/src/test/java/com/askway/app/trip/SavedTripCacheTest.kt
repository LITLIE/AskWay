package com.askway.app.trip

import com.askway.app.data.*
import com.askway.app.data.dto.*
import com.askway.app.data.local.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test

/** Real snapshot codec, cache repository and list grouping; only network and DAO I/O are substituted. */
class SavedTripCacheTest {
    private val scope=SessionScope.of("https://saved-trip.test","u1")
    private class Store:TripCacheStore {
        val rows=mutableMapOf<Pair<String,String>,OwnedSnapshotEntity>()
        val states=mutableMapOf<String,TripStateEntity>()
        override val dao=object:TripCacheDao {
            override suspend fun snapshots(scopeKey:String)=rows.values.filter { it.scopeKey==scopeKey }
            override suspend fun state(scopeKey:String)=states[scopeKey]
            override suspend fun snapshot(scopeKey:String,versionId:String)=rows[scopeKey to versionId]
            override suspend fun putSnapshot(row:OwnedSnapshotEntity){rows[row.scopeKey to row.versionId]=row}
            override suspend fun putState(row:TripStateEntity){states[row.scopeKey]=row}
        }
        override suspend fun <T> transaction(block:suspend()->T):T=block()
        override suspend fun progressCount(scopeKey:String,versionId:String)=0
    }
    private fun snapshot()=TripSnapshot("v3",3,"CONFIRMED",
        SummaryDto(spotCount=1,journeyId="j-nov20",journeyTitle="11月20日珠海行程"),
        listOf(Spot("activity-1",1,"ZS-001","珠海渔女",22.26,113.58,300.0,18,
            "2026-11-20T08:00:00+08:00","2026-11-20T08:18:00+08:00",0,0,"WALK","用户选择",
            "珠海渔女讲解。","开放信息",false,"费用信息")),"2026-11-16T05:00:00Z",1000L,"u1",tripDate="2026-11-20")
    private fun saved()=SaveResponseDto(status="SAVED",versionId="v3",versionNo=3,created=true)

    @Test fun savedTripAppearsOfflineWithoutOpeningItsDetailFirst()=runBlocking {
        val store=Store();val cache=TripCacheRepository(store,scope);val fetched=mutableListOf<String>()
        val downloader=SavedTripCache("u1",{id->fetched+=id;ApiResult.Success(snapshot())},{cache.cacheSaved(it)}){true}
        assertEquals(SavedTripCacheStatus.READY,downloader.download(saved()))
        assertEquals(listOf("v3"),fetched)
        val reopened=TripCacheRepository(store,scope)
        val history=reopened.history();assertEquals(1,history.size);assertTrue(history.single().offline)
        assertEquals(18,history.single().spots.single().stayDurationMin)
        assertNull(history.single().spots.single().plannedArrive) // Live route timing remains excluded.
        assertEquals("2026-11-20",history.single().tripDate)
        assertEquals("珠海渔女讲解。",history.single().spots.single().guideText)
        val cards=JourneyGrouping.merge(emptyList(),history,null,"u1")
        assertEquals(1,cards.size);assertEquals("11月20日珠海行程",cards.single().title)
        assertEquals("2026-11-20",cards.single().tripDate)
    }
    @Test fun savingAnotherTripPreservesExistingExecutionAndLatestPointers()=runBlocking {
        val store=Store();val cache=TripCacheRepository(store,scope)
        val old=snapshot().copy(versionId="v2",versionNo=2)
        cache.select(old);cache.cacheLatest(old)
        val downloader=SavedTripCache("u1",{ApiResult.Success(snapshot())},{cache.cacheSaved(it)}){true}
        downloader.download(saved())
        val reopened=TripCacheRepository(store,scope);assertEquals(2,reopened.history().size)
        assertEquals("v2",reopened.restore().execution?.versionId);assertEquals("v2",reopened.restore().latest?.versionId)
    }
    @Test fun wrongUserOrVersionMustNeverEnterOfflineHistory()=runBlocking {
        for(wrong in listOf(snapshot().copy(userId="other"),snapshot().copy(versionId="wrong"),snapshot().copy(versionNo=4))){
            var writes=0;val downloader=SavedTripCache("u1",{ApiResult.Success(wrong)},{writes++}){true}
            assertEquals(SavedTripCacheStatus.UNAVAILABLE,downloader.download(saved()));assertEquals(0,writes)
        }
    }
    @Test fun staleSessionAfterReadCannotWriteIntoCache()=runBlocking {
        var current=true;var writes=0
        val downloader=SavedTripCache("u1",{current=false;ApiResult.Success(snapshot())},{writes++}){current}
        assertEquals(SavedTripCacheStatus.UNAVAILABLE,downloader.download(saved()));assertEquals(0,writes)
    }
    @Test fun failedReadLeavesAcknowledgedTripUncachedAndDoesNotInventSnapshot()=runBlocking {
        var writes=0;val downloader=SavedTripCache("u1",{ApiResult.Transport("offline")},{writes++}){true}
        assertEquals(SavedTripCacheStatus.UNAVAILABLE,downloader.download(saved()));assertEquals(0,writes)
    }
    @Test fun partialContentPersistsOwnedTripWithItsDownloadWarning()=runBlocking {
        val cache=TripCacheRepository(Store(),scope)
        val downloader=SavedTripCache("u1",{ApiResult.Success(snapshot().copy(contentWarnings=listOf("讲解未下载")))},{cache.cacheSaved(it)}){true}
        assertEquals(SavedTripCacheStatus.PARTIAL,downloader.download(saved()))
        assertEquals(listOf("讲解未下载"),cache.history().single().contentWarnings)
    }
    @Test(expected=CancellationException::class) fun cancellationDoesNotBecomeSuccessfulCache()=runBlocking {
        SavedTripCache("u1",{throw CancellationException("leave")},{error("must not write")}){true}.download(saved())
        Unit
    }
    @Test fun downloadedServerVersionRetainsConfirmedDepartureDate()=runBlocking {
        val api=object:AskWayApi {
            override suspend fun tripDetail(versionId:String)=ApiResponse(code=0,data=TripLatestDto(
                version=TripVersionDto("v3","u1",3,"CONFIRMED",SummaryDto(spotCount=1),mapOf("tripDate" to "2026-11-20")),
                activities=listOf(TripActivityDto(activityId="a1",versionId="v3",seq=1,attractionId="ZS-001",attractionName="珠海渔女"))))
            override suspend fun latestTrip()=tripDetail("v3")
            override suspend fun attractions()=ApiResponse(code=0,data=AttractionListDto())
            override suspend fun guides()=ApiResponse(code=0,data=GuideListDto())
            override suspend fun searchPlaces(body:PlaceSearchRequest):ApiResponse<PlaceSearchDto> = error("unused")
            override suspend fun health()=ApiResponse(code=0,data=HealthDto())
            override suspend fun me()=ApiResponse(code=0,data=UserDto(userId="u1"))
            override suspend fun register(body:RegisterRequest)=ApiResponse(code=0,data=SessionDto())
            override suspend fun login(body:LoginRequest)=ApiResponse(code=0,data=SessionDto())
        }
        val downloaded=(TripRepository(api,"u1").fetchLatest("v3") as ApiResult.Success).data!!
        assertEquals("2026-11-20",downloaded.tripDate)
    }
    @Test fun closingSaveCallerDoesNotCancelApplicationOwnedDownload()=runBlocking {
        val cache=TripCacheRepository(Store(),scope);val entered=CompletableDeferred<Unit>();val finish=CompletableDeferred<Unit>()
        val appScope=CoroutineScope(SupervisorJob()+Dispatchers.Unconfined)
        try {
            val downloader=SavedTripCache("u1",{entered.complete(Unit);finish.await();ApiResult.Success(snapshot())},{cache.cacheSaved(it)}){true}
            val caller=launch(start=CoroutineStart.UNDISPATCHED){downloader.downloadForSave(appScope,saved())}
            entered.await();caller.cancelAndJoin();finish.complete(Unit)
            appScope.coroutineContext[Job]!!.children.toList().joinAll()
            assertEquals("v3",cache.history().singleOrNull()?.versionId)
        } finally { appScope.cancel() }
    }
}
