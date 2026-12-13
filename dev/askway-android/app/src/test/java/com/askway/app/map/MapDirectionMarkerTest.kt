package com.askway.app.map

import com.askway.app.data.dto.*
import org.junit.Assert.*
import org.junit.Test

/** Geographic road direction, independent of screen-up and the relative maneuver glyph. */
class MapDirectionMarkerTest {
    private val origin=CoordinateDto(22.2,113.5)
    private fun quote(points:List<CoordinateDto>,action:String="RIGHT",indexes:List<Int> = listOf(0))=TripLegDto(
        seq=1,from=RoutePointDto("起点",points.first()),to=RoutePointDto("终点",points.last()),mode="DRIVE",source="amap",
        geometryQuality="FULL",geometrySegments=listOf(RouteGeometrySegmentDto(points,indexes)),
        steps=listOf(RouteStepDto(maneuver=action),RouteStepDto(maneuver="LEFT")))
    private fun rotation(leg:TripLegDto)=MapRouteGeometry.build(listOf(leg),emptyList()).turnPoints.single().rotationDegrees ?: Float.NaN

    @Test fun arrowUsesRoadHeadingForAllCardinalTravelDirections() {
        val cases=listOf(
            Triple("RIGHT",CoordinateDto(22.2001,113.5),0f),
            Triple("KEEP_RIGHT",CoordinateDto(22.2,113.5001),270f),
            Triple("LEFT",CoordinateDto(22.2,113.4999),90f),
            Triple("UTURN",CoordinateDto(22.1999,113.5),180f))
        for((action,to,want) in cases)assertEquals(action,want,rotation(quote(listOf(origin,to),action)),0.01f)
    }
    @Test fun reversingRoadReversesItsDirectionArrow() {
        val east=CoordinateDto(22.2,113.5001)
        assertEquals(270f,rotation(quote(listOf(origin,east))),0.01f)
        assertEquals(90f,rotation(quote(listOf(east,origin))),0.01f)
    }
    @Test fun repeatedStartingVertexDoesNotProduceAnUnknownHeading() {
        assertEquals(270f,rotation(quote(listOf(origin,origin,CoordinateDto(22.2,113.5001)))),0.01f)
    }
    @Test fun eachStepKeepsItsOwnLocationAndOutgoingDirection() {
        val corner=CoordinateDto(22.2,113.5001);val south=CoordinateDto(22.1999,113.5001)
        val leg=quote(listOf(origin,corner)).copy(geometrySegments=listOf(
            RouteGeometrySegmentDto(listOf(origin,corner),listOf(0)),RouteGeometrySegmentDto(listOf(corner,south),listOf(1))))
        val turns=MapRouteGeometry.build(listOf(leg),emptyList()).turnPoints
        assertEquals(2,turns.size);assertEquals(MapPoint(corner.lat,corner.lng),turns[1].point)
        assertEquals(270f,turns[0].rotationDegrees ?: Float.NaN,0.01f)
        assertEquals(180f,turns[1].rotationDegrees ?: Float.NaN,0.01f)
    }
    @Test fun mergedStepIndexesCannotInventOneSpecificTurnLocation() {
        assertTrue(MapRouteGeometry.build(listOf(quote(listOf(origin,CoordinateDto(22.2,113.5001)),indexes=listOf(0,1))),emptyList()).turnPoints.isEmpty())
    }
    @Test fun estimatedOfflineAndGappedGeometryDoNotGainRoadDirectionMarkers() {
        val road=quote(listOf(origin,CoordinateDto(22.2,113.5001)))
        assertTrue(MapRouteGeometry.build(listOf(road.copy(source="estimate")),emptyList()).turnPoints.isEmpty())
        assertTrue(MapRouteGeometry.build(listOf(road),emptyList(),offline=true).turnPoints.isEmpty())
        val gap=RouteGeometryGapDto(origin,CoordinateDto(22.2,113.5001),stepIndex=0)
        assertTrue(MapRouteGeometry.build(listOf(road.copy(geometryQuality="PARTIAL",gaps=listOf(gap))),emptyList()).turnPoints.isEmpty())
    }
    @Test fun unknownActionDoesNotBecomeAnAuthoritativeTurn() {
        assertTrue(MapRouteGeometry.build(listOf(quote(listOf(origin,CoordinateDto(22.2,113.5001)),"UNKNOWN")),emptyList()).turnPoints.isEmpty())
    }
}
