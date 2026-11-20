package com.askway.app.guide

import com.askway.app.data.dto.*
import com.askway.app.location.LocationFix
import com.askway.app.location.LocationFixGate
import com.askway.app.map.*
import kotlin.math.*

data class ReminderMotionResult(val reliable: Boolean,val candidates: List<ReminderCandidate>,val reason: String)

/** One valid sample and projection only; it never records a location trace or changes GCJ coordinates. */
class AlongRouteReminderMotion {
    private data class Sample(val fix: LocationFix,val projection: AlongRouteTrustedProjection)
    private data class Edge(val lateral: Double,val offset: Double,val heading: Double)
    private var previous: Sample?=null
    private var identity: AlongRoutePoiViewIdentity?=null
    private val gate=LocationFixGate()
    private fun unavailable(reason: String)=ReminderMotionResult(false,emptyList(),reason)
    @Synchronized fun reset() {previous=null;identity=null;gate.reset()}
    @Synchronized fun observe(fix: LocationFix?,nowElapsed: Long,view: AlongRoutePoiViewIdentity?,legs: List<TripLegDto>,
        items: List<AlongRoutePoiItem>,progress: AlongRouteTourProgress?=null): ReminderMotionResult {
        if(view==null || view.owner.isBlank() || view.binding.isBlank() || view.context.isBlank() || view.revision.isBlank() ||
            !safeGeometry(legs) || view.geometry!=AlongRoutePoiGeometry.fingerprint(legs)) {reset();return unavailable("INVALID_VIEW_GEOMETRY")}
        if(identity!=view) {reset();identity=view}
        if(progress!=null && (progress.view!=view || progress.versionId!=view.binding)) {previous=null;return unavailable("STALE_PROGRESS")}
        if(fix==null) {previous=null;return unavailable("NO_LOCATION")}
        if(!gate.evaluate(fix,nowElapsed).accepted) {
            if(previous?.let {nowElapsed-it.fix.elapsedMillis>15_000}==true) previous=null
            return unavailable("REJECTED_LOCATION")
        }
        if(items.size>20) {previous=null;return unavailable("ITEM_LIMIT")}
        val eligible=items.mapNotNull(::sanitize)
        val old=previous
        val ordered=AlongRoutePoiGeometry.order(eligible,legs,fix,nowElapsed,progress,old?.projection,view)
        val projection=ordered.projection
        if(ordered.mode!="AHEAD" || projection==null) {previous=null;return unavailable(ordered.reason)}
        val segments=AlongRoutePoiGeometry.trustedSegments(legs)
        val edges=edges(CoordinateDto(fix.lat,fix.lng),segments)
        val nearest=edges.minByOrNull {it.lateral} ?: run {previous=null;return unavailable("NO_TANGENT")}
        val ambiguity=max(20.0,fix.accuracyMeters*2.0)
        if(edges.any {it.lateral<=nearest.lateral+max(5.0,fix.accuracyMeters.toDouble()) && abs(it.offset-nearest.offset)>ambiguity} ||
            abs(nearest.offset-projection.totalOffsetMeters)>1.0) {previous=null;return unavailable("AMBIGUOUS")}
        val current=Sample(fix,projection)
        if(old==null) {previous=current;return unavailable("WARMUP")}
        val elapsed=fix.elapsedMillis-old.fix.elapsedMillis
        if(elapsed<2_000) return unavailable("SHORT_WINDOW")
        if(elapsed>15_000) {previous=current;return unavailable("LONG_WINDOW")}
        val movement=AlongRoutePoiGeometry.distance(CoordinateDto(old.fix.lat,old.fix.lng),CoordinateDto(fix.lat,fix.lng))
        val advance=projection.totalOffsetMeters-old.projection.totalOffsetMeters
        val noise=max(5.0,(fix.accuracyMeters+old.fix.accuracyMeters).toDouble())
        if(movement<=noise) return unavailable("STILL_OR_NOISE")
        if(advance<0) {previous=current;return unavailable("REVERSE")}
        if(advance<=noise) {previous=current;return unavailable("NO_FORWARD_MOTION")}
        val seconds=elapsed/1000.0
        // Conservative motion-only guards, not changes to the 150m / 60deg reminder contract.
        if(max(movement,advance)/seconds>35.0 || abs(advance-movement)>max(20.0,noise*2.0)) {previous=null;return unavailable("JUMP")}
        val heading=bearing(CoordinateDto(old.fix.lat,old.fix.lng),CoordinateDto(fix.lat,fix.lng))
        if(angle(heading,nearest.heading)>=60.0) {previous=current;return unavailable("DIRECTION_CONFLICT")}
        previous=current
        val candidates=eligible.mapNotNull {item ->
            val offsets=item.positions.mapNotNull {position -> segments.firstOrNull {it.legSeq==position.legSeq && it.segmentIndex==position.segmentIndex &&
                position.offsetMeters<=it.length+0.000001}?.let {it.start+position.offsetMeters}}
                .sorted().fold(mutableListOf<Double>()) {list,offset -> if(list.lastOrNull()?.let {abs(it-offset)<=0.000001}!=true) list.add(offset);list}
            if(offsets.size!=1) return@mapNotNull null
            val ahead=offsets.single()-projection.totalOffsetMeters
            val direct=AlongRoutePoiGeometry.distance(CoordinateDto(fix.lat,fix.lng),item.coord)
            if(ahead<=0 || !direct.isFinite() || direct<=0 || direct>150.0) return@mapNotNull null
            val difference=angle(heading,bearing(CoordinateDto(fix.lat,fix.lng),item.coord))
            if(!difference.isFinite() || difference>=60.0) return@mapNotNull null
            ReminderCandidate(item.id,item.name.trim().replace(Regex("\\s+")," "),item.coord.lat,item.coord.lng,direct,ahead,difference)
        }.sortedWith(compareBy<ReminderCandidate> {it.directMeters}.thenBy {it.signedAheadMeters}.thenBy {it.id})
        return ReminderMotionResult(true,candidates,if(candidates.isEmpty()) "NO_FORWARD_CANDIDATE" else "MOVING")
    }
    private fun safeGeometry(legs: List<TripLegDto>): Boolean=runCatching {
        if(legs.size !in 1..128) return@runCatching false
        var lastSeq=0;var points=0
        legs.all {leg ->
            val segments=leg.geometrySegments.orEmpty()
            val sequence=leg.seq in 1..128 && leg.seq>lastSeq;lastSeq=leg.seq
            sequence && segments.size<=128 && (leg.noMovement || leg.source=="amap" && leg.geometryQuality=="FULL" && segments.isNotEmpty() && leg.gaps.orEmpty().isEmpty()) &&
                segments.all {segment -> val values=segment.points.orEmpty();points+=values.size
                    values.size in (if(leg.noMovement) 0..4096 else 2..4096) && points<=16_384 && values.all(RouteStops::validCoordinate)}
        }
    }.getOrDefault(false)
    private fun sanitize(item: AlongRoutePoiItem): AlongRoutePoiItem?=runCatching {
        if(item.id.length !in 1..128 || item.id.isBlank() || item.name.trim().replace(Regex("\\s+")," ").length !in 1..128 ||
            item.category !in AlongRoutePoiItem.categories || item.source !in setOf("amap","owned") || !RouteStops.validCoordinate(item.coord) ||
            !item.distanceToRouteMeters.isFinite() || item.distanceToRouteMeters !in 0.0..100.0 || item.positions.size !in 1..128) return@runCatching null
        val positions=item.positions.filter {it.legSeq in 1..128 && it.segmentIndex in 0..127 && it.offsetMeters.isFinite() && it.offsetMeters in 0.0..50_000_000.0}
        if(positions.isEmpty()) null else item.copy(positions=positions)
    }.getOrNull()
    private fun edges(point: CoordinateDto,segments: List<AlongRouteSegment>): List<Edge> = buildList {
        val scale=6_371_000.0*PI/180.0
        segments.forEach {segment -> var offset=segment.start
            segment.points.zipWithNext().forEach {(a,b) ->
                val length=AlongRoutePoiGeometry.distance(a,b)
                if(length>0.000001) {
                    val x=(b.lng-a.lng)*scale*cos(a.lat*PI/180.0);val y=(b.lat-a.lat)*scale
                    val px=(point.lng-a.lng)*scale*cos(a.lat*PI/180.0);val py=(point.lat-a.lat)*scale
                    val t=((px*x+py*y)/(x*x+y*y)).coerceIn(0.0,1.0)
                    add(Edge(hypot(px-t*x,py-t*y),offset+t*length,bearing(a,b)))
                }
                offset+=length
            }
        }
    }
    private fun bearing(a: CoordinateDto,b: CoordinateDto): Double {
        val first=a.lat*PI/180.0;val second=b.lat*PI/180.0;val delta=(b.lng-a.lng)*PI/180.0
        return (Math.toDegrees(atan2(sin(delta)*cos(second),cos(first)*sin(second)-sin(first)*cos(second)*cos(delta)))+360.0)%360.0
    }
    private fun angle(a: Double,b: Double): Double {val difference=abs(a-b);return min(difference,360.0-difference)}
}
