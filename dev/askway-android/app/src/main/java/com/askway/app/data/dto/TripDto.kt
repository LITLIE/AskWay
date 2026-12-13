package com.askway.app.data.dto

/**
 * 行程汇总（TripVersion.summary）。
 *
 * 兼容后端 ItinerarySummary 字段；缺省值保证反序列化健壮。
 */
data class SummaryDto(
    val totalMinutes: Int = 0,
    val totalFee: Double = 0.0,
    val walkMeters: Int = 0,
    val spotCount: Int = 0,
    val travelModes: List<String> = emptyList(),
    val feeComplete: Boolean = false,
    val timeZone: String? = null,
    val routeSnapshotKind: String? = null,
    /** Null identifies older responses that did not report whether BUS transfers were counted. */
    val walkComplete: Boolean? = null,
    /** Owned travel identity; optional for snapshots saved before travel grouping existed. */
    val journeyId: String? = null,
    val journeyTitle: String? = null
)

/** 行程版本（后端 TripVersion，§5.1 枚举 TripStatus）。 */
data class TripVersionDto(
    val versionId: String = "",
    val userId: String = "",
    val versionNo: Int = 0,
    val status: String = "DRAFT",
    val summary: SummaryDto = SummaryDto(),
    val confirmedPrefSnapshot: Map<String, Any>? = null,
    val createdAt: String = "",
    val updatedAt: String = ""
)

/**
 * 行程活动项（后端 TripActivity）。
 *
 * Android 侧额外可选字段（attractionName / lat / lng / triggerRadius / guideText）
 * 若后端未下发，Android 会自行 GET /api/attractions 与 /api/guides 做本地 join。
 */
data class TripActivityDto(
    val activityId: String = "",
    val versionId: String = "",
    val seq: Int = 0,
    val attractionId: String = "",
    val attractionName: String? = null,
    val plannedArrive: String? = null,
    val plannedLeave: String? = null,
    val stayDurationMin: Int = 0,
    val estFee: Int = 0,
    val legRouteTime: Int = 0,
    val legMode: String = "WALK",
    val reason: String = "",
    // ---- 可选 enrich 字段（后端可带，可不带） ----
    val lat: Double? = null,
    val lng: Double? = null,
    val triggerRadius: Int? = null,
    val guideText: String? = null,
    val waitMinutes: Int = 0,
    val feeState: String? = null,
    val notices: List<String> = emptyList(),
    val stageIndex: Int? = null
)

/**
 * GET /api/trips/latest 的 data 载荷。
 *
 * 兼容两种结构：
 *   1) 嵌套式：{ "version": {...}, "activities": [...] }
 *   2) 平铺式：{ "versionId": "...", "versionNo": 3, "status": "...", "activities": [...] }
 */
data class TripLatestDto(
    val version: TripVersionDto? = null,
    val activities: List<TripActivityDto> = emptyList(),
    val origin: RoutePointDto? = null,
    val destination: RoutePointDto? = null,
    val legs: List<TripLegDto> = emptyList(),
    val timeZone: String? = null,
    val routeComplete: Boolean = false,
    val warnings: List<String> = emptyList(),
    val userId: String? = null,
    val onlineJourney: OnlineJourneyDto? = null,
    val onlineStatus: String? = null,
    // ---- 平铺式兼容字段 ----
    val versionId: String? = null,
    val versionNo: Int? = null,
    val status: String? = null,
    val createdAt: String? = null,
    val routeStops: List<RouteStopDto>? = null, val waypointMode: String = "MANUAL", val stayEvents: List<StayEventDto> = emptyList(),
    val alongRouteContext: AlongRouteContextDto? = null
) {
    /** 归一化出一个 TripVersionDto（无论嵌套还是平铺）。 */
    fun normalizedVersion(): TripVersionDto? {
        version?.let { return it }
        if (versionId.isNullOrEmpty() && versionNo == null) return null
        return TripVersionDto(
            versionId = versionId ?: "",
            userId = userId ?: "",
            versionNo = versionNo ?: 0,
            status = status ?: "DRAFT",
            createdAt = createdAt ?: "",
            updatedAt = createdAt ?: ""
        )
    }
}

data class CoordinateDto(val lat: Double = 0.0, val lng: Double = 0.0)
data class RoutePointDto(val name: String = "", val coord: CoordinateDto = CoordinateDto(), val attractionId: String? = null, val stopId: String? = null)
data class TripLegDto(
    val seq: Int = 0, val from: RoutePointDto = RoutePointDto(), val to: RoutePointDto = RoutePointDto(),
    val mode: String = "WALK", val seconds: Int = 0, val meters: Int = 0, val source: String = "unknown",
    val plannedDepart: String? = null, val plannedArrive: String? = null,
    val polyline: String? = null, val warnings: List<String> = emptyList(),
    val walkingMeters: Int? = null, val fare: RouteFareDto? = null,
    val steps: List<RouteStepDto> = emptyList(), val transitLines: List<TransitLineDto> = emptyList(),
    val queriedAt: String? = null,
    val geometryQuality: String? = null, val geometrySegments: List<RouteGeometrySegmentDto> = emptyList(),
    val gaps: List<RouteGeometryGapDto> = emptyList(), val degradationReason: String? = null,
    val routeId: String? = null, val label: String? = null, val roadSummary: String? = null,
    val alternatives: List<RouteAlternativeDto> = emptyList(), val noMovement: Boolean = false,
    /** BUS request departure in UTC, used by the server to flag timetable revalidation. Memory only. */
    val queryDepart: String? = null,
    /** Server marks singular route adoption; a supplemental recommendation cannot replace it. */
    val userSelected: Boolean = false,
    val stageIndex: Int? = null, val fromStopId: String? = null, val toStopId: String? = null
)

data class RouteFareDto(val amount: Double? = null, val scope: String = "PER_PERSON", val source: String = "estimate", val state: String? = null)
data class RouteStepDto(val instruction: String = "", val road: String = "", val distanceMeters: Int = 0, val durationSeconds: Int = 0,
    val roadName: String? = null, val maneuver: String? = null)
data class RouteGeometrySegmentDto(val points: List<CoordinateDto> = emptyList(), val stepIndexes: List<Int> = emptyList())
data class RouteGeometryGapDto(val from: CoordinateDto = CoordinateDto(), val to: CoordinateDto = CoordinateDto(), val reason: String = "MISSING_POLYLINE", val stepIndex: Int? = null)
/** Actual provider choices; values never enter a recompute request. */
data class RouteAlternativeDto(
    val routeId: String = "", val label: String = "", val roadSummary: String? = null,
    val mode: String = "WALK", val seconds: Int = 0, val meters: Int = 0, val source: String = "unknown",
    val geometryQuality: String? = null, val geometrySegments: List<RouteGeometrySegmentDto> = emptyList(),
    val gaps: List<RouteGeometryGapDto> = emptyList(), val degradationReason: String? = null,
    val polyline: String? = null, val walkingMeters: Int? = null, val fare: RouteFareDto? = null,
    val steps: List<RouteStepDto> = emptyList(), val transitLines: List<TransitLineDto> = emptyList(),
    val queriedAt: String? = null, val noMovement: Boolean = false, val queryDepart: String? = null
)
data class MapRouteRequestDto(val from: CoordinateDto, val to: CoordinateDto, val mode: String,
    val strategy: String = "normal", val alternatives: Int = 3, val tripDate: String? = null, val departTime: String? = null,
    val alongRouteContextId: String? = null)
data class MapRouteResultDto(
    val mode: String = "WALK", val seconds: Int = 0, val meters: Int = 0, val source: String = "unknown",
    val geometryQuality: String? = null, val geometrySegments: List<RouteGeometrySegmentDto> = emptyList(),
    val gaps: List<RouteGeometryGapDto> = emptyList(), val degradationReason: String? = null,
    val routeId: String? = null, val label: String? = null, val roadSummary: String? = null,
    val polyline: String? = null, val walkingMeters: Int? = null, val fare: RouteFareDto? = null,
    val steps: List<RouteStepDto> = emptyList(), val transitLines: List<TransitLineDto> = emptyList(),
    val queriedAt: String? = null, val alternatives: List<RouteAlternativeDto> = emptyList(), val queryDepart: String? = null,
    val alongRouteContext: AlongRouteContextDto? = null
)
data class TransitLineDto(val name: String = "", val departureStop: String = "", val arrivalStop: String = "", val viaStops: Int = 0)
data class OnlineJourneyDto(
    val activities: List<TripActivityDto> = emptyList(), val legs: List<TripLegDto> = emptyList(),
    val origin: RoutePointDto? = null, val destination: RoutePointDto? = null,
    val timeZone: String? = null, val routeComplete: Boolean = false,
    val summary: SummaryDto = SummaryDto(), val validation: Map<String, Any>? = null,
    val warnings: List<String> = emptyList(), val queriedAt: String? = null,
    val routeStops: List<RouteStopDto>? = null, val waypointMode: String = "MANUAL", val stayEvents: List<StayEventDto> = emptyList()
)
