package com.askway.app.data.dto

/** Recommendation envelopes and selections stay in process memory; they are not owned trip facts. */
data class WaypointSuggestionsRequest(val basePlanReceipt: String)
data class WaypointSuggestionSelectionDto(val suggestionSetId: String, val suggestionId: String)
data class RouteStopsConditionRequest(val routeStops: List<RouteStopDto>, val waypointMode: String)
data class WaypointSuggestionDto(
    val suggestionId: String = "", val stop: RouteStopDto = RouteStopDto(),
    val afterStopId: String = "", val beforeStopId: String = "", val stageIndex: Int = -1,
    val reason: String = "", val deltaMinutes: Double = 0.0, val estimated: Boolean = true,
    val warnings: List<String> = emptyList()
)
data class WaypointSuggestionSetDto(
    val suggestionSetId: String = "", val conditionKey: String = "", val basePlanKey: String = "",
    val expiresAt: String = "", val items: List<WaypointSuggestionDto> = emptyList(),
    val complete: Boolean = false, val reasons: List<String> = emptyList(),
    val coarseCandidates: Int = 0, val attemptedTrials: Int = 0
)
