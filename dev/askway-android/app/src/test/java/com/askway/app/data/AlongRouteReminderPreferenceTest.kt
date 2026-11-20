package com.askway.app.data

import org.junit.Assert.*
import org.junit.Test

class AlongRouteReminderPreferenceTest {
    @Test fun defaultEnabledDoesNotWriteOrRequestLocation() {
        val writes=mutableListOf<Boolean>()
        val prefs=AlongRouteReminderPreference(persist={writes.add(it)})
        assertTrue(prefs.enabled);assertTrue(prefs.changes.value);assertTrue(writes.isEmpty())
    }
    @Test fun explicitDisabledPreferenceSurvivesReconstructionAndUpdatesImmediately() {
        var disk=false;val writes=mutableListOf<Boolean>()
        val prefs=AlongRouteReminderPreference(disk){disk=it;writes.add(it)}
        assertFalse(prefs.enabled);prefs.setEnabled(true)
        assertTrue(prefs.enabled);assertTrue(prefs.changes.value);assertTrue(disk)
        prefs.setEnabled(false);assertFalse(prefs.enabled);assertFalse(prefs.changes.value)
        val restored=AlongRouteReminderPreference(disk){disk=it}
        assertFalse(restored.enabled);assertEquals(listOf(true,false),writes)
    }
    @Test fun redundantTogglesDoNotWriteAndOnlyBooleansLeaveThePreferenceBoundary() {
        val writes=mutableListOf<Boolean>();val prefs=AlongRouteReminderPreference(true){writes.add(it)}
        prefs.setEnabled(true);prefs.setEnabled(false);prefs.setEnabled(false);prefs.setEnabled(true)
        assertEquals(listOf(false,true),writes)
    }
}
