package com.askway.app.location
import com.askway.app.time.CallbackScheduler

/** One visible page owns one foreground system stream. */
class ForegroundLocationController(private val source: Source,private val now: () -> Long,
    private val current: () -> Boolean,private val onFix: (LocationFix) -> Unit,private val onStatus: (String) -> Unit,
    private val onUnavailable: (Unavailable)->Unit = {},private val scheduler: CallbackScheduler) {
    enum class UnavailableKind { REJECTED, FAILED, EXPIRED }
    data class Unavailable(val kind: UnavailableKind,val reason: String)
    interface Source { fun start(onFix: (LocationFix) -> Unit,onFailure: (String) -> Unit); fun stop() }
    var requested=false; private set
    var latest: LocationFix?=null; private set
    private var visible=false
    private var running=false
    private var generation=0L
    private var expirySequence=0L
    private var expiry: CallbackScheduler.Cancellation?=null
    private val gate=LocationDisplayGate()
    fun request() { requested=true; reconcile() }
    fun visible(value: Boolean) { visible=value; reconcile() }
    fun stop() { requested=false; reconcile(); latest=null }
    fun fresh(): LocationFix? = latest?.takeIf { current() && visible && LocationDisplayGate.invalidReason(it,now())==null }
    private fun unavailable(kind: UnavailableKind,reason: String) {
        onStatus(reason); onUnavailable(Unavailable(kind,reason))
    }
    private fun expireIfNeeded() {
        val previous=latest ?: return
        if(now()-previous.elapsedMillis>30_000) {
            cancelExpiry(); latest=null
            unavailable(UnavailableKind.EXPIRED,"位置已过期，等待新位置")
        }
    }
    private fun cancelExpiry() { expirySequence++; expiry?.cancel(); expiry=null }
    private fun scheduleExpiry(fix: LocationFix) {
        cancelExpiry()
        val capturedGeneration=generation; val capturedExpiry=expirySequence
        // Exactly 30,000 ms is still valid; notify at the first invalid monotonic millisecond.
        expiry=scheduler.schedule((fix.elapsedMillis+30_001-now()).coerceAtLeast(1)) {
            if(capturedGeneration==generation && capturedExpiry==expirySequence && running && visible && requested && current() && latest==fix) {
                expireIfNeeded()
                if(latest==fix) scheduleExpiry(fix)
            }
        }
    }
    private fun reconcile() {
        val wanted=requested && visible && current()
        if (!wanted) {
            cancelExpiry(); generation++; gate.reset()
            if (running) { running=false; source.stop() }
            return
        }
        if (running) return
        running=true; val captured=++generation
        fun accepts()=running && visible && requested && current() && captured==generation
        expireIfNeeded()
        latest?.let(::scheduleExpiry)
        source.start({ fix ->
            if (accepts()) {
                // Even a delayed/silent source must break the old guide observation run.
                expireIfNeeded()
                val result=gate.evaluate(fix,now())
                if(result.accepted) { latest=fix; scheduleExpiry(fix); onStatus(result.reason); onFix(fix) }
                else unavailable(UnavailableKind.REJECTED,result.reason)
            }
        }, { reason -> if(accepts()) {
            cancelExpiry(); running=false; generation++; latest=null; source.stop()
            unavailable(UnavailableKind.FAILED,reason)
        } })
    }
}
