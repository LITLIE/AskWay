package com.askway.app.data

import com.askway.app.data.dto.*
import retrofit2.http.Body
import retrofit2.http.PATCH
import retrofit2.http.POST

/** Separate transport keeps existing planning readers independent of recommendation requests. */
interface WaypointSuggestionApi {
    @POST("api/plan/waypoint-suggestions")
    suspend fun waypointSuggestions(@Body body: WaypointSuggestionsRequest): ApiResponse<WaypointSuggestionSetDto>
    @PATCH("api/condition")
    suspend fun updateRouteSelection(@Body body: RouteStopsConditionRequest): ApiResponse<ConditionViewDto>
}
