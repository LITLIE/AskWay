package com.askway.app.planning

import com.askway.app.data.dto.*

data class WaypointSuggestionBinding(val owner: String, val epoch: Long, val journeyId: String,
    val preference: PreferenceDto, val baseReceipt: String)
data class WaypointSuggestionTicket(val generation: Long, val binding: WaypointSuggestionBinding)

/** Session-only state is separate from the signed plan and confirmed preference. */
class WaypointSuggestionState {
    var generation: Long = 0; private set
    var binding: WaypointSuggestionBinding? = null; private set
    var busy = false; private set
    var status = "IDLE"; private set
    var result: WaypointSuggestionSetDto? = null; private set
    var error: String? = null; private set
    private var removed = emptySet<String>()
    private val reasonCodes = setOf("LIMIT_REACHED","NO_CANDIDATE","CONSTRAINT_CONFLICT","TIMEOUT")
    val items: List<WaypointSuggestionDto> get() = result?.items.orEmpty().filterNot { it.suggestionId in removed }
    fun begin(identity: WaypointSuggestionBinding): WaypointSuggestionTicket {
        generation++; binding = identity; result = null; removed = emptySet(); busy = true; status = "LOADING"; error = null
        return WaypointSuggestionTicket(generation, identity)
    }
    fun matches(ticket: WaypointSuggestionTicket) = ticket.generation == generation && binding == ticket.binding
    fun accepts(ticket: WaypointSuggestionTicket, current: WaypointSuggestionBinding?) = matches(ticket) && ticket.binding == current
    fun currentFor(current: WaypointSuggestionBinding?, nowMillis: Long): Boolean = binding != null && binding == current &&
        (result?.let { expiresAt(it) > nowMillis } ?: busy)
    fun publish(ticket: WaypointSuggestionTicket, value: WaypointSuggestionSetDto, current: WaypointSuggestionBinding?, nowMillis: Long): Boolean {
        if (!accepts(ticket, current)) return false
        if (!valid(value, ticket.binding, nowMillis)) { fail(ticket, "建议资料不完整或已失效，请重新查看"); return false }
        result = value; removed = emptySet(); busy = false; status = "READY"; error = null; return true
    }
    fun fail(ticket: WaypointSuggestionTicket, message: String) {
        if (matches(ticket)) { result = null; busy = false; status = "FAILED"; error = message }
    }
    fun invalidate(nextStatus: String = "IDLE") {
        generation++; binding = null; result = null; removed = emptySet(); busy = false; status = nextStatus; error = null
    }
    fun remove(id: String): Boolean {
        if (items.none { it.suggestionId == id }) return false
        removed = removed + id; generation++; if (items.isEmpty()) status = "REMOVED"; return true
    }
    private fun expiresAt(value: WaypointSuggestionSetDto) = AlongRouteContextDto(expiresAt = value.expiresAt).expiresAtMillis() ?: 0
    private fun valid(value: WaypointSuggestionSetDto, identity: WaypointSuggestionBinding, nowMillis: Long): Boolean = runCatching {
        val anchors = identity.preference.routeStops ?: return@runCatching false
        val responseItems: List<WaypointSuggestionDto>? = value.items
        val responseReasons: List<String>? = value.reasons
        val items = responseItems ?: return@runCatching false
        val reasons = responseReasons ?: return@runCatching false
        value.suggestionSetId.orEmpty().length in 1..128 && value.conditionKey.orEmpty().length in 1..256 &&
            value.basePlanKey.orEmpty().length in 1..256 && expiresAt(value) > nowMillis &&
            value.coarseCandidates in 0..12 && value.attemptedTrials in 0..3 &&
            reasons.size <= 4 && reasons.all {it in reasonCodes} &&
            items.size <= minOf(3, 5 - anchors.count { it.role == "WAYPOINT" }) &&
            items.map { it.suggestionId }.distinct().size == items.size && items.map {it.stop.stopId}.distinct().size == items.size && items.all { item ->
                val stop: RouteStopDto? = item.stop
                val warnings: List<String>? = item.warnings
                val stage = item.stageIndex
                item.suggestionId.orEmpty().length in 1..128 && item.deltaMinutes.isFinite() &&
                    item.reason.orEmpty().isNotBlank() && item.reason.orEmpty().length <= 256 &&
                    warnings != null && warnings.size <= 32 && warnings.all {warning -> val text: String?=warning; text!=null && text.length<=512} &&
                    stage in 0 until anchors.lastIndex &&
                    item.afterStopId == anchors[stage].stopId && item.beforeStopId == anchors[stage + 1].stopId &&
                    stop != null && stop.role == "WAYPOINT" && stop.source == "LIBRARY" && stop.stayMinutes == 0 &&
                    RouteStops.valid(anchors.toMutableList().apply { add(stage + 1, stop) }, identity.preference.waypointMode)
            }
    }.getOrDefault(false)
}
