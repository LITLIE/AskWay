package com.askway.app.map

import com.askway.app.data.dto.TripLegDto
import com.google.gson.Gson
import org.junit.Assert.*
import org.junit.Test

/** Hand-authored gap fixtures; no provider coordinates are synthesized by production code. */
class RouteQualityTest {
    private fun leg(extra: String) = Gson().fromJson("""{
      "seq":1,"mode":"WALK","seconds":120,"meters":100,"source":"amap",
      "from":{"name":"甲","coord":{"lat":22.2,"lng":113.5}},
      "to":{"name":"乙","coord":{"lat":22.4,"lng":113.7}},$extra
    }""", TripLegDto::class.java)

    @Test fun legacyPolylineWithoutQualityNeverBecomesSolid() {
        val route = MapRouteGeometry.build(listOf(leg(""""polyline":"113.5,22.2;113.7,22.4"""")), emptyList())
        assertEquals(0,route.roadCount)
        assertFalse(route.paths.single().road)
    }

    @Test fun noneQualityNeverTrustsACompatibilityPolyline() {
        val route = MapRouteGeometry.build(listOf(leg(""""geometryQuality":"NONE","polyline":"113.5,22.2;113.7,22.4"""")),emptyList())
        assertEquals(0,route.roadCount)
    }

    @Test fun fullQualityRendersProviderSegmentVertices() {
        val route = MapRouteGeometry.build(listOf(leg(""""geometryQuality":"FULL","geometrySegments":[{"points":[{"lat":22.2,"lng":113.5},{"lat":22.3,"lng":113.6},{"lat":22.4,"lng":113.7}],"stepIndexes":[0]}]""")),emptyList())
        assertEquals(1,route.roadCount)
        assertEquals(listOf(MapPoint(22.2,113.5),MapPoint(22.3,113.6),MapPoint(22.4,113.7)),route.paths.single().points)
    }

    @Test fun partialQualityKeepsDisconnectedProviderSegmentsAndDashedGap() {
        val route = MapRouteGeometry.build(listOf(leg(""""geometryQuality":"PARTIAL","geometrySegments":[
          {"points":[{"lat":22.2,"lng":113.5},{"lat":22.21,"lng":113.51}],"stepIndexes":[0]},
          {"points":[{"lat":22.39,"lng":113.69},{"lat":22.4,"lng":113.7}],"stepIndexes":[2]}],
          "gaps":[{"from":{"lat":22.21,"lng":113.51},"to":{"lat":22.39,"lng":113.69},"reason":"MISSING_POLYLINE","stepIndex":1}]""")),emptyList())
        assertEquals(2,route.roadCount)
        assertEquals(1,route.schematicCount)
        assertEquals(listOf(MapPoint(22.21,113.51),MapPoint(22.39,113.69)),route.paths.single { !it.road }.points)
    }

    @Test fun unknownDrivingFareIsNeverReportedAsZero() {
        assertNull(leg(""""fare":{"scope":"PER_GROUP","source":"amap","state":"UNKNOWN"}""").fare?.amount)
    }
    @Test fun estimatedFullGeometryCannotBePaintedAsRoad() {
        val value=leg(""""geometryQuality":"FULL","geometrySegments":[{"points":[{"lat":22.2,"lng":113.5},{"lat":22.4,"lng":113.7}],"stepIndexes":[0]}]""").copy(source="estimate")
        assertEquals(0,MapRouteGeometry.build(listOf(value),emptyList()).roadCount)
    }
    @Test fun corruptMiddleCoordinateCannotBridgeTwoValidVertices() {
        val value=leg(""""geometryQuality":"FULL","geometrySegments":[{"points":[{"lat":22.2,"lng":113.5},{"lat":91,"lng":113.6},{"lat":22.4,"lng":113.7}],"stepIndexes":[0]}]""")
        val route=MapRouteGeometry.build(listOf(value),emptyList())
        assertEquals(0,route.roadCount)
        assertEquals("PARSE_FAILED",route.qualities.single().reason)
    }
    @Test fun offlineRetainsStopsButNeverDrawsAnyProviderOrSchematicPath() {
        val value=leg(""""geometryQuality":"FULL","polyline":"113.5,22.2;113.7,22.4"""")
        val route=MapRouteGeometry.build(listOf(value),emptyList(),offline=true)
        assertTrue(route.paths.isEmpty())
        assertEquals("OFFLINE_GEOMETRY",route.qualities.single().reason)
        assertTrue(com.askway.app.trip.RouteDetails.geometryStatus(value,offline=true).contains("离线无路线几何"))
    }
    @Test fun maneuverPointComesFromTheIndexedProviderStepStart() {
        val value=leg(""""geometryQuality":"FULL","geometrySegments":[{"points":[{"lat":22.2,"lng":113.5},{"lat":22.4,"lng":113.7}],"stepIndexes":[0]}],
            "steps":[{"instruction":"左转沿海滨路行驶100米","roadName":"海滨路","maneuver":"LEFT","distanceMeters":100,"durationSeconds":120}]""")
        val turn=MapRouteGeometry.build(listOf(value),emptyList()).turnPoints.single()
        assertEquals(MapPoint(22.2,113.5),turn.point)
        assertEquals("左转沿海滨路行驶100米",turn.step.instruction)
        assertEquals("海滨路",turn.step.roadName)
    }
    @Test fun aGapWithinOneStepCannotInventDuplicateManeuverStarts() {
        val value=leg(""""geometryQuality":"PARTIAL","geometrySegments":[
          {"points":[{"lat":22.2,"lng":113.5},{"lat":22.21,"lng":113.51}],"stepIndexes":[0]},
          {"points":[{"lat":22.39,"lng":113.69},{"lat":22.4,"lng":113.7}],"stepIndexes":[0]}],
          "gaps":[{"from":{"lat":22.21,"lng":113.51},"to":{"lat":22.39,"lng":113.69},"reason":"INVALID_COORDINATE","stepIndex":0}],
          "steps":[{"instruction":"左转沿海滨路行驶100米","roadName":"海滨路","maneuver":"LEFT","distanceMeters":100,"durationSeconds":120}]""")
        val route=MapRouteGeometry.build(listOf(value),emptyList())
        assertEquals(2,route.roadCount)
        assertTrue(route.turnPoints.isEmpty())
    }
}
