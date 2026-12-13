package com.askway.app.map

import com.askway.app.data.dto.*
import com.askway.app.location.LocationDisplayGate
import com.askway.app.location.LocationFix
import java.security.MessageDigest
import kotlin.math.*

data class AlongRouteSegment(val legSeq:Int,val segmentIndex:Int,val points:List<CoordinateDto>,val length:Double,val start:Double)
object AlongRoutePoiGeometry {
    fun trustedSegments(legs:List<TripLegDto>):List<AlongRouteSegment> {
        val roads=MapRouteGeometry.build(legs,emptyList()).paths.filter {it.road}.toMutableList()
        val result=mutableListOf<AlongRouteSegment>();var total=0.0
        legs.take(128).forEach {leg -> leg.geometrySegments.orEmpty().take(128).forEachIndexed {index,segment ->
            val points=segment.points.orEmpty()
            if(points.size !in 2..4096)return@forEachIndexed
            val occurrence=roads.indexOfFirst {it.legSeq==leg.seq && it.points==points.map {point->MapPoint(point.lat,point.lng)}}
            if(occurrence>=0) {
                roads.removeAt(occurrence)
                val length=points.zipWithNext().sumOf {(a,b)->distance(a,b)}
                result.add(AlongRouteSegment(leg.seq,index,points,length,total));total+=length
            }
        }}
        return result
    }
    fun fingerprint(legs:List<TripLegDto>):String {
        val digest=MessageDigest.getInstance("SHA-256")
        legs.take(128).forEach {leg ->
            digest.update("${leg.seq}|${leg.source}|${leg.geometryQuality}|${leg.noMovement}|${leg.gaps.orEmpty().size};".toByteArray())
            leg.geometrySegments.orEmpty().take(128).forEach {segment -> segment.points.orEmpty().take(4096).forEach {digest.update("${it.lat},${it.lng};".toByteArray())};digest.update(0)}
        }
        return digest.digest().joinToString(""){"%02x".format(it)}
    }
    fun validPositions(item:AlongRoutePoiItem,legs:List<TripLegDto>)=item.positions.any {position -> trustedSegments(legs).any {it.legSeq==position.legSeq && it.segmentIndex==position.segmentIndex && position.offsetMeters<=it.length+1}}
    fun distance(a:CoordinateDto,b:CoordinateDto):Double {
        val dlat=(b.lat-a.lat)*PI/180;val dlng=(b.lng-a.lng)*PI/180
        val h=sin(dlat/2).pow(2)+cos(a.lat*PI/180)*cos(b.lat*PI/180)*sin(dlng/2).pow(2)
        return 6371000*2*asin(sqrt(h.coerceIn(0.0,1.0)))
    }
    private data class Projection(val distance:Double,val offset:Double,val legSeq:Int=0,val segmentIndex:Int=-1)
    private fun project(point:CoordinateDto,a:CoordinateDto,b:CoordinateDto):Projection {
        val scale=6371000*PI/180;val x=(b.lng-a.lng)*scale*cos(a.lat*PI/180);val y=(b.lat-a.lat)*scale
        val px=(point.lng-a.lng)*scale*cos(a.lat*PI/180);val py=(point.lat-a.lat)*scale;val length=x*x+y*y
        val t=if(length<=0)0.0 else ((px*x+py*y)/length).coerceIn(0.0,1.0)
        return Projection(hypot(px-t*x,py-t*y),t*distance(a,b))
    }
    fun order(items:List<AlongRoutePoiItem>,legs:List<TripLegDto>,fix:LocationFix?,nowElapsed:Long,
        progress:AlongRouteTourProgress?=null,previous:AlongRouteTrustedProjection?=null,view:AlongRoutePoiViewIdentity?=null):AlongRoutePoiOrder {
        val segments=trustedSegments(legs)
        fun position(item:AlongRoutePoiItem)=item.positions.filter {p->segments.any {it.legSeq==p.legSeq && it.segmentIndex==p.segmentIndex && p.offsetMeters<=it.length+1}}
            .minWithOrNull(compareBy<RoutePositionDto> {it.legSeq}.thenBy {it.segmentIndex}.thenBy {it.offsetMeters})
        val sorted=items.filter {position(it)!=null}.sortedWith(compareBy<AlongRoutePoiItem> {position(it)!!.legSeq}.thenBy {position(it)!!.segmentIndex}.thenBy {position(it)!!.offsetMeters}.thenBy {it.id})
        fun fallback(reason:String)=AlongRoutePoiOrder(sorted.map {AlongRoutePoiRow(it)},reason=reason)
        if(fix==null)return fallback("NO_LOCATION")
        if(LocationDisplayGate.invalidReason(fix,nowElapsed)!=null)return fallback("STALE")
        if(fix.accuracyMeters>50)return fallback("COARSE")
        if(segments.isEmpty() || legs.any {it.gaps.orEmpty().isNotEmpty() || !it.noMovement && MapRouteGeometry.build(listOf(it),emptyList()).qualities.firstOrNull()?.quality!="FULL"} ||
            segments.zipWithNext().any {(a,b)->distance(a.points.last(),b.points.first())>1}) return fallback("GAP")
        val projections=mutableListOf<Projection>();val point=CoordinateDto(fix.lat,fix.lng)
        segments.forEach {segment->var offset=segment.start;segment.points.zipWithNext().forEach {(a,b)->val p=project(point,a,b);projections.add(Projection(p.distance,offset+p.offset,segment.legSeq,segment.segmentIndex));offset+=distance(a,b)}}
        val closest=projections.minByOrNull {it.distance} ?: return fallback("OFF_ROUTE")
        if(closest.distance>100)return fallback("OFF_ROUTE")
        if(projections.any {it.distance<=closest.distance+max(10.0,fix.accuracyMeters.toDouble()) && abs(it.offset-closest.offset)>100})return fallback("AMBIGUOUS")
        val sameProgress=progress?.takeIf {view!=null && it.view==view && it.versionId==view.binding}
        if(sameProgress!=null) {
            if(sameProgress.inconsistent || sameProgress.passedLegSeqs.size>128 || sameProgress.passedLegSeqs.any {seq->segments.none {it.legSeq==seq}})return fallback("PROGRESS_CONFLICT")
            val passedThrough=segments.filter {it.legSeq in sameProgress.passedLegSeqs}.maxOfOrNull {it.start+it.length}
            if(passedThrough!=null && passedThrough-closest.offset>max(100.0,fix.accuracyMeters*2.0))return fallback("PROGRESS_CONFLICT")
        }
        val samePrevious=previous?.takeIf {view!=null && it.view==view && it.elapsedMillis>0 && nowElapsed-it.elapsedMillis in 0..30_000 && it.accuracyMeters.isFinite() && it.accuracyMeters>0 && it.accuracyMeters<=50 && it.totalOffsetMeters.isFinite() &&
            segments.any {segment->segment.legSeq==it.legSeq && segment.segmentIndex==it.segmentIndex && it.totalOffsetMeters in segment.start-1..segment.start+segment.length+1}}
        if(samePrevious!=null) {
            val ageSeconds=(fix.elapsedMillis-samePrevious.elapsedMillis)/1000.0
            val movement=closest.offset-samePrevious.totalOffsetMeters
            val tolerance=max(50.0,(fix.accuracyMeters+samePrevious.accuracyMeters)*2.0)
            if(ageSeconds<0 || movement < -tolerance || movement>max(100.0,ageSeconds*80+tolerance))return fallback("PREVIOUS_CONFLICT")
        }
        val rows=sorted.mapNotNull {item->val ahead=item.positions.mapNotNull {p->segments.firstOrNull {it.legSeq==p.legSeq && it.segmentIndex==p.segmentIndex && p.offsetMeters<=it.length+1}?.let {it.start+p.offsetMeters-closest.offset}}.filter {it>=-30}.minOrNull()
            ahead?.let {AlongRoutePoiRow(item,it.coerceAtLeast(0.0))}}.sortedWith(compareBy<AlongRoutePoiRow>{it.aheadMeters}.thenBy{it.item.id})
        val record=view?.let {AlongRouteTrustedProjection(it,closest.legSeq,closest.segmentIndex,closest.offset,fix.elapsedMillis,fix.accuracyMeters)}
        return AlongRoutePoiOrder(rows,"AHEAD","PRECISE",record)
    }
}
