package com.askway.app.planning

import com.askway.app.data.dto.*

sealed interface PlanningOutcome<out T> {
    data class Data<T>(val data: T,val code: Int = 0,val message: String = "") : PlanningOutcome<T>
    data class Failure(val code: Int?,val message: String,val reason: String? = null,val uncertain: Boolean = false) : PlanningOutcome<Nothing>
    data object Stale : PlanningOutcome<Nothing>
}
sealed interface PendingPlanningOperation {
    data class Generate(val unused: Unit = Unit) : PendingPlanningOperation
    data class Preview(val body: RecomputeRequest) : PendingPlanningOperation
    data class Adopt(val body: AdoptRequest) : PendingPlanningOperation
    data class Undo(val body: UndoRequest) : PendingPlanningOperation
    data class Save(val body: SaveTripRequest,val reviewed: ItineraryDto? = null) : PendingPlanningOperation
    data object Condition : PendingPlanningOperation
}
data class PlanningState(
    val draft: PlanningDraftDto? = null,val attractions: List<AttractionDto> = emptyList(),
    val plan: ItineraryDto? = null,val preview: RecomputeDto? = null,val previousPlan: ItineraryDto? = null,
    val undoToken: String? = null,val review: SaveResponseDto? = null,val saved: SaveResponseDto? = null,
    val latestVersionNo: Int? = null,val saveExpectedVersionNo: Int? = null,
    val pending: PendingPlanningOperation? = null,val conditionUncertain: Boolean = false,
    val adoptionUncertain: Boolean = false,val undoUncertain: Boolean = false,val saveUncertain: Boolean = false,
    val needsRegeneration: Boolean = false,val busy: String? = null,val error: PlanningOutcome.Failure? = null,
    val notice: String? = null,val input: String = "",val versionConflict: Boolean = false,
    val savedCacheStatus: com.askway.app.trip.SavedTripCacheStatus = com.askway.app.trip.SavedTripCacheStatus.UNAVAILABLE
) {
    val condition: ConditionViewDto? get() = draft?.condition
    val uncertain: Boolean get() = conditionUncertain || adoptionUncertain || undoUncertain || saveUncertain
    val canSave: Boolean get() = !uncertain && !needsRegeneration && !versionConflict && review == null && busy == null && latestVersionNo != null &&
        condition?.preference?.status == "CONFIRMED" && plan?.let {
            RouteStops.validMode(it.waypointMode) && it.validation.passed && it.hasRouteSelection && it.status in listOf("OK","TIMEOUT_WITH_CANDIDATE") &&
                it.routeComplete && !it.planReceipt.isNullOrBlank() && it.hasSaveableEndpoints &&
                it.routeStops == condition?.preference?.routeStops && it.waypointMode == condition?.preference?.waypointMode
        } == true
}
