package com.askway.app.location

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

/** Coordinate metadata prevents an AMap/GCJ-02 location from being converted twice. */
object CoordinateTransform {
    enum class System { WGS84, GCJ02 }

    data class Coordinate(val lat: Double, val lng: Double, val system: System)

    /**
     * Normalize a system GPS fix to the GCJ-02 coordinates used by AMap and our spots.
     * AMap SDK fixes must be tagged GCJ02; never infer a coordinate system from its values.
     * Outside the conventional China conversion bounds, coordinates remain unchanged.
     */
    fun toGcj02(coordinate: Coordinate): Coordinate {
        if (coordinate.system == System.GCJ02) return coordinate
        val lat = coordinate.lat
        val lng = coordinate.lng
        if (!lat.isFinite() || !lng.isFinite() ||
            lat !in 0.8293..55.8271 || lng !in 72.004..137.8347
        ) return coordinate

        val x = lng - 105.0
        val y = lat - 35.0
        var dLat = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * sqrt(abs(x))
        dLat += (20.0 * sin(6.0 * x * PI) + 20.0 * sin(2.0 * x * PI)) * 2.0 / 3.0
        dLat += (20.0 * sin(y * PI) + 40.0 * sin(y * PI / 3.0)) * 2.0 / 3.0
        dLat += (160.0 * sin(y * PI / 12.0) + 320.0 * sin(y * PI / 30.0)) * 2.0 / 3.0

        var dLng = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * sqrt(abs(x))
        dLng += (20.0 * sin(6.0 * x * PI) + 20.0 * sin(2.0 * x * PI)) * 2.0 / 3.0
        dLng += (20.0 * sin(x * PI) + 40.0 * sin(x * PI / 3.0)) * 2.0 / 3.0
        dLng += (150.0 * sin(x * PI / 12.0) + 300.0 * sin(x * PI / 30.0)) * 2.0 / 3.0

        val radLat = lat * PI / 180.0
        val sinLat = sin(radLat)
        val magic = 1.0 - ECCENTRICITY_SQUARED * sinLat * sinLat
        val sqrtMagic = sqrt(magic)
        dLat = dLat * 180.0 / ((SEMI_MAJOR_AXIS * (1.0 - ECCENTRICITY_SQUARED)) / (magic * sqrtMagic) * PI)
        dLng = dLng * 180.0 / (SEMI_MAJOR_AXIS / sqrtMagic * cos(radLat) * PI)
        return Coordinate(lat + dLat, lng + dLng, System.GCJ02)
    }

    private const val SEMI_MAJOR_AXIS = 6_378_245.0
    private const val ECCENTRICITY_SQUARED = 0.00669342162296594323
}
