package com.askway.app.location

import com.askway.app.testing.ManualCallbackScheduler
import org.junit.Assert.*
import org.junit.Test

class ForegroundExpiryTest {
    private class Session {
        var now=100_000L; var current=true; lateinit var fix: (LocationFix)->Unit
        val clock=ManualCallbackScheduler { now }
        val events=mutableListOf<ForegroundLocationController.Unavailable>(); val statuses=mutableListOf<String>()
        val source=object : ForegroundLocationController.Source {
            override fun start(onFix: (LocationFix)->Unit,onFailure: (String)->Unit) { fix=onFix }
            override fun stop() = Unit
        }
        val controller=ForegroundLocationController(source,{now},{current},{},statuses::add,events::add,clock)
        init { controller.visible(true); controller.request() }
        fun emit() { fix(LocationFix(22.0,113.0,10f,now,"synthetic")) }
    }
    @Test fun silenceExpiresAtFirstInvalidMillisecondWithoutAnotherProviderCallback() {
        val s=Session(); s.emit(); s.now+=30_000; s.clock.runDue()
        assertNotNull(s.controller.fresh()); assertTrue(s.events.isEmpty())
        s.now++; s.clock.runDue()
        assertNull(s.controller.latest); assertNull(s.controller.fresh())
        assertEquals(listOf(ForegroundLocationController.UnavailableKind.EXPIRED),s.events.map { it.kind })
        assertEquals("位置已过期，等待新位置",s.statuses.last())
    }
    @Test fun replacedFixSurvivesOldCancelledExpiryAndExpiresOnItsOwnDeadline() {
        val s=Session(); s.emit(); s.now+=1000; s.emit(); s.clock.deliverEvenIfCancelled(0)
        assertNotNull(s.controller.fresh()); assertTrue(s.events.isEmpty())
        s.now=130_001; s.clock.runDue(); assertNotNull(s.controller.fresh()); assertTrue(s.events.isEmpty())
        s.now=131_001; s.clock.runDue(); assertNull(s.controller.latest); assertEquals(1,s.events.size)
    }
    @Test fun hiddenStoppedOrChangedScopeNeverReceivesOldExpiry() {
        for(action in listOf<(Session)->Unit>({it.controller.visible(false)},{it.controller.stop()},{it.current=false;it.controller.stop()})) {
            val s=Session(); s.emit(); action(s); s.now+=31_000; s.clock.runDue(); s.clock.deliverEvenIfCancelled(0)
            assertTrue(s.events.isEmpty()); assertNull(s.controller.fresh())
        }
    }
    @Test fun returnFromHiddenPageExpiresOldStateBeforeAnyNewFix() {
        val s=Session(); s.emit(); s.controller.visible(false); s.now+=31_000; s.controller.visible(true)
        assertNull(s.controller.latest); assertEquals(ForegroundLocationController.UnavailableKind.EXPIRED,s.events.single().kind)
    }
}
