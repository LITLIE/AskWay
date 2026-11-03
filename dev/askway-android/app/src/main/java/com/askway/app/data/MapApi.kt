package com.askway.app.data

import com.askway.app.data.dto.*
import retrofit2.http.Body
import retrofit2.http.POST

interface MapApi {
    @POST("api/map/route") suspend fun route(@Body body: MapRouteRequestDto): ApiResponse<MapRouteResultDto>
}
