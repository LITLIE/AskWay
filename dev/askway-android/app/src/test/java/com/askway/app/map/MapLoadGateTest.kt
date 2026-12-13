package com.askway.app.map

import org.junit.Assert.*
import org.junit.Test

class MapLoadGateTest {
    @Test fun loadedMapWaitsForMeasuredSizeAndForegroundBeforeRendering() {
        val gate=MapLoadGate(); gate.resume(100); gate.loaded()
        assertFalse(gate.canRender); gate.measure(400,0); assertFalse(gate.canRender)
        gate.measure(400,220); assertTrue(gate.canRender)
        gate.pause(300); assertFalse(gate.canRender); gate.resume(600); assertTrue(gate.canRender)
    }
    @Test fun pausedTimeCannotExpireLoadingAndForegroundBudgetResumes() {
        val gate=MapLoadGate(1000); gate.resume(0); gate.pause(400)
        assertNull(gate.remaining(10_000)); assertFalse(gate.timeout(10_000))
        gate.resume(10_000); assertEquals(600L,gate.remaining(10_000))
        assertFalse(gate.timeout(10_599)); assertTrue(gate.timeout(10_600))
    }
    @Test fun lateLoadedCallbacksCannotReviveFailedOrDestroyedMaps() {
        val failed=MapLoadGate(); failed.fail(); assertFalse(failed.loaded()); assertEquals(MapLoadGate.State.FAILED,failed.state)
        val dead=MapLoadGate(); dead.destroy(); dead.resume(200); dead.measure(400,220)
        assertFalse(dead.loaded()); assertFalse(dead.canRender); assertNull(dead.remaining(500)); assertEquals(MapLoadGate.State.DESTROYED,dead.state)
    }
    @Test fun loadWhilePausedQueuesReadinessUntilResumeWithoutTimingOut() {
        val gate=MapLoadGate(1000); gate.resume(0); gate.pause(300); gate.measure(400,220); gate.loaded()
        assertFalse(gate.canRender); assertFalse(gate.timeout(100_000)); gate.resume(100_000); assertTrue(gate.canRender)
    }
}
