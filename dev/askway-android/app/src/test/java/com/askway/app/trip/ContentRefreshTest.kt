package com.askway.app.trip

import com.askway.app.data.*
import com.askway.app.data.dto.*
import kotlinx.coroutines.runBlocking
import java.io.IOException
import org.junit.Assert.*
import org.junit.Test

class ContentRefreshTest {
    private class Api : AskWayApi {
        var contentFails = false
        var emptyGuides = false
        var user = "u1"
        var version = "v1"
        var attractionId = "s1"
        override suspend fun tripDetail(versionId: String) = latestTrip()
        override suspend fun register(body: RegisterRequest) = ApiResponse(code=0,data=SessionDto())
        override suspend fun login(body: LoginRequest) = ApiResponse(code=0,data=SessionDto())
        override suspend fun me() = ApiResponse(code=0,data=UserDto(userId=user))
        override suspend fun searchPlaces(body: PlaceSearchRequest): ApiResponse<PlaceSearchDto> = error("unused")
        override suspend fun health() = ApiResponse(code=0,data=HealthDto())
        override suspend fun latestTrip() = ApiResponse(code=0,data=TripLatestDto(
            version=TripVersionDto(versionId=version,userId=user,versionNo=1),
            activities=listOf(TripActivityDto(activityId="a1",seq=1,attractionId=attractionId,
                attractionName="新景点名称",lat=22.2,lng=113.5))))
        override suspend fun attractions(): ApiResponse<AttractionListDto> {
            if (contentFails) throw IOException("content timeout")
            return ApiResponse(code=0,data=AttractionListDto(items=listOf(AttractionDto(
                attractionId="s1",openInfo=OpenInfoDto("KNOWN","已下载开放信息"),
                feeInfo=FeeInfoDto("KNOWN",10,"已下载费用说明"),safetyNote="已下载安全提示"))))
        }
        override suspend fun guides(): ApiResponse<GuideListDto> {
            if (contentFails) throw IOException("guide timeout")
            return ApiResponse(code=0,data=GuideListDto(items=if (emptyGuides) emptyList() else listOf(
                GuideDto(attractionId="s1",text="已下载的讲解正文。",triggerRadius=125))))
        }
    }
    @Test fun failedOptionalReadRetainsSameVersionContentAcrossOwnedCacheRoundTrip() = runBlocking {
        val api = Api()
        var cached: TripSnapshot? = null
        val repository = TripRepository(api,"u1") { id -> cached?.takeIf { it.versionId == id } }
        cached = OwnedSnapshotCodec.decode(OwnedSnapshotCodec.encode((repository.fetchLatest() as ApiResult.Success).data!!))
        api.contentFails = true
        val refreshed = (repository.fetchLatest() as ApiResult.Success).data!!
        assertEquals("已下载的讲解正文。",refreshed.spots.single().guideText)
        assertEquals("已下载开放信息",refreshed.spots.single().openInfoText)
        assertEquals("已下载费用说明",refreshed.spots.single().feeInfoText)
        assertEquals(125.0,refreshed.spots.single().triggerRadiusMeters,0.0)
        assertEquals("新景点名称",refreshed.spots.single().name)
        assertTrue(refreshed.displayWarnings.any { it.contains("更新失败") })
        val restored = OwnedSnapshotCodec.decode(OwnedSnapshotCodec.encode(refreshed))!!
        assertEquals("已下载的讲解正文。",restored.spots.single().guideText)
        assertTrue(restored.displayWarnings.any { it.contains("更新失败") })
    }
    @Test fun authoritativeEmptyGuidesRemoveOldContentAndSuccessfulRetryClearsFailureWarning() = runBlocking {
        val api=Api()
        var cached: TripSnapshot?=null
        val repo=TripRepository(api,"u1") { cached }
        cached=(repo.fetchLatest() as ApiResult.Success).data!!
        api.contentFails=true
        cached=(repo.fetchLatest() as ApiResult.Success).data!!
        api.contentFails=false; api.emptyGuides=true
        val fresh=(repo.fetchLatest() as ApiResult.Success).data!!
        assertEquals("",fresh.spots.single().guideText)
        assertFalse(fresh.displayWarnings.any { it.contains("更新失败") })
    }
    @Test fun cachedFallbackNeverCrossesOwnerVersionOrActivitySelection() = runBlocking {
        val api=Api()
        val original=(TripRepository(api,"u1").fetchLatest() as ApiResult.Success).data!!
        api.contentFails=true
        val incompatible=listOf(original.copy(userId="u2"),original.copy(versionId="v2"),
            original.copy(spots=original.spots.map { it.copy(attractionId="different") }))
        for (cached in incompatible) {
            val fresh=(TripRepository(api,"u1") { cached }.fetchLatest() as ApiResult.Success).data!!
            assertEquals("",fresh.spots.single().guideText)
            assertTrue(fresh.displayWarnings.any { it.contains("更新失败") })
        }
    }
    @Test fun sameVersionOfferAdoptsFreshExecutionButOlderOrIncompatibleOffersDoNot() = runBlocking {
        val initial=(TripRepository(Api(),"u1").fetchLatest() as ApiResult.Success).data!!.copy(fetchedAtMillis=10)
        val updated=initial.copy(fetchedAtMillis=20,spots=initial.spots.map { it.copy(guideText="更新后的正文。") })
        TripSession.clear(); TripSession.activate("scope-a"); TripSession.select("scope-a",initial)
        TripSession.offer("scope-a",updated)
        assertEquals("更新后的正文。",TripSession.execution("scope-a")!!.spots.single().guideText)
        TripSession.offer("scope-a",initial)
        assertEquals("更新后的正文。",TripSession.execution("scope-a")!!.spots.single().guideText)
        TripSession.select("scope-a",initial)
        assertEquals("更新后的正文。",TripSession.execution("scope-a")!!.spots.single().guideText)
        TripSession.offer("scope-b",updated.copy(fetchedAtMillis=30))
        TripSession.offer("scope-a",updated.copy(userId="u2",fetchedAtMillis=30))
        assertEquals("u1",TripSession.execution("scope-a")!!.userId)
        TripSession.offer("scope-a",updated.copy(versionId="v2",fetchedAtMillis=30))
        assertEquals("v1",TripSession.execution("scope-a")!!.versionId)
        TripSession.clear()
    }
    @Test fun forbiddenOwnerNeverReadsLocalContentAndCacheReadFailureCannotPublishEmptySuccess() = runBlocking {
        val api=Api().apply { contentFails=true; user="u2" }
        var reads=0
        val repo=TripRepository(api,"u1") { reads++; null }
        assertEquals(ErrorCodes.FORBIDDEN,(repo.fetchLatest() as ApiResult.Business).code)
        assertEquals(0,reads)
        api.user="u1"
        val result=TripRepository(api,"u1") { throw IOException("disk unavailable") }.fetchLatest()
        assertTrue(result is ApiResult.Transport)
    }
}
