package com.askway.app.map

import com.askway.app.data.dto.*
import java.io.IOException
import com.askway.app.trip.TimeFormat
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import java.util.concurrent.ConcurrentHashMap

data class RouteGeometryRefresh(val legs: List<TripLegDto>, val changed: Map<Int,MapRouteResultDto> = emptyMap(),
    val quoteSelections: List<RouteSelectionDto> = emptyList())

/** Screen-lifetime memory only; the signed plan remains the schedule authority. */
class RouteGeometryQueryException(val reason: String) : Exception()
class RouteGeometryRefresher(private val query: suspend (MapRouteRequestDto) -> MapRouteResultDto,
    private val budgetMillis: Long = 3000,private val onDegraded: (Int,String) -> Unit = { _,_ -> }) {
    private val attempted = mutableSetOf<Int>()
    private val semaphore = Semaphore(3)
    private fun quality(leg: TripLegDto) = MapRouteGeometry.build(listOf(leg),emptyList()).qualities.firstOrNull()?.quality ?: "NONE"
    fun hasPending(legs: List<TripLegDto>): Boolean = legs.any { !it.noMovement && quality(it) != "FULL" && !synchronized(attempted) { it.seq in attempted } }
    suspend fun refresh(legs: List<TripLegDto>, tripDate: String? = null, departTime: String? = null,
        alongRouteContextId:String?=null,onGeometryContext:(AlongRouteContextDto)->Unit = {}): RouteGeometryRefresh = coroutineScope {
        val quotes=ConcurrentHashMap<Int,RouteSelectionDto>()
        val rows = legs.map { leg -> async {
            if (leg.noMovement || quality(leg) == "FULL") return@async leg to null
            semaphore.withPermit {
                if (!synchronized(attempted) { attempted.add(leg.seq) }) return@withPermit leg to null
                try {
                    // Reuse the minSdk 24 formatter; java.time would require a new desugaring dependency.
                    val departure=TimeFormat.isoToLocalDateTime(leg.plannedDepart)?.takeIf { Regex("^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}$").matches(it) }
                    val response=withTimeout(budgetMillis) { query(MapRouteRequestDto(leg.from.coord,leg.to.coord,leg.mode,
                        tripDate=departure?.substringBefore(' ') ?: tripDate,departTime=departure?.substringAfter(' ') ?: departTime,
                        alongRouteContextId=alongRouteContextId)) }
                    val matching = response.takeIf { it.routeId == leg.routeId && it.mode == leg.mode }
                        ?: response.alternatives.orEmpty().firstOrNull { it.routeId == leg.routeId && it.mode == leg.mode }?.asResult()
                    val candidate=matching ?: response
                    val supplied=leg.copy(mode=candidate.mode,source=candidate.source,geometryQuality=candidate.geometryQuality,
                        geometrySegments=candidate.geometrySegments,gaps=candidate.gaps,polyline=candidate.polyline,degradationReason=candidate.degradationReason,
                        queryDepart=candidate.queryDepart)
                    val candidateQuality=MapRouteGeometry.build(listOf(supplied),emptyList()).qualities.single()
                    if (candidate.mode != leg.mode || candidate.source != "amap" || candidate.routeId.isNullOrBlank() ||
                        candidate.seconds < 0 || candidate.meters < 0 || candidateQuality.quality == "NONE") {
                        return@withPermit leg.copy(degradationReason=if (candidate.mode != leg.mode) "PARSE_FAILED" else candidateQuality.reason ?: candidate.degradationReason ?: "NO_RESULT") to null
                    }
                    if (leg.userSelected && matching == null) {
                        // Keep the signed manual choice. The fresh recommendation is available only for manual comparison.
                        return@withPermit leg.copy(warnings=(leg.warnings.orEmpty()+"已保留手动所选路线；新路线需比较采用，当前路线待查询").distinct()) to
                            candidate.copy(alternatives=response.alternatives)
                    }
                    quotes[leg.seq]=RouteSelectionDto(leg.seq,requireNotNull(candidate.routeId))
                    if (matching != null && !leg.routeId.isNullOrBlank() && leg.source == "amap" && matching.source == "amap" &&
                        matching.mode == leg.mode && matching.seconds == leg.seconds && matching.meters == leg.meters &&
                        matching.walkingMeters == leg.walkingMeters && fareIdentity(matching.fare) == fareIdentity(leg.fare)) {
                        val replacement=leg.copy(geometryQuality=matching.geometryQuality,geometrySegments=matching.geometrySegments,
                            gaps=matching.gaps,degradationReason=matching.degradationReason,polyline=matching.polyline,
                            steps=matching.steps,transitLines=matching.transitLines,queriedAt=matching.queriedAt,queryDepart=matching.queryDepart)
                        val checked=MapRouteGeometry.build(listOf(replacement),emptyList()).qualities.single()
                        response.alongRouteContext?.let(onGeometryContext)
                        replacement.copy(geometryQuality=checked.quality,degradationReason=checked.reason) to null
                    } else {
                        leg.copy(warnings=(leg.warnings.orEmpty()+"路线已查询，将通过比较采用同步时间与费用；当前路线待查询").distinct()) to candidate.copy(alternatives=response.alternatives)
                    }
                } catch (_: TimeoutCancellationException) {
                    leg.copy(degradationReason="TIMEOUT") to null
                } catch (cancelled: CancellationException) { throw cancelled }
                catch (failure: RouteGeometryQueryException) { leg.copy(degradationReason=failure.reason) to null }
                catch (_: IOException) { leg.copy(degradationReason="NETWORK_ERROR") to null }
                catch (_: Exception) { leg.copy(degradationReason="PARSE_FAILED") to null }
            }
        } }.awaitAll()
        rows.forEach { (leg,_) -> if (leg.geometryQuality != "FULL" && !leg.noMovement) onDegraded(leg.seq,leg.degradationReason ?: "GEOMETRY_GAP") }
        RouteGeometryRefresh(rows.map { it.first },rows.mapNotNull { (leg,change) -> change?.let { leg.seq to it } }.toMap(),quotes.values.sortedBy { it.legSeq })
    }
    private fun fareIdentity(fare: RouteFareDto?) = fare?.let {
        listOf(it.amount,it.state ?: if (it.amount == null) "UNKNOWN" else "KNOWN",it.scope,it.source)
    }
}

fun RouteAlternativeDto.asResult() = MapRouteResultDto(mode,seconds,meters,source,geometryQuality,geometrySegments,gaps,
    degradationReason,routeId,label,roadSummary,polyline,walkingMeters,fare,steps,transitLines,queriedAt,queryDepart=queryDepart)
fun MapRouteResultDto.asAlternative() = RouteAlternativeDto(routeId.orEmpty(),label ?: "推荐",roadSummary,mode,seconds,meters,
    source,geometryQuality,geometrySegments,gaps,degradationReason,polyline,walkingMeters,fare,steps,transitLines,queriedAt,queryDepart=queryDepart)
