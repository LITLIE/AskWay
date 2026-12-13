package com.askway.app.guide

import com.askway.app.location.*
import com.askway.app.testing.ManualCallbackScheduler
import org.junit.Assert.*
import org.junit.Test

/** Exercises the same controller -> guide consumer -> TriggerEngine composition used by TripDetail. */
class ForegroundGuideIntegrationTest {
    private class Source : ForegroundLocationController.Source {
        lateinit var fix: (LocationFix)->Unit; lateinit var fail: (String)->Unit
        var starts=0
        override fun start(onFix: (LocationFix)->Unit,onFailure: (String)->Unit) { starts++; fix=onFix; fail=onFailure }
        override fun stop() = Unit
    }
    private class Session {
        val source=Source(); val engine=TriggerEngine(); var now=100_000L; var fine=true; var guideEnabled=true
        val clock=ManualCallbackScheduler { now }
        var displays=0; val triggered=mutableListOf<String>(); val unavailable=mutableListOf<ForegroundLocationController.UnavailableKind>()
        val consumer=GuideLocationConsumer(LocationFixGate(),{now},{guideEnabled},{fine},engine::reset,{ value ->
            val result=engine.observe(value.lat,value.lng,listOf(TriggerEngine.Target("a","合成",22.0,113.0,100.0)),emptySet(),emptyMap(),now)
            result.triggerActivityId?.let(triggered::add)
        },{})
        val controller=ForegroundLocationController(source,{now},{true},{ displays++; consumer.onFix(it) },{},
            { unavailable+=it.kind; consumer.onUnavailable(it) },clock)
        init { controller.visible(true); controller.request() }
        fun fresh(accuracy: Float=10f) { now++; source.fix(LocationFix(22.0,113.0,accuracy,now,"synthetic")) }
    }
    @Test fun ordinaryThreeFreshPreciseObservationsStillTriggerWithOneSharedStream() {
        val s=Session(); s.fresh(); s.fresh(); assertTrue(s.triggered.isEmpty()); s.fresh()
        assertEquals(listOf("a"),s.triggered); assertEquals(3,s.displays); assertEquals(1,s.source.starts)
    }
    @Test fun twoHitsThenAnyDisplayRejectedFixCannotTriggerOnNextFreshFix() {
        val corruptions: List<(LocationFix)->LocationFix> = listOf({it},{it.copy(elapsedMillis=it.elapsedMillis-1)},
            {it.copy(lat=Double.NaN)},{it.copy(accuracyMeters=0f)},{it.copy(accuracyMeters=Float.NaN)},
            {it.copy(elapsedMillis=it.elapsedMillis+1)},{it.copy(elapsedMillis=it.elapsedMillis-30_001)})
        for(corrupt in corruptions) {
            val s=Session(); s.fresh(); s.fresh()
            s.source.fix(corrupt(LocationFix(22.0,113.0,10f,s.now,"synthetic"))); s.fresh()
            assertTrue("rejected fix must break the previous observation run",s.triggered.isEmpty())
            assertEquals(1,s.engine.hitCountOf("a")); assertEquals(3,s.displays)
            assertEquals(ForegroundLocationController.UnavailableKind.REJECTED,s.unavailable.last())
        }
    }
    @Test fun sourceFailureResetsGuideBeforeExplicitStreamRestart() {
        val s=Session(); s.fresh(); s.fresh(); s.source.fail("定位服务已关闭")
        s.controller.request(); s.fresh()
        assertTrue(s.triggered.isEmpty()); assertEquals(1,s.engine.hitCountOf("a"))
        assertEquals(ForegroundLocationController.UnavailableKind.FAILED,s.unavailable.single())
    }
    @Test fun silentExpiryBreaksObservationRunBeforeNextFreshFix() {
        val s=Session(); s.fresh(); s.fresh(); s.now+=30_001; s.fresh()
        assertTrue(s.triggered.isEmpty()); assertEquals(1,s.engine.hitCountOf("a"))
        assertEquals(ForegroundLocationController.UnavailableKind.EXPIRED,s.unavailable.single())
    }
    @Test fun coarseFixStillDisplaysButBreaksGuideRunAndMapOnlyNeverEnablesGuide() {
        val s=Session(); s.fresh(); s.fresh(); s.fresh(300f); s.fresh()
        assertEquals(4,s.displays); assertTrue(s.triggered.isEmpty()); assertEquals(1,s.engine.hitCountOf("a"))
        s.guideEnabled=false; repeat(5) { s.fresh() }; assertTrue(s.triggered.isEmpty())
    }
    @Test fun missingFinePermissionBreaksGuideRunEvenForAccurateDisplayedFix() {
        val s=Session(); s.fresh(); s.fresh(); s.fine=false; s.fresh(); s.fine=true; s.fresh()
        assertEquals(4,s.displays); assertTrue(s.triggered.isEmpty()); assertEquals(1,s.engine.hitCountOf("a"))
    }
    @Test fun silentExpiryResetsGuideEvenWhenNoFurtherFixArrives() {
        val s=Session(); s.fresh(); s.fresh(); s.now+=30_001; s.clock.runDue()
        assertEquals(0,s.engine.hitCountOf("a")); assertTrue(s.triggered.isEmpty())
        assertEquals(ForegroundLocationController.UnavailableKind.EXPIRED,s.unavailable.single())
        s.fresh(); assertEquals(1,s.engine.hitCountOf("a")); assertTrue(s.triggered.isEmpty())
    }
}
