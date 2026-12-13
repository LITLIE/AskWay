package com.askway.app.trip

import com.askway.app.data.*
import com.askway.app.data.dto.*
import com.askway.app.data.local.*
import com.google.gson.*
import java.io.File
import java.security.MessageDigest
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** Real Android DTO/repository/codec/cache logic; only HTTP and Room transaction/DAO I/O are test doubles. */
class AlongRouteCrossEndTest {
    private val gson=Gson()
    private class MemoryStore:TripCacheStore {
        val rows=mutableMapOf<Pair<String,String>,OwnedSnapshotEntity>();private val states=mutableMapOf<String,TripStateEntity>()
        override val dao=object:TripCacheDao {
            override suspend fun snapshots(scopeKey:String)=rows.values.filter {it.scopeKey==scopeKey}
            override suspend fun state(scopeKey:String)=states[scopeKey]
            override suspend fun snapshot(scopeKey:String,versionId:String)=rows[scopeKey to versionId]
            override suspend fun putSnapshot(row:OwnedSnapshotEntity){rows[row.scopeKey to row.versionId]=row}
            override suspend fun putState(row:TripStateEntity){states[row.scopeKey]=row}
        }
        override suspend fun <T> transaction(block:suspend ()->T)=block()
        override suspend fun progressCount(scopeKey:String,versionId:String)=0
    }
    private fun input():JsonObject {
        val configured=System.getenv("ASKWAY_ALONG_ROUTE_EXPORT")
        if(!configured.isNullOrBlank()) {
            val file=File(configured);assertTrue("Configured G3 UI export must exist",file.isFile)
            val hash=MessageDigest.getInstance("SHA-256").digest(file.readBytes()).joinToString(""){"%02x".format(it)}
            println("G3_CROSS_END: configured UI export SHA256=$hash; selected user facts only")
            return JsonParser.parseString(file.readText(Charsets.UTF_8)).asJsonObject
        }
        val fixture=JsonParser.parseString(generateSequence(File(System.getProperty("user.dir")).absoluteFile){it.parentFile}.map {File(it,"fixtures/along-route-pois.json")}.first {it.isFile}.readText()).asJsonObject.getAsJsonObject("sevenStop")
        val journey=gson.fromJson(fixture.get("journey"),ItineraryDto::class.java)
        val poi=gson.fromJson(fixture.getAsJsonArray("items")[0],AlongRoutePoiDto::class.java)
        val stops=listOf(journey.routeStops!!.first(),RouteStopDto("explicit-selected-stop","WAYPOINT",poi.name!!,poi.coord,source="POI_SEARCH",stayMinutes=17),journey.routeStops!!.last())
        val dto=TripLatestDto(version=TripVersionDto("synthetic-version","synthetic-user",1,"CONFIRMED",SummaryDto(routeSnapshotKind="SELECTION_ONLY")),routeStops=stops)
        println("G3_CROSS_END: shared synthetic fixture only; actual UI export not configured")
        return JsonObject().apply {add("data",gson.toJsonTree(dto));add("expectedRouteStops",gson.toJsonTree(stops))}
    }
    private fun api(dto:TripLatestDto)=object:AskWayApi {
        override suspend fun latestTrip()=ApiResponse(code=0,data=dto)
        override suspend fun tripDetail(versionId:String)=ApiResponse(code=0,data=dto)
        override suspend fun attractions()=ApiResponse(code=0,data=AttractionListDto())
        override suspend fun guides()=ApiResponse(code=0,data=GuideListDto())
        override suspend fun searchPlaces(body:PlaceSearchRequest):ApiResponse<PlaceSearchDto> = error("Unused test transport")
        override suspend fun health()=ApiResponse(code=0,data=HealthDto())
        override suspend fun me()=ApiResponse(code=0,data=UserDto(userId=dto.normalizedVersion()!!.userId))
        override suspend fun register(body:RegisterRequest)=ApiResponse(code=0,data=SessionDto())
        override suspend fun login(body:LoginRequest)=ApiResponse(code=0,data=SessionDto())
    }
    private fun forbidden(element:JsonElement):Boolean=when {
        element.isJsonObject->element.asJsonObject.entrySet().any {(key,value)->key in setOf("alongRouteContext","alongRoutePois","geometrySegments","polyline","positions","typecode","rating","address","tel","raw","tag") || forbidden(value)}
        element.isJsonArray->element.asJsonArray.any(::forbidden)
        else->false
    }
    @Test fun actualWebSelectedPoiFactsTraverseDtoRepositoryOwnedCodecAndCacheRestore()=runBlocking {
        val root=input();val payload=root.getAsJsonObject("data")
        val expected=root.getAsJsonArray("expectedRouteStops") ?: error("G3 export must contain independent selected facts")
        val expectedStops=expected.map {gson.fromJson(it,RouteStopDto::class.java)}
        assertTrue("Selected POI must be a 17-minute waypoint",expectedStops.any {it.role=="WAYPOINT" && it.source=="POI_SEARCH" && it.stayMinutes==17})
        val dto=gson.fromJson(payload,TripLatestDto::class.java);val user=dto.normalizedVersion()!!.userId
        val downloaded=(TripRepository(api(dto),user).fetchLatest() as ApiResult.Success).data!!
        assertTrue("Android DTO/repository must preserve every independently selected field and order",downloaded.routeStops==expectedStops)
        val store=MemoryStore();val scope=SessionScope.of("https://synthetic.example",user);val cache=TripCacheRepository(store,scope)
        cache.cacheLatest(downloaded);cache.select(downloaded)
        val restored=TripCacheRepository(store,scope).restore()
        assertTrue("Restored execution facts must match Web selection",restored.execution!!.routeStops==expectedStops)
        assertTrue("Restored latest facts must match Web selection",restored.latest!!.routeStops==expectedStops)
        assertTrue(restored.execution!!.offline);assertNull(restored.execution!!.alongRouteContext)
        assertTrue(store.rows.values.none {forbidden(JsonParser.parseString(it.payload))})
        assertNull(TripCacheRepository(store,SessionScope.of("https://synthetic.example","other-user")).cached(downloaded.versionId))
        println("G3_CROSS_END: production Android pipeline preserved selected name/coordinate/source/role/stopId/stay/order; owned-only cache; physical Room not executed")
    }
}
