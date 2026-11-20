package com.askway.app.planning

import com.askway.app.data.dto.*
import com.askway.app.testing.ManualCallbackScheduler
import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test

class RouteStopInputControllerTest {
    private class Session(scope: CoroutineScope,call: (suspend (PlaceSearchRequest)->ApiResponse<PlaceSearchDto>)?=null) {
        var now=0L; var composing=false; var keyword="海边"; var queries=0
        val editor=RouteStopEditState("scope","pref",listOf(
            RouteStopDto("o","ORIGIN","起点",CoordinateDto(22.0,113.0)),RouteStopDto("d","DESTINATION","终点",CoordinateDto(22.1,113.1)))) { true }
        val scheduler=ManualCallbackScheduler { now }
        val search=PlaceSearchController(scope,editor,PlaceSearchRepository { body ->
            queries++; call?.invoke(body) ?: ApiResponse(code=0,data=PlaceSearchDto(searchStatus="ONLINE"))
        }) {}
        val input=RouteStopInputController(editor,search,scheduler,{keyword},{composing})
        fun elapse(millis: Long) { now+=millis; scheduler.runDue() }
    }
    @Test fun pendingSearchCannotClearExplicitMyLocationCandidate() = runBlocking {
        val s=Session(this); s.input.query()
        assertTrue(s.input.offer(PointCandidate("我的位置",CoordinateDto(22.2,113.2),"MY_LOCATION")))
        s.elapse(300); s.scheduler.deliverEvenIfCancelled(0); yield()
        assertEquals("MY_LOCATION",s.editor.candidate?.source); assertEquals(0,s.queries); assertTrue(s.editor.confirmCandidate())
    }
    @Test fun pendingSearchCannotInvalidateLibraryManualMapOrStayTicket() = runBlocking {
        for(source in listOf("LIBRARY","USER_TEXT","MAP_PICK","STAY")) {
            val s=Session(this); s.input.query(); val ticket=s.input.beginAcquisition()!!
            s.elapse(300); s.scheduler.deliverEvenIfCancelled(0); yield()
            assertTrue("acquisition ticket must survive its superseded search: $source",s.editor.accepts(ticket))
            if(source=="STAY") assertTrue(s.editor.editFacts("o","起点",CoordinateDto(22.0,113.0),15,"备注"))
            else assertTrue(s.editor.offer(ticket,PointCandidate("选定位置",CoordinateDto(22.2,113.2),source,if(source=="LIBRARY") "owned" else null)))
            assertEquals(0,s.queries)
        }
    }
    @Test fun compositionPollingCannotReturnAfterSwitchingToExplicitSource() = runBlocking {
        val s=Session(this); s.composing=true; s.input.query(); s.elapse(300)
        assertEquals(0,s.queries)
        s.input.offer(PointCandidate("我的位置",CoordinateDto(22.2,113.2),"MY_LOCATION")); s.composing=false
        s.elapse(300); s.scheduler.deliverEvenIfCancelled(1); yield()
        assertEquals("我的位置",s.editor.candidate?.name); assertEquals(0,s.queries)
    }
    @Test fun newInputDebouncesAndClosedOrCancelledDispatchCannotCreateIdentity() = runBlocking {
        val s=Session(this); s.input.query(); s.elapse(100); s.keyword="新词"; s.input.query()
        s.elapse(200); yield(); assertEquals(0,s.queries)
        s.elapse(100); yield(); assertEquals(1,s.queries)
        s.input.query(); s.input.cancel(); s.elapse(300); s.scheduler.deliverEvenIfCancelled(2); yield(); assertEquals(1,s.queries)
    }
    @Test fun sourceSwitchCancelsActiveSearchAndLateNetworkCannotReplaceCandidate() = runBlocking {
        val release=CompletableDeferred<Unit>()
        val s=Session(this) { withContext(NonCancellable) { release.await() }; ApiResponse(code=0,data=PlaceSearchDto(searchStatus="ONLINE")) }
        s.input.query(immediate=true); yield(); assertEquals(1,s.queries)
        assertTrue(s.input.offer(PointCandidate("手选点",CoordinateDto(22.2,113.2),"MAP_PICK")))
        release.complete(Unit); yield()
        assertEquals("手选点",s.editor.candidate?.name); assertEquals("IDLE",s.search.state.status)
    }
}
