package com.askway.app.planning

import com.askway.app.data.dto.*
import java.util.UUID

data class PointCandidate(val name: String,val coord: CoordinateDto,val source: String,val attractionId: String? = null)
data class SelectionIdentity(val scope: String,val prefId: String,val sessionId: String,val targetStopId: String,val sequence: Long)

class RouteStopEditState(val scope: String,val prefId: String,initial: List<RouteStopDto>,private val isCurrent: () -> Boolean) {
    var waypointMode: String? = "MANUAL"; private set
    constructor(scope: String,prefId: String,initial: List<RouteStopDto>,initialMode: String?,isCurrent: () -> Boolean) :
        this(scope,prefId,initial,isCurrent) { waypointMode=initialMode }
    fun changeMode(mode: String): Boolean {
        if (!editable() || !RouteStops.validMode(mode)) return false
        waypointMode=mode; invalidateSelection(); return true
    }
    suspend fun applySelection(write: suspend (RouteStopsConditionRequest) -> PlanningOutcome<*>): Boolean =
        apply { points -> write(RouteStopsConditionRequest(points,requireNotNull(waypointMode))) }
    var stops=initial.toList(); private set
    var open=true; private set
    var applying=false; private set
    var targetStopId: String?=stops.firstOrNull()?.stopId; private set
    var candidate: PointCandidate?=null; private set
    var error: String?=null; private set
    private val sessionId=UUID.randomUUID().toString()
    private var sequence=0L
    private var candidateIdentity: SelectionIdentity?=null
    private fun editable() = open && !applying && isCurrent() && RouteStops.validMode(waypointMode)
    fun invalidateSelection() { sequence++; candidate=null; candidateIdentity=null }
    fun select(id: String) {
        if (!editable() || stops.none { it.stopId==id }) return
        targetStopId=id; invalidateSelection()
    }
    fun beginSelection(): SelectionIdentity? {
        if (!editable()) return null
        val id=targetStopId ?: return null
        invalidateSelection()
        return SelectionIdentity(scope,prefId,sessionId,id,sequence)
    }
    fun accepts(identity: SelectionIdentity) = editable() && identity.scope==scope && identity.prefId==prefId &&
        identity.sessionId==sessionId && identity.sequence==sequence && identity.targetStopId==targetStopId &&
        stops.any { it.stopId==identity.targetStopId }
    fun offer(identity: SelectionIdentity,value: PointCandidate): Boolean {
        if (!accepts(identity) || !RouteStops.validCoordinate(value.coord) || value.name.trim().length !in 1..64 ||
            value.source !in setOf("LIBRARY","POI_SEARCH","MAP_PICK","MY_LOCATION","USER_TEXT") ||
            (value.source=="LIBRARY") != !value.attractionId.isNullOrBlank()) return false
        candidate=value.copy(name=value.name.trim()); candidateIdentity=identity; return true
    }
    fun confirmCandidate(): Boolean {
        val identity=candidateIdentity ?: return false
        val point=candidate ?: return false
        if (!accepts(identity)) return false
        stops=stops.map { if(it.stopId!=identity.targetStopId) it else it.copy(name=point.name,coord=point.coord,
            source=point.source,attractionId=point.attractionId,system="GCJ02",verified=false) }
        invalidateSelection(); return true
    }
    fun move(id: String,to: Int): Boolean {
        if (!editable()) return false
        val from=stops.indexOfFirst { it.stopId==id && it.role=="WAYPOINT" }
        if (from<1 || to !in 1 until stops.lastIndex || from==to) return false
        stops=stops.toMutableList().apply { add(to,removeAt(from)) }; invalidateSelection(); return true
    }
    fun remove(id: String): Boolean {
        if (!editable() || stops.none { it.stopId==id && it.role=="WAYPOINT" }) return false
        stops=stops.filterNot { it.stopId==id }; if (targetStopId==id) targetStopId=stops.firstOrNull()?.stopId
        invalidateSelection(); return true
    }
    fun addWaypoint(): String? {
        if (!editable() || stops.size<2 || stops.count { it.role=="WAYPOINT" }>=5) return null
        val id=UUID.randomUUID().toString()
        stops=stops.toMutableList().apply { add(lastIndex,RouteStopDto(id,"WAYPOINT","待选择途经点")) }
        select(id); return id
    }
    /** An explicitly confirmed POI uses the same local editor and ordinary user-fact payload. */
    fun insertWaypoint(point: PointCandidate,at: Int,stayMinutes: Int): Boolean {
        if(!editable() || stops.size<2 || stops.count {it.role=="WAYPOINT"}>=5 || at !in 1..stops.lastIndex || stayMinutes !in 0..1440 ||
            !RouteStops.validCoordinate(point.coord) || point.name.trim().length !in 1..64 || point.source !in setOf("LIBRARY","POI_SEARCH","USER_TEXT") ||
            (point.source=="LIBRARY") != !point.attractionId.isNullOrBlank()) return false
        if(stops.any {stop->stop.coord?.let {kotlin.math.abs(it.lat-point.coord.lat)<0.000001 && kotlin.math.abs(it.lng-point.coord.lng)<0.000001}==true}) {error="此地点已在路线点中";return false}
        val id=UUID.randomUUID().toString()
        stops=stops.toMutableList().apply {add(at,RouteStopDto(id,"WAYPOINT",point.name.trim(),point.coord,source=point.source,attractionId=point.attractionId,stayMinutes=stayMinutes))}
        select(id);error=null;return true
    }
    fun editFacts(id: String,name: String,coord: CoordinateDto?,stay: Int,note: String?): Boolean {
        if (!editable() || name.trim().length !in 1..64 || stay !in 0..1440 || note.orEmpty().length>256 ||
            !RouteStops.validCoordinate(coord) || stops.none { it.stopId==id }) return false
        stops=stops.map { stop -> if(stop.stopId!=id) stop else {
            val userEdited=stop.coord!=coord || stop.source=="LIBRARY" && stop.name!=name.trim()
            stop.copy(name=name.trim(),coord=coord,stayMinutes=stay,note=note?.takeIf { it.isNotBlank() },
                source=if(userEdited) "USER_TEXT" else stop.source,attractionId=if(userEdited) null else stop.attractionId,verified=false)
        } }
        invalidateSelection(); return true
    }
    fun close() { open=false; invalidateSelection() }
    suspend fun reconcile(read: suspend ()->PlanningOutcome<*>): Boolean {
        if(!editable()) return false
        invalidateSelection(); val captured=sequence; applying=true
        try {
            val result=read()
            if(!open || !isCurrent() || captured!=sequence) return false
            error=if(result is PlanningOutcome.Failure) result.message else "已重新读取服务器条件；当前编辑草稿已保留，请核对后再应用"
            return result is PlanningOutcome.Data
        } finally { applying=false }
    }
    suspend fun apply(write: suspend (List<RouteStopDto>) -> PlanningOutcome<*>): Boolean {
        if (!editable()) return false
        if (!RouteStops.valid(stops,waypointMode)) { error="请为起终点和途经点填写有效且不重复的位置；起终点不能同址"; return false }
        invalidateSelection(); val captured=sequence; val payload=stops.toList(); applying=true; error=null
        try {
            val result=write(payload)
            if (!open || !isCurrent() || captured!=sequence) return false
            if (result is PlanningOutcome.Data) { close(); return true }
            error=if(result is PlanningOutcome.Failure) result.message else "当前旅行已变化，请重新打开编辑器"
            return false
        } finally { applying=false }
    }
}
