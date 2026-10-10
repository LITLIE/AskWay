package com.askway.app.map

import android.content.Context
import android.graphics.Color
import android.os.Bundle
import android.util.Log
import android.widget.FrameLayout
import com.amap.api.maps.AMap
import com.amap.api.maps.CameraUpdateFactory
import com.amap.api.maps.MapView
import com.amap.api.maps.MapsInitializer
import com.amap.api.maps.model.BitmapDescriptorFactory
import com.amap.api.maps.model.LatLng
import com.amap.api.maps.model.LatLngBounds
import com.amap.api.maps.model.MarkerOptions
import com.amap.api.maps.model.Marker
import com.amap.api.maps.model.PolylineOptions
import com.amap.api.maps.model.Polyline
import com.askway.app.trip.Spot

/**
 * AmapViewWrapper —— 高德地图封装（有有效 Key 时使用）。
 *
 * 生命周期方法需由宿主（Fragment）转发：onCreate / onResume / onPause / onDestroy / onSaveInstanceState。
 *
 * 容错：若高德 SDK 初始化失败（如 Key 未绑定 release SHA1 → ERROR_CODE_INVALID_KEY），
 * [init] 会返回 false 且不抛异常，交由上层降级为 [SimpleMapView]。
 */
class AmapViewWrapper(context: Context) : FrameLayout(context) {
    enum class State { LOADING, READY, FAILED }
    var onStateChanged: ((State) -> Unit)? = null
    var loadState = State.LOADING; private set
    private var destroyed = false
    private var loaded = false
    private val loadingTimeout = Runnable {
        if (!destroyed && !loaded) {
            isAvailable = false
            initError = "地图加载超时"
            loadState = State.FAILED
            onStateChanged?.invoke(State.FAILED)
        }
    }

    /** 地图是否可用（SDK 初始化成功）。 */
    var isAvailable: Boolean = false
        private set

    /** 初始化失败原因（可读）。 */
    var initError: String? = null
        private set

    private var mapView: MapView? = null
    private var aMap: AMap? = null
    private var locationMarker: Marker? = null
    private var routeLine: Polyline? = null
    private var scene: MapScene? = null

    /**
     * 初始化高德地图。
     * @return 是否成功初始化
     */
    fun init(privacyAccepted: Boolean): Boolean {
        if (mapView != null) return isAvailable
        if (!privacyAccepted) { initError = "尚未同意在线地图服务"; return false }
        return try {
            MapsInitializer.updatePrivacyShow(context,true,true)
            MapsInitializer.updatePrivacyAgree(context,true)
            val view = MapView(context)
            mapView = view
            addView(
                view,
                LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
            )
            val map = view.map
            if (map == null) {
                initError = "高德地图实例为空（可能 Key 无效或未绑定当前包名/SHA1）"
                isAvailable = false
                return false
            }
            map.uiSettings.isZoomControlsEnabled = false
            map.uiSettings.isMyLocationButtonEnabled = false
            map.uiSettings.isCompassEnabled = true
            mapView = view
            aMap = map
            scene = MapScene(object : MapScene.Surface {
                override fun add(spot: Spot): MapScene.Marker {
                    val marker = map.addMarker(MarkerOptions().position(LatLng(spot.lat,spot.lng))
                        .title("${spot.seq}. ${spot.name}").snippet(spot.reason)) ?: error("地图标记创建失败")
                    return object : MapScene.Marker {
                        override fun update(spot: Spot) {
                            val selected = marker.isInfoWindowShown
                            marker.position = LatLng(spot.lat,spot.lng)
                            marker.title = "${spot.seq}. ${spot.name}"
                            marker.snippet = spot.reason
                            if (selected) marker.showInfoWindow()
                        }
                        override fun remove() { marker.remove() }
                    }
                }
                override fun route(spots: List<Spot>) {
                    val points = spots.map { LatLng(it.lat,it.lng) }
                    if (points.size < 2) { routeLine?.remove(); routeLine = null }
                    else {
                        val line = routeLine
                        if (line == null) routeLine = map.addPolyline(PolylineOptions().addAll(points)
                            .width(10f).color(Color.parseColor("#0B6E99")))
                        else line.points = points
                    }
                }
                override fun fit(spots: List<Spot>) {
                    val points = spots.map { LatLng(it.lat,it.lng) }
                    if (points.size >= 2) {
                        val bounds = LatLngBounds.Builder()
                        points.forEach { bounds.include(it) }
                        map.moveCamera(CameraUpdateFactory.newLatLngBounds(bounds.build(),100))
                    } else map.moveCamera(CameraUpdateFactory.newLatLngZoom(points.first(),16f))
                }
            })
            map.setOnMapLoadedListener {
                if (!destroyed) {
                    loaded = true
                    loadState = State.READY
                    removeCallbacks(loadingTimeout)
                    onStateChanged?.invoke(State.READY)
                }
            }
            isAvailable = true
            postDelayed(loadingTimeout,12_000)
            true
        } catch (t: Throwable) {
            initError = t.message ?: "高德地图初始化异常"
            Log.w(TAG, "高德地图初始化失败，将降级为离线示意地图", t)
            isAvailable = false
            false
        }
    }

    /**
     * 绘制站点与顺序连线。
     * @param spots 站点列表（带坐标）
     * @param current 当前位置（纬度, 经度），可为 null
     */
    fun renderSpots(spots: List<Spot>, current: Pair<Double, Double>?) {
        updateSpots(spots)
        current?.let { (lat,lng) -> updateLocation(lat,lng) }
    }

    /** Metadata refresh updates markers in place, keeping camera, selection and GPS marker. */
    fun updateSpots(spots: List<Spot>) {
        try {
            scene?.sync(spots)
        } catch (t: Throwable) {
            Log.w(TAG, "renderSpots 失败", t)
            loadState = State.FAILED
            onStateChanged?.invoke(State.FAILED)
        }
    }

    /** GPS updates preserve route markers, open info windows and the user's camera. */
    fun updateLocation(lat: Double, lng: Double) {
        val map = aMap ?: return
        try {
            val point = LatLng(lat,lng)
            val marker = locationMarker
            if (marker == null) locationMarker = map.addMarker(MarkerOptions().position(point).title("我的位置")
                .icon(BitmapDescriptorFactory.defaultMarker(BitmapDescriptorFactory.HUE_RED)))
            else marker.position = point
        } catch (error: Exception) { Log.w(TAG,"当前位置标记更新失败",error) }
    }

    /** 转发 MapView.onCreate。 */
    fun onCreate(savedInstanceState: Bundle?) {
        try {
            mapView?.onCreate(savedInstanceState)
        } catch (t: Throwable) {
            Log.w(TAG, "onCreate 失败", t)
        }
    }

    /** 转发 MapView.onResume。 */
    fun onResume() {
        try {
            mapView?.onResume()
        } catch (t: Throwable) {
            Log.w(TAG, "onResume 失败", t)
        }
    }

    /** 转发 MapView.onPause。 */
    fun onPause() {
        try {
            mapView?.onPause()
        } catch (t: Throwable) {
            Log.w(TAG, "onPause 失败", t)
        }
    }

    /** 转发 MapView.onDestroy。 */
    fun onDestroy() {
        destroyed = true
        removeCallbacks(loadingTimeout)
        onStateChanged = null
        try {
            mapView?.onDestroy()
        } catch (t: Throwable) {
            Log.w(TAG, "onDestroy 失败", t)
        }
        scene = null; routeLine = null; locationMarker = null; aMap = null; mapView = null
    }

    /** 转发 MapView.onSaveInstanceState。 */
    fun onSaveInstanceState(outState: Bundle) {
        try {
            mapView?.onSaveInstanceState(outState)
        } catch (t: Throwable) {
            Log.w(TAG, "onSaveInstanceState 失败", t)
        }
    }

    companion object {
        private const val TAG = "AskWayAmap"
    }
}
