package com.askway.app.ui.typography

import org.junit.Assert.*
import org.junit.Test

class DateTimeInputTest {
    @Test fun dateKeepsTheExistingApiFormatAndValidLeapDay() {
        assertEquals("2028-02-29", DateTimeInput.date(" 2028-02-29 "))
        assertEquals("2026-11-11", DateTimeInput.date("2026-11-11"))
    }
    @Test fun dateRejectsOverflowAndTrailingText() {
        listOf("2026-02-29", "2026-04-31", "2026-13-01", "2026-11-11x", "26-11-11", "").forEach { assertNull(it, DateTimeInput.date(it)) }
    }
    @Test fun timeNormalizesDigitsWithoutChangingTheSelectedTime() {
        assertEquals("08:00", DateTimeInput.time(" 8:0 "))
        assertEquals("23:59", DateTimeInput.time("23:59"))
        assertEquals("00:00", DateTimeInput.time("0:0"))
    }
    @Test fun timeRejectsInvalidValuesAndPartialInput() {
        listOf("24:00", "12:60", "-1:00", "08:00x", "0800", "8:", "").forEach { assertNull(it, DateTimeInput.time(it)) }
    }
}
