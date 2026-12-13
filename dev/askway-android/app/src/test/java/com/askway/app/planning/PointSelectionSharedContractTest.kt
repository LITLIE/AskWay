package com.askway.app.planning

import com.askway.app.data.dto.*
import com.askway.app.location.*
import com.askway.app.map.MapFollowState
import com.google.gson.*
import java.io.File
import org.junit.Assert.*
import org.junit.Test

class PointSelectionSharedContractTest {
    private fun fixture()=JsonParser.parseString(generateSequence(File(requireNotNull(System.getProperty("user.dir"))).absoluteFile) { it.parentFile }
        .map { File(it,"fixtures/point-selection-location.json") }.first { it.isFile }.readText()).asJsonObject
    @Test fun sharedLocationBoundariesIncludeFinePermissionAndCoarseDisplay() {
        fixture().getAsJsonArray("locations").forEach { element ->
            val row=element.asJsonObject; val fix=Gson().fromJson(row.get("fix"),LocationFix::class.java); val now=row.get("nowElapsedMillis").asLong
            assertEquals(row.get("id").asString,row.get("display").asBoolean,LocationDisplayGate().evaluate(fix,now).accepted)
            assertEquals(row.get("id").asString,row.get("preciseWithFine").asBoolean,LocationDisplayGate.canSelect(fix,now,true))
            assertFalse(LocationDisplayGate.canSelect(fix,now,false))
        }
    }
    @Test fun invalidNanInfinityDuplicateAndBackwardsNeverDriveDisplay() {
        val fix=LocationFix(22.0,113.0,50f,70_000,"synthetic")
        for(invalid in listOf(fix.copy(lat=Double.NaN),fix.copy(lng=Double.POSITIVE_INFINITY),fix.copy(accuracyMeters=Float.NaN),fix.copy(accuracyMeters=Float.POSITIVE_INFINITY))) {
            assertFalse(LocationDisplayGate().evaluate(invalid,100_000).accepted); assertFalse(LocationDisplayGate.canSelect(invalid,100_000,true))
        }
        val gate=LocationDisplayGate(); assertTrue(gate.evaluate(fix,100_000).accepted)
        assertFalse(gate.evaluate(fix,100_000).accepted); assertFalse(gate.evaluate(fix.copy(elapsedMillis=69_999),99_999).accepted)
        assertFalse(LocationDisplayGate.canSelect(fix.copy(accuracyMeters=50.01f),100_000,true))
    }
    @Test fun everyRoleAcceptsEachSelectionSourceWithoutChangingIdentity() {
        val json=fixture(); val stops=Gson().fromJson(json.get("stops"),Array<RouteStopDto>::class.java).toList()
        for(role in json.getAsJsonArray("selectionRoles")) for(source in json.getAsJsonArray("selectionSources")) {
            val s=RouteStopEditState("scope","pref",stops) { true }; val old=stops.first { it.role==role.asString }; s.select(old.stopId)
            assertTrue(s.offer(s.beginSelection()!!,PointCandidate("合成新点",CoordinateDto(22.4,113.7),source.asString)))
            assertTrue(s.confirmCandidate()); val actual=s.stops.first { it.stopId==old.stopId }
            assertEquals(old.role,actual.role); assertEquals(old.stayMinutes,actual.stayMinutes); assertEquals(old.note,actual.note)
            assertEquals(source.asString,actual.source); assertFalse(actual.verified); assertNull(actual.attractionId)
        }
    }
    @Test fun sharedCameraEventsAndOneConversionRemainConsistent() {
        val json=fixture(); val state=MapFollowState()
        json.getAsJsonArray("cameraEvents").forEach {
            val row=it.asJsonObject
            assertEquals(row.get("cameraMoves").asInt==1,state.event(MapFollowState.Event.valueOf(row.get("event").asString)))
            assertEquals(row.get("follow").asBoolean,state.following)
        }
        json.getAsJsonArray("coordinates").forEach {
            val row=it.asJsonObject; val input=row.getAsJsonObject("input"); val expected=row.getAsJsonObject("expected")
            val actual=CoordinateTransform.toGcj02(CoordinateTransform.Coordinate(input.get("lat").asDouble,input.get("lng").asDouble,
                CoordinateTransform.System.valueOf(input.get("system").asString)))
            assertEquals(expected.get("lat").asDouble,actual.lat,1e-9); assertEquals(expected.get("lng").asDouble,actual.lng,1e-9)
        }
    }
}
