package com.askway.app.location

import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * GeoUtils —— 地理计算工具（Haversine 球面距离）。
 *
 * 全项目坐标统一 GCJ-02（§5.4），此处不做坐标系转换，仅做球面距离估算。
 */
object GeoUtils {

    /** 地球平均半径（米）。 */
    private const val EARTH_RADIUS_METERS = 6_371_008.8

    /**
     * 计算两坐标点间的球面距离（米）。
     * @param lat1 起点纬度
     * @param lng1 起点经度
     * @param lat2 终点纬度
     * @param lng2 终点经度
     * @return 距离（米）
     */
    fun distanceMeters(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Double {
        val dLat = Math.toRadians(lat2 - lat1)
        val dLng = Math.toRadians(lng2 - lng1)
        val a = sin(dLat / 2).pow(2.0) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLng / 2).pow(2.0)
        val c = 2 * asin(min(1.0, sqrt(a)))
        return EARTH_RADIUS_METERS * c
    }

    /**
     * 人类可读的距离格式。
     * @param meters 距离（米）
     * @return 如 "85 米" 或 "1.2 公里"
     */
    fun formatDistance(meters: Double): String =
        if (meters < 1000) {
            "${meters.toInt()} 米"
        } else {
            val km = meters / 1000.0
            "${(Math.round(km * 10) / 10.0)} 公里"
        }
}
