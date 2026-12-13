package com.askway.app.location

import org.junit.Assert.*
import org.junit.Test

class LocationDisplayGateTest {
    private fun fix(accuracy: Float = 20f, time: Long = 99_999) = LocationFix(22.26,113.54,accuracy,time,"synthetic")
    @Test fun coarseFixIsVisibleWithoutWeakeningGuideGate() {
        assertTrue(LocationDisplayGate().evaluate(fix(300f),100_000).accepted)
        assertFalse(LocationFixGate().evaluate(fix(300f),100_000).accepted)
    }
}
