package com.askway.app.data.dto

data class PreferenceDto(
    val prefId: String = "", val userId: String = "", val tripDate: String? = null,
    val departTime: String? = null, val durationLimit: Int? = null, val origin: String? = null,
    val destination: String? = null, val budgetScope: String? = null, val budgetAmount: Int? = null,
    val partySize: Int? = null, val walkLimit: Int? = null, val mustVisit: List<String> = emptyList(),
    val avoidVisit: List<String> = emptyList(), val petNeed: Boolean = false,
    val allowedModes: List<String>? = null, val fieldNotes: Map<String,String> = emptyMap(),
    val unresolvedPlaces: UnmatchedPlacesDto? = null, val fieldStates: Map<String,String> = emptyMap(),
    val status: String = "DRAFT", val createdAt: String = "", val updatedAt: String = "",
    val routeStops: List<RouteStopDto>? = null, val waypointMode: String = "MANUAL"
)
data class UnmatchedPlacesDto(val mustVisit: List<String> = emptyList(),val avoidVisit: List<String> = emptyList())
data class ConditionConflictDto(val code: String = "",val message: String = "",val fields: List<String> = emptyList())
data class ConditionViewDto(val preference: PreferenceDto = PreferenceDto(),val missing: List<String> = emptyList(),val conflicts: List<ConditionConflictDto> = emptyList())
data class PlanningMessageDto(val id: String = "",val role: String = "assistant",val text: String = "",val createdAt: String = "")
data class PlanningDraftDto(val journeyId: String = "",val title: String = "",val condition: ConditionViewDto = ConditionViewDto(),val messages: List<PlanningMessageDto> = emptyList())
data class NewPlanningRequest(val expectedPrefId: String)
data class DialogMessageRequest(val text: String)
data class DialogFieldRequest(val field: String,val value: Any?)
data class DialogReplyDto(val preference: PreferenceDto = PreferenceDto(),val fieldStates: Map<String,String> = emptyMap(),
    val missing: List<String> = emptyList(),val conflicts: List<ConditionConflictDto> = emptyList(),val messages: List<String> = emptyList(),
    val source: String = "rules",val modelUsed: String? = null,val unmatched: UnmatchedPlacesDto? = null) {
    fun condition() = ConditionViewDto(preference,missing,conflicts)
}
data class PlannedActivityDto(val seq: Int = 0,val attractionId: String = "",val attractionName: String = "",
    val plannedArrive: String? = null,val plannedLeave: String? = null,val stayDurationMin: Int = 0,
    val estFee: Double = 0.0,val legRouteTime: Int = 0,val legMode: String = "WALK",val legMeters: Double = 0.0,
    val legSource: String = "estimate",val reason: String = "",val waitMinutes: Int = 0,val feeState: String? = null,val notices: List<String> = emptyList(),
    val stageIndex: Int? = null)
data class ViolationDto(val code: String = "",val message: String = "",val field: String = "")
data class ValidationMetricsDto(val totalMinutes: Double = 0.0,val totalFee: Double = 0.0,val walkMeters: Double = 0.0,
    val busFee: Double = 0.0,val mustVisitMissing: List<String> = emptyList(),val avoidVisitHit: List<String> = emptyList())
data class ValidationDto(val passed: Boolean = false,val violations: List<ViolationDto> = emptyList(),
    val metrics: ValidationMetricsDto = ValidationMetricsDto(),val uncertainties: List<ViolationDto> = emptyList(),val verdict: String? = null)
data class ExplanationDto(val attractionId: String = "",val name: String = "",val included: Boolean = false,val reason: String = "")
/** Provider routes and all proof tokens in this type remain in process memory only. */
data class ItineraryDto(val planReceipt: String? = null,val status: String = "NO_FEASIBLE",
    val activities: List<PlannedActivityDto> = emptyList(),val summary: SummaryDto = SummaryDto(),
    val explanations: List<ExplanationDto> = emptyList(),val warnings: List<String> = emptyList(),
    val estimated: Boolean = true,val adjustments: List<String> = emptyList(),val validation: ValidationDto = ValidationDto(),
    val origin: RoutePointDto? = null,val destination: RoutePointDto? = null,val legs: List<TripLegDto> = emptyList(),
    val routeComplete: Boolean = false,val timeZone: String? = null,
    val routeStops: List<RouteStopDto>? = null,val waypointMode: String = "MANUAL",val stayEvents: List<StayEventDto> = emptyList(),
    val alongRouteContext: AlongRouteContextDto? = null) {
    val hasRouteSelection: Boolean get() = if (routeStops != null) RouteStops.valid(routeStops,waypointMode) else activities.isNotEmpty()
    val hasSaveableEndpoints: Boolean get() = if (routeStops != null) RouteStops.valid(routeStops,waypointMode)
        else !origin?.attractionId.isNullOrBlank() && !destination?.attractionId.isNullOrBlank()
}
data class ReplaceAttractionDto(val fromAttractionId: String,val toAttractionId: String)
data class RecomputeOverrides(val addMust: List<String>? = null,val addAvoid: List<String>? = null,
    val removeAvoid: List<String>? = null,val removeMust: List<String>? = null,val replace: ReplaceAttractionDto? = null,
    val routeSelection: RouteSelectionDto? = null,val routeSelections: List<RouteSelectionDto>? = null,
    val waypointSuggestion: WaypointSuggestionSelectionDto? = null)
data class RecomputeRequest(val basePlanReceipt: String,val addMust: List<String>? = null,val addAvoid: List<String>? = null,
    val removeAvoid: List<String>? = null,val removeMust: List<String>? = null,val replace: ReplaceAttractionDto? = null,
    val routeSelection: RouteSelectionDto? = null,val routeSelections: List<RouteSelectionDto>? = null,
    val waypointSuggestion: WaypointSuggestionSelectionDto? = null)
data class RouteSelectionDto(val legSeq: Int, val routeId: String)
data class RecomputeDto(val before: ItineraryDto = ItineraryDto(),val after: ItineraryDto = ItineraryDto(),val changes: List<String> = emptyList(),
    val beforePreference: PreferenceDto? = null,val afterPreference: PreferenceDto? = null,val undoToken: String? = null,
    val proposalToken: String? = null,val planReceipt: String? = null,val alongRouteContext: AlongRouteContextDto? = null)
data class AdoptRequest(val proposalToken: String,val alongRouteContextId: String? = null)
data class AdoptDto(val after: ItineraryDto = ItineraryDto(),val afterPreference: PreferenceDto = PreferenceDto(),val planReceipt: String = "",val undoToken: String = "",val alongRouteContext: AlongRouteContextDto? = null)
data class UndoRequest(val undoToken: String,val basePlanReceipt: String,val alongRouteContextId: String? = null)
data class SaveTripRequest(val planReceipt: String? = null,val reviewToken: String? = null,val expectedVersionNo: Int? = null) {
    init { require((!planReceipt.isNullOrBlank()) xor (!reviewToken.isNullOrBlank())) { "必须选择一个保存凭证" } }
}
/** Discriminator status is validated by the repository before publishing success. */
data class SaveResponseDto(val status: String = "",val versionId: String? = null,val versionNo: Int? = null,val created: Boolean = false,
    val warnings: List<String> = emptyList(),val refreshedPlan: ItineraryDto? = null,val changes: List<String> = emptyList(),
    val canSave: Boolean = false,val reviewToken: String? = null)
