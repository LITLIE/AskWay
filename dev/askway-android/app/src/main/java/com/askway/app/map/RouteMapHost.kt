package com.askway.app.map

import android.content.Context
import android.os.Bundle
import android.util.AttributeSet
import android.view.MotionEvent
import android.widget.FrameLayout
import com.askway.app.data.dto.TripLegDto
import com.askway.app.trip.RouteDetails
import com.askway.app.trip.Spot

/** Both pages share SDK lifetime, fallback and in-memory provider paths. */
class RouteMapHost @JvmOverloads constructor(context: Context, attrs: AttributeSet? = null) : FrameLayout(context,attrs) {
    var onStatusChanged: ((String) -> Unit)? = null
    var satellite = false; private set
    var traffic = true; private set
    private var online: AmapViewWrapper? = null
    private var schematic: SimpleMapView? = null
    private var spots = emptyList<Spot>()
    private var legs = emptyList<TripLegDto>()
    private var route = MapRoute(emptyList())
    private var current: Pair<Double,Double>? = null
    private var resumed = false
    private var failure: String? = null
    private var offline = false
    val onlineEnabled get() = online != null

    fun configure(consent: Boolean, savedMapState: Bundle? = null) {
        online?.onDestroy(); online = null; failure = null
        if (!consent) { showSchematic(); return }
        savedMapState?.let {
            satellite = it.getBoolean("satellite",false)
            traffic = it.getBoolean("traffic",true)
        }
        removeAllViews(); schematic = null
        val wrapper = AmapViewWrapper(context)
        online = wrapper
        addView(wrapper,LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.MATCH_PARENT))
        wrapper.onStateChanged = {
            if (online === wrapper) {
                if (it == AmapViewWrapper.State.FAILED) { failure = wrapper.initError; showSchematic() }
                else report()
            }
        }
        if (!wrapper.init(true,savedMapState?.getBundle("sdk"))) {
            if (online === wrapper) { failure = wrapper.initError; showSchematic() }
            return
        }
        wrapper.setLayers(satellite,traffic); wrapper.setRoute(spots,legs,offline=offline)
        current?.let { wrapper.updateLocation(it.first,it.second) }
        if (resumed) wrapper.onResume()
        report()
    }
    fun setRoute(spots: List<Spot>, legs: List<TripLegDto>, refit: Boolean = false, offline: Boolean = false) {
        this.spots = spots; this.legs = legs; this.offline=offline
        route = MapRouteGeometry.build(legs,spots,offline)
        online?.setRoute(spots,legs,refit,offline); schematic?.setSpots(spots,offline); report()
    }
    fun setSatellite(value: Boolean) { satellite = value; online?.setLayers(satellite,traffic); report() }
    fun setTraffic(value: Boolean) { traffic = value; online?.setLayers(satellite,traffic); report() }
    fun fitRoute() { online?.fitRoute() }
    fun highlightStep(legSeq: Int,stepIndex: Int) { online?.highlightStep(legSeq,stepIndex) }
    fun updateLocation(lat: Double, lng: Double) {
        if (!MapRouteGeometry.valid(MapPoint(lat,lng))) return
        current = lat to lng; online?.updateLocation(lat,lng); schematic?.setCurrentLocation(lat,lng)
    }
    fun clear() {
        online?.onDestroy(); online = null
        spots = emptyList(); legs = emptyList(); route = MapRoute(emptyList()); current = null; failure = null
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
        else if (map == null) (failure?.let { "$it\n" } ?: "") + "路线待查询 · 本地景点顺序示意，虚线不代表道路，可启用或重试在线地图"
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
    fun onResume() { resumed = true; online?.onResume() }
    fun onPause() { resumed = false; online?.onPause() }
    fun onDestroy() { onStatusChanged = null; clear(); resumed = false }
    fun saveMapState(): Bundle? = online?.let { map ->
        Bundle().apply {
            putBundle("sdk",Bundle().also(map::onSaveInstanceState))
            putBoolean("satellite",satellite); putBoolean("traffic",traffic)
        }
    }
    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        if (event.actionMasked == MotionEvent.ACTION_DOWN) parent?.requestDisallowInterceptTouchEvent(true)
        val handled = super.dispatchTouchEvent(event)
        if (event.actionMasked == MotionEvent.ACTION_UP || event.actionMasked == MotionEvent.ACTION_CANCEL) parent?.requestDisallowInterceptTouchEvent(false)
        return handled
    }
}
