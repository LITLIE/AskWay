package com.askway.app.data

import com.askway.app.data.dto.*
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST

/** Network contract; kept independent of Android so repository behavior is executable on JVM. */
interface AskWayApi {
    @POST("api/auth/register") suspend fun register(@Body body: RegisterRequest): ApiResponse<SessionDto>
    @POST("api/auth/login") suspend fun login(@Body body: LoginRequest): ApiResponse<SessionDto>
    @GET("api/auth/me") suspend fun me(): ApiResponse<UserDto>
    @GET("api/trips/latest") suspend fun latestTrip(): ApiResponse<TripLatestDto>
    @GET("api/attractions") suspend fun attractions(): ApiResponse<AttractionListDto>
    @GET("api/guides") suspend fun guides(): ApiResponse<GuideListDto>
    @GET("api/health") suspend fun health(): ApiResponse<HealthDto>
}
