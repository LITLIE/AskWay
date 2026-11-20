package com.askway.app.trip

import com.askway.app.data.*
import com.askway.app.data.dto.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.runBlocking
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.*
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response

class TripRepositoryTest {
    private open class FakeApi : AskWayApi {
        override suspend fun tripDetail(versionId: String) = latestTrip()
        override suspend fun register(body: RegisterRequest) = ApiResponse(code = 0, data = SessionDto())
        override suspend fun login(body: LoginRequest) = ApiResponse(code = 0, data = SessionDto())
        override suspend fun me() = ApiResponse(code = 0, data = UserDto(userId = "user-a"))
        override suspend fun latestTrip() = ApiResponse(code = 0, data = TripLatestDto(
            version = TripVersionDto(versionId = "v1", userId = "user-a", versionNo = 1),
            activities = listOf(TripActivityDto(activityId = "a1", attractionId = "spot1", seq = 1))))
        override suspend fun attractions() = ApiResponse(code = 0, data = AttractionListDto())
        override suspend fun guides() = ApiResponse(code = 0, data = GuideListDto())
        override suspend fun searchPlaces(body: PlaceSearchRequest): ApiResponse<PlaceSearchDto> = error("unused")
        override suspend fun health() = ApiResponse(code = 0, data = HealthDto())
    }

    @Test fun http401PreservesBusinessCode() = runBlocking {
        val api = object : FakeApi() {
            override suspend fun latestTrip(): ApiResponse<TripLatestDto> = throw HttpException(
                Response.error<TripLatestDto>(401, "{\"code\":1002,\"message\":\"登录已过期\"}".toResponseBody()))
        }
        val result = TripRepository(api).fetchLatest()
        assertTrue(result is ApiResult.Business)
        assertEquals(1002, (result as ApiResult.Business).code)
        assertEquals("登录已过期", result.message)
    }

    @Test fun malformed403StillPreservesAuthorizationBoundary() = runBlocking {
        val api = object : FakeApi() {
            override suspend fun latestTrip(): ApiResponse<TripLatestDto> = throw HttpException(
                Response.error<TripLatestDto>(403, "not json".toResponseBody()))
        }
        assertEquals(1003, (TripRepository(api).fetchLatest() as? ApiResult.Business)?.code)
    }

    @Test fun cancellationEscapesLatestRequest() = runBlocking {
        val cancelled = CancellationException("view destroyed")
        val api = object : FakeApi() {
            override suspend fun latestTrip(): ApiResponse<TripLatestDto> = throw cancelled
        }
        try { TripRepository(api).fetchLatest(); fail("Cancellation was swallowed") }
        catch (actual: CancellationException) { assertSame(cancelled, actual) }
    }

    @Test fun cancellationEscapesOptionalContentJoin() = runBlocking {
        val api = object : FakeApi() {
            override suspend fun attractions(): ApiResponse<AttractionListDto> = throw CancellationException("cancel join")
        }
        try { TripRepository(api).fetchLatest(); fail("Content join swallowed cancellation") }
        catch (_: CancellationException) { }
    }

    @Test fun cancellationEscapesLogin() = runBlocking {
        val api = object : FakeApi() {
            override suspend fun login(body: LoginRequest): ApiResponse<SessionDto> = throw CancellationException("cancel login")
        }
        try { TripRepository(api).login("a", "test-password"); fail("Login swallowed cancellation") }
        catch (_: CancellationException) { }
    }

    @Test fun refusesDifferentOwnerEvenWhenHttpSucceeds() = runBlocking {
        val result = TripRepository(FakeApi(),expectedUserId = "user-b").fetchLatest()
        assertEquals(1003,(result as? ApiResult.Business)?.code)
    }

    @Test fun finalLegTimezoneAndUnknownFeeReachExecutionSnapshot() = runBlocking {
        val api = object : FakeApi() {
            override suspend fun latestTrip() = ApiResponse(code = 0,data = TripLatestDto(
                version = TripVersionDto(versionId="v2",userId="user-a",versionNo=2,summary=SummaryDto(timeZone="Asia/Shanghai")),
                activities = listOf(TripActivityDto(activityId="a1",attractionId="spot1",seq=1,feeState="UNKNOWN",notices=listOf("费用待核实"))),
                destination=RoutePointDto("终点",CoordinateDto(22.27,113.58)),
                legs=listOf(TripLegDto(seq=2,seconds=600,to=RoutePointDto("终点"))),
                warnings=listOf("班次待确认")))
        }
        val snapshot = (TripRepository(api,"user-a").fetchLatest() as ApiResult.Success).data!!
        assertEquals("终点",snapshot.destination?.name)
        assertEquals(600,snapshot.legs.single().seconds)
        assertEquals("Asia/Shanghai",snapshot.timeZone)
        assertEquals("UNKNOWN",snapshot.spots.single().feeState)
        assertEquals(listOf("班次待确认"),snapshot.warnings)
    }
}
