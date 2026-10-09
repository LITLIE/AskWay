package com.askway.app.location

/** elapsedMillis uses the same boot-relative monotonic clock as SystemClock.elapsedRealtime. */
data class LocationFix(val lat: Double, val lng: Double, val accuracyMeters: Float, val elapsedMillis: Long, val provider: String)

class LocationFixGate(private val maxAgeMillis: Long = 30_000, private val maxAccuracyMeters: Float = 50f) {
    data class Result(val accepted: Boolean, val reason: String)
    private var lastFixMillis = Long.MIN_VALUE
    fun evaluate(fix: LocationFix, nowElapsedMillis: Long): Result {
        val reason = when {
            !fix.lat.isFinite() || !fix.lng.isFinite() || fix.lat !in -90.0..90.0 || fix.lng !in -180.0..180.0 -> "定位坐标无效"
            !fix.accuracyMeters.isFinite() || fix.accuracyMeters <= 0 || fix.accuracyMeters > maxAccuracyMeters -> "定位精度不足，等待更准确的位置"
            fix.elapsedMillis <= 0 || fix.elapsedMillis > nowElapsedMillis -> "定位时间无效"
            nowElapsedMillis - fix.elapsedMillis > maxAgeMillis -> "定位已过期，等待新位置"
            fix.elapsedMillis <= lastFixMillis -> "重复或倒序定位，等待新位置"
            else -> null
        }
        if (reason != null) return Result(false, reason)
        lastFixMillis = fix.elapsedMillis
        return Result(true, "有效定位")
    }
    fun reset() { lastFixMillis = Long.MIN_VALUE }
}
