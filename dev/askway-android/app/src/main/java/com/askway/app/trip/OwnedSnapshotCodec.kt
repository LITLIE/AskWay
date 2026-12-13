package com.askway.app.trip

import com.askway.app.data.dto.RoutePointDto
import com.askway.app.data.dto.SummaryDto
import com.askway.app.data.dto.TripLegDto
import com.askway.app.data.dto.RouteStopDto
import com.askway.app.data.dto.StayEventDto
import com.askway.app.data.dto.CoordinateDto
import com.askway.app.data.dto.RouteStopCoordinateAdapter
import com.askway.app.data.dto.RouteStops
import com.google.gson.Gson
import com.google.gson.JsonParser
import com.google.gson.annotations.JsonAdapter

/** Explicit whitelist: only marked, geometry-free local estimates retain their complete schedule. */
object OwnedSnapshotCodec {
    private val gson = Gson()
    private data class Owned(
        val schema: Int = 4, val versionId: String, val versionNo: Int, val status: String,
        val userId: String, val createdAt: String, val fetchedAtMillis: Long,
        val spots: List<OwnSpot>, val origin: RoutePointDto?, val destination: RoutePointDto?,
        val timeZone: String?, val warnings: List<String>, val localEstimate: OwnEstimate? = null,
        val contentWarnings: List<String>? = null,
        val journeyId: String? = null, val journeyTitle: String? = null,
        val routeStops: List<OwnStop>? = null, val waypointMode: String? = "MANUAL",
        val stayEvents: List<OwnStay>? = null, val selectionLegs: List<OwnLegSelection>? = null,
        val tripDate: String? = null
    )
    private data class OwnSpot(
        val activityId: String, val seq: Int, val attractionId: String, val name: String,
        val lat: Double, val lng: Double, val radius: Double, val stay: Int, val fee: Int,
        val mode: String, val reason: String, val guide: String,
        val openText: String, val openUnknown: Boolean, val feeText: String, val feeState: String,
        val notices: List<String>, val safety: String, val busSchedule: String, val verified: Boolean,
        val plannedArrive: String? = null, val plannedLeave: String? = null,
        val waitMinutes: Int = 0, val legSeconds: Int = 0, val stageIndex: Int? = null
    )
    // The owned summary includes optional walkComplete; legacy rows retain null rather than
    // claiming unknown BUS transfers are zero. Live provider summaries remain excluded.
    private data class OwnEstimate(val summary: SummaryDto, val legs: List<OwnLeg>)
    // Geometry cannot be serialized: this projection deliberately has no polyline/raw-response field.
    private data class OwnLeg(
        val seq: Int, val from: RoutePointDto, val to: RoutePointDto, val mode: String,
        val seconds: Int, val meters: Int, val source: String,
        val plannedDepart: String?, val plannedArrive: String?, val warnings: List<String>,
        val stageIndex: Int? = null, val fromStopId: String? = null, val toStopId: String? = null
    )
    private data class OwnStop(val stopId: String, val role: String, val name: String,
        @field:JsonAdapter(RouteStopCoordinateAdapter::class) val coord: CoordinateDto?,
        val system: String, val source: String, val verified: Boolean, val attractionId: String?, val stayMinutes: Int, val note: String?)
    private data class OwnStay(val stopId: String, val stageIndex: Int, val stayMinutes: Int, val plannedArrive: String?, val plannedLeave: String?)
    private data class OwnLegSelection(val seq: Int, val from: RoutePointDto, val to: RoutePointDto, val mode: String,
        val stageIndex: Int?, val fromStopId: String?, val toStopId: String?)
    private fun point(value: RoutePointDto) = RoutePointDto(value.name,CoordinateDto(value.coord.lat,value.coord.lng),value.attractionId,value.stopId)
    fun encode(snapshot: TripSnapshot): String {
        require(RouteStops.validMode(snapshot.waypointMode)) { "无法保存不支持的途经点模式" }
        require(snapshot.routeStops.orEmpty().all { RouteStops.validCoordinate(it.coord) }) { "未解析的途经点坐标不能写入已保存行程" }
        val retainEstimate = snapshot.hasOwnedRouteEstimate
        val estimate = if (retainEstimate) OwnEstimate(snapshot.summary,snapshot.legs.map {
            OwnLeg(it.seq,point(it.from),point(it.to),it.mode,it.seconds,it.meters,"estimate",it.plannedDepart,it.plannedArrive,it.warnings,
                it.stageIndex,it.fromStopId,it.toStopId)
        }) else null
        return gson.toJson(Owned(
            versionId = snapshot.versionId, versionNo = snapshot.versionNo, status = snapshot.status,
            userId = snapshot.userId, createdAt = snapshot.createdAt, fetchedAtMillis = snapshot.fetchedAtMillis,
            spots = snapshot.spots.map { s -> OwnSpot(s.activityId,s.seq,s.attractionId,s.name,s.lat,s.lng,
                s.triggerRadiusMeters,s.stayDurationMin,s.estFee,s.legMode,s.reason,s.guideText,
                s.openInfoText,s.openInfoUnknown,s.feeInfoText,s.feeState,s.notices,s.safetyNote,s.busScheduleText,s.verified,
                if (retainEstimate) s.plannedArrive else null,if (retainEstimate) s.plannedLeave else null,
                if (retainEstimate) s.waitMinutes else 0,if (retainEstimate) s.legRouteTimeSec else 0,s.stageIndex) },
            origin = snapshot.origin?.let(::point), destination = snapshot.destination?.let(::point), timeZone = snapshot.timeZone,
            warnings = snapshot.warnings, localEstimate = estimate, contentWarnings = snapshot.contentWarnings,
            journeyId = snapshot.journeyId, journeyTitle = snapshot.journeyTitle,tripDate = snapshot.tripDate,
            routeStops = snapshot.routeStops?.map { OwnStop(it.stopId,it.role,it.name,it.coord?.let { c -> CoordinateDto(c.lat,c.lng) },
                it.system,it.source,false,if (it.source == "LIBRARY") it.attractionId else null,it.stayMinutes,it.note) },
            waypointMode = snapshot.waypointMode,
            stayEvents = snapshot.stayEvents.orEmpty().map { OwnStay(it.stopId,it.stageIndex,it.stayMinutes,
                if (retainEstimate) it.plannedArrive else null,if (retainEstimate) it.plannedLeave else null) },
            selectionLegs = if (snapshot.routeStops != null) snapshot.legs.map {
                OwnLegSelection(it.seq,point(it.from),point(it.to),it.mode,it.stageIndex,it.fromStopId,it.toStopId)
            } else null
        ))
    }
    fun decode(json: String): TripSnapshot? = try {
        val payload = JsonParser.parseString(json).asJsonObject
        val row = gson.fromJson(payload, Owned::class.java)
        // Only a missing field is legacy MANUAL; an explicit null/unknown value stays invalid.
        val waypointMode = if (payload.has("waypointMode")) row.waypointMode else "MANUAL"
        if (!RouteStops.validMode(waypointMode) || row.schema !in 1..4 || row.versionId.isBlank() || row.userId.isBlank() ||
            row.schema >= 4 && row.routeStops.orEmpty().any { !RouteStops.validCoordinate(it.coord) }) null
        else {
            // Schema 1 rows did not retain schedules. Missing provenance never gains trust during migration.
            val estimate = if (row.schema >= 2) row.localEstimate?.takeIf {
                it.summary.routeSnapshotKind == "LOCAL_ESTIMATE" && it.legs.isNotEmpty() &&
                    it.legs.all { leg -> leg.source == "estimate" && leg.seconds >= 0 && leg.meters >= 0 }
            } else null
            val legs = estimate?.legs?.map {
                TripLegDto(it.seq,it.from,it.to,it.mode,it.seconds,it.meters,"estimate",
                    it.plannedDepart,it.plannedArrive,warnings=it.warnings,stageIndex=it.stageIndex,fromStopId=it.fromStopId,toStopId=it.toStopId)
            } ?: row.selectionLegs.orEmpty().map {
                TripLegDto(seq=it.seq,from=point(it.from),to=point(it.to),mode=it.mode,
                    stageIndex=it.stageIndex,fromStopId=it.fromStopId,toStopId=it.toStopId)
            }
            TripSnapshot(row.versionId,row.versionNo,row.status,
                estimate?.summary ?: SummaryDto(spotCount=row.spots.size,routeSnapshotKind="SELECTION_ONLY"),row.spots.map { s ->
                    Spot(s.activityId,s.seq,s.attractionId,s.name,s.lat,s.lng,s.radius,s.stay,
                        if (estimate != null) s.plannedArrive else null,if (estimate != null) s.plannedLeave else null,
                        s.fee,if (estimate != null) s.legSeconds else 0,s.mode,s.reason,s.guide,
                        s.openText,s.openUnknown,s.feeText,s.feeState,s.notices,
                        if (estimate != null) s.waitMinutes else 0,s.safety,s.busSchedule,s.verified,s.stageIndex)
                },row.createdAt,row.fetchedAtMillis,row.userId,row.origin,row.destination,legs,
                timeZone=row.timeZone,warnings=row.warnings,offline=true,contentWarnings=row.contentWarnings.orEmpty(),
                journeyId=row.journeyId,journeyTitle=row.journeyTitle,tripDate=row.tripDate,
                routeStops=row.routeStops?.map { RouteStopDto(it.stopId,it.role,it.name,it.coord,it.system,it.source,false,
                    if (it.source == "LIBRARY") it.attractionId else null,it.stayMinutes,it.note) },
                waypointMode=requireNotNull(waypointMode),stayEvents=row.stayEvents.orEmpty().map {
                    StayEventDto(it.stopId,it.stageIndex,it.stayMinutes,if (estimate != null) it.plannedArrive else null,if (estimate != null) it.plannedLeave else null)
                })
        }
    } catch (_: Exception) { null }
}
