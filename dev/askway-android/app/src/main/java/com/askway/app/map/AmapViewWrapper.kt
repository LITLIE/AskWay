package com.askway.app.map

import android.content.Context
import android.graphics.Color
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import android.widget.FrameLayout
import com.amap.api.maps.AMap
import com.amap.api.maps.CameraUpdateFactory
import com.amap.api.maps.MapView
import com.amap.api.maps.MapsInitializer
import com.amap.api.maps.model.*
import com.askway.app.data.dto.TripLegDto
import com.askway.app.data.dto.TravelModes
import com.askway.app.trip.Spot
import com.askway.app.trip.RouteDetails

/** Creates the SDK only after consent; provider geometry remains in view memory. */
class AmapViewWrapper(context: Context) : FrameLayout(context) {
    enum class State { LOADING, READY, FAILED }
    var onStateChanged: ((State) -> Unit)? = null
    var loadState = State.LOADING; private set
    var isAvailable = false; private set
    var initError: String? = null; private set
    private val gate = MapLoadGate()
    private var mapView: MapView? = null
    private var aMap: AMap? = null
    private var scene: MapScene? = null
    private var locationMarker: Marker? = null
    private val lines = mutableListOf<Polyline>()
    private val routeMarkers = mutableListOf<Marker>()
    private var renderedPaths = emptyList<MapPath>()
    private var highlighted: Pair<Int,Int>? = null
    private var offline = false
    private var spots = emptyList<Spot>()
    private var legs = emptyList<TripLegDto>()
    private var location: MapPoint? = null
    private var fitRequested = false
    private var satellite = false
    private var traffic = true
    private var appliedLayers: Pair<Boolean,Boolean>? = null
    private val loadingTimeout = Runnable {
        if (gate.timeout(SystemClock.elapsedRealtime())) fail("高德底图加载超时，可重试在线地图")
    }

    fun init(privacyAccepted: Boolean, savedMapState: Bundle? = null): Boolean {
        if (gate.state == MapLoadGate.State.DESTROYED) return false
        if (mapView != null) return isAvailable
        if (!privacyAccepted) { initError = "尚未启用在线地图"; return false }
        return try {
            MapsInitializer.updatePrivacyShow(context,true,true)
            MapsInitializer.updatePrivacyAgree(context,true)
            val view = MapView(context)
            mapView = view
            addView(view,LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.MATCH_PARENT))
            // onCreate must precede getMap; the host supplies map-only saved state.
            view.onCreate(savedMapState)
            val map = view.map ?: error("地图实例不可用")
            aMap = map
            map.uiSettings.isZoomControlsEnabled = false
            map.uiSettings.isMyLocationButtonEnabled = false
            map.uiSettings.isCompassEnabled = true
            scene = MapScene(object : MapScene.Surface {
                override fun add(spot: Spot): MapScene.Marker {
                    val marker = map.addMarker(MarkerOptions().position(LatLng(spot.lat,spot.lng))
                        .title("${spot.seq}. ${spot.name}").snippet(spot.reason)) ?: error("地图标记不可用")
                    return object : MapScene.Marker {
                        override fun update(spot: Spot) {
                            val selected = marker.isInfoWindowShown
                            marker.position = LatLng(spot.lat,spot.lng)
                            marker.title = "${spot.seq}. ${spot.name}"; marker.snippet = spot.reason
                            if (selected) marker.showInfoWindow()
                        }
                        override fun remove() { marker.remove() }
                    }
                }
                override fun route(spots: List<Spot>) { /* Paths are independent of markers. */ }
                override fun fit(spots: List<Spot>) { /* Use actual route bounds below. */ }
                override fun paths(route: MapRoute) {
                    lines.forEach { it.remove() }; lines.clear()
                    routeMarkers.forEach { it.remove() }; routeMarkers.clear()
                    renderedPaths=route.paths
                    route.paths.forEach { path ->
                        val color = TravelModes.color(path.mode)
                        val line = map.addPolyline(PolylineOptions().addAll(path.points.map { LatLng(it.lat,it.lng) })
                            .width(if (path.road) 10f else 7f).color(Color.parseColor(color))
                            .setDottedLine(!path.road).geodesic(false)) ?: error("地图路径不可用")
                        lines.add(line)
                        if (!path.road) map.addMarker(MarkerOptions().position(LatLng(path.points.first().lat,path.points.first().lng))
                            .title("路线待查询").snippet(RouteDetails.degradation(path.reason))
                            .icon(turnIcon("?")))?.let(routeMarkers::add)
                    }
                    route.turnPoints.take(128).forEach { turn ->
                        map.addMarker(MarkerOptions().position(LatLng(turn.point.lat,turn.point.lng))
                            .title("第${turn.stepIndex+1}步 · ${turn.step.instruction}")
                            .snippet("${turn.step.roadName ?: turn.step.road} · ${turn.step.distanceMeters} 米")
                            .icon(turnIcon(RouteDetails.maneuverIcon(turn.step.maneuver))))?.let(routeMarkers::add)
                    }
                    applyHighlight()
                }
                override fun fitPoints(points: List<MapPoint>, spots: List<Spot>) {
                    if (!gate.canRender || points.isEmpty()) return
                    if (points.size == 1) map.moveCamera(CameraUpdateFactory.newLatLngZoom(LatLng(points[0].lat,points[0].lng),16f))
                    else {
                        val bounds = LatLngBounds.Builder()
                        points.forEach { bounds.include(LatLng(it.lat,it.lng)) }
                        val padding = (minOf(width,height) / 8).coerceAtLeast(16)
                        map.moveCamera(CameraUpdateFactory.newLatLngBounds(bounds.build(),width,height,padding))
                    }
                }
            },initialFit = savedMapState?.getBoolean(CAMERA_READY_KEY, false) != true)
            map.setOnMapLoadedListener {
                post {
                    if (aMap === map && gate.loaded()) {
                        removeCallbacks(loadingTimeout)
                        loadState = State.READY
                        flush()
                        if (gate.state == MapLoadGate.State.READY) onStateChanged?.invoke(State.READY)
                    }
                }
            }
            isAvailable = true
            true
        } catch (error: Throwable) {
            fail("高德地图初始化失败，可重试或使用本地示意",error)
            false
        }
    }

    fun setRoute(spots: List<Spot>, legs: List<TripLegDto>, refit: Boolean = false, offline: Boolean = false) {
        this.spots = spots; this.legs = legs; this.offline=offline; fitRequested = fitRequested || refit
        flush()
    }
    fun updateSpots(spots: List<Spot>) { setRoute(spots,legs) }
    fun fitRoute() { fitRequested = true; flush() }
    fun setLayers(satellite: Boolean, traffic: Boolean) {
        this.satellite = satellite; this.traffic = traffic; flush()
    }
    fun updateLocation(lat: Double, lng: Double) {
        val point = MapPoint(lat,lng)
        if (!MapRouteGeometry.valid(point)) return
        location = point; flushLocation()
    }
    private fun flush() {
        if (!gate.canRender) return
        try {
            val requested = satellite to traffic
            if (appliedLayers != requested) {
                aMap?.mapType = if (satellite) AMap.MAP_TYPE_SATELLITE else AMap.MAP_TYPE_NORMAL
                aMap?.isTrafficEnabled = traffic
                appliedLayers = requested
            }
            scene?.sync(spots,legs,fitRequested,offline)
            fitRequested = false
            flushLocation()
        } catch (error: Throwable) { fail("高德地图绘制失败，可重试或使用本地示意",error) }
    }
    private fun flushLocation() {
        if (!gate.canRender) return
        val point = location ?: return
        val map = aMap ?: return
        try {
            val value = LatLng(point.lat,point.lng)
            val marker = locationMarker
            if (marker == null) locationMarker = map.addMarker(MarkerOptions().position(value).title("我的位置")
                .icon(BitmapDescriptorFactory.defaultMarker(BitmapDescriptorFactory.HUE_RED)))
            else marker.position = value
        } catch (error: Throwable) { fail("当前位置标记显示失败，可重试地图",error) }
    }
    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w,h,oldw,oldh)
        gate.measure(w,h); flush()
    }
    fun onResume() {
        if (!isAvailable) return
        try {
            mapView?.onResume(); gate.resume(SystemClock.elapsedRealtime())
            gate.measure(width,height)
            removeCallbacks(loadingTimeout)
            gate.remaining(SystemClock.elapsedRealtime())?.let { postDelayed(loadingTimeout,it) }
            flush()
        } catch (error: Throwable) { fail("高德地图恢复失败，可重试地图",error) }
    }
    fun onPause() {
        gate.pause(SystemClock.elapsedRealtime()); removeCallbacks(loadingTimeout)
        try { mapView?.onPause() } catch (error: Throwable) { fail("高德地图暂停失败，可重试地图",error) }
    }
    fun onDestroy() {
        gate.destroy(); removeCallbacks(loadingTimeout); onStateChanged = null
        try { mapView?.onDestroy() } catch (_: Throwable) { Log.w(TAG,"地图释放失败") }
        spots = emptyList(); legs = emptyList(); location = null
        scene = null; lines.clear(); routeMarkers.clear(); renderedPaths=emptyList(); highlighted=null
        locationMarker = null; aMap = null; mapView = null; isAvailable = false
    }
    fun onSaveInstanceState(outState: Bundle) {
        try {
            mapView?.onSaveInstanceState(outState)
            // A Bundle saved while loading has no route viewport to preserve.
            // READY also permits a genuinely fitted camera saved after pause.
            outState.putBoolean(CAMERA_READY_KEY, gate.state == MapLoadGate.State.READY && scene?.hasViewport == true)
        } catch (error: Throwable) {
            outState.putBoolean(CAMERA_READY_KEY, false)
            fail("地图状态保存失败，可重试地图",error)
        }
    }
    private fun fail(reason: String, error: Throwable? = null) {
        if (gate.state == MapLoadGate.State.DESTROYED) return
        gate.fail(); removeCallbacks(loadingTimeout); isAvailable = false; initError = reason; loadState = State.FAILED
        Log.w(TAG,reason + (error?.javaClass?.simpleName?.let { " ($it)" } ?: ""))
        onStateChanged?.invoke(State.FAILED)
    }
    fun highlightStep(legSeq: Int,stepIndex: Int) { highlighted=legSeq to stepIndex; applyHighlight() }
    private fun applyHighlight() {
        val selected=highlighted
        lines.zip(renderedPaths).forEach { (line,path) ->
            line.width=if (path.road && selected?.first == path.legSeq && selected.second in path.stepIndexes) 17f else if (path.road) 10f else 7f
        }
    }
    /** Locally drawn symbols, no removed DrivingRouteOverlay or extra navigation SDK. */
    private fun turnIcon(symbol: String): BitmapDescriptor {
        val size=(36*resources.displayMetrics.density).toInt().coerceAtLeast(36)
        val bitmap=Bitmap.createBitmap(size,size,Bitmap.Config.ARGB_8888)
        val canvas=Canvas(bitmap)
        val paint=Paint(Paint.ANTI_ALIAS_FLAG).apply { color=Color.WHITE }
        canvas.drawCircle(size/2f,size/2f,size*0.45f,paint)
        paint.color=Color.parseColor("#123B52"); paint.style=Paint.Style.STROKE; paint.strokeWidth=size*0.04f
        canvas.drawCircle(size/2f,size/2f,size*0.45f,paint)
        paint.style=Paint.Style.FILL; paint.textSize=size*0.6f; paint.textAlign=Paint.Align.CENTER
        canvas.drawText(symbol,size/2f,size/2f-(paint.ascent()+paint.descent())/2f,paint)
        return BitmapDescriptorFactory.fromBitmap(bitmap)
    }
    companion object {
        private const val TAG = "AskWayAmap"
        private const val CAMERA_READY_KEY = "askway_route_camera_ready"
    }
}
