package com.askway.app.trip

import com.askway.app.data.dto.SummaryDto
import com.askway.app.map.MapScene
import org.junit.Assert.*
import org.junit.Test

class ExecutionRefreshTest {
    private fun spot(id: String="a1") = Spot(id,1,"s1","原名称",22.2,113.5,300.0,20,
        null,null,0,0,"WALK","原因","讲解","",true,"")
    private fun snapshot(value: Spot) = TripSnapshot("v1",1,"READ",SummaryDto(),listOf(value),"",1,"u1")
    private class Marker(var spot: Spot) : MapScene.Marker {
        var selected = false
        var removed = false
        override fun update(spot: Spot) { this.spot=spot }
        override fun remove() { removed=true }
    }
    private class Surface : MapScene.Surface {
        val markers=mutableListOf<Marker>()
        var fitCount=0
        var line: List<Spot> = emptyList()
        // The camera can be panned independently after the initial fit.
        var camera="user viewport"
        override fun add(spot: Spot): MapScene.Marker = Marker(spot).also { markers.add(it) }
        override fun route(spots: List<Spot>) { line=spots }
        override fun fit(spots: List<Spot>) { fitCount++; camera="initial fit" }
    }
    @Test fun updatingRouteRetainsMarkerSelectionAndCamera() {
        val surface=Surface(); val scene=MapScene(surface)
        val first=spot(); val second=spot("a2").copy(seq=2,lat=22.25)
        scene.sync(listOf(first,second))
        assertEquals(2,surface.markers.size)
        val selected=surface.markers.first().apply { this.selected=true }
        surface.camera="user viewport"
        scene.sync(listOf(first.copy(name="修正名称",lat=22.3),second))
        assertSame(selected,surface.markers.first())
        assertEquals("修正名称",selected.spot.name)
        assertEquals(22.3,selected.spot.lat,0.0)
        assertTrue(selected.selected); assertFalse(selected.removed)
        assertEquals("user viewport",surface.camera)
        assertEquals(1,surface.fitCount)
        assertEquals(22.3,surface.line.first().lat,0.0)
    }
    @Test fun losingOneCoordinateRemovesOnlyThatMarkerWithoutRefitting() {
        val surface=Surface(); val scene=MapScene(surface)
        scene.sync(listOf(spot(),spot("a2").copy(seq=2)))
        val first=surface.markers.first(); val second=surface.markers.last()
        scene.sync(listOf(spot().copy(lat=Double.NaN),spot("a2").copy(seq=2)))
        assertTrue(first.removed); assertFalse(second.removed)
        assertEquals(listOf("a2"),surface.line.map { it.activityId })
        assertEquals(1,surface.fitCount)
    }
    @Test fun sameVersionGeometryRefreshUpdatesMapPlayerAndResetsObservationStreak() {
        val original=spot(); val updated=original.copy(lat=22.3,name="修正名称",triggerRadiusMeters=125.0)
        var rendered=listOf(original); var playing: Spot?=original; var reset=0
        ExecutionRefresh.apply(snapshot(original),snapshot(updated),original,
            { rendered=it },{ playing=it },{ reset++ })
        assertEquals(22.3,rendered.single().lat,0.0)
        assertEquals("修正名称",playing?.name)
        assertEquals(original.activityId,playing?.activityId)
        assertEquals(1,reset)
        reset=0
        ExecutionRefresh.apply(snapshot(original),snapshot(original.copy(triggerRadiusMeters=90.0)),original,
            {},{},{ reset++ })
        assertEquals("A radius-only correction also invalidates old consecutive hits",1,reset)
    }
    @Test fun nameOnlyRefreshKeepsConsecutiveLocationEvidenceButUpdatesBothLabels() {
        val original=spot(); val updated=original.copy(name="修正名称")
        var rendered=listOf(original); var playing: Spot?=original; var reset=0
        ExecutionRefresh.apply(snapshot(original),snapshot(updated),original,
            { rendered=it },{ playing=it },{ reset++ })
        assertEquals("修正名称",rendered.single().name)
        assertEquals("修正名称",playing?.name)
        assertEquals(0,reset)
    }
}
