package com.askway.app.data.dto

data class JourneyCollectionDto(val total: Int = 0, val items: List<JourneyDto> = emptyList())

data class JourneyDto(
    val journeyId: String = "",
    val title: String = "",
    val tripDate: String? = null,
    val versions: List<TripVersionDto> = emptyList(),
    val latestVersionId: String? = null,
    val latestVersionNo: Int = 0,
    val routeStops: List<RouteStopDto>? = null, val waypointMode: String = "MANUAL", val stayEvents: List<StayEventDto> = emptyList()
)
