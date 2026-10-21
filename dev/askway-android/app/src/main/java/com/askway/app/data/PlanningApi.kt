package com.askway.app.data

import com.askway.app.data.dto.*
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST

/** Planning has its own contract; existing execution readers remain independent. */
interface PlanningApi {
    @GET("api/planning/draft") suspend fun draft(): ApiResponse<PlanningDraftDto>
    @POST("api/planning/new") suspend fun newPlanning(@Body body: NewPlanningRequest): ApiResponse<PlanningDraftDto>
    @GET("api/condition") suspend fun condition(): ApiResponse<ConditionViewDto>
    @POST("api/dialog/message") suspend fun message(@Body body: DialogMessageRequest): ApiResponse<DialogReplyDto>
    @POST("api/dialog/field") suspend fun field(@Body body: DialogFieldRequest): ApiResponse<DialogReplyDto>
    @POST("api/condition/confirm") suspend fun confirm(@Body body: Map<String,String> = emptyMap()): ApiResponse<ConditionViewDto>
    @POST("api/plan/generate") suspend fun generate(@Body body: Map<String,String> = emptyMap()): ApiResponse<ItineraryDto>
    @POST("api/plan/recompute") suspend fun recompute(@Body body: RecomputeRequest): ApiResponse<RecomputeDto>
    @POST("api/plan/adopt") suspend fun adopt(@Body body: AdoptRequest): ApiResponse<AdoptDto>
    @POST("api/plan/undo") suspend fun undo(@Body body: UndoRequest): ApiResponse<RecomputeDto>
    @POST("api/trips/save") suspend fun save(@Body body: SaveTripRequest): ApiResponse<SaveResponseDto>
    @GET("api/trips/latest") suspend fun latest(): ApiResponse<TripLatestDto>
    @GET("api/attractions") suspend fun attractions(): ApiResponse<AttractionListDto>
}
