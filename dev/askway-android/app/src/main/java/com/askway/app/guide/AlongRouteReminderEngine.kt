package com.askway.app.guide

import com.askway.app.data.dto.CoordinateDto
import com.askway.app.data.dto.RouteStops
import com.askway.app.map.AlongRoutePoiGeometry

data class ReminderCandidate(val id: String,val normalizedName: String,val lat: Double,val lng: Double,
    val directMeters: Double,val signedAheadMeters: Double,val angleDegrees: Double)
data class ReminderInput(val nowElapsed: Long,val fixElapsed: Long,val accuracyMeters: Float,
    val enabled: Boolean,val visible: Boolean,val currentView: Boolean,val reliableMotion: Boolean,val candidates: List<ReminderCandidate>)

/** Two-phase process-memory logic; UI commits only when it can show the current pending event. */
class AlongRouteReminderEngine {
    private data class Seen(val name: String,val coord: CoordinateDto,val elapsed: Long)
    private data class Pending(val candidate: ReminderCandidate,val fix: Long,val evaluatedAt: Long)
    private val shown=mutableListOf<Seen>()
    private var pending: Pending?=null
    private var lastFix=0L
    private var lastNow=0L
    val count: Int get()=synchronized(this) {shown.size}
    private fun name(value: String)=value.trim().replace(Regex("\\s+")," ")
    private fun valid(candidate: ReminderCandidate)=candidate.id.orEmpty().length in 1..128 && candidate.id.orEmpty().isNotBlank() &&
        name(candidate.normalizedName.orEmpty()).length in 1..128 && RouteStops.validCoordinate(CoordinateDto(candidate.lat,candidate.lng)) &&
        candidate.directMeters.isFinite() && candidate.directMeters in 0.0..150.0 && candidate.signedAheadMeters.isFinite() && candidate.signedAheadMeters>0 &&
        candidate.angleDegrees.isFinite() && candidate.angleDegrees>=0 && candidate.angleDegrees<60
    private fun seen(candidate: ReminderCandidate)=shown.any {place -> name(candidate.normalizedName)==place.name ||
        AlongRoutePoiGeometry.distance(CoordinateDto(candidate.lat,candidate.lng),place.coord)<=30.0}
    @Synchronized fun evaluate(input: ReminderInput): ReminderCandidate? {
        if(input.fixElapsed<=0 || input.nowElapsed<input.fixElapsed || input.nowElapsed-input.fixElapsed>30_000 ||
            input.nowElapsed<lastNow || input.fixElapsed<lastFix) {pending=null;return null}
        val sameFix=input.fixElapsed==lastFix
        val reusable=sameFix && pending?.fix==input.fixElapsed
        lastFix=input.fixElapsed;lastNow=input.nowElapsed
        val candidates: List<ReminderCandidate?>?=input.candidates
        if(!input.enabled || !input.visible || !input.currentView || !input.reliableMotion || !input.accuracyMeters.isFinite() ||
            input.accuracyMeters<=0 || input.accuracyMeters>50 || candidates==null || candidates.size>20 || shown.size>=6 || sameFix && !reusable) {
            pending=null;return null
        }
        val selected=candidates.filterNotNull().filter {valid(it) && !seen(it)}
            .minWithOrNull(compareBy<ReminderCandidate> {it.directMeters}.thenBy {it.signedAheadMeters}.thenBy {it.id})
        pending=selected?.let {Pending(it,input.fixElapsed,input.nowElapsed)}
        return selected
    }
    @Synchronized fun commit(candidate: ReminderCandidate,nowElapsed: Long): Boolean {
        val current=pending ?: return false
        if(current.candidate!=candidate) return false
        if(nowElapsed<current.evaluatedAt || nowElapsed<lastNow || nowElapsed<current.fix || nowElapsed-current.fix>30_000 ||
            current.fix!=lastFix || shown.size>=6 || !valid(candidate) || seen(candidate) || shown.lastOrNull()?.let {nowElapsed<it.elapsed}==true) {
            pending=null;return false
        }
        // Once per journey is stronger than the same-place ten-minute cooldown; other places have no global cooldown.
        shown.add(Seen(name(candidate.normalizedName),CoordinateDto(candidate.lat,candidate.lng),nowElapsed))
        lastNow=nowElapsed;pending=null;return true
    }
    @Synchronized fun clearPending() {pending=null}
}
