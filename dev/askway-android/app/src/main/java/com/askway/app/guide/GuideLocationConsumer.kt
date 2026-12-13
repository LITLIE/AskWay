package com.askway.app.guide

import com.askway.app.location.ForegroundLocationController
import com.askway.app.location.LocationFix
import com.askway.app.location.LocationFixGate

/** The guide consumes the same foreground stream, with the original precise-fix threshold. */
class GuideLocationConsumer(private val gate: LocationFixGate,private val now: ()->Long,
    private val enabled: ()->Boolean,private val finePermission: ()->Boolean,
    private val resetObservations: ()->Unit,private val onPreciseFix: (LocationFix)->Unit,
    private val onStatus: (String)->Unit) {
    fun onFix(fix: LocationFix) {
        if(!enabled()) return
        val quality=gate.evaluate(fix,now())
        if(!quality.accepted) { resetObservations(); onStatus(quality.reason); return }
        if(!finePermission()) { resetObservations(); onStatus("大致定位仅显示位置；开启精确定位后自动讲解"); return }
        onPreciseFix(fix)
    }
    fun onUnavailable(event: ForegroundLocationController.Unavailable) {
        gate.reset(); resetObservations()
        if(enabled()) onStatus(event.reason)
    }
}
