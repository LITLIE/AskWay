package com.askway.app.trip

import com.askway.app.data.*
import com.askway.app.data.dto.*
import com.askway.app.data.local.*
import com.google.gson.*
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** Production repository and codec execute unchanged; only HTTP and Room DAO I/O are substituted. */
class RouteStopCacheRoundtripTest {
    private val gson=Gson()
    private fun fixture()=JsonParser.parseString(generateSequence(File(System.getProperty("user.dir")).absoluteFile) { it.parentFile }
        .map { File(it,"fixtures/route-stops.json") }.first { it.isFile }.readText(Charsets.UTF_8)).asJsonObject
    private fun points(id: String="web-two")=fixture().getAsJsonArray("cases").first { it.asJsonObject.get("id").asString == id }.asJsonObject.getAsJsonArray("routeStops").deepCopy()
    private fun choices(points: JsonArray)=points.map { gson.fromJson(it,RouteStopDto::class.java) }
    private fun detail(points: JsonArray): TripLatestDto {
        val stops=choices(points)
        return TripLatestDto(version=TripVersionDto("v1","u1",1,"CONFIRMED",SummaryDto(routeSnapshotKind="LOCAL_ESTIMATE",totalMinutes=30)),
            routeStops=stops,origin=stops.first().point(),destination=stops.last().point(),routeComplete=true,
            legs=stops.zipWithNext().mapIndexed { i,(a,b) -> TripLegDto(seq=i+1,from=a.point()!!,to=b.point()!!,mode="WALK",seconds=60,meters=80,source="estimate",
                stageIndex=i,fromStopId=a.stopId,toStopId=b.stopId) },stayEvents=stops.mapIndexedNotNull { i,s ->
                if(s.stayMinutes > 0) StayEventDto(s.stopId,(i-1).coerceAtLeast(0),s.stayMinutes,"2026-11-05T01:01:00Z","2026-11-05T01:16:00Z") else null })
    }
    private class MemoryStore: TripCacheStore {
        val rows=mutableMapOf<Pair<String,String>,OwnedSnapshotEntity>()
        val states=mutableMapOf<String,TripStateEntity>()
        override val dao=object: TripCacheDao {
            override suspend fun snapshots(scopeKey: String)=rows.values.filter { it.scopeKey == scopeKey }
            override suspend fun state(scopeKey: String)=states[scopeKey]
            override suspend fun snapshot(scopeKey: String,versionId: String)=rows[scopeKey to versionId]
            override suspend fun putSnapshot(row: OwnedSnapshotEntity) { rows[row.scopeKey to row.versionId]=row }
            override suspend fun putState(row: TripStateEntity) { states[row.scopeKey]=row }
        }
        override suspend fun <T> transaction(block: suspend () -> T): T = block()
        override suspend fun progressCount(scopeKey: String,versionId: String)=0
    }
    private fun api(detail: TripLatestDto)=object: AskWayApi {
        override suspend fun tripDetail(versionId: String)=ApiResponse(code=0,data=detail)
        override suspend fun latestTrip()=ApiResponse(code=0,data=detail)
        override suspend fun attractions()=ApiResponse(code=0,data=AttractionListDto())
        override suspend fun guides()=ApiResponse(code=0,data=GuideListDto())
        override suspend fun searchPlaces(body: PlaceSearchRequest): ApiResponse<PlaceSearchDto> = error("unused")
        override suspend fun health()=ApiResponse(code=0,data=HealthDto())
        override suspend fun me()=ApiResponse(code=0,data=UserDto(userId=detail.normalizedVersion()!!.userId))
        override suspend fun register(body: RegisterRequest)=ApiResponse(code=0,data=SessionDto())
        override suspend fun login(body: LoginRequest)=ApiResponse(code=0,data=SessionDto())
    }
    private suspend fun download(dto: TripLatestDto): TripSnapshot =
        (TripRepository(api(dto),dto.normalizedVersion()!!.userId).fetchLatest() as ApiResult.Success).data!!
    private fun assertChoices(expected: JsonArray,actual: TripSnapshot) {
        val stops=actual.routeStops ?: error("routeStops lost")
        assertEquals(expected.size(),stops.size)
        expected.forEachIndexed { i,value ->
            val row=value.asJsonObject; val stop=stops[i]
            assertEquals(row.get("stopId").asString,stop.stopId); assertEquals(row.get("name").asString,stop.name)
            assertEquals(row.get("role").asString,stop.role); assertEquals(row.get("source").asString,stop.source)
            assertEquals(row.get("system").asString,stop.system); assertFalse(stop.verified)
            val coordinate=requireNotNull(stop.coord)
            assertEquals(row.getAsJsonObject("coord").get("lat").asDouble,coordinate.lat,0.0)
            assertEquals(row.getAsJsonObject("coord").get("lng").asDouble,coordinate.lng,0.0)
            assertEquals(row.get("stayMinutes")?.asInt ?: 0,stop.stayMinutes)
            assertEquals(row.get("note")?.takeUnless { it.isJsonNull }?.asString,stop.note)
            assertEquals(row.get("attractionId")?.takeUnless { it.isJsonNull }?.asString,stop.attractionId)
        }
        assertEquals("MANUAL",actual.waypointMode)
    }
    private suspend fun roundtrip(dto: TripLatestDto,expected: JsonArray) {
        val store=MemoryStore(); val user=dto.normalizedVersion()!!.userId
        val scope=SessionScope.of("https://synthetic.example",user)
        val cache=TripCacheRepository(store,scope); val downloaded=download(dto)
        assertChoices(expected,downloaded)
        cache.cacheLatest(downloaded); cache.select(downloaded)
        val reopened=TripCacheRepository(store,scope).restore()
        val execution=requireNotNull(reopened.execution)
        assertChoices(expected,execution); assertChoices(expected,reopened.latest!!)
        assertTrue(execution.offline); assertEquals(downloaded.spots.size,execution.spots.size)
        assertEquals(downloaded.versionId,execution.versionId); assertEquals(downloaded.versionNo,execution.versionNo)
        assertEquals(dto.activities.map { listOf(it.activityId,it.seq,it.attractionId,it.stageIndex) },execution.spots.map { listOf(it.activityId,it.seq,it.attractionId,it.stageIndex) })
        assertEquals(dto.legs.map { Triple(it.stageIndex,it.fromStopId,it.toStopId) },execution.legs.map { Triple(it.stageIndex,it.fromStopId,it.toStopId) })
        assertEquals(dto.stayEvents.map { Triple(it.stopId,it.stageIndex,it.stayMinutes) },execution.stayEvents.map { Triple(it.stopId,it.stageIndex,it.stayMinutes) })
        if(downloaded.hasOwnedRouteEstimate) {
            assertEquals(downloaded.spots,execution.spots); assertEquals(downloaded.legs,execution.legs)
            assertEquals(dto.stayEvents,execution.stayEvents)
        }
        assertEquals(expected.size(),execution.mapSpots.count { it.activityId.startsWith("@route-stop:") })
        assertNull(TripCacheRepository(store,SessionScope.of("https://synthetic.example","other-user")).cached(downloaded.versionId))
        assertNull(TripCacheRepository(store,SessionScope.of("https://other.example",user)).restore().execution)
        assertEquals(1,cache.history().size)
    }
    @Test fun productionDtoRepositoryCodecCacheRestoresZeroOneFiveAndSameNameAnchors() = runBlocking {
        for(id in listOf("zero","one","five","web-two")) { val p=points(id); roundtrip(detail(p),p) }
    }
    @Test fun configuredBrowserExportMustExistAndTraversesTheActualProductionPipeline() = runBlocking {
        val export=System.getenv("ASKWAY_ROUTE_STOPS_EXPORT")
        if(export.isNullOrBlank()) {
            val p=points();roundtrip(detail(p),p)
            println("ROUTE_STOP_CROSS_END: shared fixture regression; browser export not configured")
        } else {
            val file=File(export); assertTrue("Configured ASKWAY_ROUTE_STOPS_EXPORT must exist: $export",file.isFile)
            val root=JsonParser.parseString(file.readText(Charsets.UTF_8)).asJsonObject
            val payload=(root.get("data") ?: root.get("trip") ?: root).asJsonObject
            val persisted=payload.getAsJsonArray("routeStops") ?: error("Browser export has no authoritative routeStops")
            val expected=root.getAsJsonArray("expectedRouteStops") ?: persisted
            assertEquals("Persisted route facts must match the independent UI selection export",expected,persisted)
            assertEquals("Browser evidence needs four ordered anchors",4,expected.size())
            assertEquals(listOf("ORIGIN","WAYPOINT","WAYPOINT","DESTINATION"),expected.map { it.asJsonObject.get("role").asString })
            val dto=gson.fromJson(payload,TripLatestDto::class.java)
            roundtrip(dto,expected)
            println("ROUTE_STOP_CROSS_END: browser export -> TripLatestDto -> TripRepository -> OwnedSnapshotCodec -> TripCacheRepository -> restore; 4 ordered anchors checked")
        }
    }
    @Test fun cacheRejectsSameVersionCoordinateOrderStayAndLegIdentityChanges() = runBlocking {
        val store=MemoryStore(); val scope=SessionScope.of("https://synthetic.example","u1"); val cache=TripCacheRepository(store,scope)
        val original=download(detail(points()));cache.select(original)
        val stops=original.routeStops!!
        val changed=listOf(original.copy(routeStops=stops.mapIndexed { i,s -> if(i==1) s.copy(coord=CoordinateDto(23.0,113.0)) else s }),
            original.copy(routeStops=listOf(stops[0],stops[2],stops[1],stops[3])),
            original.copy(routeStops=stops.mapIndexed { i,s -> if(i==1) s.copy(stayMinutes=20) else s }),
            original.copy(legs=original.legs.mapIndexed { i,l -> if(i==0) l.copy(toStopId="changed") else l }),
            original.copy(stayEvents=original.stayEvents.map { it.copy(stayMinutes=20) }))
        for(value in changed) { try { cache.cacheLatest(value);fail("Changed same-version selection accepted") } catch (_: IllegalArgumentException) {} }
        assertChoices(points(),cache.restore().execution!!)
        try { cache.select(original.copy(userId="other"));fail("Cross-account write accepted") } catch (_: IllegalArgumentException) {}
    }
    @Test fun selectionOnlyPreservesLegAndStayIdentityButStripsProviderDetailsAndTimes() = runBlocking {
        val sentinel=fixture().get("supplierSentinel").asString
        val dto=detail(points()); val online=dto.copy(version=dto.version!!.copy(summary=SummaryDto(routeSnapshotKind="SELECTION_ONLY")),legs=dto.legs.map {
            it.copy(source="amap",polyline=sentinel,routeId=sentinel,roadSummary=sentinel,steps=listOf(RouteStepDto(instruction=sentinel)),
                transitLines=listOf(TransitLineDto(name=sentinel)),queriedAt=sentinel,queryDepart=sentinel,alternatives=listOf(RouteAlternativeDto(routeId=sentinel,label=sentinel)))
        })
        val snapshot=download(online); val encoded=OwnedSnapshotCodec.encode(snapshot)
        assertFalse(encoded.contains(sentinel));assertFalse(encoded.contains("planReceipt"));assertFalse(encoded.contains("steps"))
        val restored=OwnedSnapshotCodec.decode(encoded)!!;assertChoices(points(),restored)
        assertFalse(restored.routeEstimatesAvailable)
        assertTrue(restored.legs.all { it.seconds == 0 && it.polyline == null && it.steps.isEmpty() && it.fare == null })
        assertTrue(restored.stayEvents.all { it.plannedArrive == null && it.plannedLeave == null })
        assertTrue(snapshot.sameSelectionAs(restored))
    }
    @Test fun localEstimateRetainsOwnedScheduleAndStagesAcrossCache() = runBlocking {
        val snapshot=download(detail(points()));val restored=OwnedSnapshotCodec.decode(OwnedSnapshotCodec.encode(snapshot))!!
        assertTrue(restored.hasOwnedRouteEstimate);assertEquals(snapshot.stayEvents,restored.stayEvents)
        assertEquals(snapshot.legs,restored.legs);assertTrue(snapshot.sameSelectionAs(restored))
    }
    @Test fun schemaOneTwoThreeKeepHistoricalCoordinateEndpointsWithoutApplyingNewSelectionRules() = runBlocking {
        val historical=download(detail(points("zero"))).copy(routeStops=null,destination=RoutePointDto("历史同址终点",CoordinateDto(22.2,113.3)))
        val json=JsonParser.parseString(OwnedSnapshotCodec.encode(historical)).asJsonObject
        for(schema in 1..3) {
            val row=json.deepCopy().apply { addProperty("schema",schema);remove("routeStops");remove("waypointMode");remove("stayEvents");remove("selectionLegs") }
            val restored=OwnedSnapshotCodec.decode(row.toString())!!
            assertEquals(CoordinateDto(22.2,113.3),restored.destination!!.coord);assertNull(restored.routeStops);assertEquals("MANUAL",restored.waypointMode)
        }
    }
}
