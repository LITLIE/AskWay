package com.askway.app.ui.typography

import org.junit.Assert.*
import org.junit.Test

class TypographyRefreshGateTest {
    @Test fun pausedStyleChangeStillRefreshesOnResumeWithTheSameStamp() {
        val gate=TypographyRefreshGate();var rendered=0
        assertTrue(gate.select("LARGE:config-one"));gate.refreshWhenReady(false){rendered++};assertEquals(0,rendered)
        assertFalse(gate.select("LARGE:config-one"));gate.refreshWhenReady(true){rendered++};assertEquals(1,rendered)
    }
    @Test fun unchangedReadyStyleDoesNotRefreshRepeatedly() {
        val gate=TypographyRefreshGate();var rendered=0
        gate.select("STANDARD:day");gate.refreshWhenReady(true){rendered++}
        repeat(3){assertFalse(gate.select("STANDARD:day"));gate.refreshWhenReady(true){rendered++}}
        assertEquals(1,rendered)
    }
    @Test fun failedIconRefreshKeepsWorkForAnotherReadyFrame() {
        val gate=TypographyRefreshGate();gate.select("SMALL:day");var calls=0
        try {gate.refreshWhenReady(true){calls++;throw IllegalStateException("synthetic icon failure")};fail("Expected failure")}catch(_:IllegalStateException){}
        assertFalse(gate.select("SMALL:day"));gate.refreshWhenReady(true){calls++};gate.refreshWhenReady(true){calls++}
        assertEquals(2,calls)
    }
    @Test fun newConfigurationOrThemeRefreshesWithoutChangingTier() {
        val gate=TypographyRefreshGate();var rendered=0
        gate.select("STANDARD:day");gate.refreshWhenReady(true){rendered++}
        assertTrue(gate.select("STANDARD:night"));gate.refreshWhenReady(true){rendered++}
        assertEquals(2,rendered)
    }
}
