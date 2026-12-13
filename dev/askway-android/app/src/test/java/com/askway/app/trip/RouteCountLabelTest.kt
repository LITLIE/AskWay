package com.askway.app.trip

import com.askway.app.data.dto.*
import org.junit.Assert.*
import org.junit.Test

class RouteCountLabelTest {
    @Test fun discoveryThreeAnchorsWithStopsButNoActivitiesStillShowsThreeRoutePoints(){
        val stops=listOf(RouteStopDto("a","ORIGIN",stayMinutes=20),RouteStopDto("b","WAYPOINT",stayMinutes=40),RouteStopDto("c","DESTINATION",stayMinutes=30))
        assertEquals("3 个路线点",RouteCountLabel.describe(RouteCountLabel.routePoints(stops),0))
        assertFalse(RouteCountLabel.noActivityProgress(3).contains("0 / 0"))
    }
    @Test fun anchorsAndActivitiesAreSeparateCountsNeverSummed(){
        assertEquals("3 个路线点 · 2 项游览活动",RouteCountLabel.describe(3,2))
        assertEquals("2 项游览活动",RouteCountLabel.describe(null,2))
    }
    @Test fun foreignZeroStayPointsAreStillAnchorsNotInventedAttractionVisits(){
        val stops=listOf(RouteStopDto("a","ORIGIN",source="MAP_PICK",stayMinutes=0),RouteStopDto("b","DESTINATION",source="USER_TEXT",stayMinutes=0))
        assertEquals("2 个路线点",RouteCountLabel.describe(RouteCountLabel.routePoints(stops),0))
        assertTrue(stops.all{it.visitLabel=="仅经过"&&it.attractionId==null})
    }
    @Test fun unloadedSavedPureAnchorVersionGetsItsOwnSnapshotCount(){
        val old=TripVersionDto("v1","u",1,summary=SummaryDto(spotCount=0),confirmedPrefSnapshot=mapOf("routeStops" to listOf(mapOf("stopId" to "a","role" to "ORIGIN"),mapOf("stopId" to "b","role" to "DESTINATION"))))
        val newer=old.copy(versionId="v2",versionNo=2,confirmedPrefSnapshot=mapOf("routeStops" to listOf(mapOf("stopId" to "a","role" to "ORIGIN"),mapOf("stopId" to "b","role" to "WAYPOINT"),mapOf("stopId" to "c","role" to "DESTINATION"))))
        val revisions=JourneyGrouping.merge(listOf(JourneyDto("j","旅行",versions=listOf(old,newer))),emptyList(),null,"u").single().versions
        assertEquals(listOf(3,2),revisions.map{it.routePointCount})
        assertEquals("3 个路线点",RouteCountLabel.describe(revisions.first().routePointCount,0))
    }
    @Test fun absentLegacyFactsDoNotPretendThereAreZeroPlaces(){
        assertEquals("地点数量待打开确认",RouteCountLabel.describe(null,0))
        assertNull(RouteCountLabel.savedRoutePoints(TripVersionDto(confirmedPrefSnapshot=mapOf("routeStops" to listOf("bad","data")))))
    }
}
