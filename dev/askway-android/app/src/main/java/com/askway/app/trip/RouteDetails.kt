package com.askway.app.trip

import com.askway.app.data.dto.TripLegDto
import com.askway.app.data.dto.SummaryDto
import com.askway.app.data.dto.RouteStepDto
import com.askway.app.data.dto.TravelModes
import com.askway.app.map.MapRouteGeometry
import java.util.Locale
import java.math.BigDecimal

object RouteDetails {
    fun walkingSummary(summary: SummaryDto, legModes: List<String> = emptyList()): String {
        val hasBus = (summary.travelModes.orEmpty() + legModes).any { it.equals("BUS",ignoreCase=true) }
        val complete = summary.walkComplete ?: !hasBus
        return if (complete) "步行 ${summary.walkMeters} 米"
        else "已知步行 ${summary.walkMeters} 米（接驳步行待查询）"
    }

    fun describe(snapshot: TripSnapshot): String = buildList {
        val online = snapshot.liveJourney
        add(if (online != null) "本次在线路线参考" else "已保存安排")
        if (snapshot.offline) add("离线无路线几何")
        online?.queriedAt?.let { add("查询时间（上海）：${TimeFormat.isoToLocalDateTime(it)}") }
        addAll(snapshot.onlineWarnings.map { "【本次在线参考】$it" })
        if (snapshot.displayRouteAvailable) addAll(snapshot.displayLegs.map { describe(it) })
        else add("此版本保存了活动选择，尚无可用路线详情。联网后可刷新本次路线参考。")
    }.joinToString("\n\n")

    fun describe(leg: TripLegDto): String = buildList {
        val mode = TravelModes.label(leg.mode)
        add("${leg.from.name} → ${leg.to.name} · $mode · ${(leg.seconds + 59) / 60} 分钟 · ${leg.meters} 米")
        add(remaining(leg))
        add(geometryStatus(leg))
        leg.walkingMeters?.let { add("其中步行 $it 米") }
        leg.fare?.let { fare ->
            val amount = fare.amount?.takeIf { it.isFinite() && fare.state != "UNKNOWN" }?.let { BigDecimal.valueOf(it).stripTrailingZeros().toPlainString() } ?: "待核实"
            add("${if (leg.mode == "BUS") "票价" else "费用"} $amount 元${if (leg.mode == "TAXI") "/车" else if (fare.scope == "PER_GROUP") "/组" else "/人"} · ${if (fare.source == "amap") "高德查询" else "估算"}")
        } ?: if (leg.mode == "BUS") add("公共交通票价待核实") else if (leg.mode == "TAXI") add("按车费用待核实") else Unit
        if (leg.mode == "DRIVE") add("油费与停车费待核实")
        leg.transitLines.forEach { add("${it.name}：${it.departureStop} 上车 → ${it.arrivalStop} 下车 · 途经 ${it.viaStops} 站") }
        leg.steps.forEach { val road=it.roadName ?: it.road; add("${maneuverIcon(it.maneuver)} ${stepInstruction(it)}${if (road.isBlank()) "" else "（$road）"} · ${it.distanceMeters} 米 · ${(it.durationSeconds + 59) / 60} 分钟") }
        leg.queriedAt?.let { add("查询时间（上海）：${TimeFormat.isoToLocalDateTime(it)}") }
        addAll(leg.warnings)
    }.joinToString("\n")
    fun remaining(leg: TripLegDto) = "剩余 ${String.format(Locale.ROOT,"%.1f",leg.meters / 1000.0)} 公里 · 约 ${(leg.seconds + 59) / 60} 分钟"
    fun degradation(reason: String?) = when (reason) {
        "UNCONFIGURED" -> "路线服务尚未配置"
        "TIMEOUT" -> "路线查询超时"
        "NO_RESULT" -> "路线服务未返回结果"
        "GEOMETRY_GAP" -> "存在路线几何缺口"
        "PARSE_FAILED" -> "路线解析失败"
        "NETWORK_ERROR" -> "网络不可用"
        "INVALID_KEY" -> "路线服务密钥无效"
        "OFFLINE_GEOMETRY" -> "离线无路线几何"
        else -> "路线几何尚未取得"
    }
    fun geometryStatus(leg: TripLegDto, offline: Boolean = false): String {
        if (offline) return "离线无路线几何"
        if (leg.noMovement) return "同一地点，无需交通路线"
        val quality=MapRouteGeometry.build(listOf(leg),emptyList()).qualities.firstOrNull()
        return when (quality?.quality) {
            "FULL" -> if (leg.noMovement) "同一地点，无需交通路线" else "完整道路路线"
            "PARTIAL" -> "路线待查询 · ${degradation(quality.reason)}；虚线为缺口"
            else -> "路线待查询 · ${degradation(quality?.reason ?: leg.degradationReason)}；虚线不代表道路"
        }
    }
    fun stepInstruction(step:RouteStepDto):String {
        val action=when(step.maneuver) {
            "STRAIGHT" -> "直行";"LEFT" -> "左转";"RIGHT" -> "右转"
            "KEEP_LEFT" -> "向左前方／靠左";"KEEP_RIGHT" -> "向右前方／靠右"
            "UTURN" -> "掉头";"MERGE" -> "汇入道路";"ENTER_MAIN_ROAD" -> "进入主路"
            "ENTER_SIDE_ROAD" -> "进入辅路";"ROUNDABOUT" -> "进入环岛";"ARRIVE" -> "到达目的地"
            else -> null
        }
        return if(step.instruction.isBlank()) action ?: "方向信息待查询"
            else if(action!=null&&!step.instruction.contains(action)) "$action · ${step.instruction}" else step.instruction
    }
    fun maneuverIcon(value: String?) = when (value) {
        "STRAIGHT" -> "↑"; "LEFT" -> "↰"; "RIGHT" -> "↱"; "KEEP_LEFT" -> "↖"; "KEEP_RIGHT" -> "↗"
        "UTURN" -> "↶"; "MERGE" -> "⇢"; "ENTER_MAIN_ROAD" -> "⇒"; "ENTER_SIDE_ROAD" -> "↪"
        "ROUNDABOUT" -> "⟳"; "ARRIVE" -> "⚑"; else -> "•"
    }
}

object ExecutionStops {
    /** Arrival starts a visit. Only completion advances the primary execution target. */
    fun current(spots: List<Spot>, completedIds: Set<String>): Spot? = spots.firstOrNull { it.activityId !in completedIds }
    fun next(spots: List<Spot>, completedIds: Set<String>): Spot? = spots.filter { it.activityId !in completedIds }.getOrNull(1)
}
