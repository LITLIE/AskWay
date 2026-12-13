package com.askway.app.planning

import com.askway.app.data.dto.*
import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test
import com.google.gson.Gson
import com.google.gson.JsonObject
import com.google.gson.reflect.TypeToken

class PlaceSearchRepositoryTest {
    private val local=AttractionDto(attractionId="owned-a",name="库内地点",lat=22.0,lng=113.0)
    private suspend fun parseSearchAndSelect(rating: String,source: String) {
        val supplier="SYNTHETIC_PROVIDER_DETAIL_SENTINEL"
        val item=JsonObject().apply {
            addProperty("id",if(source=="estimate") "owned-a" else "SYNTHETIC_AMAP_PROVIDER_ID")
            addProperty("name","库内地点"); addProperty("type","景点")
            add("coord",JsonObject().apply { addProperty("lat",22.0); addProperty("lng",113.0) })
            addProperty("address",supplier); addProperty("tel",supplier); addProperty("rating",rating); addProperty("openTime",supplier)
            addProperty("source",source); if(source=="estimate") addProperty("attractionId","owned-a")
        }
        val response=JsonObject().apply {
            addProperty("code",0); addProperty("message","")
            add("data",JsonObject().apply {
                addProperty("total",1); add("items",com.google.gson.JsonArray().apply { add(item) })
                addProperty("searchStatus",if(source=="estimate") "LOCAL" else "ONLINE")
                if(source=="estimate") addProperty("reasonCode","LOCAL_MODE")
            })
        }.toString()
        val type=object : TypeToken<ApiResponse<PlaceSearchDto>>() {}.type
        val repository=PlaceSearchRepository { Gson().fromJson<ApiResponse<PlaceSearchDto>>(response,type) }
        val result=repository.search("海边")
        assertEquals(if(source=="estimate") "LOCAL" else "ONLINE",result.status)
        val selected=requireNotNull(PlaceSearchRepository.candidate(result.items.single(),listOf(local)))
        assertEquals(if(source=="estimate") "LIBRARY" else "POI_SEARCH",selected.source)
        assertEquals(CoordinateDto(22.0,113.0),selected.coord)
        assertEquals(if(source=="estimate") "owned-a" else null,selected.attractionId)
        val selectedJson=Gson().toJsonTree(selected).asJsonObject
        assertEquals(if(source=="estimate") setOf("name","coord","source","attractionId") else setOf("name","coord","source"),selectedJson.keySet())
        val editor=RouteStopEditState("scope","pref",listOf(
            RouteStopDto("stable-o","ORIGIN","原起点",CoordinateDto(22.2,113.2)),
            RouteStopDto("stable-d","DESTINATION","终点",CoordinateDto(22.3,113.3)))) { true }
        val before=editor.stops
        assertTrue(editor.offer(editor.beginSelection()!!,selected)); assertEquals(before,editor.stops)
        assertTrue(editor.confirmCandidate()); assertEquals("stable-o",editor.stops.first().stopId)
        assertEquals("ORIGIN",editor.stops.first().role); assertEquals(selected.source,editor.stops.first().source)
        val serialized=Gson().toJson(editor.stops)
        assertFalse(serialized.contains(supplier)); assertFalse(serialized.contains("SYNTHETIC_RATING_SENTINEL"))
        assertFalse(serialized.contains("SYNTHETIC_AMAP_PROVIDER_ID"))
        for(field in listOf("address","tel","rating","openTime","id")) assertFalse(Gson().toJsonTree(editor.stops.first()).asJsonObject.has(field))
    }
    @Test fun actualGsonLocalEmptyRatingRemainsSelectable() = runBlocking { parseSearchAndSelect("","estimate") }
    @Test fun actualGsonOnlineDecimalStringRatingRemainsSelectable() = runBlocking { parseSearchAndSelect("4.7","amap") }
    @Test fun actualGsonNonNumericRatingCannotBreakSelectionOrPersistSupplierFields() = runBlocking { parseSearchAndSelect("SYNTHETIC_RATING_SENTINEL","amap") }
    @Test fun incompleteOrTextProviderCoordinatesNeverBecomeZeroButExplicitZeroRemainsValid() {
        for(coord in listOf("{\"lat\":22.0}","{\"lng\":113.0}","{\"lat\":\"22\",\"lng\":113}")) {
            val item=Gson().fromJson("{\"id\":\"provider\",\"name\":\"合成\",\"source\":\"amap\",\"coord\":$coord}",PoiDto::class.java)
            assertNull(PlaceSearchRepository.candidate(item,emptyList()))
        }
        val zero=Gson().fromJson("{\"name\":\"合成\",\"source\":\"amap\",\"coord\":{\"lat\":0,\"lng\":0}}",PoiDto::class.java)
        assertNotNull(PlaceSearchRepository.candidate(zero,emptyList()))
    }
    @Test fun providerIdNeverBecomesCatalogOrStopIdentity() {
        val poi=PoiDto("provider-a","库内地点",coord=CoordinateDto(22.0,113.0),source="amap",address="supplier",tel="supplier")
        val selected=PlaceSearchRepository.candidate(poi,listOf(local))!!
        assertEquals("POI_SEARCH",selected.source); assertNull(selected.attractionId)
        assertEquals("LIBRARY",PlaceSearchRepository.candidate(poi.copy(source="estimate",attractionId="owned-a"),listOf(local))!!.source)
        assertNull(PlaceSearchRepository.candidate(poi.copy(source="estimate",attractionId="owned-a",name="同名猜测"),listOf(local)))
        assertNull(PlaceSearchRepository.candidate(poi.copy(source="estimate",attractionId="owned-a",coord=CoordinateDto(22.1,113.0)),listOf(local)))
    }
    @Test fun onlineEmptyLocalNoKeyRateLimitAndFailureStayDistinct() = runBlocking {
        for((data,expected) in listOf(PlaceSearchDto(searchStatus="ONLINE") to "EMPTY",
            PlaceSearchDto(searchStatus="LOCAL") to "LOCAL",
            PlaceSearchDto(searchStatus="DEGRADED",reasonCode="UNCONFIGURED") to "NO_KEY",
            PlaceSearchDto(searchStatus="DEGRADED",reasonCode="RATE_LIMITED") to "RATE_LIMITED")) {
            val repo=PlaceSearchRepository { ApiResponse(code=0,data=data) }; assertEquals(expected,repo.search("海边").status)
        }
        assertEquals("FAILURE",PlaceSearchRepository { throw java.io.IOException("private raw payload") }.search("海边").status)
    }
    @Test fun lateCompletedTransportCannotOverwriteNewerSearchOrClosedSession() = runBlocking {
        val points=listOf(RouteStopDto("o","ORIGIN","起点",CoordinateDto(22.0,113.0)),RouteStopDto("d","DESTINATION","终点",CoordinateDto(22.1,113.1)))
        val editor=RouteStopEditState("scope","pref",points) { true }
        val release=CompletableDeferred<Unit>()
        val repo=PlaceSearchRepository { body ->
            if(body.keyword=="旧") withContext(NonCancellable) { release.await() }
            ApiResponse(code=0,data=PlaceSearchDto(items=listOf(PoiDto("p",body.keyword,coord=CoordinateDto(22.2,113.2),source="amap")),searchStatus="ONLINE"))
        }
        val controller=PlaceSearchController(this,editor,repo) {}
        controller.query("旧",immediate=true); yield(); controller.query("新",immediate=true); yield()
        assertEquals("新",controller.state.items.single().name); release.complete(Unit); yield()
        assertEquals("新",controller.state.items.single().name); editor.close(); assertFalse(controller.choose(0,emptyList())); controller.close()
    }
    @Test fun compositionBlankAndSupersededQueryNeverPublishResults() = runBlocking {
        val stops=listOf(RouteStopDto("o","ORIGIN","起点",CoordinateDto(22.0,113.0)),RouteStopDto("d","DESTINATION","终点",CoordinateDto(22.1,113.1)))
        val editor=RouteStopEditState("scope","pref",stops) { true }; var calls=0
        val repo=PlaceSearchRepository { calls++; ApiResponse(code=0,data=PlaceSearchDto(items=listOf(PoiDto("p","搜索结果",coord=CoordinateDto(22.2,113.2),source="amap")),searchStatus="ONLINE")) }
        val controller=PlaceSearchController(this,editor,repo) {}
        controller.query("海",composing=true); delay(320); assertEquals(0,calls)
        controller.query(" "); delay(320); assertEquals(0,calls)
        controller.query("海边"); delay(100); assertEquals(0,calls); controller.query("海港"); delay(350)
        assertEquals(1,calls); assertEquals("ONLINE",controller.state.status)
        editor.select("d"); assertFalse(controller.choose(0,emptyList())); controller.close(); assertTrue(controller.state.items.isEmpty())
    }
}
