package com.askway.app.trip

import com.askway.app.data.dto.TripLegDto
import com.askway.app.data.dto.SummaryDto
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
        online?.queriedAt?.let { add("查询时间（上海）：${TimeFormat.isoToLocalDateTime(it)}") }
        addAll(snapshot.onlineWarnings.map { "【本次在线参考】$it" })
        if (snapshot.displayRouteAvailable) addAll(snapshot.displayLegs.map { describe(it) })
        else add("此版本保存了活动选择，尚无可用路线详情。联网后可刷新本次路线参考。")
    }.joinToString("\n\n")

    fun describe(leg: TripLegDto): String = buildList {
        val mode = when (leg.mode) { "BUS" -> "公共交通"; "BIKE" -> "骑行"; else -> "步行" }
        add("${leg.from.name} → ${leg.to.name} · $mode · ${(leg.seconds + 59) / 60} 分钟 · ${leg.meters} 米")
        leg.walkingMeters?.let { add("其中步行 $it 米") }
        leg.fare?.let { fare ->
            val amount = if (fare.amount.isFinite()) BigDecimal.valueOf(fare.amount).stripTrailingZeros().toPlainString() else "待核实"
            add("票价 $amount 元${if (fare.scope == "PER_GROUP") "/组" else "/人"} · ${if (fare.source == "amap") "高德查询" else "估算"}")
        } ?: if (leg.mode == "BUS") add("公共交通票价待核实") else Unit
        leg.transitLines.forEach { add("${it.name}：${it.departureStop} 上车 → ${it.arrivalStop} 下车 · 途经 ${it.viaStops} 站") }
        leg.steps.forEach { add("${it.instruction}${if (it.road.isBlank()) "" else "（${it.road}）"} · ${it.distanceMeters} 米 · ${(it.durationSeconds + 59) / 60} 分钟") }
        leg.queriedAt?.let { add("查询时间（上海）：${TimeFormat.isoToLocalDateTime(it)}") }
        addAll(leg.warnings)
    }.joinToString("\n")
}

object ExecutionStops {
    /** Arrival starts a visit. Only completion advances the primary execution target. */
    fun current(spots: List<Spot>, completedIds: Set<String>): Spot? = spots.firstOrNull { it.activityId !in completedIds }
    fun next(spots: List<Spot>, completedIds: Set<String>): Spot? = spots.filter { it.activityId !in completedIds }.getOrNull(1)
}
