package com.askway.app.planning

import com.askway.app.data.dto.*
import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test

class RouteStopEditStateTest {
    private fun stops() = listOf(
        RouteStopDto("o","ORIGIN","起点",CoordinateDto(22.0,113.0),source="MAP_PICK"),
        RouteStopDto("w1","WAYPOINT","停留",CoordinateDto(22.1,113.1),source="MY_LOCATION",stayMinutes=15,note="备注"),
        RouteStopDto("w2","WAYPOINT","路过",CoordinateDto(22.2,113.2),source="POI_SEARCH"),
        RouteStopDto("d","DESTINATION","终点",CoordinateDto(22.3,113.3)))
    private fun editor(current: () -> Boolean = { true }) = RouteStopEditState("scope","pref",stops(),current)
    private val replacement = PointCandidate("新点",CoordinateDto(22.5,113.5),"MAP_PICK")
    @Test fun replacePreservesStableIdentityRoleStayAndNote() {
        val s=editor(); s.select("w1"); val token=s.beginSelection()!!
        assertTrue(s.offer(token,replacement)); assertEquals("停留",s.stops[1].name)
        assertTrue(s.confirmCandidate()); assertEquals("新点",s.stops[1].name)
        assertEquals("w1",s.stops[1].stopId); assertEquals("WAYPOINT",s.stops[1].role)
        assertEquals(15,s.stops[1].stayMinutes); assertEquals("备注",s.stops[1].note)
        assertEquals(stops().first(),s.stops.first()); assertEquals(stops().last(),s.stops.last())
    }
    @Test fun reorderMovesOnlyWaypointsAndInvalidatesOldCandidate() {
        val s=editor(); s.select("w2"); val old=s.beginSelection()!!
        assertTrue(s.move("w2",1)); assertEquals(listOf("o","w2","w1","d"),s.stops.map { it.stopId })
        assertFalse(s.offer(old,replacement)); assertFalse(s.move("o",2)); assertFalse(s.move("w1",0))
        assertEquals(15,s.stops[2].stayMinutes)
    }
    @Test fun deletionTargetSwitchAndSameQuerySequenceRejectLateResults() {
        val s=editor(); s.select("w1"); val removed=s.beginSelection()!!; assertTrue(s.remove("w1"))
        assertFalse(s.offer(removed,replacement)); s.select("w2"); val first=s.beginSelection()!!
        val second=s.beginSelection()!!; assertFalse(s.offer(first,replacement)); assertTrue(s.offer(second,replacement))
        s.select("o"); assertFalse(s.confirmCandidate()); assertFalse(s.remove("o")); assertFalse(s.remove("d"))
    }
    @Test fun maximumFiveWaypointsAndManualEditsKeepSourceRules() {
        val s=editor(); repeat(3) { assertNotNull(s.addWaypoint()) }; assertNull(s.addWaypoint())
        assertTrue(s.editFacts("w1","改名",CoordinateDto(22.1,113.1),25,"新备注"))
        assertEquals("MY_LOCATION",s.stops.first { it.stopId=="w1" }.source)
        assertTrue(s.editFacts("w1","改名",CoordinateDto(22.9,113.9),25,"新备注"))
        assertEquals("USER_TEXT",s.stops.first { it.stopId=="w1" }.source)
    }
    @Test fun cancelDoesNotWriteAndFailureRetainsWholeDraft() = runBlocking {
        var writes=0; val cancelled=editor(); cancelled.close()
        assertFalse(cancelled.apply { writes++; PlanningOutcome.Data(Unit) }); assertEquals(0,writes)
        val failed=editor(); failed.select("w1"); failed.offer(failed.beginSelection()!!,replacement); failed.confirmCandidate()
        assertFalse(failed.apply { writes++; assertEquals(4,it.size); PlanningOutcome.Failure(null,"失败",uncertain=true) })
        assertTrue(failed.open); assertEquals("新点",failed.stops[1].name); assertEquals(1,writes)
    }
    @Test fun applyFencesScopeAndDuplicateClickAndLateCompletion() = runBlocking {
        var current=true; val s=editor { current }; val release=CompletableDeferred<Unit>(); var writes=0
        val pending=async { s.apply { writes++; release.await(); PlanningOutcome.Data(Unit) } }; yield()
        assertFalse(s.apply { writes++; PlanningOutcome.Data(Unit) }); current=false; release.complete(Unit)
        assertFalse(pending.await()); assertEquals(1,writes); assertTrue(s.open)
    }
    @Test fun uncertainWriteCanBeReconciledWithoutLosingDraftOrSubmittingAgain() = runBlocking {
        val s=editor(); var writes=0; var reads=0
        s.select("w1"); s.offer(s.beginSelection()!!,replacement); s.confirmCandidate()
        assertFalse(s.apply { writes++; PlanningOutcome.Failure(null,"待核对",uncertain=true) })
        assertTrue(s.reconcile { reads++; PlanningOutcome.Data(Unit) })
        assertEquals(1,writes); assertEquals(1,reads); assertTrue(s.open); assertEquals("新点",s.stops[1].name)
    }
}
