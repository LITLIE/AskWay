package com.askway.app.map

enum class RootFrameSignal { RENDERER_COMMIT, WINDOW_RENDERED, LAYOUT, UI_POST, SDK_LOADED }
enum class RootFrameAvailability { PENDING, SUPPORTED, UNSUPPORTED }
data class RootFrameState(val generation:Long=0,val availability:RootFrameAvailability=RootFrameAvailability.PENDING,val evidence:RootFrameSignal?=null)

/** Window/Decor lifetime evidence is independent of map consent, focus and hidden page state. */
class RootFrameLatch {
    var state=RootFrameState();private set
    private val listeners=linkedSetOf<(RootFrameState)->Unit>()
    private fun publish(value:RootFrameState){state=value;listeners.toList().forEach {it(value)}}
    fun newRoot():Long {publish(RootFrameState(state.generation+1));return state.generation}
    fun supported(generation:Long){if(generation==state.generation)publish(state.copy(availability=RootFrameAvailability.SUPPORTED))}
    fun unsupported(generation:Long){if(generation==state.generation)publish(state.copy(availability=RootFrameAvailability.UNSUPPORTED,evidence=null))}
    fun complete(generation:Long,signal:RootFrameSignal):Boolean {
        if(generation!=state.generation||state.availability!=RootFrameAvailability.SUPPORTED||signal !in listOf(RootFrameSignal.RENDERER_COMMIT,RootFrameSignal.WINDOW_RENDERED))return false
        if(state.evidence!=RootFrameSignal.RENDERER_COMMIT)publish(state.copy(evidence=signal));return true
    }
    fun subscribe(listener:(RootFrameState)->Unit):()->Unit {listeners+=listener;listener(state);return {listeners-=listener}}
}

/** Only real early-latched root evidence + natural focus/foreground permits SDK attachment. */
class RootFirstFrameGate(private val initialize:()->Boolean) {
    enum class State { IDLE, WAITING, INITIALIZING, INITIALIZED, FAILED, UNSUPPORTED, DESTROYED }
    var state=State.IDLE;private set
    val initialized get()=state==State.INITIALIZED
    private var root=RootFrameState()
    private var owner:String?=null
    private var current:()->Boolean={false}
    private var requested=false
    private var attempted=false
    private var attemptGeneration=0L
    private var attached=false;private var foreground=false;private var shown=false;private var focused=false
    fun observeRoot(value:RootFrameState){root=value;evaluate()}
    fun request(owner:String,isCurrent:()->Boolean) {
        if(state==State.DESTROYED)return
        if(this.owner!=owner){this.owner=owner;attempted=false;attemptGeneration++;state=State.WAITING}
        current=isCurrent;requested=true;evaluate()
    }
    fun visibility(attached:Boolean,foreground:Boolean,shown:Boolean,focused:Boolean) {
        this.attached=attached;this.foreground=foreground;this.shown=shown;this.focused=focused;evaluate()
    }
    fun cancel(){if(state==State.DESTROYED)return;attemptGeneration++;requested=false;owner=null;attempted=false;state=State.IDLE}
    fun retry(){if(state==State.FAILED){attemptGeneration++;attempted=false;evaluate()}}
    fun sdkFailed(){if(state!=State.DESTROYED){attemptGeneration++;attempted=true;state=State.FAILED}}
    fun destroy(){attemptGeneration++;requested=false;owner=null;state=State.DESTROYED}
    private fun evaluate() {
        if(state==State.DESTROYED||!requested||attempted)return
        if(!current()){cancel();return}
        if(root.availability==RootFrameAvailability.UNSUPPORTED){state=State.UNSUPPORTED;return}
        state=State.WAITING
        if(!attached||!foreground||!shown||!focused||root.evidence==null)return
        val generation=attemptGeneration;val capturedOwner=owner
        attempted=true;state=State.INITIALIZING
        val success=try{initialize()}catch(_:Throwable){false}
        // SDK callbacks may fail/destroy/change owner synchronously inside initialization or resume.
        if(generation!=attemptGeneration||state!=State.INITIALIZING||owner!=capturedOwner||!requested)return
        if(!current()){cancel();return}
        state=if(success)State.INITIALIZED else State.FAILED
    }
}

/** A later false config must not erase a previously requested single fit. */
class DeferredMapRefit {
    private var pending=false
    fun request(value:Boolean){pending=pending||value}
    fun consume():Boolean {val value=pending;pending=false;return value}
    fun clear(){pending=false}
}
