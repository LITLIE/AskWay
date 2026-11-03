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
    @Test fun drivingAndTaxiExternalLinksUseCarInsteadOfWalking() {
        val point=RoutePointDto("终点",CoordinateDto(22.2,113.5))
        for (mode in listOf("DRIVE","TAXI")) {
            val links=NavigationLinks.forPoint(point,mode)
            assertTrue(links.web.contains("mode=car"))
            assertTrue(links.app.contains("&t=0"))
        }
    }
    @Test fun eventDateTimesUseShanghaiEvenWhenTheDeviceUsesAnotherZone() {
        val previous = java.util.TimeZone.getDefault()
        try {
            java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone("America/Los_Angeles"))
            assertEquals("2026-10-09 21:29",TimeFormat.isoToLocalDateTime("2026-10-09T13:29:10.829Z"))
            assertEquals("2026-10-10 00:01",TimeFormat.isoToLocalDateTime("2026-10-09T16:01:00Z"))
            assertEquals("2026-10-09 21:29",TimeFormat.isoToLocalDateTime("2026-10-09T21:29:10+08:00"))
            assertEquals("08:00",TimeFormat.isoToLocalHm("2026-10-09T08:00:00.000Z",null))
            assertNull(TimeFormat.isoToLocalDateTime(null))
            assertEquals("时间待核实",TimeFormat.isoToLocalDateTime("时间待核实"))
        } finally { java.util.TimeZone.setDefault(previous) }
    }

    @Test fun routeDetailsConvertTheQueryInstantInsteadOfShowingRawUtc() {
        val description = RouteDetails.describe(TripLegDto(queriedAt="2026-10-09T13:29:10.829Z"))
        assertTrue(description.contains("2026-10-09 21:29"))
        assertFalse(description.contains("13:29:10.829Z"))
    }

    @Test fun onlineHardConflictsAreVisibleAndDoNotChangeTheOfflineBaseline() {
        val owned = localEstimate().copy(warnings=listOf("开放时间待核实"))
        val online = com.google.gson.Gson().fromJson("""{"activities":[{"activityId":"a1","attractionId":"p1"}],"validation":{"passed":false,"violations":[{"code":"TIME_EXCEEDED","message":"总时长 310 分钟，超过上限 240 分钟","futureField":17},{"code":"WALK_EXCEEDED","message":"步行 5200 米，超过上限 3000 米"},{"code":"BUDGET_EXCEEDED","message":"费用 120 元，超过预算 100 元"}]},"warnings":["最新交通查询已不满足原定约束"],"futureJourneyField":true}""",OnlineJourneyDto::class.java)
        val live = owned.copy(onlineJourney=online,onlineStatus="available")
        assertTrue(live.displayWarnings.any { it.contains("本次在线参考") && it.contains("总时长 310 分钟，超过上限 240 分钟") })
        assertTrue(live.displayWarnings.any { it.contains("步行 5200 米，超过上限 3000 米") })
        assertTrue(live.displayWarnings.any { it.contains("费用 120 元，超过预算 100 元") })
        assertTrue(live.displayWarnings.any { it.contains("已保存安排") && it.contains("开放时间待核实") })
        val details = RouteDetails.describe(live)
        assertTrue(details.contains("本次在线参考") && details.contains("总时长 310 分钟，超过上限 240 分钟"))
        assertTrue(details.contains("步行 5200 米，超过上限 3000 米"))
        assertTrue(details.contains("费用 120 元，超过预算 100 元"))
        assertFalse(details.contains("开放时间待核实"))
        assertEquals(owned.warnings,live.warnings)
        assertEquals(owned.versionId,live.versionId)
        assertEquals(owned.spots,live.spots)
        assertEquals(OwnedSnapshotCodec.encode(owned),OwnedSnapshotCodec.encode(live))
        assertFalse(live.copy(offline=true).displayWarnings.any { it.contains("总时长 310") })
    }

    @Test fun optionalOnlineValidationFieldsCanBeMissingOrUnknown() {
        val validationBodies = listOf("null", "{}", "{\"futureFlag\":true}", "{\"violations\":null}",
            "{\"violations\":\"future-shape\"}", "{\"violations\":[null,17,{}, {\"message\":42},{\"message\":\"\"}]}")
        for (body in validationBodies) {
            val online = com.google.gson.Gson().fromJson("""{"activities":[{"activityId":"a1","attractionId":"p1"}],"validation":$body,"warnings":["路线信息待核实"]}""",OnlineJourneyDto::class.java)
            val live = localEstimate().copy(onlineJourney=online,onlineStatus="available")
            assertEquals(1,live.displayWarnings.size)
            assertTrue(live.displayWarnings.single().contains("路线信息待核实"))
        }
    }

    @Test fun completedStopsAdvanceButArrivalAloneDoesNotChangeTheExecutionTarget() {
        val first = localEstimate().spots.single()
        val second = first.copy(activityId="a2",seq=2)
        assertEquals("a1",ExecutionStops.current(listOf(first,second),emptySet())?.activityId)
        assertEquals("a2",ExecutionStops.current(listOf(first,second),setOf("a1"))?.activityId)
        assertNull(ExecutionStops.current(listOf(first,second),setOf("a1","a2")))
        assertEquals("a1",ExecutionStops.current(listOf(first,second),setOf("a2"))?.activityId)
    }

    @Test fun onlineTransitIsDisplayedWithoutLeakingIntoOwnedStorage() {
        val owned = localEstimate()
        val online = OnlineJourneyDto(activities=listOf(TripActivityDto(activityId="a1",attractionId="p1",legRouteTime=333,legMode="BUS")),
            routeComplete=true,summary=SummaryDto(totalMinutes=77),
            legs=listOf(TripLegDto(source="amap",polyline="PRIVATE_ROUTE",fare=RouteFareDto(2.5,"PER_PERSON","amap"),
                geometryQuality="PARTIAL",geometrySegments=listOf(RouteGeometrySegmentDto(listOf(CoordinateDto(22.34567891,113.45678912),CoordinateDto(22.34567892,113.45678913)),listOf(0))),
                gaps=listOf(RouteGeometryGapDto(CoordinateDto(22.34567892,113.45678913),CoordinateDto(22.34567894,113.45678914),"MISSING_POLYLINE")),
                alternatives=listOf(RouteAlternativeDto(routeId="PRIVATE_OPTION",label="路线2")),
                transitLines=listOf(TransitLineDto(name="PRIVATE_TRANSIT_LINE")),queryDepart="PRIVATE_QUERY_DEPART",userSelected=true)),queriedAt="ONLINE_QUERY_TIME")
        val live = owned.copy(onlineJourney=online,onlineStatus="available")
        assertEquals(77,live.displaySummary.totalMinutes)
        assertEquals(333,live.displaySpots.single().legRouteTimeSec)
        val encoded = OwnedSnapshotCodec.encode(live)
        assertFalse(encoded.contains("PRIVATE_ROUTE"))
        assertFalse(encoded.contains("PRIVATE_TRANSIT_LINE"))
        assertFalse(encoded.contains("ONLINE_QUERY_TIME"))
        assertFalse(encoded.contains("22.3456789"))
        assertFalse(encoded.contains("PRIVATE_OPTION"))
        assertFalse(encoded.contains("PRIVATE_QUERY_DEPART"))
        assertFalse(encoded.contains("userSelected"))
        assertTrue(OwnedSnapshotCodec.decode(encoded)!!.legs.all { it.queryDepart == null })
        assertTrue(OwnedSnapshotCodec.decode(encoded)!!.legs.all { it.geometrySegments.isEmpty() && it.gaps.isEmpty() && it.alternatives.isEmpty() })
        assertEquals(55,OwnedSnapshotCodec.decode(encoded)!!.summary.totalMinutes)
        assertNull(live.copy(onlineJourney=online.copy(activities=listOf(TripActivityDto(activityId="other",attractionId="p1")))).liveJourney)
        assertNull(live.copy(offline=true).liveJourney)
    }

    @Test fun transitDescriptionPreservesDecimalFareAndUnknownFare() {
        val leg = TripLegDto(mode="BUS",fare=RouteFareDto(2.5,"PER_PERSON","amap"),walkingMeters=480,
            transitLines=listOf(TransitLineDto("9路","甲站","乙站",3)),steps=listOf(RouteStepDto("走到车站","海滨路",80,120)))
        val description = RouteDetails.describe(leg)
        assertTrue(description.contains("2.5 元/人"))
        assertTrue(description.contains("480 米"))
        assertTrue(description.contains("甲站 上车"))
        assertTrue(description.contains("走到车站"))
        assertTrue(RouteDetails.describe(leg.copy(fare=null)).contains("票价待核实"))
    }
    @Test fun onlineSelectionOnlyDoesNotInventZeroRouteEstimates() {
        val selection = snapshot().copy(summary=SummaryDto(routeSnapshotKind="SELECTION_ONLY"),legs=emptyList())
        assertFalse("A fresh owned selection still has no route estimate",selection.routeEstimatesAvailable)
    }

    @Test fun decimalTransitFeeCanBeDecodedWithoutTruncation() {
        val summary = com.google.gson.Gson().fromJson("""{"totalFee":2.5}""", SummaryDto::class.java)
        assertEquals(2.5, summary.totalFee.toDouble(), 0.001)
    }
    @Test fun ownedWalkingCompletenessSurvivesDownloadAndOfflineCacheRoundTrip() {
        val gson = com.google.gson.Gson()
        for (complete in listOf(false,true)) {
            val downloaded = gson.fromJson("""{"walkMeters":0,"walkComplete":$complete,"travelModes":["BUS"],"routeSnapshotKind":"LOCAL_ESTIMATE"}""",SummaryDto::class.java)
            val cached = OwnedSnapshotCodec.decode(OwnedSnapshotCodec.encode(localEstimate().copy(summary=downloaded)))!!
            val restored = gson.toJsonTree(cached.summary).asJsonObject
            assertEquals("The known walking subtotal must retain its completeness on offline recovery",
                com.google.gson.JsonPrimitive(complete),restored.get("walkComplete"))
        }
    }
    @Test fun walkingSummaryDistinguishesKnownSubtotalFromCompleteZeroWalking() {
        val incomplete = SummaryDto(walkMeters=250,walkComplete=false)
        assertEquals("已知步行 250 米（接驳步行待查询）",RouteDetails.walkingSummary(incomplete))
        assertEquals("步行 0 米",RouteDetails.walkingSummary(
            SummaryDto(walkMeters=0,walkComplete=true,travelModes=listOf("BUS")),listOf("BUS")))
        assertEquals("步行 480 米",RouteDetails.walkingSummary(
            SummaryDto(walkMeters=480,walkComplete=true,travelModes=listOf("BUS"))))
        assertEquals("步行 900 米",RouteDetails.walkingSummary(SummaryDto(walkMeters=900,travelModes=listOf("WALK"))))
    }
    @Test fun legacyBusEstimateRemainsCautiousAfterOfflineCacheRestore() {
        val legacy = localEstimate().copy(summary=localEstimate().summary.copy(travelModes=listOf("BUS")),
            legs=localEstimate().legs.map { it.copy(mode="BUS") })
        val restored = OwnedSnapshotCodec.decode(OwnedSnapshotCodec.encode(legacy))!!
        assertNull(restored.summary.walkComplete)
        assertEquals("已知步行 1500 米（接驳步行待查询）",RouteDetails.walkingSummary(restored.summary))
        assertEquals("已知步行 0 米（接驳步行待查询）",RouteDetails.walkingSummary(SummaryDto(),listOf("BUS")))
    }
    private fun snapshot(id: String = "v1") = TripSnapshot(
        id, 1, "CONFIRMED", SummaryDto(totalMinutes = 120, totalFee = 60.0), emptyList(),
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
            summary=SummaryDto(totalMinutes=55,totalFee=10.0,walkMeters=1500,spotCount=1,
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
