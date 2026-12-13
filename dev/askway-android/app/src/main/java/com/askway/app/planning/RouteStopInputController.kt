package com.askway.app.planning

import com.askway.app.time.CallbackScheduler

/** Owns UI debounce/composition work as well as the network search session. */
class RouteStopInputController(private val editor: RouteStopEditState,private val search: PlaceSearchController,
    private val scheduler: CallbackScheduler,private val keyword: ()->String,private val composing: ()->Boolean) {
    private var generation=0L
    private var pending: CallbackScheduler.Cancellation?=null
    fun cancel() {
        generation++; pending?.cancel(); pending=null; search.clear(); editor.invalidateSelection()
    }
    fun query(immediate: Boolean=false) {
        cancel(); val captured=generation
        fun dispatch() {
            if(captured!=generation || !editor.open) return
            if(composing()) { pending=scheduler.schedule(300,::dispatch); return }
            pending=null; search.query(keyword(),composing=false,immediate=true)
        }
        if(immediate) dispatch() else pending=scheduler.schedule(300,::dispatch)
    }
    fun beginAcquisition(): SelectionIdentity? {
        cancel()
        return editor.beginSelection()
    }
    fun offer(value: PointCandidate): Boolean {
        val ticket=beginAcquisition() ?: return false
        return editor.offer(ticket,value)
    }
}
