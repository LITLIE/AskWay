package com.askway.app.location

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager as SystemLocationManager
import android.os.Bundle
import android.os.Looper

/**
 * LocationManager —— 前台定位封装（基于系统 LocationManager）。
 *
 * 设计：
 *   - 仅前台定位（不做后台常驻，符合隐私最小化要求 §7）
 *   - 同时订阅 GPS / NETWORK 两个 provider，任一可用即可；优先使用精度更高者
 *   - 系统定位为 WGS84，在此唯一入口转为 GCJ-02 后回调；高德 SDK 的 GCJ-02 结果不应再转换
 *   - 通过 [Callback] 回调经纬度与精度；失败/无提供者回调 [Callback.onFailure]
 *   - 使用 lastKnownLocation 先给一个初始值，提升首帧体验
 *
 * 注意：调用前须确保已授予定位权限，否则内部捕获 SecurityException 并回调失败。
 */
class LocationManager(private val context: Context) : ForegroundLocationController.Source {

    /** 定位回调。 */
    interface Callback {
        /**
         * 收到定位结果。
         * @param lat 纬度（GCJ-02；转换范围外保留原坐标）
         * @param lng 经度（GCJ-02；转换范围外保留原坐标）
         * @param accuracyMeters 水平精度（米，越小越准）
         */
        fun onLocation(fix: LocationFix)

        /**
         * 定位失败（无提供者 / 权限不足 / 未知错误）。
         * @param reason 可读原因
         */
        fun onFailure(reason: String)
    }

    private val system: SystemLocationManager =
        context.applicationContext.getSystemService(Context.LOCATION_SERVICE) as SystemLocationManager

    private var callback: Callback? = null
    private var running = false
    private var generation=0L
    private var listener: LocationListener?=null

    private fun listener(captured: Long) = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            if(captured==generation) dispatchSystemLocation(location)
        }

        @Deprecated("Deprecated in API 29", ReplaceWith(""))
        override fun onStatusChanged(provider: String, status: Int, extras: Bundle?) { /* no-op */ }

        override fun onProviderEnabled(provider: String) { /* no-op */ }

        override fun onProviderDisabled(provider: String) {
            if (captured==generation && running && !anyProviderEnabled()) {
                callback?.onFailure("定位服务已关闭，请在系统设置中开启")
            }
        }
    }

    /**
     * 启动前台定位。
     * @param callback 定位回调
     */
    @SuppressLint("MissingPermission")
    fun start(callback: Callback) {
        stop()
        this.callback = callback
        val activeListener=listener(generation).also { listener=it }
        if (!anyProviderEnabled()) {
            callback.onFailure("设备未开启定位服务")
            return
        }
        try {
            val minTimeMs = 3000L      // 最快 3 秒一次
            val minDistanceM = 0f      // 静止启动也需要连续的新鲜、高精度观测
            val providers = listOf(
                SystemLocationManager.GPS_PROVIDER,
                SystemLocationManager.NETWORK_PROVIDER
            )
            var registered = false
            for (provider in providers) {
                if (system.isProviderEnabled(provider)) {
                    system.requestLocationUpdates(provider, minTimeMs, minDistanceM, activeListener, Looper.getMainLooper())
                    registered = true
                }
            }
            if (!registered) {
                callback.onFailure("无可用的定位提供者")
                return
            }
            running = true
            lastKnown()?.let { dispatchSystemLocation(it) }
        } catch (se: SecurityException) {
            callback.onFailure("定位权限缺失，无法获取位置")
            stop()
        } catch (t: Throwable) {
            callback.onFailure("定位启动失败，可重试或使用手动选点")
            stop()
        }
    }

    /** 停止定位并移除监听。 */
    override fun stop() {
        generation++
        callback = null
        try {
            listener?.let { system.removeUpdates(it) }
        } catch (_: Throwable) {
        } finally {
            running = false; listener=null
        }
    }
    override fun start(onFix: (LocationFix)->Unit,onFailure: (String)->Unit) = start(object : Callback {
        override fun onLocation(fix: LocationFix) = onFix(fix)
        override fun onFailure(reason: String) = onFailure.invoke(reason)
    })

    /** 是否正在定位。 */
    val isRunning: Boolean
        get() = running

    /**
     * 获取最近一次系统原始位置（WGS84，可能为 null）；交付地图/围栏前须走 dispatchSystemLocation。
     */
    @SuppressLint("MissingPermission")
    fun lastKnown(): Location? {
        return try {
            val gps = system.getLastKnownLocation(SystemLocationManager.GPS_PROVIDER)
            val net = system.getLastKnownLocation(SystemLocationManager.NETWORK_PROVIDER)
            when {
                gps == null -> net
                net == null -> gps
                else -> if (gps.elapsedRealtimeNanos >= net.elapsedRealtimeNanos) gps else net
            }
        } catch (se: SecurityException) {
            null
        } catch (t: Throwable) {
            null
        }
    }

    /** Live fixes and last-known fixes share the same conversion boundary. */
    private fun dispatchSystemLocation(location: Location) {
        if (!running) return
        val point = CoordinateTransform.toGcj02(
            CoordinateTransform.Coordinate(
                location.latitude,
                location.longitude,
                CoordinateTransform.System.WGS84
            )
        )
        callback?.onLocation(LocationFix(point.lat,point.lng,
            if (location.hasAccuracy()) location.accuracy else Float.POSITIVE_INFINITY,
            location.elapsedRealtimeNanos / 1_000_000L,location.provider ?: "unknown"))
    }

    private fun anyProviderEnabled(): Boolean =
        try {
            system.isProviderEnabled(SystemLocationManager.GPS_PROVIDER) ||
                system.isProviderEnabled(SystemLocationManager.NETWORK_PROVIDER)
        } catch (t: Throwable) {
            false
        }

}
