package com.askway.app.trip

import com.askway.app.data.dto.SummaryDto
import com.askway.app.data.dto.RoutePointDto
import com.askway.app.data.dto.TripLegDto
import com.askway.app.data.dto.OnlineJourneyDto
import com.askway.app.data.dto.RouteStopDto
import com.askway.app.data.dto.StayEventDto

/**
 * Spot —— 安卓执行端的「执行站点」领域模型。
 *
 * 由后端行程活动（TripActivity）+ 景点（Attraction）+ 讲解（GuideContent）本地 join 而成，
 * 供列表展示、地图绘制、到点触发与讲解播放共用。
 *
 * @property activityId 活动项 ID
 * @property seq 顺序号（从 1 开始）
 * @property attractionId 景点 ID（如 ZS-001）
 * @property name 景点名
 * @property lat 纬度（GCJ-02）
 * @property lng 经度（GCJ-02）
 * @property triggerRadiusMeters 触发半径（米）
 * @property stayDurationMin 停留时长（分钟）
 * @property plannedArrive 计划到达（ISO8601 或 null）
 * @property plannedLeave 计划离开（ISO8601 或 null）
 * @property estFee 预估费用（元）
 * @property legRouteTimeSec 自上一站到此站的路线耗时（秒）
 * @property legMode 交通方式（以共享注册表为准，兼容后续扩展）
 * @property reason 入选理由（取舍解释）
 * @property guideText 讲解文本（用于 TTS 兜底）
 * @property openInfoText 开放信息文本
 * @property openInfoUnknown 开放信息是否未知
 * @property feeInfoText 费用信息文本
 */
data class Spot(
    val activityId: String,
    val seq: Int,
    val attractionId: String,
    val name: String,
    val lat: Double,
    val lng: Double,
    val triggerRadiusMeters: Double,
    val stayDurationMin: Int,
    val plannedArrive: String?,
    val plannedLeave: String?,
    val estFee: Int,
    val legRouteTimeSec: Int,
    val legMode: String,
    val reason: String,
    val guideText: String,
    val openInfoText: String,
    val openInfoUnknown: Boolean,
    val feeInfoText: String,
    val feeState: String = "UNKNOWN",
    val notices: List<String> = emptyList(),
    val waitMinutes: Int = 0,
    val safetyNote: String = "",
    val busScheduleText: String = "",
    val verified: Boolean = false,
    val stageIndex: Int? = null,
    /** Map-only user coordinates distinguish explicit (0,0) from legacy missing-coordinate sentinels. */
    val coordinateConfirmed: Boolean = false
) {
    /** 是否有坐标（无坐标的站点不参与到点触发与地图绘制）。 */
    val hasCoordinate: Boolean
        get() = lat.isFinite() && lng.isFinite() && lat in -90.0..90.0 && lng in -180.0..180.0 &&
            (coordinateConfirmed || lat != 0.0 || lng != 0.0)
}

/**
 * TripSnapshot —— 一次行程读取的完整快照（UI 与执行逻辑的数据源）。
 *
 * @property versionId 版本 ID
 * @property versionNo 版本号
 * @property status 版本状态（DRAFT/CONFIRMED/READ）
 * @property summary 汇总（时长/费用/步行/景点数）
 * @property spots 执行站点序列（按 seq 排序）
 * @property createdAt 版本创建时间（ISO8601）
 * @property fetchedAtMillis 本地读取时间戳（毫秒）
 */
data class TripSnapshot(
    val versionId: String,
    val versionNo: Int,
    val status: String,
    val summary: SummaryDto,
    val spots: List<Spot>,
    val createdAt: String,
    val fetchedAtMillis: Long,
    val userId: String = "",
    val origin: RoutePointDto? = null,
    val destination: RoutePointDto? = null,
    val legs: List<TripLegDto> = emptyList(),
    val timeZone: String? = null,
    val warnings: List<String> = emptyList(),
    val offline: Boolean = false,
    /** Session-only provider result. OwnedSnapshotCodec never serializes this field. */
    val onlineJourney: OnlineJourneyDto? = null,
    val onlineStatus: String? = null,
    /** Owned download-state notices; persist so offline recovery never conceals a partial refresh. */
    val contentWarnings: List<String> = emptyList(),
    val journeyId: String? = summary.journeyId,
    val journeyTitle: String? = summary.journeyTitle,
    val routeStops: List<RouteStopDto>? = null,
    val waypointMode: String = "MANUAL",
    val stayEvents: List<StayEventDto> = emptyList(),
    /** Online query reference is excluded by OwnedSnapshotCodec's explicit projection. */
    val alongRouteContext: com.askway.app.data.dto.AlongRouteContextDto? = null,
    /** User-confirmed departure date, independent of live route estimates. */
    val tripDate: String? = null
) {
    fun sameSelectionAs(other: TripSnapshot): Boolean = userId == other.userId && versionId == other.versionId &&
        spots.map { it.activityId to it.attractionId } == other.spots.map { it.activityId to it.attractionId } &&
        routeStops == other.routeStops && waypointMode == other.waypointMode &&
        (routeStops == null || spots.map { it.stageIndex } == other.spots.map { it.stageIndex } &&
            stayEvents.orEmpty().map { Triple(it.stopId,it.stageIndex,it.stayMinutes) } == other.stayEvents.orEmpty().map { Triple(it.stopId,it.stageIndex,it.stayMinutes) } &&
            legs.map { listOf(it.seq,it.stageIndex,it.fromStopId,it.toStopId,it.mode,it.from,it.to) } ==
            other.legs.map { listOf(it.seq,it.stageIndex,it.fromStopId,it.toStopId,it.mode,it.from,it.to) })
    val hasOwnedRouteEstimate: Boolean
        get() = summary.routeSnapshotKind == "LOCAL_ESTIMATE" && legs.isNotEmpty() &&
             legs.all { it.source == "estimate" && it.polyline == null && it.geometrySegments.orEmpty().isEmpty() &&
                 it.gaps.orEmpty().isEmpty() && it.alternatives.orEmpty().isEmpty() && it.steps.orEmpty().isEmpty() && it.seconds >= 0 && it.meters >= 0 }

    val routeEstimatesAvailable: Boolean get() = hasOwnedRouteEstimate ||
        (!offline && summary.routeSnapshotKind != "SELECTION_ONLY")

    /** Reject a response which attempts to overlay another selection or reorder it. */
    val liveJourney: OnlineJourneyDto? get() = onlineJourney?.takeIf { online ->
        !offline && onlineStatus == "available" && online.activities.map { it.activityId } == spots.map { it.activityId } &&
            online.activities.zip(spots).all { (activity, spot) -> activity.attractionId == spot.attractionId } &&
            online.routeStops == routeStops && online.waypointMode == waypointMode
    }
    val displaySpots: List<Spot> get() {
        val online = liveJourney ?: return spots
        return spots.zip(online.activities).map { (spot, activity) -> spot.copy(
            plannedArrive=activity.plannedArrive, plannedLeave=activity.plannedLeave,
            legRouteTimeSec=activity.legRouteTime, legMode=activity.legMode, waitMinutes=activity.waitMinutes) }
    }
    val displaySummary: SummaryDto get() = liveJourney?.summary ?: summary
    val displayLegs: List<TripLegDto> get() = liveJourney?.legs ?: legs
    val displayTimeZone: String? get() = liveJourney?.timeZone ?: timeZone
    val displayStayEvents: List<StayEventDto> get() = liveJourney?.stayEvents ?: stayEvents.orEmpty()
    /** Optional validation payloads may contain fields introduced by newer servers. */
    val onlineWarnings: List<String> get() {
        val online = liveJourney ?: return emptyList()
        val conflicts = (online.validation?.get("violations") as? List<*>).orEmpty().mapNotNull { value ->
            ((value as? Map<*, *>)?.get("message") as? String)?.trim()?.takeIf { it.isNotEmpty() }
        }.map { "约束冲突：$it" }
        return (online.warnings + conflicts).distinct()
    }
    val displayWarnings: List<String> get() = (warnings.distinct().map { "【已保存安排】$it" } +
        onlineWarnings.map { "【本次在线参考】$it" } + contentWarnings.distinct().map { "【内容更新】$it" } +
        routeStops.orEmpty().map { "${it.name} · ${it.visitLabel} · ${it.disclosure}" })
    val displayRouteAvailable: Boolean get() = liveJourney?.routeComplete == true || routeEstimatesAvailable

    /** 含坐标的站点（供地图/触发使用）。 */
    val spotsWithCoordinate: List<Spot>
        get() = spots.filter { it.hasCoordinate }

    /** Map-only endpoints never enter arrival/progress/automatic-guide target lists. */
    val mapSpots: List<Spot>
        get() = if (routeStops != null) anchorMapSpots(routeStops,spots) else buildList {
            origin?.let { add(endpoint(it,0,"起点")) }
            addAll(spots)
            destination?.let { add(endpoint(it,(spots.maxOfOrNull { spot -> spot.seq } ?: 0)+1,"终点")) }
        }.filter { it.hasCoordinate }

    private fun endpoint(point: RoutePointDto, order: Int, label: String) = Spot(
        activityId = "@$label", seq = order, attractionId = point.attractionId ?: "", name = "$label：${point.name}",
        lat = point.coord.lat, lng = point.coord.lng, triggerRadiusMeters = 0.0, stayDurationMin = 0,
        plannedArrive = null, plannedLeave = null, estFee = 0, legRouteTimeSec = 0, legMode = "WALK",
        reason = "行程$label", guideText = "", openInfoText = "", openInfoUnknown = true, feeInfoText = ""
    )
}

/** All anchor identities are disjoint from activity markers, including equal names/coordinates. */
fun anchorMapSpots(stops: List<RouteStopDto>, activities: List<Spot>): List<Spot> = buildList {
    stops.forEachIndexed { index, stop ->
        stop.coord?.let { coord -> add(Spot("@route-stop:${stop.stopId}",size,stop.attractionId.orEmpty(),
            "${when(stop.role) { "ORIGIN" -> "起点"; "DESTINATION" -> "终点"; else -> "途经点" }}：${stop.name} · ${stop.visitLabel}",
            coord.lat,coord.lng,0.0,stop.stayMinutes,null,null,0,0,"WALK",stop.disclosure,"","",true,"",coordinateConfirmed=true)) }
        if (index < stops.lastIndex) activities.filter { (it.stageIndex ?: 0) == index }.sortedBy { it.seq }.forEach {
            add(it.copy(activityId="@activity:${it.activityId}",seq=size))
        }
    }
}.filter { it.hasCoordinate }
