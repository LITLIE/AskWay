package com.askway.app.map

import android.annotation.TargetApi
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.FrameMetrics
import android.view.View
import android.view.ViewTreeObserver
import android.view.Window

interface RootFrameOwner {val rootFrames:RootWindowFrameObserver?}

/** Created by the Activity before content/pages. No SDK, hidden API, polling or artificial draw. */
class RootWindowFrameObserver(private val window:Window) {
    private val decor=window.decorView
    private val latch=RootFrameLatch()
    private val main=Handler(Looper.getMainLooper())
    private var closed=false
    private var removeNative:(()->Unit)?=null
    private val attachment=object:View.OnAttachStateChangeListener {
        override fun onViewAttachedToWindow(view:View){armAttached()}
        override fun onViewDetachedFromWindow(view:View){removeNative?.invoke();removeNative=null;latch.newRoot()}
    }
    fun start(){decor.addOnAttachStateChangeListener(attachment);latch.newRoot();if(decor.isAttachedToWindow)armAttached()}
    fun subscribe(listener:(RootFrameState)->Unit)=latch.subscribe(listener)
    private fun armAttached() {
        if(closed)return
        removeNative?.invoke();removeNative=null
        val generation=latch.state.generation
        if(!decor.isHardwareAccelerated){latch.unsupported(generation);return}
        latch.supported(generation)
        fun accept(signal:RootFrameSignal) {
            if(closed||window.decorView!==decor||!decor.isAttachedToWindow||generation!=latch.state.generation)return
            latch.complete(generation,signal);removeNative?.invoke();removeNative=null
        }
        try {if(Build.VERSION.SDK_INT>=29) {
            val observer=decor.viewTreeObserver
            val callback=Runnable {main.post {accept(RootFrameSignal.RENDERER_COMMIT)}}
            Api29.register(observer,callback)
            removeNative={if(observer.isAlive)Api29.unregister(observer,callback)}
        }else {
            val listener=Window.OnFrameMetricsAvailableListener {reported,metrics,_ ->
                if(reported===window&&metrics.getMetric(FrameMetrics.TOTAL_DURATION)>=0)accept(RootFrameSignal.WINDOW_RENDERED)
            }
            window.addOnFrameMetricsAvailableListener(listener,main)
            removeNative={window.removeOnFrameMetricsAvailableListener(listener)}
        }}catch(_:Throwable){removeNative?.invoke();removeNative=null;latch.unsupported(generation)}
    }
    fun close(){closed=true;removeNative?.invoke();removeNative=null;decor.removeOnAttachStateChangeListener(attachment);latch.newRoot()}
    @TargetApi(29)
    private object Api29 {
        fun register(observer:ViewTreeObserver,callback:Runnable){observer.registerFrameCommitCallback(callback)}
        fun unregister(observer:ViewTreeObserver,callback:Runnable){observer.unregisterFrameCommitCallback(callback)}
    }
}
