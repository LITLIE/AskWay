package com.askway.app.location

/** Display policy is separate from automatic guide policy. */
class LocationDisplayGate {
    private var lastMillis=Long.MIN_VALUE
    fun evaluate(fix: LocationFix, nowElapsedMillis: Long): LocationFixGate.Result {
        val reason = invalidReason(fix,nowElapsedMillis)
            ?: if (fix.elapsedMillis <= lastMillis) "重复或倒序定位，等待新位置" else null
        if (reason != null) return LocationFixGate.Result(false,reason)
        lastMillis=fix.elapsedMillis
        return LocationFixGate.Result(true,if (fix.accuracyMeters > 50) "位置较粗略，可查看精度圈；精确设点需等待" else "位置已更新，可预览与选点")
    }
    fun reset() { lastMillis=Long.MIN_VALUE }
    companion object {
        fun invalidReason(fix: LocationFix, now: Long): String? = when {
            !fix.lat.isFinite() || !fix.lng.isFinite() || fix.lat !in -90.0..90.0 || fix.lng !in -180.0..180.0 -> "定位坐标无效"
            !fix.accuracyMeters.isFinite() || fix.accuracyMeters <= 0 -> "定位精度不可用，等待新位置"
            fix.elapsedMillis <= 0 || fix.elapsedMillis > now -> "定位时间无效"
            now-fix.elapsedMillis > 30_000 -> "位置已过期，等待新位置"
            else -> null
        }
        fun canSelect(fix: LocationFix?,now: Long,finePermission: Boolean) = finePermission && fix != null &&
            invalidReason(fix,now) == null && fix.accuracyMeters <= 50f
    }
}
