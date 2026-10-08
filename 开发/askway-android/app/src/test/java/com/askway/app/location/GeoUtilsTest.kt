package com.askway.app.location

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * GeoUtils 单元测试（Haversine 距离）。
 */
class GeoUtilsTest {

    /** 同点距离为 0。 */
    @Test
    fun samePoint_isZero() {
        val d = GeoUtils.distanceMeters(22.2654, 113.5747, 22.2654, 113.5747)
        assertEquals(0.0, d, 0.001)
    }

    /** 同一纬度上经度差 0.0001° ≈ 10.3 米（珠海纬度）。 */
    @Test
    fun smallLngDelta_isAboutTenMeters() {
        val d = GeoUtils.distanceMeters(22.2654, 113.5747, 22.2654, 113.5748)
        assertTrue("期望约 10 米，实际 $d", d > 8.0 && d < 13.0)
    }

    /** ZS-001 到 ZS-005 的量级在 1 公里左右。 */
    @Test
    fun zs001ToZs005_isKilometerScale() {
        val d = GeoUtils.distanceMeters(22.2654, 113.5747, 22.2755, 113.5733)
        assertTrue("期望 1~2 公里，实际 $d", d > 1000.0 && d < 1500.0)
    }

    /** 距离格式化：<1000 用米，>=1000 用公里。 */
    @Test
    fun formatDistance_switchesUnitAtOneKm() {
        assertEquals("85 米", GeoUtils.formatDistance(85.4))
        assertTrue(GeoUtils.formatDistance(1234.0).contains("公里"))
    }
}
