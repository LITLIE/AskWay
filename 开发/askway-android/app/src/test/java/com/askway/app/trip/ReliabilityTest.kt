package com.askway.app.trip

import com.askway.app.data.SessionScope
import com.askway.app.data.RequestGeneration
import com.askway.app.data.dto.*
import com.askway.app.location.LocationFix
import com.askway.app.location.LocationFixGate
import com.askway.app.guide.PlaybackSequence
import org.junit.Assert.*
import org.junit.Test

class ReliabilityTest {
    private fun snapshot(id: String = "v1") = TripSnapshot(
        id, 1, "CONFIRMED", SummaryDto(totalMinutes = 120, totalFee = 60), emptyList(),
        "2026-10-08", 100, userId = "u1",
        legs = listOf(TripLegDto(seconds = 999, polyline = "provider geometry")),
        destination = RoutePointDto("终点", CoordinateDto(22.27, 113.58)))

    @Test fun originNormalizationSeparatesServersAndUsers() {
        assertEquals(SessionScope.of("https://EXAMPLE.com:443/", "u1"), SessionScope.of("https://example.com", "u1"))
        assertNotEquals(SessionScope.of("https://example.com", "u1").key, SessionScope.of("https://example.com", "u2").key)
        assertNotEquals(SessionScope.of("http://example.com", "u1").key, SessionScope.of("https://example.com", "u1").key)
    }
    @Test(expected = IllegalArgumentException::class) fun credentialsInServerAddressAreRejected() {
        SessionScope.of("https://user:password@example.com/", "u1")
    }
    @Test fun staleRequestCannotMutateNextSession() {
        val fence = RequestGeneration()
        val old = fence.current
        fence.advance()
        assertFalse(fence.accepts(old))
        assertTrue(fence.accepts(fence.current))
    }
    @Test fun queryDoesNotReplaceExecutionAndAnotherScopeCannotReadIt() {
        val a = SessionScope.of("http://example.com", "u1")
        val b = SessionScope.of("http://example.com", "u2")
        TripSession.activate(a.key)
        TripSession.select(a.key, snapshot())
        TripSession.offer(a.key, snapshot("v2"))
        assertEquals("v1", TripSession.execution(a.key)?.versionId)
        assertEquals("v2", TripSession.latest(a.key)?.versionId)
        assertNull(TripSession.execution(b.key))
        TripSession.activate(b.key)
        assertNull(TripSession.execution(a.key))
    }
    @Test fun persistedProjectionRestoresIdentityButExcludesRouteServiceData() {
        val encoded = OwnedSnapshotCodec.encode(snapshot())
        assertFalse(encoded.contains("provider geometry"))
        assertFalse(encoded.contains("999"))
        val restored = OwnedSnapshotCodec.decode(encoded)!!
        assertEquals("u1", restored.userId)
        assertEquals("v1", restored.versionId)
        assertEquals("终点", restored.destination?.name)
        assertTrue(restored.offline)
        assertTrue(restored.legs.isEmpty())
        assertEquals(0, restored.summary.totalMinutes)
    }

    private fun localEstimate(): TripSnapshot {
        val spot = Spot("a1",1,"p1","景点",22.27,113.58,300.0,30,
            "2026-10-08T00:10:00.000Z","2026-10-08T00:45:00.000Z",10,600,"WALK",
            "已选景点","讲解","开放待核实",true,"估计费用","UNKNOWN",waitMinutes=5)
        return snapshot().copy(
            summary=SummaryDto(totalMinutes=55,totalFee=10,walkMeters=1500,spotCount=1,
                timeZone="Asia/Shanghai",routeSnapshotKind="LOCAL_ESTIMATE"),
            spots=listOf(spot),timeZone="Asia/Shanghai",
            legs=listOf(
                TripLegDto(seq=1,to=RoutePointDto("景点"),seconds=600,meters=500,source="estimate",
                    plannedDepart="2026-10-08T00:00:00.000Z",plannedArrive="2026-10-08T00:10:00.000Z"),
                TripLegDto(seq=2,to=RoutePointDto("终点"),seconds=600,meters=1000,source="estimate",
                    plannedDepart="2026-10-08T00:45:00.000Z",plannedArrive="2026-10-08T00:55:00.000Z")))
    }

    @Test fun explicitlyOwnedEstimateRestoresCompleteScheduleAndTerminalLeg() {
        val restored = OwnedSnapshotCodec.decode(OwnedSnapshotCodec.encode(localEstimate()))!!
        assertTrue(restored.offline)
        assertEquals("LOCAL_ESTIMATE",restored.summary.routeSnapshotKind)
        assertTrue(restored.routeEstimatesAvailable)
        assertEquals(55,restored.summary.totalMinutes)
        assertEquals(1500,restored.summary.walkMeters)
        assertEquals("2026-10-08T00:10:00.000Z",restored.spots.single().plannedArrive)
        assertEquals("2026-10-08T00:45:00.000Z",restored.spots.single().plannedLeave)
        assertEquals(5,restored.spots.single().waitMinutes)
        assertEquals(600,restored.spots.single().legRouteTimeSec)
        assertEquals(2,restored.legs.size)
        assertEquals("终点",restored.legs.last().to.name)
        assertEquals("2026-10-08T00:55:00.000Z",restored.legs.last().plannedArrive)
        assertEquals(restored,OwnedSnapshotCodec.decode(OwnedSnapshotCodec.encode(restored)))
    }

    @Test fun estimateMarkerCannotWhitelistExternalSourceOrGeometry() {
        val original = localEstimate()
        val unsafe = listOf(
            original.copy(summary=original.summary.copy(routeSnapshotKind=null)),
            original.copy(legs=original.legs.map { it.copy(source="amap") }),
            original.copy(legs=original.legs.map { it.copy(source="unknown") }),
            original.copy(legs=original.legs.map { it.copy(polyline="") }),
            original.copy(legs=original.legs.map { it.copy(polyline="external geometry") }))
        for (value in unsafe) {
            val json = OwnedSnapshotCodec.encode(value)
            val restored = OwnedSnapshotCodec.decode(json)!!
            assertFalse(json.contains("external geometry"))
            assertTrue(restored.legs.isEmpty())
            assertFalse(restored.routeEstimatesAvailable)
            assertEquals(0,restored.summary.totalMinutes)
            assertNull(restored.spots.single().plannedArrive)
            assertNull(restored.spots.single().plannedLeave)
            assertEquals(0,restored.spots.single().waitMinutes)
        }
    }

    @Test fun schemaOneRowsRemainReadableWithoutInventingRouteProvenance() {
        val json = """{"schema":1,"versionId":"old-v1","versionNo":1,"status":"READ","userId":"u1","createdAt":"2026-10-08","fetchedAtMillis":100,"spots":[],"warnings":[]}"""
        val restored = OwnedSnapshotCodec.decode(json)!!
        assertEquals("old-v1",restored.versionId)
        assertTrue(restored.offline)
        assertFalse(restored.routeEstimatesAvailable)
    }

    @Test fun missingLegSourceCannotGainLocalEstimateTrustThroughDtoDefaults() {
        val leg = com.google.gson.Gson().fromJson("""{"seq":1,"seconds":600,"meters":500}""",TripLegDto::class.java)
        val value = localEstimate().copy(legs=listOf(leg))
        assertFalse(value.hasOwnedRouteEstimate)
        assertTrue(OwnedSnapshotCodec.decode(OwnedSnapshotCodec.encode(value))!!.legs.isEmpty())
    }
    @Test fun lowAccuracyOldAndDuplicateFixesCannotBecomeConsecutiveHits() {
        val gate = LocationFixGate()
        fun fix(time: Long, accuracy: Float = 10f) = LocationFix(22.27, 113.58, accuracy, time, "gps")
        assertTrue(gate.evaluate(fix(99_000), 100_000).accepted)
        assertFalse(gate.evaluate(fix(99_000), 100_000).accepted)
        assertFalse(gate.evaluate(fix(99_500, 150f), 100_000).accepted)
        assertFalse(gate.evaluate(fix(60_000), 100_000).accepted)
        assertTrue(gate.evaluate(fix(100_001), 101_000).accepted)
    }
    @Test fun outOfOrderAndFutureFixesAreRejected() {
        val gate = LocationFixGate()
        assertTrue(gate.evaluate(LocationFix(22.0, 113.0, 10f, 9000, "gps"), 10000).accepted)
        assertFalse(gate.evaluate(LocationFix(22.0, 113.0, 10f, 8999, "network"), 10000).accepted)
        assertFalse(gate.evaluate(LocationFix(22.0, 113.0, 10f, 11000, "gps"), 10000).accepted)
    }
    @Test fun playbackOnlyStartsOnceAndOldCallbacksCannotStartNewGuide() {
        val sequence = PlaybackSequence()
        val old = sequence.begin("a", "第一句。第二句。")
        assertFalse(sequence.started)
        val current = sequence.begin("b", "新的讲解")
        assertFalse(sequence.confirmStarted(old))
        assertTrue(sequence.confirmStarted(current))
        assertFalse(sequence.confirmStarted(current))
        sequence.cancel()
        assertFalse(sequence.confirmStarted(current))
    }
    @Test fun ttsResumeKeepsCompletedSegmentsAndInvalidatesPreviousUtterance() {
        val sequence = PlaybackSequence()
        val request = sequence.begin("a", "第一句。第二句。")
        assertEquals("第一句。", sequence.segment)
        sequence.finishSegment(request)
        assertEquals("第二句。", sequence.segment)
        sequence.pause()
        assertFalse(sequence.accepts(request))
        sequence.resume()
        assertEquals("第二句。", sequence.segment)
    }
    @Test fun navigationUsesGcjCoordinatesAndAllowedMode() {
        val point = RoutePointDto("野狸岛", CoordinateDto(22.276, 113.586))
        val links = NavigationLinks.forPoint(point, "BIKE")
        assertTrue(links.app.contains("dev=0"))
        assertTrue(links.app.contains("t=3"))
        assertTrue(links.web.contains("coordinate=gaode"))
        assertTrue(links.web.contains("mode=ride"))
        assertTrue(links.web.contains("113.586"))
    }
    @Test fun legacyWallClockAndNewUtcInstantBothDisplayShanghaiEight() {
        assertEquals("08:00", TimeFormat.isoToLocalHm("2026-10-08T08:00:00.000Z", null))
        assertEquals("08:00", TimeFormat.isoToLocalHm("2026-10-08T00:00:00.000Z", "Asia/Shanghai"))
    }

    @Test fun endpointIsVisibleOnMapWithoutBecomingAnAutomaticGuideTarget() {
        val value = snapshot().copy(origin=RoutePointDto("起始处",CoordinateDto(22.26,113.56)))
        assertEquals(listOf("起点：起始处","终点：终点"),value.mapSpots.map { it.name })
        assertTrue(value.spotsWithCoordinate.isEmpty())
    }
}
