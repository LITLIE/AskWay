package com.askway.app.trip

import com.askway.app.data.dto.*
import com.askway.app.planning.PlanningState
import com.google.gson.Gson
import com.google.gson.JsonArray
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.google.gson.JsonPrimitive
import java.io.File
import org.junit.Assert.*
import org.junit.Test

/** G4 shared choices traverse the real DTO, save guard and owned whitelist codec. */
class WaypointModeContractTest {
    private val gson = Gson()
    private val modes = listOf("MANUAL", "AUTO", "MIXED")
    private fun fixture(name: String): JsonObject = JsonParser.parseString(
        generateSequence(File(System.getProperty("user.dir")).absoluteFile) { it.parentFile }
            .map { File(it, "fixtures/$name") }.first { it.isFile }.readText(Charsets.UTF_8)
    ).asJsonObject
    private fun shared() = fixture("waypoint-modes.json")
    private fun points(id: String = "web-two"): JsonArray = fixture("route-stops.json")
        .getAsJsonArray("cases").first { it.asJsonObject.get("id").asString == id }
        .asJsonObject.getAsJsonArray("routeStops").deepCopy()
    private fun threeLockedPoints(): JsonArray {
        val five = points("five")
        return JsonArray().apply {
            add(five[0]); add(five[1]); add(five[2]); add(five[3]); add(five[6])
            get(2).asJsonObject.addProperty("stayMinutes", 17)
        }
    }
    // A null helper argument omits the field; JsonNull from the shared fixture is explicit null.
    private fun wire(points: JsonArray?, mode: JsonElement?): JsonObject = JsonObject().apply {
        if (points != null) add("routeStops", points)
        if (mode != null) add("waypointMode", mode)
    }
    private fun preference(points: JsonArray?, mode: JsonElement?): PreferenceDto = gson.fromJson(
        wire(points, mode).apply {
            addProperty("prefId", "g4-preference"); addProperty("userId", "g4-user")
            addProperty("status", "CONFIRMED")
        }, PreferenceDto::class.java
    )
    private fun plan(points: JsonArray?, mode: JsonElement?, legacyEndpoints: Boolean = false): ItineraryDto = gson.fromJson(
        wire(points, mode).apply {
            addProperty("status", "OK"); addProperty("routeComplete", true)
            addProperty("planReceipt", "synthetic-existing-signed-proof")
            add("validation", JsonParser.parseString("{\"passed\":true}"))
            if (legacyEndpoints) {
                add("activities", gson.toJsonTree(listOf(PlannedActivityDto(attractionId = "owned-activity"))))
                add("origin", gson.toJsonTree(RoutePointDto(attractionId = "owned-origin")))
                add("destination", gson.toJsonTree(RoutePointDto(attractionId = "owned-destination")))
            }
        }, ItineraryDto::class.java
    )
    private fun state(points: JsonArray?, mode: JsonElement?) = PlanningState(
        draft = PlanningDraftDto(condition = ConditionViewDto(preference(points, mode))),
        plan = plan(points, mode), latestVersionNo = 0
    )
    private fun legacyState(mode: JsonElement?): PlanningState {
        val state = state(null, mode)
        return state.copy(plan = plan(null, mode, legacyEndpoints = true))
    }
    private fun snapshot(points: JsonArray, mode: String = "MANUAL", localEstimate: Boolean = false): TripSnapshot {
        val stops = requireNotNull(preference(points, JsonPrimitive(mode)).routeStops)
        return TripSnapshot(
            versionId = "g4-version", versionNo = 1, status = "CONFIRMED", userId = "g4-user",
            createdAt = "", fetchedAtMillis = 1, spots = emptyList(),
            summary = SummaryDto(routeSnapshotKind = if (localEstimate) "LOCAL_ESTIMATE" else "SELECTION_ONLY"),
            routeStops = stops, waypointMode = mode,
            legs = stops.zipWithNext().mapIndexed { stage, (from, to) ->
                TripLegDto(seq = stage + 1, from = requireNotNull(from.point()), to = requireNotNull(to.point()),
                    mode = "WALK", seconds = if (localEstimate) 60 else 0, meters = if (localEstimate) 20 else 0,
                    source = "estimate", stageIndex = stage, fromStopId = from.stopId, toStopId = to.stopId)
            },
            stayEvents = stops.withIndex().filter { it.value.stayMinutes > 0 }.map { (index, stop) ->
                StayEventDto(stop.stopId, index - 1, stop.stayMinutes,
                    "2026-11-09T10:00:00+08:00", "2026-11-09T10:17:00+08:00")
            }
        )
    }
    private fun ownedRow(): JsonObject = JsonParser.parseString(
        OwnedSnapshotCodec.encode(snapshot(threeLockedPoints()))
    ).asJsonObject
    private fun assertOwnedDecodeRejects(value: JsonElement) {
        for (schema in 1..4) {
            val row = ownedRow().apply { addProperty("schema", schema); add("waypointMode", value) }
            assertNull("schema $schema must reject explicit $value", OwnedSnapshotCodec.decode(row.toString()))
        }
    }

    @Test fun everySharedModeAndOmittedLegacyModeCanSaveTheSameConfirmedAnchors() {
        for (row in shared().getAsJsonArray("cases")) {
            val case = row.asJsonObject
            for (selection in shared().getAsJsonArray("selectionCases")) {
                val selected = points(selection.asString)
                val state = state(selected, case.get("mode"))
                assertEquals(case.get("expected").asString, requireNotNull(state.plan).waypointMode)
                assertTrue("${case.get("id")} / $selection must save with its existing proof", state.canSave)
            }
        }
    }

    @Test fun wireDtosPreserveAcceptedModeValuesAndOnlyOmissionDefaultsToManual() {
        for (row in shared().getAsJsonArray("cases")) {
            val case = row.asJsonObject
            val payload = wire(threeLockedPoints(), case.get("mode"))
            val expected = case.get("expected").asString
            assertEquals(expected, gson.fromJson(payload, PreferenceDto::class.java).waypointMode)
            assertEquals(expected, gson.fromJson(payload, ItineraryDto::class.java).waypointMode)
            assertEquals(expected, gson.fromJson(payload, JourneyDto::class.java).waypointMode)
            assertEquals(expected, gson.fromJson(payload, TripLatestDto::class.java).waypointMode)
            assertEquals(expected, gson.fromJson(payload, OnlineJourneyDto::class.java).waypointMode)
        }
    }

    @Test fun everyModeRoundtripsThreeOrderedLockedAnchorsAndSeventeenMinuteStay() {
        for (mode in modes) {
            val selected = threeLockedPoints()
            assertTrue("$mode must accept three confirmed intermediate anchors", state(selected, JsonPrimitive(mode)).canSave)
            val original = snapshot(selected, mode)
            val encoded = OwnedSnapshotCodec.encode(original)
            val restored = requireNotNull(OwnedSnapshotCodec.decode(encoded))
            assertEquals(mode, restored.waypointMode)
            assertEquals(listOf("fixture-o", "fixture-w1", "fixture-w2", "fixture-w3", "fixture-d"),
                requireNotNull(restored.routeStops).map { it.stopId })
            assertEquals(3, restored.routeStops.orEmpty().count { it.role == "WAYPOINT" })
            assertEquals(17, restored.routeStops.orEmpty()[2].stayMinutes)
            assertEquals(listOf(Triple("fixture-w2", 1, 17)),
                restored.stayEvents.map { Triple(it.stopId, it.stageIndex, it.stayMinutes) })
            assertEquals(selected, JsonParser.parseString(encoded).asJsonObject.get("routeStops"))
            assertEquals(listOf(1, 2, 3, 4), restored.legs.map { it.seq })
            assertEquals(listOf(0, 1, 2, 3), restored.legs.map { it.stageIndex })
            assertTrue(restored.offline); assertTrue(restored.spots.isEmpty())
            assertTrue(restored.routeStops.orEmpty().all { !it.verified && it.attractionId == null })
            assertTrue(original.sameSelectionAs(restored))
        }
    }

    @Test fun localEstimateKeepsSeventeenMinuteStayScheduleForEveryMode() {
        for (mode in modes) {
            val original = snapshot(threeLockedPoints(), mode, localEstimate = true)
            val restored = requireNotNull(OwnedSnapshotCodec.decode(OwnedSnapshotCodec.encode(original)))
            assertEquals(mode, restored.waypointMode)
            assertTrue(restored.hasOwnedRouteEstimate)
            assertEquals(original.stayEvents, restored.stayEvents)
            assertEquals("2026-11-09T10:17:00+08:00", restored.stayEvents.single().plannedLeave)
            assertEquals(original.legs, restored.legs)
        }
    }

    @Test fun allModesAcceptFiveWaypointsAndRejectTheSixthAtTheSaveGuard() {
        val five = points("five")
        val six = five.deepCopy().apply {
            val destination = remove(size() - 1)
            add(get(1).deepCopy().asJsonObject.apply {
                addProperty("stopId", "g4-sixth-anchor")
                getAsJsonObject("coord").addProperty("lat", 22.247)
            })
            add(destination)
        }
        for (mode in modes) {
            val value = JsonPrimitive(mode)
            assertTrue("$mode must allow five waypoints", state(five, value).canSave)
            assertEquals(7, requireNotNull(OwnedSnapshotCodec.decode(OwnedSnapshotCodec.encode(snapshot(five, mode)))).routeStops.orEmpty().size)
            assertFalse("$mode must reject a sixth waypoint", state(six, value).canSave)
            assertFalse(RouteStops.valid(preference(six, value).routeStops, mode))
        }
    }

    @Test fun acceptedModesStillRequireExistingProofValidationAndRouteCompleteness() {
        for (mode in modes) {
            val state = state(threeLockedPoints(), JsonPrimitive(mode))
            assertTrue(state.canSave)
            val plan = requireNotNull(state.plan)
            assertFalse(state.copy(plan = plan.copy(planReceipt = null)).canSave)
            assertFalse(state.copy(plan = plan.copy(planReceipt = "")).canSave)
            assertFalse(state.copy(plan = plan.copy(validation = ValidationDto(passed = false))).canSave)
            assertFalse(state.copy(plan = plan.copy(routeComplete = false)).canSave)
            assertFalse(state.copy(latestVersionNo = null).canSave)
        }
    }

    @Test fun differentModesCannotReuseTheSameConfirmedConditionsOrSavedIdentity() {
        for (mode in modes) for (other in modes.filter { it != mode }) {
            val selected = threeLockedPoints()
            val state = state(selected, JsonPrimitive(mode))
            assertFalse("$mode condition cannot save a $other plan", state.copy(plan = requireNotNull(state.plan).copy(waypointMode = other)).canSave)
            assertFalse(snapshot(selected, mode).sameSelectionAs(snapshot(selected, other)))
        }
    }

    @Test fun reorderedLockedAnchorsCannotReuseAPlanInAnyMode() {
        for (mode in modes) {
            val selected = threeLockedPoints()
            val reordered = selected.deepCopy().apply { val first = get(1); set(1, get(2)); set(2, first) }
            val state = state(selected, JsonPrimitive(mode))
            assertFalse(state.copy(plan = plan(reordered, JsonPrimitive(mode))).canSave)
            assertFalse(snapshot(selected, mode).sameSelectionAs(snapshot(reordered, mode)))
        }
    }

    @Test fun invalidSharedModesCannotSaveConfirmedAnchors() {
        for (mode in shared().getAsJsonArray("invalidModes")) {
            assertFalse("explicit $mode cannot save", state(threeLockedPoints(), mode).canSave)
        }
    }

    @Test fun matchingInvalidLegacyModesCannotBypassTheSaveGuard() {
        for (mode in shared().getAsJsonArray("invalidModes")) {
            assertFalse("legacy plan must reject explicit $mode even when the condition matches", legacyState(mode).canSave)
        }
    }

    @Test fun omittedLegacyModeKeepsOriginalLibraryEndpointsAndProofRestrictions() {
        val legacy = legacyState(null)
        assertTrue(legacy.canSave)
        val plan = requireNotNull(legacy.plan)
        assertEquals("MANUAL", plan.waypointMode)
        assertFalse(legacy.copy(plan = plan.copy(origin = RoutePointDto())).canSave)
        assertFalse(legacy.copy(plan = plan.copy(destination = RoutePointDto())).canSave)
        assertFalse(legacy.copy(plan = plan.copy(planReceipt = null)).canSave)
    }

    @Test fun ownedDecodeRejectsUnknownAndLowercaseModesAcrossAllSupportedSchemas() {
        assertOwnedDecodeRejects(JsonPrimitive("UNKNOWN"))
        assertOwnedDecodeRejects(JsonPrimitive("auto"))
    }

    @Test fun ownedDecodeRejectsEmptyModeAcrossAllSupportedSchemas() {
        assertOwnedDecodeRejects(JsonPrimitive(""))
    }

    @Test fun ownedDecodeRejectsExplicitNullInsteadOfManufacturingManual() {
        assertOwnedDecodeRejects(JsonParser.parseString("null"))
    }

    @Test fun ownedEncodeRejectsEveryExplicitInvalidMode() {
        for (mode in shared().getAsJsonArray("invalidModes")) {
            val payload = gson.toJsonTree(snapshot(threeLockedPoints())).asJsonObject.apply { add("waypointMode", mode) }
            val invalid = gson.fromJson(payload, TripSnapshot::class.java)
            try { OwnedSnapshotCodec.encode(invalid); fail("explicit $mode was written to owned storage") }
            catch (_: IllegalArgumentException) { }
        }
    }

    @Test fun ownedModeOmissionDefaultsToManualWithoutRevalidatingHistoricalEndpointCoordinates() {
        for (schema in 1..4) {
            val row = ownedRow().apply {
                addProperty("schema", schema); remove("waypointMode")
                if (schema < 4) {
                    remove("routeStops"); remove("stayEvents"); remove("selectionLegs")
                    add("origin", JsonParser.parseString("{\"name\":\"旧坐标\",\"coord\":{\"lat\":22.2}}"))
                }
            }
            val restored = requireNotNull(OwnedSnapshotCodec.decode(row.toString()))
            assertEquals("MANUAL", restored.waypointMode)
            if (schema < 4) {
                assertNull(restored.routeStops)
                assertEquals(CoordinateDto(22.2, 0.0), requireNotNull(restored.origin).coord)
            } else assertEquals(5, restored.routeStops.orEmpty().size)
        }
    }

    @Test fun suggestionMetadataAndProofsNeverEnterTheOwnedWhitelistForAnyMode() {
        val sentinel = "SYNTHETIC_G4_SUGGESTION_MUST_NOT_PERSIST"
        for (mode in modes) {
            val selected = threeLockedPoints()
            val payload = gson.toJsonTree(snapshot(selected, mode)).asJsonObject.apply {
                addProperty("suggestionId", sentinel); addProperty("planReceipt", sentinel)
                add("suggestions", JsonParser.parseString("[{\"reason\":\"$sentinel\"}]"))
                getAsJsonArray("routeStops").forEach {
                    it.asJsonObject.addProperty("suggestionId", sentinel)
                    it.asJsonObject.addProperty("recommendationReason", sentinel)
                }
            }
            val encoded = OwnedSnapshotCodec.encode(gson.fromJson(payload, TripSnapshot::class.java))
            assertFalse(encoded.contains(sentinel)); assertFalse(encoded.contains("planReceipt"))
            assertFalse(encoded.contains("suggestionId")); assertFalse(encoded.contains("suggestions"))
            assertEquals(selected, JsonParser.parseString(encoded).asJsonObject.get("routeStops"))
        }
    }
}
