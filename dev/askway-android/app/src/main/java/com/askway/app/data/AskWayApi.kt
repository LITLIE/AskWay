package com.askway.app.data

import com.askway.app.data.dto.*
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path

/** Network contract; kept independent of Android so repository behavior is executable on JVM. */
interface AskWayApi {
    @POST("api/auth/register") suspend fun register(@Body body: RegisterRequest): ApiResponse<SessionDto>
    @POST("api/auth/login") suspend fun login(@Body body: LoginRequest): ApiResponse<SessionDto>
    @GET("api/auth/me") suspend fun me(): ApiResponse<UserDto>
    @GET("api/trips/latest?refreshRoute=true") suspend fun latestTrip(): ApiResponse<TripLatestDto>
    @GET("api/trips/{versionId}?refreshRoute=true") suspend fun tripDetail(@Path("versionId") versionId: String): ApiResponse<TripLatestDto>
    @GET("api/attractions") suspend fun attractions(): ApiResponse<AttractionListDto>
    @GET("api/guides") suspend fun guides(): ApiResponse<GuideListDto>
    @GET("api/health") suspend fun health(): ApiResponse<HealthDto>
    @POST("api/map/poi") suspend fun searchPlaces(@Body body: PlaceSearchRequest): ApiResponse<PlaceSearchDto>
}
