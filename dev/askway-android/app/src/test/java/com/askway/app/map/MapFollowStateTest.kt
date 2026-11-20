package com.askway.app.map

import org.junit.Assert.*
import org.junit.Test

class MapFollowStateTest {
    @Test fun explicitRecenterMovesOnceAndNeverEnablesFollow() {
        val state=MapFollowState(); assertFalse(state.following)
        assertTrue(state.event(MapFollowState.Event.RECENTER)); assertFalse(state.following)
        assertFalse(state.event(MapFollowState.Event.FIX)); assertFalse(state.event(MapFollowState.Event.RECENTER,false))
    }
    @Test fun gesturesExitFollowWhileProgrammaticMovesDoNot() {
        val state=MapFollowState(); assertTrue(state.event(MapFollowState.Event.ENABLE_FOLLOW))
        assertFalse(state.event(MapFollowState.Event.PROGRAM_CAMERA)); assertTrue(state.following)
        assertTrue(state.event(MapFollowState.Event.FIX)); state.event(MapFollowState.Event.USER_GESTURE)
        assertFalse(state.following); assertFalse(state.event(MapFollowState.Event.FIX))
    }
    @Test fun overviewPickAndHiddenResetFollowAndStaleFixDoesNotMove() {
        for (event in listOf(MapFollowState.Event.OVERVIEW,MapFollowState.Event.PICK_MODE,MapFollowState.Event.HIDDEN)) {
            val state=MapFollowState(); state.event(MapFollowState.Event.ENABLE_FOLLOW)
            assertFalse(state.event(MapFollowState.Event.FIX,false)); state.event(event); assertFalse(state.following)
        }
    }
}
