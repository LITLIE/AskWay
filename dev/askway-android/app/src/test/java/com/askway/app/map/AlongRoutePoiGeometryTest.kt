package com.askway.app.map

import com.askway.app.data.dto.*
import com.askway.app.location.LocationFix
import com.google.gson.Gson
import org.junit.Assert.*
import org.junit.Test
import kotlinx.coroutines.runBlocking

class AlongRoutePoiGeometryTest {
    private val a=CoordinateDto(22.0,113.0);private val b=CoordinateDto(22.0,113.01)
    private fun leg()=TripLegDto(seq=1,from=RoutePointDto("A",a),to=RoutePointDto("B",b),source="amap",geometryQuality="FULL",geometrySegments=listOf(RouteGeometrySegmentDto(listOf(a,b))))
    private fun item(offset:Double,id:String="poi")=AlongRoutePoiItem(id,"合成地点","FOOD","050000",CoordinateDto(22.0,113.005),0.0,listOf(RoutePositionDto(1,0,offset)),null,null,"amap",null)
    @Test fun preciseProjectionUsesMetersAlongRoadAndHidesPassedPlaces() {
        val ordered=AlongRoutePoiGeometry.order(listOf(item(100.0,"passed"),item(800.0,"ahead")),listOf(leg()),LocationFix(22.0,113.005,10f,1000,"synthetic"),1100)
        assertEquals(listOf("ahead"),ordered.rows.map {it.item.id});assertEquals("AHEAD",ordered.mode);assertTrue(ordered.rows.single().aheadMeters!!>200)
    }
    @Test fun staleApproximateOrMissingFixKeepsRouteOrderWithExplanation() {
        val rows=listOf(item(800.0,"later"),item(100.0,"first"))
        for(fix in listOf(null,LocationFix(22.0,113.005,100f,1000,"synthetic"),LocationFix(22.0,113.005,10f,1000,"synthetic"))) {
            val ordered=AlongRoutePoiGeometry.order(rows,listOf(leg()),fix,32_000)
            assertEquals(listOf("first","later"),ordered.rows.map {it.item.id});assertEquals("ROUTE_ORDER",ordered.mode);assertTrue(ordered.rows.all {it.aheadMeters==null})
        }
    }
    @Test fun partialGapNeverInventsWalkingDistanceAcrossMissingRoad() {
        val partial=leg().copy(geometryQuality="PARTIAL",gaps=listOf(RouteGeometryGapDto(a,b)))
        val ordered=AlongRoutePoiGeometry.order(listOf(item(800.0)),listOf(partial),LocationFix(22.0,113.005,10f,1000,"synthetic"),1100)
        assertEquals("ROUTE_ORDER",ordered.mode);assertEquals("GAP",ordered.reason);assertNull(ordered.rows.single().aheadMeters)
    }
    @Test fun crossingWithSeparatedRouteOccurrencesFallsBackInsteadOfChoosingBranch() {
        val points=listOf(CoordinateDto(21.999,112.999),CoordinateDto(22.001,113.001),CoordinateDto(22.001,112.999),CoordinateDto(21.999,113.001))
        val crossed=leg().copy(geometrySegments=listOf(RouteGeometrySegmentDto(points)))
        val ordered=AlongRoutePoiGeometry.order(listOf(item(100.0)),listOf(crossed),LocationFix(22.0,113.0,10f,1000,"synthetic"),1100)
        assertEquals("AMBIGUOUS",ordered.reason);assertEquals("ROUTE_ORDER",ordered.mode)
    }
    @Test fun invalidFullAndOutOfRangePositionDoNotBecomeDisplayGeometry() {
        assertTrue(AlongRoutePoiGeometry.trustedSegments(listOf(leg().copy(gaps=listOf(RouteGeometryGapDto(a,b))))).isEmpty())
        assertFalse(AlongRoutePoiGeometry.validPositions(item(100_000.0),listOf(leg())))
    }
    @Test fun lowZoomClustersAreIndependentAndCategoryFilterSplitsOnlyPoiGroups() {
        val first=item(100.0,"one");val other=first.copy(id="two",coord=CoordinateDto(first.coord.lat+0.00001,first.coord.lng),category="PARK")
        assertEquals(1,AlongRoutePoiClusters.group(listOf(first,other),12f).size)
        assertEquals(2,AlongRoutePoiClusters.group(listOf(first,other),16f).size)
        assertEquals(listOf("one"),AlongRoutePoiClusters.group(listOf(first),12f).single().ids)
    }
    @Test fun repeatedPartialSegmentsCannotReuseOneRenderedOccurrenceBeyondPointBudget() {
        val points=List(4096){CoordinateDto(22.0+it*0.0000001,113.0)}
        val partial=leg().copy(geometryQuality="PARTIAL",geometrySegments=List(5){RouteGeometrySegmentDto(points)})
        assertEquals(4,AlongRoutePoiGeometry.trustedSegments(listOf(partial)).size)
        assertFalse(AlongRoutePoiGeometry.validPositions(item(0.0).copy(positions=listOf(RoutePositionDto(1,4,0.0))),listOf(partial)))
    }
    @Test fun onlyQuotePreservingGeometryPublishesContextAndMetadataDoesNotResetRepairBudget()=runBlocking {
        val partial=leg().copy(geometryQuality="PARTIAL",routeId="synthetic-route",seconds=60,meters=100)
        val ref=AlongRouteContextDto("ctx","2:geometry","2099-01-01T00:00:00.000Z")
        var calls=0;val received=mutableListOf<AlongRouteContextDto>()
        val response=MapRouteResultDto(mode="WALK",seconds=60,meters=100,source="amap",geometryQuality="FULL",geometrySegments=partial.geometrySegments,routeId=partial.routeId,alongRouteContext=ref)
        val refresher=RouteGeometryRefresher({request->assertEquals("ctx",request.alongRouteContextId);calls++;response})
        val updated=refresher.refresh(listOf(partial),alongRouteContextId="ctx",onGeometryContext={received.add(it)})
        assertEquals("FULL",updated.legs.single().geometryQuality);assertEquals(1,received.size)
        refresher.refresh(listOf(partial),alongRouteContextId="ctx",onGeometryContext={received.add(it)});assertEquals(1,calls)
        var quoteContext=0
        val changed=RouteGeometryRefresher({response.copy(seconds=120)}).refresh(listOf(partial),alongRouteContextId="ctx",onGeometryContext={quoteContext++})
        assertEquals(0,quoteContext);assertEquals(60,changed.legs.single().seconds);assertTrue(changed.changed.containsKey(1))
    }
    @Test fun oversizedRejectedPartialSegmentIsNeverIteratedByPoiGeometry() {
        val invalid=object:AbstractList<CoordinateDto>() {
            override val size=4097
            override fun get(index:Int):CoordinateDto = throw AssertionError("Rejected oversized geometry must not be iterated")
        }
        val partial=leg().copy(geometryQuality="PARTIAL",geometrySegments=listOf(RouteGeometrySegmentDto(invalid),RouteGeometrySegmentDto(listOf(a,b))))
        assertEquals(1,AlongRoutePoiGeometry.trustedSegments(listOf(partial)).size)
    }
}
