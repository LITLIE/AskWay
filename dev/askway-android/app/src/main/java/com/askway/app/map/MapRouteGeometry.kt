package com.askway.app.map

import com.askway.app.data.dto.TripLegDto
import com.askway.app.data.dto.RouteStepDto
import com.askway.app.trip.Spot

data class MapPoint(val lat: Double, val lng: Double)
data class MapPath(val points: List<MapPoint>, val road: Boolean, val mode: String,
    val legSeq: Int = 0, val stepIndexes: List<Int> = emptyList(), val reason: String? = null)
data class MapTurnPoint(val point: MapPoint, val legSeq: Int, val stepIndex: Int, val step: RouteStepDto,
    val rotationDegrees:Float? = null)
data class MapLegQuality(val seq: Int, val quality: String, val reason: String?)
data class MapRoute(val paths: List<MapPath>, val rejectedLegs: Int = 0,
    val turnPoints: List<MapTurnPoint> = emptyList(), val qualities: List<MapLegQuality> = emptyList()) {
    val roadCount get() = paths.count { it.road }
    val schematicCount get() = paths.count { !it.road }
}

/** Map-only provider geometry; never part of a persisted execution Spot. */
object MapRouteGeometry {
    private val directionalManeuvers=setOf("LEFT","RIGHT","KEEP_LEFT","KEEP_RIGHT","UTURN","MERGE","ENTER_MAIN_ROAD","ENTER_SIDE_ROAD")
    private const val MAX_LEGS = 128
    private const val MAX_POINTS = 4096
    private const val MAX_ROUTE_POINTS = 16384
    private const val MAX_SPOTS = 512
    fun valid(point: MapPoint) = point.lat.isFinite() && point.lng.isFinite() &&
        point.lat in -90.0..90.0 && point.lng in -180.0..180.0 && (point.lat != 0.0 || point.lng != 0.0)

    fun build(legs: List<TripLegDto>, spots: List<Spot>, offline: Boolean = false): MapRoute {
        if (offline) return MapRoute(emptyList(),qualities=legs.take(MAX_LEGS).map { MapLegQuality(it.seq,"NONE","OFFLINE_GEOMETRY") })
        val paths = mutableListOf<MapPath>()
        val turns = mutableListOf<MapTurnPoint>()
        val qualities = mutableListOf<MapLegQuality>()
        var rejected = (legs.size - MAX_LEGS).coerceAtLeast(0)
        var roadPoints = 0
        if (legs.isNotEmpty()) {
            legs.take(MAX_LEGS).forEach { leg ->
                val start = paths.size
                fun dashed(from: MapPoint, to: MapPoint, reason: String?) {
                    if (valid(from) && valid(to) && from != to) paths.add(MapPath(listOf(from,to),false,leg.mode,leg.seq,reason=reason))
                }
                if (leg.noMovement) {
                    qualities.add(MapLegQuality(leg.seq,"NONE",leg.degradationReason))
                    return@forEach
                }
                val allowed = leg.source == "amap" && leg.geometryQuality in listOf("FULL","PARTIAL")
                val supplied = leg.geometrySegments.orEmpty()
                val parsed = if (allowed) supplied.take(MAX_LEGS).map { segment ->
                    segment.points.orEmpty().takeIf { it.size in 2..MAX_POINTS }
                        ?.map { MapPoint(it.lat,it.lng) }?.takeIf { it.all(::valid) && it.distinct().size >= 2 }
                } else emptyList()
                var invalidSegments = supplied.size > MAX_LEGS || parsed.any { it == null }
                val invalidFull = allowed && leg.geometryQuality == "FULL" &&
                    (supplied.isEmpty() || invalidSegments || leg.gaps.orEmpty().isNotEmpty() ||
                        roadPoints + parsed.sumOf { it?.size ?: 0 } > MAX_ROUTE_POINTS)
                if (invalidFull) {
                    rejected++
                    dashed(MapPoint(leg.from.coord.lat,leg.from.coord.lng),MapPoint(leg.to.coord.lat,leg.to.coord.lng),"PARSE_FAILED")
                    qualities.add(MapLegQuality(leg.seq,"NONE","PARSE_FAILED"))
                    return@forEach
                }
                if (allowed) {
                    supplied.take(MAX_LEGS).zip(parsed).forEach { (segment,parsedPoints) ->
                        val points=parsedPoints?.takeIf { roadPoints + it.size <= MAX_ROUTE_POINTS }
                        if (points == null) invalidSegments=true
                        else {
                            roadPoints += points.size
                            paths.add(MapPath(points,true,leg.mode,leg.seq,segment.stepIndexes.orEmpty()))
                            // A merged multi-step segment does not identify each turn's exact location.
                            segment.stepIndexes.orEmpty().distinct().singleOrNull()?.let { index ->
                                val intact=leg.gaps.orEmpty().none { it.stepIndex == index }
                                leg.steps.orEmpty().getOrNull(index)?.takeIf { intact && turns.none { turn -> turn.legSeq == leg.seq && turn.stepIndex == index } && it.maneuver !in listOf(null,"UNKNOWN","STRAIGHT") }?.let {
                                    val directional=it.maneuver in directionalManeuvers
                                    val rotation=if(directional) RouteArrowOrientation.rotation(points) else null
                                    if(!directional || rotation!=null) turns.add(MapTurnPoint(points.first(),leg.seq,index,it,rotation))
                                }
                            }
                        }
                    }
                    leg.gaps.orEmpty().take(MAX_LEGS).forEach { gap ->
                        dashed(MapPoint(gap.from.lat,gap.from.lng),MapPoint(gap.to.lat,gap.to.lng),gap.reason)
                    }
                }
                val roads = paths.drop(start).count { it.road }
                val quality = when {
                    roads == 0 -> "NONE"
                    leg.geometryQuality == "PARTIAL" || invalidSegments -> "PARTIAL"
                    else -> "FULL"
                }
                val reason = if (invalidSegments) "PARSE_FAILED" else leg.degradationReason
                    ?: if (quality == "PARTIAL") "GEOMETRY_GAP" else if (quality == "NONE") "NO_RESULT" else null
                if (invalidSegments) rejected++
                if (quality != "FULL" && paths.drop(start).none { !it.road }) {
                    dashed(MapPoint(leg.from.coord.lat,leg.from.coord.lng),MapPoint(leg.to.coord.lat,leg.to.coord.lng),reason)
                }
                qualities.add(MapLegQuality(leg.seq,quality,reason))
            }
        } else {
            // Inspect adjacent original sequence entries, never filtered neighbours.
            spots.take(MAX_SPOTS).sortedBy { it.seq }.zipWithNext().forEach { (a,b) ->
                if (b.seq == a.seq + 1 && a.hasCoordinate && b.hasCoordinate) {
                    val from = MapPoint(a.lat,a.lng); val to = MapPoint(b.lat,b.lng)
                    if (from != to) paths.add(MapPath(listOf(from,to),false,b.legMode))
                }
            }
        }
        return MapRoute(paths,rejected,turns,qualities)
    }
    fun cameraPoints(route: MapRoute, spots: List<Spot>): List<MapPoint> =
        (route.paths.flatMap { it.points }.filter(::valid) + spots.take(MAX_SPOTS).filter { it.hasCoordinate }.map { MapPoint(it.lat,it.lng) })
            .distinct()
}

/** North-pointing map arrows use the next distinct road vertex; AMap angles are counterclockwise. */
internal object RouteArrowOrientation {
    fun rotation(points:List<MapPoint>):Float? {
        val from=points.firstOrNull() ?: return null
        val to=points.drop(1).firstOrNull {it!=from} ?: return null
        if(!MapRouteGeometry.valid(from)||!MapRouteGeometry.valid(to))return null
        val lat1=Math.toRadians(from.lat);val lat2=Math.toRadians(to.lat);val longitude=Math.toRadians(to.lng-from.lng)
        val east=kotlin.math.sin(longitude)*kotlin.math.cos(lat2)
        val north=kotlin.math.cos(lat1)*kotlin.math.sin(lat2)-kotlin.math.sin(lat1)*kotlin.math.cos(lat2)*kotlin.math.cos(longitude)
        if(!east.isFinite()||!north.isFinite()||kotlin.math.abs(east)+kotlin.math.abs(north)<1e-12)return null
        val clockwise=(Math.toDegrees(kotlin.math.atan2(east,north))+360.0)%360.0
        return ((360.0-clockwise)%360.0).toFloat()
    }
}
