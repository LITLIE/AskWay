package com.askway.app.trip

import com.askway.app.data.dto.RoutePointDto
import com.askway.app.data.dto.SummaryDto
import com.askway.app.data.dto.TripLegDto
import com.google.gson.Gson

/** Explicit whitelist: only marked, geometry-free local estimates retain their complete schedule. */
object OwnedSnapshotCodec {
    private val gson = Gson()
    private data class Owned(
        val schema: Int = 3, val versionId: String, val versionNo: Int, val status: String,
        val userId: String, val createdAt: String, val fetchedAtMillis: Long,
        val spots: List<OwnSpot>, val origin: RoutePointDto?, val destination: RoutePointDto?,
        val timeZone: String?, val warnings: List<String>, val localEstimate: OwnEstimate? = null,
        val contentWarnings: List<String>? = null,
        val journeyId: String? = null, val journeyTitle: String? = null
    )
    private data class OwnSpot(
        val activityId: String, val seq: Int, val attractionId: String, val name: String,
        val lat: Double, val lng: Double, val radius: Double, val stay: Int, val fee: Int,
        val mode: String, val reason: String, val guide: String,
        val openText: String, val openUnknown: Boolean, val feeText: String, val feeState: String,
        val notices: List<String>, val safety: String, val busSchedule: String, val verified: Boolean,
        val plannedArrive: String? = null, val plannedLeave: String? = null,
        val waitMinutes: Int = 0, val legSeconds: Int = 0
    )
    // The owned summary includes optional walkComplete; legacy rows retain null rather than
    // claiming unknown BUS transfers are zero. Live provider summaries remain excluded.
    private data class OwnEstimate(val summary: SummaryDto, val legs: List<OwnLeg>)
    // Geometry cannot be serialized: this projection deliberately has no polyline/raw-response field.
    private data class OwnLeg(
        val seq: Int, val from: RoutePointDto, val to: RoutePointDto, val mode: String,
        val seconds: Int, val meters: Int, val source: String,
        val plannedDepart: String?, val plannedArrive: String?, val warnings: List<String>
    )
    fun encode(snapshot: TripSnapshot): String {
        val retainEstimate = snapshot.hasOwnedRouteEstimate
        val estimate = if (retainEstimate) OwnEstimate(snapshot.summary,snapshot.legs.map {
            OwnLeg(it.seq,it.from,it.to,it.mode,it.seconds,it.meters,"estimate",it.plannedDepart,it.plannedArrive,it.warnings)
        }) else null
        return gson.toJson(Owned(
            versionId = snapshot.versionId, versionNo = snapshot.versionNo, status = snapshot.status,
            userId = snapshot.userId, createdAt = snapshot.createdAt, fetchedAtMillis = snapshot.fetchedAtMillis,
            spots = snapshot.spots.map { s -> OwnSpot(s.activityId,s.seq,s.attractionId,s.name,s.lat,s.lng,
                s.triggerRadiusMeters,s.stayDurationMin,s.estFee,s.legMode,s.reason,s.guideText,
                s.openInfoText,s.openInfoUnknown,s.feeInfoText,s.feeState,s.notices,s.safetyNote,s.busScheduleText,s.verified,
                if (retainEstimate) s.plannedArrive else null,if (retainEstimate) s.plannedLeave else null,
                if (retainEstimate) s.waitMinutes else 0,if (retainEstimate) s.legRouteTimeSec else 0) },
            origin = snapshot.origin, destination = snapshot.destination, timeZone = snapshot.timeZone,
            warnings = snapshot.warnings, localEstimate = estimate, contentWarnings = snapshot.contentWarnings,
            journeyId = snapshot.journeyId, journeyTitle = snapshot.journeyTitle
        ))
    }
    fun decode(json: String): TripSnapshot? = try {
        val row = gson.fromJson(json, Owned::class.java)
        if (row.schema !in 1..3 || row.versionId.isBlank() || row.userId.isBlank()) null
        else {
            // Schema 1 rows did not retain schedules. Missing provenance never gains trust during migration.
            val estimate = if (row.schema >= 2) row.localEstimate?.takeIf {
                it.summary.routeSnapshotKind == "LOCAL_ESTIMATE" && it.legs.isNotEmpty() &&
                    it.legs.all { leg -> leg.source == "estimate" && leg.seconds >= 0 && leg.meters >= 0 }
            } else null
            val legs = estimate?.legs?.map {
                TripLegDto(it.seq,it.from,it.to,it.mode,it.seconds,it.meters,"estimate",
                    it.plannedDepart,it.plannedArrive,warnings=it.warnings)
            }.orEmpty()
            TripSnapshot(row.versionId,row.versionNo,row.status,
                estimate?.summary ?: SummaryDto(spotCount=row.spots.size,routeSnapshotKind="SELECTION_ONLY"),row.spots.map { s ->
                    Spot(s.activityId,s.seq,s.attractionId,s.name,s.lat,s.lng,s.radius,s.stay,
                        if (estimate != null) s.plannedArrive else null,if (estimate != null) s.plannedLeave else null,
                        s.fee,if (estimate != null) s.legSeconds else 0,s.mode,s.reason,s.guide,
                        s.openText,s.openUnknown,s.feeText,s.feeState,s.notices,
                        if (estimate != null) s.waitMinutes else 0,s.safety,s.busSchedule,s.verified)
                },row.createdAt,row.fetchedAtMillis,row.userId,row.origin,row.destination,legs,
                timeZone=row.timeZone,warnings=row.warnings,offline=true,contentWarnings=row.contentWarnings.orEmpty(),
                journeyId=row.journeyId,journeyTitle=row.journeyTitle)
        }
    } catch (_: Exception) { null }
}
