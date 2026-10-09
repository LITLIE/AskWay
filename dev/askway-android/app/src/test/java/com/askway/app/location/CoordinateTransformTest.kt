package com.askway.app.location

import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Test

class CoordinateTransformTest {
    @Test
    fun mainlandWgs84_matchesKnownGcj02Reference() {
        val gps = CoordinateTransform.Coordinate(39.915, 116.404, CoordinateTransform.System.WGS84)

        val actual = CoordinateTransform.toGcj02(gps)

        // Standard GCJ-02 reference pair, independent of the implementation under test.
        assertEquals(39.91640428150164, actual.lat, 0.00000001)
        assertEquals(116.41024449916938, actual.lng, 0.00000001)
        assertEquals(CoordinateTransform.System.GCJ02, actual.system)
    }

    @Test
    fun outsideChina_preservesCoordinates() {
        val gps = CoordinateTransform.Coordinate(51.5074, -0.1278, CoordinateTransform.System.WGS84)

        val actual = CoordinateTransform.toGcj02(gps)

        assertEquals(gps.lat, actual.lat, 0.0)
        assertEquals(gps.lng, actual.lng, 0.0)
    }

    @Test
    fun amapGcj02_isNotConvertedAgain() {
        val amap = CoordinateTransform.Coordinate(22.2654, 113.5747, CoordinateTransform.System.GCJ02)

        assertSame(amap, CoordinateTransform.toGcj02(amap))
    }

    @Test
    fun normalizedSystemFix_isIdempotent() {
        val gps = CoordinateTransform.Coordinate(22.2654, 113.5747, CoordinateTransform.System.WGS84)
        val normalized = CoordinateTransform.toGcj02(gps)

        assertSame(normalized, CoordinateTransform.toGcj02(normalized))
    }
}
