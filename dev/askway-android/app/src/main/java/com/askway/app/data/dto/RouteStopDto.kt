package com.askway.app.data.dto

import com.google.gson.JsonDeserializationContext
import com.google.gson.JsonDeserializer
import com.google.gson.JsonElement
import com.google.gson.annotations.JsonAdapter
import java.lang.reflect.Type
import kotlin.math.abs

/** User-selected facts only. Missing coordinates remain unresolved, never become (0,0). */
data class RouteStopDto(
    val stopId: String = "", val role: String = "", val name: String = "",
    @field:JsonAdapter(RouteStopCoordinateAdapter::class) val coord: CoordinateDto? = null,
    val system: String = "GCJ02", val source: String = "USER_TEXT", val verified: Boolean = false,
    val attractionId: String? = null, val stayMinutes: Int = 0, val note: String? = null
) {
    fun point() = coord?.let { RoutePointDto(name,it,if (source == "LIBRARY") attractionId else null,stopId) }
    val visitLabel: String get() = if (stayMinutes > 0) "用户停留 $stayMinutes 分钟" else "仅经过"
    val disclosure: String get() = "未核验 · 该地点由你选定，位置可能变化"
}
data class StayEventDto(val stopId: String = "", val stageIndex: Int = 0, val stayMinutes: Int = 0,
    val plannedArrive: String? = null, val plannedLeave: String? = null)

/** Field-scoped parsing: legacy CoordinateDto defaults must not manufacture user-selected coordinates. */
class RouteStopCoordinateAdapter : JsonDeserializer<CoordinateDto?> {
    override fun deserialize(json: JsonElement, typeOfT: Type, context: JsonDeserializationContext): CoordinateDto? {
        if (!json.isJsonObject) return null
        val point=json.asJsonObject
        val lat=point.get("lat") ?: return null
        val lng=point.get("lng") ?: return null
        if (!lat.isJsonPrimitive || !lat.asJsonPrimitive.isNumber || !lng.isJsonPrimitive || !lng.asJsonPrimitive.isNumber) return null
        val coordinate=try { CoordinateDto(lat.asDouble,lng.asDouble) } catch (_: NumberFormatException) { return null }
        return coordinate.takeIf { RouteStops.validCoordinate(it) }
    }
}

object RouteStops {
    private val waypointModes = setOf("MANUAL","AUTO","MIXED")
    private val sources = setOf("LIBRARY","POI_SEARCH","MAP_PICK","MY_LOCATION","USER_TEXT")
    fun validMode(mode: String?): Boolean = mode in waypointModes
    fun validCoordinate(coord: CoordinateDto?): Boolean = coord != null && coord.lat.isFinite() && coord.lng.isFinite() &&
        coord.lat in -90.0..90.0 && coord.lng in -180.0..180.0
    private fun samePlace(a: RouteStopDto,b: RouteStopDto): Boolean = a.coord != null && b.coord != null &&
        abs(a.coord.lat-b.coord.lat) < 0.000001 && abs(a.coord.lng-b.coord.lng) < 0.000001
    /** New selection rules; historical snapshot reading deliberately does not call this. */
    fun valid(stops: List<RouteStopDto>?, mode: String? = "MANUAL"): Boolean {
        if (!validMode(mode) || stops == null || stops.size !in 2..7) return false
        if (stops.map { it.stopId }.distinct().size != stops.size) return false
        if (stops.withIndex().any { (index,stop) ->
            val c=stop.coord
            stop.stopId.orEmpty().length !in 1..64 || stop.name.orEmpty().trim().length !in 1..64 ||
                stop.name != stop.name.orEmpty().trim() || stop.note.orEmpty().length > 256 ||
                stop.role != when(index) { 0 -> "ORIGIN"; stops.lastIndex -> "DESTINATION"; else -> "WAYPOINT" } ||
                stop.system != "GCJ02" || stop.source !in sources || stop.verified || stop.stayMinutes !in 0..1440 ||
                (if (stop.source == "LIBRARY") stop.attractionId.isNullOrBlank() else stop.attractionId != null) ||
                !validCoordinate(c)
        }) return false
        if (samePlace(stops.first(),stops.last())) return false
        return stops.indices.none { i -> (0 until i).any { j -> samePlace(stops[i],stops[j]) &&
            stops[i].stayMinutes == stops[j].stayMinutes && stops[i].note.orEmpty() == stops[j].note.orEmpty() } }
    }
}
