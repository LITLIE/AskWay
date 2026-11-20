package com.askway.app.planning

import com.askway.app.data.dto.*
import kotlinx.coroutines.*
import retrofit2.HttpException
import kotlin.math.abs

data class PlaceSearchState(val status: String="IDLE",val items: List<PoiDto> = emptyList(),val reason: String?=null)
class PlaceSearchRepository(private val call: suspend (PlaceSearchRequest)->ApiResponse<PlaceSearchDto>) {
    suspend fun search(keyword: String): PlaceSearchState {
        if(keyword.trim().isEmpty()) return PlaceSearchState()
        return try {
            val response=call(PlaceSearchRequest(keyword.trim().take(100)))
            val data=response.data
            if(response.code!=0 || data==null) PlaceSearchState(if(response.code==429) "RATE_LIMITED" else "FAILURE")
            else {
                val status=when {
                    data.searchStatus=="ONLINE" -> if(data.items.isEmpty()) "EMPTY" else "ONLINE"
                    data.searchStatus=="LOCAL" -> "LOCAL"
                    data.reasonCode in setOf("UNCONFIGURED","NO_KEY","KEY_MISSING","NOT_CONFIGURED") -> "NO_KEY"
                    data.reasonCode in setOf("RATE_LIMITED","RATE_LIMIT","AMAP_RATE_LIMIT") -> "RATE_LIMITED"
                    else -> "DEGRADED"
                }
                PlaceSearchState(status,data.items.filter { RouteStops.validCoordinate(it.coord) && it.name.trim().length in 1..64 },data.reasonCode)
            }
        } catch(cancelled: CancellationException) { throw cancelled }
        catch(error: Exception) { PlaceSearchState(if(error is HttpException && error.code()==429) "RATE_LIMITED" else "FAILURE") }
    }
    companion object {
        fun candidate(item: PoiDto,catalog: List<AttractionDto>): PointCandidate? {
            val coord=item.coord ?: return null
            if(!RouteStops.validCoordinate(coord) || item.name.trim().length !in 1..64) return null
            if(item.source=="estimate") {
                val owned=catalog.firstOrNull { it.attractionId==item.attractionId && it.name==item.name && it.coordSystem=="GCJ02" &&
                    abs(it.lat-coord.lat)<1e-7 && abs(it.lng-coord.lng)<1e-7 } ?: return null
                return PointCandidate(owned.name,CoordinateDto(owned.lat,owned.lng),"LIBRARY",owned.attractionId)
            }
            if(item.source!="amap") return null
            return PointCandidate(item.name.trim(),CoordinateDto(coord.lat,coord.lng),"POI_SEARCH")
        }
    }
}
class PlaceSearchController(private val scope: CoroutineScope,private val editor: RouteStopEditState,
    private val repository: PlaceSearchRepository,private val changed: ()->Unit) {
    var state=PlaceSearchState(); private set
    private var job: Job?=null
    private var identity: SelectionIdentity?=null
    fun query(keyword: String,composing: Boolean=false,immediate: Boolean=false) {
        clear(); val ticket=editor.beginSelection() ?: return
        identity=ticket
        if(composing || keyword.isBlank()) return
        state=PlaceSearchState("LOADING"); changed()
        job=scope.launch {
            if(!immediate) delay(300)
            if(!editor.accepts(ticket)) return@launch
            val result=repository.search(keyword)
            if(editor.accepts(ticket) && identity==ticket) { state=result; changed() }
        }
    }
    fun choose(index: Int,catalog: List<AttractionDto>): Boolean {
        val ticket=identity ?: return false
        val item=state.items.getOrNull(index) ?: return false
        val candidate=PlaceSearchRepository.candidate(item,catalog) ?: return false
        return editor.offer(ticket,candidate)
    }
    fun clear() { job?.cancel(); job=null; identity=null; state=PlaceSearchState(); changed() }
    fun close() { clear(); editor.invalidateSelection() }
}
