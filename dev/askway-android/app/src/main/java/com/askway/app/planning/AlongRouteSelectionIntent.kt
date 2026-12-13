package com.askway.app.planning

import com.askway.app.data.dto.*
import com.askway.app.map.AlongRoutePoiItem
import kotlin.math.abs
import kotlinx.coroutines.Job

object AlongRouteCandidate {
    fun named(point:PointCandidate,userName:String):PointCandidate? {
        val name=userName.trim().takeIf {it.length in 1..64} ?: return null
        val changed=point.source=="LIBRARY" && point.name!=name
        return point.copy(name=name,source=if(changed)"USER_TEXT" else point.source,attractionId=if(changed)null else point.attractionId)
    }
    fun from(item:AlongRoutePoiItem,catalog:List<AttractionDto>):PointCandidate? {
        if(item.source=="amap")return PointCandidate(item.name,item.coord,"POI_SEARCH")
        val owned=catalog.firstOrNull {it.attractionId==item.attractionId && it.coordSystem=="GCJ02" && it.name.trim()==item.name && abs(it.lat-item.coord.lat)<0.000001 && abs(it.lng-item.coord.lng)<0.000001} ?: return null
        return PointCandidate(owned.name,CoordinateDto(owned.lat,owned.lng),"LIBRARY",owned.attractionId)
    }
}
/** Only one explicitly chosen point crosses pages; no provider id, detail, context or collection. */
data class AlongRouteSelectionIntent(val scope:String,val epoch:Long,val expectedPrefId:String,val journeyId:String,val point:PointCandidate,val newDraft:Boolean,val createdAt:Long)
class AlongRouteSelectionInbox {
    private var pending:AlongRouteSelectionIntent?=null
    fun offer(value:AlongRouteSelectionIntent){pending=value}
    fun peek()=pending
    fun clear(){pending=null}
    fun consume(scope:String,epoch:Long,prefId:String,now:Long):AlongRouteSelectionIntent? {
        val intent=pending ?: return null;pending=null
        return intent.takeIf {it.scope==scope && it.epoch==epoch && it.expectedPrefId==prefId && now-it.createdAt in 0..120_000 && RouteStops.validCoordinate(it.point.coord)}
    }
}
object AlongRouteSelectionMemory {val inbox=AlongRouteSelectionInbox()}

/** One completion lease for the existing UI operation. No polling or extra location subscription. */
class AlongRouteOperationCompletion {
    @Volatile private var generation=0L
    fun invalidate(){generation++}
    fun arm(job:Job,isCurrentAndReady:()->Boolean,post:(()->Unit)->Unit,completed:()->Unit) {
        val id=++generation
        job.invokeOnCompletion {cause ->
            if(cause==null)post {if(id==generation&&!job.isActive&&isCurrentAndReady())completed()}
        }
    }
}
