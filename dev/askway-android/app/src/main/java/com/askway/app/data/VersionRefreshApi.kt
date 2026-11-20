package com.askway.app.data

import com.askway.app.data.dto.ApiResponse
import com.askway.app.data.dto.TripLatestDto
import com.askway.app.data.dto.VersionRefreshIntentDto
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

/** Separate optional contract keeps ordinary historical reads and their fakes compatible. */
interface VersionRefreshApi {
    @POST("api/trips/{versionId}/along-route-refresh-intent")
    suspend fun prepareIntent(@Path("versionId") versionId:String, @Body body:Map<String,String>):ApiResponse<VersionRefreshIntentDto>

    @GET("api/trips/{versionId}?refreshRoute=true")
    suspend fun refreshVersion(@Path("versionId") versionId:String, @Query("alongRouteRefreshIntent") intentToken:String):ApiResponse<TripLatestDto>
}
