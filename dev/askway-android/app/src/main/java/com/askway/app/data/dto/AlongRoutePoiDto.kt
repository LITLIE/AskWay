package com.askway.app.data.dto

import com.google.gson.JsonElement
import com.google.gson.annotations.JsonAdapter
import java.text.SimpleDateFormat
import java.text.ParsePosition
import java.util.Locale
import java.util.TimeZone

/** Online envelope only. The owned codec and condition DTO deliberately do not contain these fields. */
data class AlongRouteContextDto(val contextId: String? = null,val geometryRevision: String? = null,val expiresAt: String? = null) {
    val revisionCounter: Long get() = geometryRevision?.substringBefore(':')?.toLongOrNull() ?: 0
    fun expiresAtMillis(): Long? {
        val value=expiresAt ?: return null
        if(!value.matches(Regex("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{3})?Z"))) return null
        val pattern=if(value.contains('.')) "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'" else "yyyy-MM-dd'T'HH:mm:ss'Z'"
        val parser=SimpleDateFormat(pattern,Locale.ROOT).apply { isLenient=false; timeZone=TimeZone.getTimeZone("UTC") }
        val position=ParsePosition(0)
        return parser.parse(value,position)?.takeIf { position.index==value.length }?.time
    }
    fun valid(nowMillis: Long) = contextId.orEmpty().length in 1..128 && geometryRevision.orEmpty().length in 1..192 &&
        revisionCounter>0 && (expiresAtMillis() ?: 0)>nowMillis
    fun acceptsNewer(other: AlongRouteContextDto?) = other!=null && contextId==other.contextId && other.revisionCounter>revisionCounter
}
data class AlongRoutePoiRequestDto(val contextId: String,val geometryRevision: String)
data class RoutePositionDto(val legSeq: Int = 0,val segmentIndex: Int = -1,val offsetMeters: Double = -1.0)
data class AlongRouteCoverageDto(val complete: Boolean = false,val candidateSamples: Int = 0,val selectedSamples: Int = 0,
    val attemptedRequests: Int = 0,val succeededRequests: Int = 0,val failedRequests: Int = 0,val cacheHitSamples: Int = 0,
    val incompleteLegSeqs: List<Int>? = null,val reasons: List<String>? = null)
data class AlongRoutePoiDto(val id: String? = null,val name: String? = null,val category: String? = null,val typecode: String? = null,
    @field:JsonAdapter(RouteStopCoordinateAdapter::class) val coord: CoordinateDto? = null,
    val distanceToRouteMeters: Double = -1.0,val positions: List<RoutePositionDto>? = null,
    val rating: JsonElement? = null,val summary: JsonElement? = null,val source: String? = null,val attractionId: String? = null)
data class AlongRoutePoiResultDto(val contextId: String? = null,val geometryRevision: String? = null,val status: String? = null,
    val items: List<AlongRoutePoiDto>? = null,val coverage: AlongRouteCoverageDto? = null)
