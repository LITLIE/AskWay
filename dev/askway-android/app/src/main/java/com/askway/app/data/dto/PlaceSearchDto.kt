package com.askway.app.data.dto
import com.google.gson.annotations.JsonAdapter

/** Provider details are transient search data, never selected facts or cache payloads. */
data class PlaceSearchRequest(val keyword: String,val region: String="珠海")
data class PoiDto(val id: String="",val name: String="",val type: String="",
    @field:JsonAdapter(RouteStopCoordinateAdapter::class) val coord: CoordinateDto?=null,
    val address: String?=null,val tel: String?=null,val rating: String?=null,val openTime: String?=null,
    val source: String="estimate",val attractionId: String?=null)
data class PlaceSearchDto(val total: Int=0,val items: List<PoiDto> = emptyList(),
    val searchStatus: String="DEGRADED",val reasonCode: String?=null)
