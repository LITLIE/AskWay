package com.askway.app.map

import com.askway.app.data.dto.*
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test
import java.io.IOException
import java.util.concurrent.atomic.AtomicInteger

class RouteGeometryRefresherTest {
    private fun leg(seq: Int = 1) = TripLegDto(seq=seq,from=RoutePointDto("甲",CoordinateDto(22.2,113.5)),to=RoutePointDto("乙",CoordinateDto(22.3,113.6)),
        mode="DRIVE",source="amap",seconds=90,meters=100,geometryQuality="NONE",routeId="recommended",
        fare=RouteFareDto(scope="PER_GROUP",source="amap",state="UNKNOWN"))
    private fun result(seconds: Int = 90) = MapRouteResultDto(mode="DRIVE",source="amap",seconds=seconds,meters=100,
        geometryQuality="FULL",routeId="recommended",fare=RouteFareDto(scope="PER_GROUP",source="amap",state="UNKNOWN"),
        geometrySegments=listOf(RouteGeometrySegmentDto(listOf(CoordinateDto(22.2,113.5),CoordinateDto(22.3,113.6)),listOf(0))))

    @Test fun successfulMatchingGeometryReplacesOnlyGeometry() = runBlocking {
        var request: MapRouteRequestDto? = null
        val original = leg()
        val refreshed = RouteGeometryRefresher({ request=it; result() }).refresh(listOf(original),"2026-10-31","09:00")
        assertEquals("FULL",refreshed.legs.single().geometryQuality)
        assertEquals(90,refreshed.legs.single().seconds)
        assertEquals(original.fare,refreshed.legs.single().fare)
        assertEquals("NONE",original.geometryQuality)
        assertEquals("DRIVE",request!!.mode)
        assertEquals(3,request!!.alternatives)
        assertEquals(listOf(RouteSelectionDto(1,"recommended")),refreshed.quoteSelections)
    }

    @Test fun networkFailureIsVisibleAndSameLegNeverQueriesTwice() = runBlocking {
        var calls = 0
        val refresher = RouteGeometryRefresher({ calls++; throw IOException("offline") })
        val first = refresher.refresh(listOf(leg()))
        val second = refresher.refresh(first.legs)
        assertEquals(1,calls)
        assertEquals("NETWORK_ERROR",second.legs.single().degradationReason)
        assertEquals(0,MapRouteGeometry.build(second.legs,emptyList()).roadCount)
    }

    @Test fun atMostThreeCallsRunTogetherAndEveryMissingLegGetsOneAttempt() = runBlocking {
        val active=AtomicInteger(); val peak=AtomicInteger(); val total=AtomicInteger()
        val refresher = RouteGeometryRefresher({
            val current=active.incrementAndGet(); peak.updateAndGet { maxOf(it,current) }; total.incrementAndGet()
            try { delay(25); result() } finally { active.decrementAndGet() }
        })
        val refreshed=refresher.refresh((1..7).map { leg(it) })
        assertEquals(7,total.get()); assertTrue(peak.get() in 1..3)
        assertTrue(refreshed.legs.all { it.geometryQuality == "FULL" })
    }

    @Test fun changedRouteTimeRequiresComparisonAndKeepsOriginalSchedule() = runBlocking {
        val refreshed=RouteGeometryRefresher({ result(180) }).refresh(listOf(leg()))
        assertEquals("NONE",refreshed.legs.single().geometryQuality)
        assertEquals(90,refreshed.legs.single().seconds)
        assertEquals(180,refreshed.changed[1]!!.seconds)
        assertTrue(refreshed.legs.single().warnings.any { it.contains("比较") })
        assertEquals(listOf(RouteSelectionDto(1,"recommended")),refreshed.quoteSelections)
    }

    @Test fun timeoutUsesIndependentBudgetAndLabelsReason() = runBlocking {
        val refreshed=RouteGeometryRefresher({ delay(200); result() },20).refresh(listOf(leg()))
        assertEquals("TIMEOUT",refreshed.legs.single().degradationReason)
        assertEquals("NONE",refreshed.legs.single().geometryQuality)
    }
    @Test fun repairUsesTheLegDepartureInShanghaiIncludingDateRollover() = runBlocking {
        var request: MapRouteRequestDto? = null
        RouteGeometryRefresher({ request=it; result() }).refresh(listOf(leg().copy(plannedDepart="2026-10-31T17:05:00.000Z")),"2026-10-31","09:00")
        assertEquals("2026-11-01",request!!.tripDate)
        assertEquals("01:05",request!!.departTime)
    }
    @Test fun malformedDeclaredFullGeometryStillReceivesItsOneSupplementalQuery() = runBlocking {
        var calls=0
        val refresher=RouteGeometryRefresher({ calls++;result() })
        val original=leg().copy(geometryQuality="FULL",geometrySegments=emptyList())
        assertTrue(refresher.hasPending(listOf(original)))
        val refreshed=refresher.refresh(listOf(original))
        assertEquals(1,calls)
        assertEquals("FULL",refreshed.legs.single().geometryQuality)
        assertEquals(1,refreshed.quoteSelections.size)
    }
    @Test fun automaticReceiptRouteIdAndDepartureChangesDoNotResetTheSameSegmentAttempt() = runBlocking {
        var calls=0
        val refresher=RouteGeometryRefresher({ calls++;result() })
        refresher.refresh(listOf(leg()))
        val after=leg().copy(routeId="new-auto-receipt-choice",plannedDepart="2026-11-01T01:10:00.000Z",geometryQuality="PARTIAL")
        assertFalse(refresher.hasPending(listOf(after)))
        assertTrue(refresher.refresh(listOf(after)).quoteSelections.isEmpty())
        assertEquals(1,calls)
    }
    @Test fun anAmapResponseWithoutUsableGeometryIsFailedRatherThanAnAutomaticQuote() = runBlocking {
        val refreshed=RouteGeometryRefresher({ result().copy(routeId="different",geometryQuality="NONE",geometrySegments=emptyList(),degradationReason="PARSE_FAILED") }).refresh(listOf(leg()))
        assertTrue(refreshed.quoteSelections.isEmpty());assertTrue(refreshed.changed.isEmpty())
        assertEquals("PARSE_FAILED",refreshed.legs.single().degradationReason)
        assertEquals(90,refreshed.legs.single().seconds)
    }
    @Test fun transitQueryDepartureSurvivesDtoConversionAndMatchingGeometryReplacement() = runBlocking {
        val gson=com.google.gson.Gson();val queried="2026-11-01T01:10:00.000Z"
        val fare=RouteFareDto(2.0,"PER_PERSON","amap")
        val json=gson.toJsonTree(result().copy(mode="BUS",fare=fare)).asJsonObject.also { it.addProperty("queryDepart",queried) }
        val quote=gson.fromJson(json,MapRouteResultDto::class.java)
        val alternative=quote.asAlternative()
        assertEquals(queried,gson.toJsonTree(alternative).asJsonObject.get("queryDepart")?.asString)
        assertEquals(queried,gson.toJsonTree(alternative.asResult()).asJsonObject.get("queryDepart")?.asString)
        val original=gson.fromJson(gson.toJsonTree(leg().copy(mode="BUS",fare=fare)).asJsonObject.also { it.addProperty("queryDepart","2026-11-01T01:00:00.000Z") },TripLegDto::class.java)
        val refreshed=RouteGeometryRefresher({ quote }).refresh(listOf(original))
        assertEquals(queried,gson.toJsonTree(refreshed.legs.single()).asJsonObject.get("queryDepart")?.asString)
        assertEquals("2026-11-01T01:00:00.000Z",gson.toJsonTree(original.copy(seconds=100)).asJsonObject.get("queryDepart")?.asString)
    }

    private fun manuallySelected(value: TripLegDto): TripLegDto {
        val gson=com.google.gson.Gson()
        return gson.fromJson(gson.toJsonTree(value).asJsonObject.also { it.addProperty("userSelected",true) },TripLegDto::class.java)
    }
    @Test fun supplementalRecommendationCannotAutomaticallyReplaceAUserSelectedDifferentRoute() = runBlocking {
        val original=manuallySelected(leg().copy(routeId="route-2"))
        val response=result(180).copy(routeId="new-recommendation")
        val refreshed=RouteGeometryRefresher({ response }).refresh(listOf(original))
        assertTrue(refreshed.quoteSelections.isEmpty())
        assertEquals("new-recommendation",refreshed.changed[1]!!.routeId)
        val retained=refreshed.legs.single()
        assertEquals(original.routeId,retained.routeId);assertEquals(original.seconds,retained.seconds)
        assertEquals(original.source,retained.source);assertEquals(original.fare,retained.fare)
        assertEquals(original.geometryQuality,retained.geometryQuality);assertEquals(original.geometrySegments,retained.geometrySegments)
        assertTrue(retained.warnings.any { it.contains("手动") && it.contains("比较") })
    }
    @Test fun userSelectedRouteOnlyAcceptsItsExactIdIncludingAnAlternativeAndPreservesSelectionFlag() = runBlocking {
        for (seconds in listOf(90,180)) {
            val original=manuallySelected(leg().copy(routeId="route-2"))
            val matching=result(seconds).copy(routeId="route-2")
            val response=result(240).copy(routeId="different-recommendation",alternatives=listOf(matching.asAlternative()))
            val refreshed=RouteGeometryRefresher({ response }).refresh(listOf(original))
            assertEquals(listOf(RouteSelectionDto(1,"route-2")),refreshed.quoteSelections)
            assertEquals("route-2",refreshed.legs.single().routeId)
            assertEquals(90,refreshed.legs.single().seconds)
            assertEquals(true,com.google.gson.Gson().toJsonTree(refreshed.legs.single()).asJsonObject.get("userSelected")?.asBoolean)
            if (seconds == 90) {
                assertEquals("FULL",refreshed.legs.single().geometryQuality);assertTrue(refreshed.changed.isEmpty())
            } else {
                assertEquals("NONE",refreshed.legs.single().geometryQuality);assertEquals("route-2",refreshed.changed[1]!!.routeId)
            }
        }
    }
    @Test fun mixedBatchExcludesAnUnmatchedManualRouteAndStillRepairsAnUnlockedEstimate() = runBlocking {
        val selected=manuallySelected(leg().copy(routeId="route-2"))
        val estimate=leg(2).copy(source="estimate",routeId=null)
        val refreshed=RouteGeometryRefresher({ result(180).copy(routeId="new-recommendation") }).refresh(listOf(selected,estimate))
        assertEquals(listOf(RouteSelectionDto(2,"new-recommendation")),refreshed.quoteSelections)
        assertEquals(setOf(1,2),refreshed.changed.keys)
        assertEquals("route-2",refreshed.legs.first().routeId)
        assertEquals(90,refreshed.legs.last().seconds)
    }
}
