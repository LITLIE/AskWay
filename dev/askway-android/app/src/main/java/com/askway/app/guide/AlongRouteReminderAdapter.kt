package com.askway.app.guide

import com.askway.app.data.dto.TripLegDto
import com.askway.app.location.LocationFix
import com.askway.app.map.*

/** Frame facts are passed through from the current foreground page, never stored or uploaded. */
data class ReminderFrame(val owner:String,val journeyId:String?,val view:AlongRoutePoiViewIdentity?,val legs:List<TripLegDto>,
    val items:List<AlongRoutePoiItem>,val progress:AlongRouteTourProgress?,val current:Boolean,val visible:Boolean,val enabled:Boolean,val audioBusy:Boolean)

class AlongRouteReminderAdapter(private val show:(ReminderCandidate)->Boolean,private val hide:()->Unit) {
    private var session:AlongRouteReminderSession?=null
    private var identity:Triple<String,String?,AlongRoutePoiViewIdentity?>?=null
    private var shown:ReminderCandidate?=null
    val count:Int get()=session?.engine?.count ?: 0
    val presented:ReminderCandidate? get()=shown
    private fun hideCurrent(){shown=null;hide()}
    private fun invalidateCurrent(){session?.clearCurrent();hideCurrent()}
    fun updateFrame(frame:ReminderFrame){
        val next=Triple(frame.owner,frame.journeyId,frame.view)
        val target=AlongRouteReminderSessions.forJourney(frame.owner,frame.journeyId)
        if(identity!=next || session!==target){invalidateCurrent();session=target;identity=next;session?.clearCurrent()}
        if(!frame.current || !frame.visible || !frame.enabled || frame.audioBusy || frame.view==null || session==null)invalidateCurrent()
        else if(shown?.let{active->frame.items.none{it.id==active.id}}==true){session?.engine?.clearPending();hideCurrent()}
    }
    fun onLocation(fix:LocationFix?,nowElapsed:Long,frame:ReminderFrame,stillCurrent:()->Boolean={true}):ReminderCandidate?{
        updateFrame(frame)
        val active=session ?: return null
        if(!frame.current || !frame.visible || !frame.enabled || frame.audioBusy || frame.view==null || !stillCurrent())return null
        val motion=active.motion.observe(fix,nowElapsed,frame.view,frame.legs,frame.items,frame.progress)
        if(!motion.reliable){active.engine.clearPending();hideCurrent();return null}
        val existing=shown
        if(existing!=null){
            val remains=motion.candidates.any{it.id==existing.id&&it.signedAheadMeters>0&&it.directMeters<=150&&it.angleDegrees in 0.0..<60.0}
            if(remains){active.engine.clearPending();return null}
            hideCurrent()
        }
        val input=ReminderInput(nowElapsed,fix?.elapsedMillis ?: 0,fix?.accuracyMeters ?: Float.NaN,frame.enabled,frame.visible,frame.current,motion.reliable,motion.candidates)
        val pending=active.engine.evaluate(input) ?: return null
        if(!stillCurrent() || !runCatching{show(pending)}.getOrDefault(false) || !stillCurrent() || !active.engine.commit(pending,nowElapsed)){
            active.engine.clearPending();hideCurrent();return null
        }
        shown=pending;return pending
    }
    fun onEnabledChanged(enabled:Boolean){session?.clearCurrent();if(!enabled)hideCurrent()}
    fun dismiss(){session?.engine?.clearPending();hideCurrent()}
    fun close(){invalidateCurrent();session=null;identity=null}
}
