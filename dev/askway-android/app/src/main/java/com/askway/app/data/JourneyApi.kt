package com.askway.app.data

import com.askway.app.data.dto.ApiResponse
import com.askway.app.data.dto.JourneyCollectionDto
import retrofit2.http.GET

interface JourneyApi {
    @GET("api/journeys") suspend fun journeys(): ApiResponse<JourneyCollectionDto>
}
