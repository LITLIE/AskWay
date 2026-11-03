package com.askway.app.map

import com.askway.app.data.dto.*
import com.askway.app.trip.Spot
import org.junit.Assert.*
import org.junit.Test

class MapRouteGeometryTest {
    private fun spot(id: String, seq: Int, lat: Double = 22.2, lng: Double = 113.5) = Spot(id,seq,id,id,lat,lng,0.0,0,null,null,0,0,"WALK","","","",true,"")
    private fun leg(source: String = "amap", line: String? = "113.5,22.2;113.6,22.3;113.7,22.4", mode: String = "WALK") = TripLegDto(
        from=RoutePointDto("a",CoordinateDto(22.2,113.5),"a"), to=RoutePointDto("b",CoordinateDto(22.4,113.7),"b"),source=source,polyline=line,mode=mode,geometryQuality="FULL",
        geometrySegments=line?.let { listOf(RouteGeometrySegmentDto(it.split(';').map { token -> val pair=token.split(','); CoordinateDto(pair.getOrNull(1)?.toDoubleOrNull() ?: Double.NaN,pair.getOrNull(0)?.toDoubleOrNull() ?: Double.NaN) },listOf(0))) }.orEmpty())
    @Test fun roadsUseIntermediateVerticesInLngLatOrder() {
        val route=MapRouteGeometry.build(listOf(leg()),emptyList())
        assertEquals(listOf(MapPoint(22.2,113.5),MapPoint(22.3,113.6),MapPoint(22.4,113.7)),route.paths.single().points)
        assertTrue(route.paths.single().road)
    }
    @Test fun estimatesAndMissingProviderGeometryAreDashed() {
        for (value in listOf(leg("estimate"),leg(line=null))) {
            val path=MapRouteGeometry.build(listOf(value),emptyList()).paths.single()
            assertFalse(path.road); assertEquals(2,path.points.size)
        }
    }
    @Test fun malformedMiddleVertexRejectsWholeRoadInsteadOfBridging() {
        for (line in listOf("113.5,22.2;bad;113.7,22.4","113.5,22.2;181,22.3;113.7,22.4","113.5,22.2;NaN,22.3;113.7,22.4","113.5,22.2;;113.7,22.4")) {
            val route=MapRouteGeometry.build(listOf(leg(line=line)),emptyList())
            assertFalse(route.paths.single().road); assertEquals(1,route.rejectedLegs)
        }
    }
    @Test fun oversizedGeometryIsRejectedWithoutAllocatingAnEntireRoad() {
        val route=MapRouteGeometry.build(listOf(leg(line=List(20_000) { "113.5,22.2" }.joinToString(";"))),emptyList())
        assertEquals(0,route.roadCount); assertEquals(1,route.rejectedLegs)
    }
    @Test fun invalidMiddleStopCannotConnectNonAdjacentStops() {
        val route=MapRouteGeometry.build(emptyList(),listOf(spot("a",1),spot("missing",2,Double.NaN),spot("c",3,22.4,113.7)))
        assertTrue(route.paths.isEmpty())
        assertTrue(MapRouteGeometry.build(emptyList(),listOf(spot("a",1),spot("c",3,22.4,113.7))).paths.isEmpty())
    }
    @Test fun cameraIncludesActualRoadBoundsAndDeduplicatesCoordinates() {
        val route=MapRouteGeometry.build(listOf(leg(line="113.5,22.2;114.2,22.8;113.7,22.4")),emptyList())
        val points=MapRouteGeometry.cameraPoints(route,listOf(spot("a",1),spot("duplicate",2),spot("invalid",3,Double.NaN)))
        assertTrue(points.contains(MapPoint(22.8,114.2)))
        assertEquals(1,points.count { it == MapPoint(22.2,113.5) })
        assertTrue(MapRouteGeometry.cameraPoints(MapRoute(emptyList()),emptyList()).isEmpty())
    }
    @Test fun coincidentEndpointsAndDuplicateRoadPointsDoNotCreateInvalidBounds() {
        val route=MapRouteGeometry.build(listOf(leg(line="113.5,22.2;113.5,22.2")),emptyList())
        assertEquals(0,route.roadCount)
        assertEquals(listOf(MapPoint(22.2,113.5)),MapRouteGeometry.cameraPoints(MapRoute(emptyList()),listOf(spot("a",1),spot("b",2))))
    }
    @Test fun modesArePreservedIndependentlyPerLeg() {
        assertEquals(listOf("WALK","BIKE","BUS"),MapRouteGeometry.build(listOf(leg(mode="WALK"),leg(mode="BIKE"),leg(mode="BUS")),emptyList()).paths.map { it.mode })
    }
}
