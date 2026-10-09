package com.askway.app.trip

import com.askway.app.data.dto.SummaryDto
import com.askway.app.data.dto.RoutePointDto
import com.askway.app.data.dto.TripLegDto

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
 * @property legMode 交通方式（WALK/BIKE/BUS）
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
    val verified: Boolean = false
) {
    /** 是否有坐标（无坐标的站点不参与到点触发与地图绘制）。 */
    val hasCoordinate: Boolean
        get() = lat.isFinite() && lng.isFinite() && lat in -90.0..90.0 && lng in -180.0..180.0 &&
            (lat != 0.0 || lng != 0.0)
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
    val offline: Boolean = false
) {
    val hasOwnedRouteEstimate: Boolean
        get() = summary.routeSnapshotKind == "LOCAL_ESTIMATE" && legs.isNotEmpty() &&
            legs.all { it.source == "estimate" && it.polyline == null && it.seconds >= 0 && it.meters >= 0 }

    val routeEstimatesAvailable: Boolean get() = !offline || hasOwnedRouteEstimate

    /** 含坐标的站点（供地图/触发使用）。 */
    val spotsWithCoordinate: List<Spot>
        get() = spots.filter { it.hasCoordinate }

    /** Map-only endpoints never enter arrival/progress/automatic-guide target lists. */
    val mapSpots: List<Spot>
        get() = buildList {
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
