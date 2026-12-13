package com.askway.app.testing

import android.os.Looper
import com.askway.app.BuildConfig
import com.askway.app.location.ForegroundLocationController
import com.askway.app.location.LocationFix
import com.askway.app.time.CallbackScheduler
import com.askway.app.trip.TripDetailFragment
import java.util.WeakHashMap

/** Debug variant only. Controlled input enters the real foreground gate and existing page callback. */
class G4ForegroundSimulationSource : ForegroundLocationController.Source {
    private var fix:((LocationFix)->Unit)?=null
    private var failure:((String)->Unit)?=null
    var starts=0;private set
    var stops=0;private set
    var submitted=0;private set
    override fun start(onFix:(LocationFix)->Unit,onFailure:(String)->Unit){starts++;fix=onFix;failure=onFailure}
    override fun stop(){stops++;fix=null;failure=null}
    fun emit(value:LocationFix):Boolean {
        check(BuildConfig.DEBUG && Looper.myLooper()==Looper.getMainLooper())
        val callback=fix ?: return false
        submitted++;callback(value);return true
    }
    fun unavailable():Boolean {
        check(BuildConfig.DEBUG && Looper.myLooper()==Looper.getMainLooper())
        val callback=failure ?: return false
        callback("受控位置暂不可用");return true
    }
}

/** No exported component, network endpoint, preference or provider setting is added. */
object G4ForegroundSimulation {
    private data class Saved(val original:ForegroundLocationController,val simulated:ForegroundLocationController,val requested:Boolean)
    private val installed=WeakHashMap<TripDetailFragment,Saved>()
    @JvmStatic @Suppress("UNCHECKED_CAST") fun install(fragment:TripDetailFragment):G4ForegroundSimulationSource {
        check(BuildConfig.DEBUG && Looper.myLooper()==Looper.getMainLooper() && fragment.isResumed)
        restore(fragment)
        val target=TripDetailFragment::class.java.getDeclaredField("foregroundLocation").apply{isAccessible=true}
        val original=target.get(fragment) as? ForegroundLocationController ?: error("Foreground page not ready")
        fun <T> field(name:String):T=ForegroundLocationController::class.java.getDeclaredField(name).apply{isAccessible=true}.get(original) as T
        val requested=original.requested
        original.stop()
        val source=G4ForegroundSimulationSource()
        val replacement=ForegroundLocationController(source,field<()->Long>("now"),field<()->Boolean>("current"),
            field<(LocationFix)->Unit>("onFix"),field<(String)->Unit>("onStatus"),
            field<(ForegroundLocationController.Unavailable)->Unit>("onUnavailable"),field<CallbackScheduler>("scheduler"))
        installed[fragment]=Saved(original,replacement,requested)
        target.set(fragment,replacement)
        replacement.visible(fragment.isResumed)
        if(requested)replacement.request()
        return source
    }
    @JvmStatic fun restore(fragment:TripDetailFragment):Boolean {
        check(BuildConfig.DEBUG && Looper.myLooper()==Looper.getMainLooper())
        val entry=installed.remove(fragment) ?: return false
        val target=TripDetailFragment::class.java.getDeclaredField("foregroundLocation").apply{isAccessible=true}
        entry.simulated.stop()
        if(target.get(fragment)!==entry.simulated)return false
        target.set(fragment,entry.original)
        entry.original.visible(fragment.isResumed)
        if(entry.requested)entry.original.request()
        return true
    }
}
