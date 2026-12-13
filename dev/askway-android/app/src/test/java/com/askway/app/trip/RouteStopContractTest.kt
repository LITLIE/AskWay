package com.askway.app.trip

import com.askway.app.data.dto.*
import com.askway.app.planning.PlanningState
import com.askway.app.planning.planningMapSpots
import com.google.gson.Gson
import com.google.gson.JsonArray
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import java.io.File
import org.junit.Assert.*
import org.junit.Test

/** Shared synthetic choices exercise the production DTO -> model -> whitelist codec. */
class RouteStopContractTest {
    private val gson = Gson()
    private fun fixture(): JsonObject = JsonParser.parseString(generateSequence(File(System.getProperty("user.dir")).absoluteFile) { it.parentFile }
        .map { File(it,"fixtures/route-stops.json") }.first { it.isFile }.readText(Charsets.UTF_8)).asJsonObject
    private fun stops(id: String = "web-two") = fixture().getAsJsonArray("cases").first { it.asJsonObject.get("id").asString == id }.asJsonObject.getAsJsonArray("routeStops").deepCopy()
    private fun preference(points: JsonArray) = gson.fromJson(JsonObject().apply {
        addProperty("prefId","p1"); addProperty("userId","u1"); addProperty("status","CONFIRMED")
        add("routeStops",points); addProperty("waypointMode","MANUAL")
    },PreferenceDto::class.java)
    private fun itinerary(points: JsonArray) = gson.fromJson(JsonObject().apply {
        addProperty("status","OK"); addProperty("planReceipt","owned-proof"); addProperty("routeComplete",true)
        add("validation",JsonParser.parseString("{\"passed\":true}")); add("routeStops",points); addProperty("waypointMode","MANUAL")
    },ItineraryDto::class.java)
    private fun snapshot(points: JsonArray) = gson.fromJson(JsonObject().apply {
        addProperty("versionId","v1"); addProperty("versionNo",1); addProperty("status","CONFIRMED"); addProperty("userId","u1")
        addProperty("createdAt",""); addProperty("fetchedAtMillis",1)
        add("summary",gson.toJsonTree(SummaryDto(routeSnapshotKind="SELECTION_ONLY")))
        add("spots",JsonArray()); add("legs",JsonArray()); add("warnings",JsonArray()); add("contentWarnings",JsonArray())
        add("routeStops",points); addProperty("waypointMode","MANUAL"); add("stayEvents",JsonArray())
    },TripSnapshot::class.java)

    @Test fun confirmedExternalPureAnchorPlanCanSaveWithItsExistingProof() {
        for (id in listOf("zero","one","five","web-two")) {
            val points=stops(id)
            val state=PlanningState(draft=PlanningDraftDto(condition=ConditionViewDto(preference(points))),plan=itinerary(points),latestVersionNo=0)
            assertTrue("trusted $id anchor plan must be saveable without a fabricated attraction",state.canSave)
            val savedPlan=requireNotNull(state.plan)
            assertFalse(state.copy(plan=savedPlan.copy(planReceipt=null)).canSave)
            assertFalse(state.copy(plan=savedPlan.copy(validation=ValidationDto(passed=false))).canSave)
        }
    }
    @Test fun anchorCoordinateAndStayChangesInvalidateConditionAndSnapshotIdentity() {
        val original=stops(); val moved=stops().apply { get(1).asJsonObject.getAsJsonObject("coord").addProperty("lat",22.225) }
        val stayed=stops().apply { get(1).asJsonObject.addProperty("stayMinutes",25) }
        val reordered=stops().apply { val first=get(1); set(1,get(2)); set(2,first) }
        for (changed in listOf(moved,stayed,reordered)) {
            assertNotEquals(preference(original),preference(changed))
            assertFalse(snapshot(original).sameSelectionAs(snapshot(changed)))
        }
    }
    @Test fun productionCodecRoundtripKeepsEverySyntheticAnchorWithoutAddingActivities() {
        for (id in listOf("zero","one","five","web-two")) {
            val points=stops(id); val encoded=OwnedSnapshotCodec.encode(snapshot(points)); val json=JsonParser.parseString(encoded).asJsonObject
            assertEquals("codec lost ordered anchors for $id",points,json.get("routeStops"))
            val restored=requireNotNull(OwnedSnapshotCodec.decode(encoded))
            assertTrue(restored.offline); assertTrue(restored.spots.isEmpty())
            assertEquals(points.size(),restored.mapSpots.size)
            assertEquals(points.size(),restored.mapSpots.map { it.activityId }.distinct().size)
            assertEquals(points.map { it.asJsonObject.getAsJsonObject("coord").get("lat").asDouble },restored.mapSpots.map { it.lat })
        }
    }
    @Test fun legacyProtocolKeepsOriginalLibrarySaveRestriction() {
        val legacy=itinerary(stops()).let { gson.toJsonTree(it).asJsonObject.apply { remove("routeStops"); remove("waypointMode") } }
        val plan=gson.fromJson(legacy,ItineraryDto::class.java).copy(activities=listOf(PlannedActivityDto(attractionId="real")))
        val state=PlanningState(draft=PlanningDraftDto(condition=ConditionViewDto(PreferenceDto(status="CONFIRMED"))),plan=plan,latestVersionNo=0)
        assertFalse(state.canSave)
        assertTrue(state.copy(plan=plan.copy(origin=RoutePointDto(attractionId="a"),destination=RoutePointDto(attractionId="b"))).canSave)
    }
    @Test fun sharedInvalidPointAndLimitCasesCannotPassTheRealSaveGuard() {
        fixture().getAsJsonArray("invalidCases").forEach { value ->
            val row=value.asJsonObject; val p=stops(row.get("baseCase").asString)
            if(row.get("mutation")?.asString == "six-waypoints") {
                val extra=p.get(1).deepCopy().asJsonObject.apply { addProperty("stopId","fixture-six");getAsJsonObject("coord").addProperty("lat",22.219) }
                val destination=p.remove(p.size()-1);p.add(extra);p.add(destination)
            } else row.getAsJsonObject("patch").entrySet().forEach { (key,field) -> p[row.get("index").asInt].asJsonObject.add(key,field) }
            val state=PlanningState(draft=PlanningDraftDto(condition=ConditionViewDto(preference(p))),plan=itinerary(p),latestVersionNo=0)
            assertFalse(row.get("id").asString,state.canSave)
        }
    }
    @Test fun missingCoordinateUnsupportedModeAndDifferentAuthoritativeAnchorsRemainUnsavable() {
        val p=stops();val good=PlanningState(draft=PlanningDraftDto(condition=ConditionViewDto(preference(p))),plan=itinerary(p),latestVersionNo=0)
        val missing=p.deepCopy().apply { get(1).asJsonObject.remove("coord") }
        assertFalse(good.copy(plan=itinerary(missing),draft=PlanningDraftDto(condition=ConditionViewDto(preference(missing)))).canSave)
        val savedPlan=requireNotNull(good.plan)
        assertFalse(good.copy(plan=savedPlan.copy(waypointMode="UNKNOWN")).canSave)
        assertFalse(good.copy(plan=itinerary(stops("one"))).canSave)
        val legacyPlan=savedPlan.copy(routeStops=null,activities=listOf(PlannedActivityDto(attractionId="a")),
            origin=RoutePointDto(attractionId="a"),destination=RoutePointDto(attractionId="b"))
        assertFalse("a legacy plan cannot reuse newly confirmed anchors",good.copy(plan=legacyPlan).canSave)
    }
    @Test fun defaultManualAndLegacyTextNeverInventCoordinatesOrLibraryIdentity() {
        val legacy=gson.fromJson(fixture().get("legacy"),PreferenceDto::class.java)
        assertNull(legacy.routeStops);assertEquals("MANUAL",legacy.waypointMode)
        val draft=gson.fromJson("{\"stopId\":\"draft\",\"name\":\"旧未解析地点\"}",RouteStopDto::class.java)
        assertNull(draft.coord);assertNull(draft.attractionId);assertNull(draft.point());assertEquals(0,draft.stayMinutes)
    }
    @Test fun plannedMapShowsEverySameNameAnchorWithDisjointMarkerIdentity() {
        val plan=itinerary(stops()).copy(activities=listOf(PlannedActivityDto(seq=1,attractionId="real",attractionName="库内活动",stageIndex=1)),
            legs=listOf(TripLegDto(to=RoutePointDto("库内活动",CoordinateDto(22.225,113.325),"real"),stageIndex=1)))
        val map=planningMapSpots(plan,emptyList())
        assertEquals(5,map.size);assertEquals(5,map.map { it.activityId }.distinct().size)
        assertEquals(listOf(22.2,22.22,22.225,22.23,22.25),map.map { it.lat })
        assertEquals(listOf("@route-stop:fixture-o","@route-stop:fixture-w1","@activity:planning-1-real","@route-stop:fixture-w2","@route-stop:fixture-d"),map.map { it.activityId })
        assertTrue(map[1].name.contains("用户停留 15 分钟"));assertTrue(map[3].name.contains("仅经过"))
    }
    @Test fun liveOverlayWithDifferentAnchorsCannotReplaceTheSavedSelection() {
        val original=snapshot(stops()); val routes=original.routeStops!!
        val live=original.copy(onlineStatus="available",onlineJourney=OnlineJourneyDto(routeStops=routes,routeComplete=true))
        assertNotNull(live.liveJourney)
        val online=requireNotNull(live.onlineJourney)
        assertNull(live.copy(onlineJourney=online.copy(routeStops=routes.reversed())).liveJourney)
        assertNull(live.copy(onlineJourney=online.copy(routeStops=null)).liveJourney)
    }
    @Test fun explicitlySelectedZeroCoordinateIsNotMistakenForAnUnresolvedTextDraft() {
        val p=stops("zero").apply { get(0).asJsonObject.add("coord",JsonParser.parseString("{\"lat\":0,\"lng\":0}")) }
        val plan=itinerary(p)
        assertTrue(plan.hasRouteSelection)
        assertEquals(2,planningMapSpots(plan,emptyList()).size)
        assertEquals(2,com.askway.app.map.MapRouteGeometry.cameraPoints(com.askway.app.map.MapRoute(emptyList()),planningMapSpots(plan,emptyList())).size)
        assertEquals(2,OwnedSnapshotCodec.decode(OwnedSnapshotCodec.encode(snapshot(p)))!!.mapSpots.size)
    }
    @Test fun malformedRouteStopCoordinateObjectsRemainUnresolvedAfterActualGsonParsing() {
        val malformed=listOf("{}","{\"lat\":0}","{\"lng\":0}","{\"lat\":null,\"lng\":null}",
            "{\"lat\":0,\"lng\":null}","{\"lat\":null,\"lng\":0}","{\"lat\":\"0\",\"lng\":0}","null")
        for (coordinate in malformed) {
            val p=stops("zero").apply { get(0).asJsonObject.add("coord",JsonParser.parseString(coordinate)) }
            val plan=itinerary(p)
            val stop=requireNotNull(plan.routeStops).first()
            assertNull("Malformed $coordinate became a confirmed coordinate",stop.coord)
            assertNull(stop.point())
            val state=PlanningState(draft=PlanningDraftDto(condition=ConditionViewDto(preference(p))),plan=plan,latestVersionNo=0)
            assertFalse("Malformed $coordinate became saveable",state.canSave)
        }
    }
    @Test fun schemaFourCodecRejectsMissingOrPartialRouteStopCoordinatesWithoutSynthesizingZero() {
        val encoded=JsonParser.parseString(OwnedSnapshotCodec.encode(snapshot(stops("zero")))).asJsonObject
        val malformed=listOf("{}","{\"lat\":0}","{\"lng\":0}","{\"lat\":null,\"lng\":null}",
            "{\"lat\":0,\"lng\":null}","{\"lat\":null,\"lng\":0}","{\"lat\":\"0\",\"lng\":0}","null")
        for (coordinate in malformed) {
            val row=encoded.deepCopy().apply { getAsJsonArray("routeStops").get(0).asJsonObject.add("coord",JsonParser.parseString(coordinate)) }
            assertNull("schema 4 must reject malformed $coordinate",OwnedSnapshotCodec.decode(row.toString()))
        }
        val missing=encoded.deepCopy().apply { getAsJsonArray("routeStops").get(0).asJsonObject.remove("coord") }
        assertNull(OwnedSnapshotCodec.decode(missing.toString()))
    }
    @Test fun schemaFourWhitelistCannotWriteAnUnresolvedRouteStop() {
        val missing=stops("zero").apply { get(0).asJsonObject.remove("coord") }
        try { OwnedSnapshotCodec.encode(snapshot(missing));fail("Unresolved RouteStop was written to the owned whitelist") }
        catch (_: IllegalArgumentException) { }
    }
    @Test fun legacyCoordinateDefaultsAndSchemaOneThroughThreeStillReadExactlyAsBefore() {
        assertEquals(CoordinateDto(),gson.fromJson("{}",CoordinateDto::class.java))
        assertEquals(CoordinateDto(22.2,0.0),gson.fromJson("{\"lat\":22.2}",CoordinateDto::class.java))
        val encoded=JsonParser.parseString(OwnedSnapshotCodec.encode(snapshot(stops("zero")).copy(routeStops=null))).asJsonObject
        for (schema in 1..3) {
            val row=encoded.deepCopy().apply {
                addProperty("schema",schema);remove("routeStops")
                add("origin",JsonParser.parseString("{\"name\":\"旧坐标\",\"coord\":{\"lat\":22.2}}"))
            }
            assertEquals(CoordinateDto(22.2,0.0),OwnedSnapshotCodec.decode(row.toString())!!.origin!!.coord)
        }
    }
}
