package com.askway.app.map

import com.askway.app.data.dto.*
import com.askway.app.trip.Spot
import org.junit.Assert.*
import org.junit.Test

class MapSceneGeometryTest {
    private fun spot() = Spot("a",1,"a","a",22.2,113.5,0.0,0,null,null,0,0,"WALK","","","",true,"")
    private fun leg(line: String) = TripLegDto(from=RoutePointDto("a",CoordinateDto(22.2,113.5)),to=RoutePointDto("b",CoordinateDto(22.4,113.7)),source="amap",polyline=line,geometryQuality="FULL",
        geometrySegments=listOf(RouteGeometrySegmentDto(line.split(';').map { token -> val pair=token.split(','); CoordinateDto(pair[1].toDouble(),pair[0].toDouble()) },listOf(0))))
    private class Surface : MapScene.Surface {
        var road: MapRoute? = null
        var routeUpdates = 0
        var fit = emptyList<MapPoint>()
        var fitCount = 0
        var markerAdds = 0
        override fun add(spot: Spot): MapScene.Marker { markerAdds++; return object: MapScene.Marker {
            override fun update(spot: Spot) {}
            override fun remove() {}
        } }
        override fun route(spots: List<Spot>) {}
        override fun fit(spots: List<Spot>) {}
        override fun paths(route: MapRoute) { road=route; routeUpdates++ }
        override fun fitPoints(points: List<MapPoint>, spots: List<Spot>) { fit=points; fitCount++ }
    }
    @Test fun sameMarkersWithNewRoadRedrawWithoutChangingCameraOrMarkers() {
        val surface=Surface(); val scene=MapScene(surface)
        scene.sync(listOf(spot()),listOf(leg("113.5,22.2;113.6,22.3;113.7,22.4")))
        scene.sync(listOf(spot()),listOf(leg("113.5,22.2;114.1,22.9;113.7,22.4")))
        assertEquals(2,surface.routeUpdates); assertEquals(1,surface.markerAdds); assertEquals(1,surface.fitCount)
        assertTrue(surface.road!!.paths.single().points.contains(MapPoint(22.9,114.1)))
    }
    @Test fun explicitNewPlanFitUsesActualRoadExtentsButMetadataOnlyRefreshDoesNotFit() {
        val surface=Surface(); val scene=MapScene(surface); val legs=listOf(leg("113.5,22.2;114.1,22.9;113.7,22.4"))
        scene.sync(listOf(spot()),legs)
        assertTrue(surface.fit.contains(MapPoint(22.9,114.1)))
        scene.sync(listOf(spot().copy(name="renamed")),legs); assertEquals(1,surface.fitCount)
        scene.sync(listOf(spot()),legs,refit=true); assertEquals(2,surface.fitCount)
    }
    @Test fun emptyAndInvalidScenesNeverAskCameraToFitAndClearingRemovesRoad() {
        val surface=Surface(); val scene=MapScene(surface)
        scene.sync(emptyList()); scene.sync(listOf(spot().copy(lat=Double.NaN)))
        assertEquals(0,surface.fitCount)
        scene.sync(listOf(spot()),listOf(leg("113.5,22.2;113.7,22.4")))
        scene.sync(emptyList()); assertTrue(surface.road!!.paths.isEmpty())
    }
    @Test fun restoringBeforeFirstRouteFitStillFitsTheRouteWhenItArrives() {
        val loadingScene = MapScene(Surface())
        loadingScene.sync(emptyList())
        val restoredSurface = Surface()
        val restoredScene = MapScene(restoredSurface, initialFit = !loadingScene.hasViewport)
        restoredScene.sync(listOf(spot()), listOf(leg("113.5,22.2;114.1,22.9;113.7,22.4")))
        assertEquals(1, restoredSurface.fitCount)
        assertTrue(restoredSurface.fit.contains(MapPoint(22.9,114.1)))
    }
    @Test fun restoringAnEstablishedViewportPreservesItWithoutFittingAgain() {
        val originalScene = MapScene(Surface())
        originalScene.sync(listOf(spot()))
        val restoredSurface = Surface()
        val restoredScene = MapScene(restoredSurface, initialFit = !originalScene.hasViewport)
        restoredScene.sync(listOf(spot()), listOf(leg("113.5,22.2;114.1,22.9;113.7,22.4")))
        assertEquals(0, restoredSurface.fitCount)
        assertTrue(restoredSurface.road!!.paths.single().points.contains(MapPoint(22.9,114.1)))
    }
}
