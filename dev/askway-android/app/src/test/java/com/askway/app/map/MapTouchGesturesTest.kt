package com.askway.app.map

import org.junit.Assert.*
import org.junit.Test

class MapTouchGesturesTest {
    private class HostGesturePath {
        val follow=MapFollowState().apply { event(MapFollowState.Event.ENABLE_FOLLOW) }
        val touches=MapTouchGestures(8f,100f,300,500)
        fun native(action: MapTouchGestures.Action,x: Float=10f,y: Float=10f,time: Long=100,pointers: Int=1) {
            if(touches.onTouch(action,x,y,time,pointers)) follow.event(MapFollowState.Event.USER_GESTURE)
        }
    }
    @Test fun stationaryDoubleTapExitsFollowBeforeNextFix() {
        val host=HostGesturePath()
        host.native(MapTouchGestures.Action.DOWN,time=100); host.native(MapTouchGestures.Action.UP,time=120)
        assertTrue(host.follow.following)
        host.native(MapTouchGestures.Action.DOWN,time=250)
        assertFalse(host.follow.following); assertFalse(host.follow.event(MapFollowState.Event.FIX))
    }
    @Test fun realDragSamplesExitFollow() {
        val host=HostGesturePath(); host.native(MapTouchGestures.Action.DOWN)
        host.native(MapTouchGestures.Action.MOVE,x=30f,time=110)
        assertFalse(host.follow.following)
    }
    @Test fun twoPointersForPinchOrRotationExitFollowEvenWithoutTranslation() {
        for(action in listOf(MapTouchGestures.Action.POINTER_DOWN,MapTouchGestures.Action.MOVE)) {
            val host=HostGesturePath(); host.native(MapTouchGestures.Action.DOWN)
            host.native(action,time=110,pointers=2); assertFalse(host.follow.following)
        }
    }
    @Test fun isolatedTapsLongPressAndProgrammaticCameraDoNotExitFollow() {
        val host=HostGesturePath()
        host.native(MapTouchGestures.Action.DOWN,time=100); host.native(MapTouchGestures.Action.UP,time=120)
        host.native(MapTouchGestures.Action.DOWN,time=500); host.native(MapTouchGestures.Action.UP,time=520)
        host.native(MapTouchGestures.Action.DOWN,x=500f,time=600); host.native(MapTouchGestures.Action.UP,x=500f,time=1200)
        host.native(MapTouchGestures.Action.DOWN,x=500f,time=1300)
        host.follow.event(MapFollowState.Event.PROGRAM_CAMERA)
        assertTrue(host.follow.following)
    }
    @Test fun pausedOrCancelledTouchHistoryCannotFormDoubleTapAfterReturn() {
        for(cancel in listOf(true,false)) {
            val host=HostGesturePath(); host.native(MapTouchGestures.Action.DOWN,time=100); host.native(MapTouchGestures.Action.UP,time=120)
            if(cancel) host.native(MapTouchGestures.Action.CANCEL,time=125) else host.touches.reset()
            host.native(MapTouchGestures.Action.DOWN,time=200); assertTrue(host.follow.following)
        }
    }
}
