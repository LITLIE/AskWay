package com.askway.app.time

import android.view.View

class ViewCallbackScheduler(private val view: View) : CallbackScheduler {
    override fun schedule(delayMillis: Long,action: ()->Unit): CallbackScheduler.Cancellation {
        val callback=Runnable(action)
        view.postDelayed(callback,delayMillis)
        return CallbackScheduler.Cancellation { view.removeCallbacks(callback) }
    }
}
