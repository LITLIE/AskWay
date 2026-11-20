package com.askway.app.map

import android.content.Context
import android.content.ContextWrapper
import android.os.Bundle
import android.os.SystemClock
import android.util.AttributeSet
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.widget.FrameLayout
import com.askway.app.data.dto.TripLegDto
import com.askway.app.trip.RouteDetails
import com.askway.app.trip.Spot
import com.askway.app.location.LocationFix
import com.askway.app.location.LocationDisplayGate
import com.askway.app.ui.typography.TextScale

/** Both pages share SDK lifetime, fallback and in-memory provider paths. */
class RouteMapHost @JvmOverloads constructor(context: Context, attrs: AttributeSet? = null) : FrameLayout(context,attrs) {
    var onStatusChanged: ((String) -> Unit)? = null
    var onPointPicked: ((MapPoint) -> Unit)? = null
    var onFollowChanged: ((Boolean) -> Unit)? = null
    var onPoiSelected: ((List<String>) -> Unit)? = null
    private var poiItems=emptyList<AlongRoutePoiItem>()
    private var selectedPoi:String?=null
    private val follow=MapFollowState()
    val following get()=follow.following
    private var pickMode=false
    private var candidate: MapPoint?=null
    private var fix: LocationFix?=null
    private val touchConfiguration=ViewConfiguration.get(context)
    private val touchGestures=MapTouchGestures(touchConfiguration.scaledTouchSlop.toFloat(),
        touchConfiguration.scaledDoubleTapSlop.toFloat(),ViewConfiguration.getDoubleTapTimeout().toLong(),ViewConfiguration.getLongPressTimeout().toLong())
    var satellite = false; private set
    var traffic = true; private set
    private var online: AmapViewWrapper? = null
    private var schematic: SimpleMapView? = null
    fun updateTypography(scale: TextScale) {
        online?.updateTypography(scale)
        schematic?.updateTypography(scale)
    }
    private var spots = emptyList<Spot>()
    private var legs = emptyList<TripLegDto>()
    private var route = MapRoute(emptyList())
    private var current: Pair<Double,Double>? = null
    private var resumed = false
    private var failure: String? = null
    private var offline = false
    private val firstFrame=RootFirstFrameGate(::attachOnline)
    private val pendingRefit=DeferredMapRefit()
    private var removeFrameSubscription:(()->Unit)?=null
    private var frameSource:RootWindowFrameObserver?=null
    private var ownerScope:String?=null
    private var ownerCurrent:()->Boolean={false}
    private var requestedConsent=false
    private var pendingSdkState:Bundle?=null
    private var pendingHighlight:Pair<Int,Int>?=null
    private var pendingRecenter=false
    private var currentElapsed=0L
    private var lifecycleReady=false
    val onlineEnabled get() = online != null
    init {lifecycleReady=true}

    fun configure(consent: Boolean, savedMapState: Bundle? = null, ownerScope:String="host", isCurrent:()->Boolean={true}, retry:Boolean=false) {
        if(this.ownerScope!=null&&this.ownerScope!=ownerScope)clear()
        this.ownerScope=ownerScope;ownerCurrent=isCurrent;requestedConsent=consent
        if (!consent) { firstFrame.cancel();online?.onDestroy();online=null;showSchematic();return }
        savedMapState?.let {
            satellite = it.getBoolean("satellite",false)
            traffic = it.getBoolean("traffic",true)
            pendingSdkState=it.getBundle("sdk")?.let(::Bundle)
        }
        if(online==null&&schematic==null)showSchematic()
        connectRootFrames();updateEligibility()
        firstFrame.request(ownerScope,isCurrent)
        if(retry)firstFrame.retry()
        replayState();report()
    }
    private fun attachOnline():Boolean {
        if(!requestedConsent||!ownerCurrent()||!resumed||!isAttachedToWindow||!isShown||!hasWindowFocus())return false
        val capturedScope=ownerScope;val capturedCurrent=ownerCurrent
        fun stillEligible()=capturedScope==ownerScope&&capturedCurrent()&&requestedConsent&&resumed&&isAttachedToWindow&&isShown&&hasWindowFocus()
        failure=null
        val wrapper = AmapViewWrapper(context)
        online = wrapper
        wrapper.pickMode=pickMode
        wrapper.onPointPicked={ if(pickMode) onPointPicked?.invoke(it) }
        wrapper.onPoiSelected={onPoiSelected?.invoke(it)}
        addView(wrapper,LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.MATCH_PARENT))
        wrapper.onStateChanged = {
            if (online === wrapper&&capturedScope==ownerScope&&capturedCurrent()) {
                if (it == AmapViewWrapper.State.FAILED) {firstFrame.sdkFailed();failure=wrapper.initError;showSchematic()}
                else report()
            }
        }
        if (!wrapper.init(true,pendingSdkState)) {
            if (online === wrapper) { failure = wrapper.initError; showSchematic() }
            return false
        }
        if(online!==wrapper||!wrapper.isAvailable||!stillEligible()) {
            if(online===wrapper){failure=wrapper.initError ?: "地图接入未完成，可重试在线地图";showSchematic()}
            return false
        }
        replayState()
        if (resumed) wrapper.onResume()
        if(online!==wrapper||!wrapper.isAvailable||!stillEligible()) {
            if(online===wrapper){failure=wrapper.initError ?: "地图恢复未完成，可重试在线地图";showSchematic()}
            return false
        }
        schematic?.let {removeView(it)};schematic=null
        val fresh=freshFix()
        if(pendingRecenter&&fresh!=null)wrapper.recenter(MapPoint(fresh.lat,fresh.lng))
        pendingRecenter=false
        report()
        return online===wrapper&&wrapper.isAvailable&&stillEligible()
    }
    private fun replayState() {
        val wrapper=online ?: return
        wrapper.setLayers(satellite,traffic);wrapper.setRoute(spots,legs,pendingRefit.consume(),offline)
        val fresh=freshFix()
        if(fresh!=null)wrapper.updateLocation(fresh.lat,fresh.lng,fresh.accuracyMeters)
        else current?.takeIf {SystemClock.elapsedRealtime()-currentElapsed in 0..30_000}?.let {wrapper.updateLocation(it.first,it.second)}
        wrapper.setCandidate(candidate);wrapper.pickMode=pickMode;wrapper.setPois(if(offline)emptyList()else poiItems,selectedPoi)
        pendingHighlight?.let {wrapper.highlightStep(it.first,it.second)}
    }
    private fun connectRootFrames() {
        if(removeFrameSubscription!=null)return
        var ctx:Context?=context
        for(index in 0 until 16) {
            if(ctx is RootFrameOwner){frameSource=(ctx as RootFrameOwner).rootFrames;break}
            val wrapped=ctx as? ContextWrapper
            ctx=wrapped?.baseContext?.takeIf {it!==ctx}
        }
        val source=frameSource
        if(source==null){firstFrame.observeRoot(RootFrameState(0,RootFrameAvailability.UNSUPPORTED));return}
        removeFrameSubscription=source.subscribe {firstFrame.observeRoot(it);report()}
    }
    private fun updateEligibility(){if(lifecycleReady)firstFrame.visibility(isAttachedToWindow,resumed,isShown,hasWindowFocus())}
    override fun onAttachedToWindow(){super.onAttachedToWindow();connectRootFrames();updateEligibility()}
    override fun onDetachedFromWindow(){removeFrameSubscription?.invoke();removeFrameSubscription=null;frameSource=null;super.onDetachedFromWindow();updateEligibility()}
    override fun onWindowFocusChanged(hasWindowFocus:Boolean){super.onWindowFocusChanged(hasWindowFocus);updateEligibility()}
    override fun onVisibilityChanged(changedView:View,visibility:Int){super.onVisibilityChanged(changedView,visibility);updateEligibility()}
    fun setRoute(spots: List<Spot>, legs: List<TripLegDto>, refit: Boolean = false, offline: Boolean = false) {
        this.spots = spots; this.legs = legs; this.offline=offline
        route = MapRouteGeometry.build(legs,spots,offline)
        pendingRefit.request(refit);online?.let {it.setRoute(spots,legs,pendingRefit.consume(),offline)}; schematic?.setSpots(spots,offline); report()
        if(offline)setAlongRoutePois(emptyList(),null)
    }
    fun setAlongRoutePois(items:List<AlongRoutePoiItem>,selectedId:String?=null) {
        poiItems=if(offline)emptyList() else items;selectedPoi=selectedId
        online?.setPois(poiItems,selectedPoi)
    }
    fun setSatellite(value: Boolean) { satellite = value; online?.setLayers(satellite,traffic); report() }
    fun setTraffic(value: Boolean) { traffic = value; online?.setLayers(satellite,traffic); report() }
    fun fitRoute() { follow.event(MapFollowState.Event.OVERVIEW); onFollowChanged?.invoke(false);if(online==null)pendingRefit.request(true)else online?.fitRoute() }
    fun setPickMode(value: Boolean) {
        pickMode=value; online?.pickMode=value
        if(value) { follow.event(MapFollowState.Event.PICK_MODE); onFollowChanged?.invoke(false) }
    }
    fun setCandidate(point: MapPoint?) { candidate=point; online?.setCandidate(point) }
    fun updateFix(value: LocationFix) {
        if(LocationDisplayGate.invalidReason(value,SystemClock.elapsedRealtime())!=null) return
        fix=value; current=value.lat to value.lng;currentElapsed=value.elapsedMillis
        online?.updateLocation(value.lat,value.lng,value.accuracyMeters); schematic?.setCurrentLocation(value.lat,value.lng)
        if(resumed && follow.event(MapFollowState.Event.FIX)) {if(online==null)pendingRecenter=true else online?.recenter(MapPoint(value.lat,value.lng))}
    }
    fun freshFix()=fix?.takeIf { LocationDisplayGate.invalidReason(it,SystemClock.elapsedRealtime())==null }
    fun recenter(): Boolean {
        val value=freshFix()
        if(!resumed || !follow.event(MapFollowState.Event.RECENTER,value!=null)) return false
        value?.let {if(online==null)pendingRecenter=true else online?.recenter(MapPoint(it.lat,it.lng))};return online!=null||requestedConsent
    }
    fun setFollowing(enabled: Boolean): Boolean {
        val value=freshFix()
        if(follow.event(if(enabled) MapFollowState.Event.ENABLE_FOLLOW else MapFollowState.Event.DISABLE_FOLLOW,value!=null) && resumed)
            value?.let {if(online==null)pendingRecenter=true else online?.recenter(MapPoint(it.lat,it.lng))}
        onFollowChanged?.invoke(follow.following); return value!=null
    }
    fun clearLocation() {
        fix=null; current=null;currentElapsed=0;pendingRecenter=false; online?.clearLocation(); schematic?.setCurrentLocation(null,null)
        follow.event(MapFollowState.Event.HIDDEN); onFollowChanged?.invoke(false)
    }
    fun highlightStep(legSeq: Int,stepIndex: Int) {pendingHighlight=legSeq to stepIndex;online?.highlightStep(legSeq,stepIndex)}
    fun updateLocation(lat: Double, lng: Double) {
        if (!MapRouteGeometry.valid(MapPoint(lat,lng))) return
        current = lat to lng;currentElapsed=SystemClock.elapsedRealtime(); online?.updateLocation(lat,lng); schematic?.setCurrentLocation(lat,lng)
    }
    fun clear() {
        touchGestures.reset()
        firstFrame.cancel();requestedConsent=false;pendingSdkState=null;ownerScope=null;ownerCurrent={false};pendingRefit.clear();pendingHighlight=null;pendingRecenter=false;currentElapsed=0
        online?.onDestroy(); online = null
        spots = emptyList(); legs = emptyList(); route = MapRoute(emptyList()); current = null; failure = null
        fix=null; candidate=null; pickMode=false; follow.event(MapFollowState.Event.HIDDEN)
        poiItems=emptyList();selectedPoi=null
        showSchematic()
    }
    private fun showSchematic() {
        online?.onDestroy(); online = null; removeAllViews()
        val simple = SimpleMapView(context); schematic = simple
        addView(simple,LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.MATCH_PARENT))
        simple.setSpots(spots,offline); current?.let { simple.setCurrentLocation(it.first,it.second) }
        report()
    }
    private fun report() {
        val map = online
        val text = if (offline) "离线无路线几何 · 仅显示已保存站点，联网后可查询路线"
        else if (map == null) (failure?.let { "$it\n" } ?: "") +
            (if(firstFrame.state==RootFirstFrameGate.State.UNSUPPORTED) "当前设备无法确认基础界面绘制，在线地图尚未接入。\n" else if(requestedConsent&&firstFrame.state==RootFirstFrameGate.State.WAITING) "基础界面准备中，在线地图稍后接入。\n" else "")+
            "路线待查询 · 本地景点顺序示意，虚线不代表道路，可启用或重试在线地图"
        else {
            val state = if (map.loadState == AmapViewWrapper.State.READY) "高德${if (satellite) "卫星" else "普通"}底图" else "正在加载高德底图"
            "$state · 实时交通${if (traffic) "已开启" else "已关闭"}\n" +
                "完整 ${route.qualities.count { it.quality == "FULL" }} 段 · 部分 ${route.qualities.count { it.quality == "PARTIAL" }} 段 · 待查询 ${route.qualities.count { it.quality == "NONE" }} 段" +
                (if (route.rejectedLegs > 0) " · ${route.rejectedLegs} 段几何不可用" else "") +
                route.qualities.filter { it.quality != "FULL" }.map { "第${it.seq}段路线待查询：${RouteDetails.degradation(it.reason)}" }.distinct().joinToString("\n",prefix="\n") +
                "\n蓝：步行 · 紫：骑行 · 绿：公交 · 橙：驾车 · 粉：打车；虚线是路线缺口，交通图层不改变行程时间。"
        }
        onStatusChanged?.invoke(text)
    }
    fun onResume() {val existing=online;resumed=true;updateEligibility();if(online===existing)online?.onResume()}
    fun onPause() {resumed=false;pendingRecenter=false;updateEligibility(); touchGestures.reset(); follow.event(MapFollowState.Event.HIDDEN); onFollowChanged?.invoke(false); online?.onPause() }
    fun onDestroy() {firstFrame.destroy();removeFrameSubscription?.invoke();removeFrameSubscription=null;frameSource=null; onStatusChanged = null; onPointPicked=null; onFollowChanged=null; onPoiSelected=null; clear(); resumed = false }
    fun saveMapState(): Bundle? = online?.let { map ->
        Bundle().apply {
            putBundle("sdk",Bundle().also(map::onSaveInstanceState))
            putBoolean("satellite",satellite); putBoolean("traffic",traffic)
        }
    } ?: if(requestedConsent)Bundle().apply {pendingSdkState?.let {putBundle("sdk",Bundle(it))};putBoolean("satellite",satellite);putBoolean("traffic",traffic)}else null
    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        if (event.actionMasked == MotionEvent.ACTION_DOWN) parent?.requestDisallowInterceptTouchEvent(true)
        val action=when(event.actionMasked) {
            MotionEvent.ACTION_DOWN -> MapTouchGestures.Action.DOWN
            MotionEvent.ACTION_UP -> MapTouchGestures.Action.UP
            MotionEvent.ACTION_MOVE -> MapTouchGestures.Action.MOVE
            MotionEvent.ACTION_POINTER_DOWN -> MapTouchGestures.Action.POINTER_DOWN
            MotionEvent.ACTION_CANCEL -> MapTouchGestures.Action.CANCEL
            else -> null
        }
        if(action!=null && touchGestures.onTouch(action,event.x,event.y,event.eventTime,event.pointerCount)) {
            follow.event(MapFollowState.Event.USER_GESTURE); onFollowChanged?.invoke(false)
        }
        val handled = super.dispatchTouchEvent(event)
        if (event.actionMasked == MotionEvent.ACTION_UP || event.actionMasked == MotionEvent.ACTION_CANCEL) parent?.requestDisallowInterceptTouchEvent(false)
        return handled
    }
}
