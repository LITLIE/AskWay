package com.askway.app.map

/** Only explicit user gestures leave follow; SDK program camera callbacks do not. */
class MapFollowState {
    enum class Event { OPEN, RECENTER, ENABLE_FOLLOW, DISABLE_FOLLOW, PROGRAM_CAMERA, USER_GESTURE, OVERVIEW, PICK_MODE, HIDDEN, FIX }
    var following=false; private set
    fun event(event: Event, fresh: Boolean=true): Boolean = when(event) {
        Event.ENABLE_FOLLOW -> { following=true; fresh }
        Event.RECENTER -> fresh
        Event.FIX -> following && fresh
        Event.OVERVIEW -> { following=false; true }
        Event.OPEN,Event.DISABLE_FOLLOW,Event.USER_GESTURE,Event.PICK_MODE,Event.HIDDEN -> { following=false; false }
        Event.PROGRAM_CAMERA -> false
    }
}
