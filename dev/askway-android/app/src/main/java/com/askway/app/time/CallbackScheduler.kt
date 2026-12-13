package com.askway.app.time

/** The owning page supplies the dispatch loop; cancellation is explicit and generation-fenced by consumers. */
interface CallbackScheduler {
    fun interface Cancellation { fun cancel() }
    fun schedule(delayMillis: Long,action: ()->Unit): Cancellation
}
