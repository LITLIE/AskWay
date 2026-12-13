package com.askway.app.ui.typography

import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class TextScalePreferenceTest {
    @Test fun missingDamagedAndWrongCaseValuesUseStandard() {
        listOf(null,"","garbage","large"," LARGE ").forEach { assertEquals(TextScale.STANDARD,TextScale.parse(it)) }
        assertEquals(TextScale.SMALL,TextScale.parse("SMALL"))
        assertEquals(TextScale.LARGE,TextScale.parse("LARGE"))
    }
    @Test fun selectedEnumPersistsAndNewPreferenceRestoresIt() {
        var disk:String?=null
        val writes=mutableListOf<String>()
        val pref=TextScalePreference(TextScale.parse(disk)){disk=it.name;writes.add(it.name)}
        assertEquals(TextScale.STANDARD,pref.current);assertTrue(writes.isEmpty())
        pref.select(TextScale.SMALL);assertEquals(TextScale.SMALL,pref.current)
        pref.select(TextScale.LARGE);assertEquals(TextScale.LARGE,pref.changes.value)
        assertEquals(listOf("SMALL","LARGE"),writes)
        assertEquals(TextScale.LARGE,TextScalePreference(TextScale.parse(disk)){}.current)
    }
    @Test fun selectingSameTierDoesNotWriteOrEmitAgain() = runBlocking {
        val writes=mutableListOf<TextScale>();val seen=mutableListOf<TextScale>()
        val pref=TextScalePreference(TextScale.STANDARD){writes.add(it)}
        val job=launch(Dispatchers.Unconfined,start=CoroutineStart.UNDISPATCHED){pref.changes.collect {seen.add(it)}}
        try {
            pref.select(TextScale.STANDARD);pref.select(TextScale.LARGE);pref.select(TextScale.LARGE);pref.select(TextScale.STANDARD)
            assertEquals(listOf(TextScale.LARGE,TextScale.STANDARD),writes)
            assertEquals(listOf(TextScale.STANDARD,TextScale.LARGE,TextScale.STANDARD),seen)
        } finally {job.cancel()}
    }
    @Test fun persistenceCompletesBeforeObserversReceiveNewTier() = runBlocking {
        var disk=TextScale.STANDARD;val pairs=mutableListOf<Pair<TextScale,TextScale>>()
        val pref=TextScalePreference(disk){disk=it}
        val job=launch(Dispatchers.Unconfined,start=CoroutineStart.UNDISPATCHED){pref.changes.collect {pairs.add(it to disk)}}
        try {pref.select(TextScale.SMALL);assertEquals(listOf(TextScale.STANDARD to TextScale.STANDARD,TextScale.SMALL to TextScale.SMALL),pairs)} finally {job.cancel()}
    }
    @Test fun failedPersistenceLeavesCurrentAndPublishedTierUnchanged() {
        val pref=TextScalePreference(TextScale.STANDARD){throw IllegalStateException("synthetic persistence failure")}
        try {pref.select(TextScale.LARGE);fail("Expected failure")} catch(_:IllegalStateException) {}
        assertEquals(TextScale.STANDARD,pref.current);assertEquals(TextScale.STANDARD,pref.changes.value)
    }
}
