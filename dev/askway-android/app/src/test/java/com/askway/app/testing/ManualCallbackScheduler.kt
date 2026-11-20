package com.askway.app.testing

import com.askway.app.time.CallbackScheduler

/** Test utility can deliver a cancelled callback to model a callback already dequeued by Android. */
class ManualCallbackScheduler(private val now: ()->Long) : CallbackScheduler {
    private data class Entry(val at: Long,val action: ()->Unit,var cancelled: Boolean=false,var delivered: Boolean=false)
    private val entries=mutableListOf<Entry>()
    override fun schedule(delayMillis: Long,action: ()->Unit): CallbackScheduler.Cancellation {
        val entry=Entry(now()+delayMillis,action); entries+=entry
        return CallbackScheduler.Cancellation { entry.cancelled=true }
    }
    fun runDue() {
        while(true) {
            val next=entries.firstOrNull { !it.cancelled && !it.delivered && it.at<=now() } ?: return
            next.delivered=true; next.action()
        }
    }
    fun deliverEvenIfCancelled(index: Int) { entries.getOrNull(index)?.action?.invoke() }
}
