package com.askway.app.ui.typography

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import org.junit.Assert.*
import org.junit.Test

/** Actual presentation subscription boundary. Surface callbacks substitute platform views only. */
class TypographyBindingTest {
    @Test fun currentHiddenAndOpenDialogConsumersReceiveEverySelectedTier() {
        val pref=TextScalePreference(TextScale.STANDARD){};val scope=CoroutineScope(SupervisorJob()+Dispatchers.Unconfined)
        val active=mutableListOf<TextScale>();val hidden=mutableListOf<TextScale>();val dialog=mutableListOf<TextScale>()
        val bindings=listOf(active,hidden,dialog).map {sink -> TypographyBinding(pref.changes,scope){sink.add(it)}}
        try {
            pref.select(TextScale.SMALL);pref.select(TextScale.LARGE);pref.select(TextScale.STANDARD)
            listOf(active,hidden,dialog).forEach {assertEquals(listOf(TextScale.STANDARD,TextScale.SMALL,TextScale.LARGE,TextScale.STANDARD),it)}
        } finally {bindings.forEach {it.close()};scope.cancel()}
    }
    @Test fun newlyCreatedAndReboundConsumerStartsAtLatestTier() {
        val pref=TextScalePreference(TextScale.SMALL){};val scope=CoroutineScope(SupervisorJob()+Dispatchers.Unconfined)
        pref.select(TextScale.LARGE);val old=mutableListOf<TextScale>();val fresh=mutableListOf<TextScale>()
        val first=TypographyBinding(pref.changes,scope){old.add(it)};first.close()
        val reused=TypographyBinding(pref.changes,scope){fresh.add(it)}
        try {pref.select(TextScale.STANDARD);assertEquals(listOf(TextScale.LARGE),old);assertEquals(listOf(TextScale.LARGE,TextScale.STANDARD),fresh)} finally {reused.close();scope.cancel()}
    }
    @Test fun disposedOrDestroyedConsumerReceivesNoFurtherUpdate() {
        val pref=TextScalePreference(TextScale.STANDARD){};val scope=CoroutineScope(SupervisorJob()+Dispatchers.Unconfined);val seen=mutableListOf<TextScale>()
        val binding=TypographyBinding(pref.changes,scope){seen.add(it)}
        binding.close();binding.close();pref.select(TextScale.LARGE)
        assertEquals(listOf(TextScale.STANDARD),seen)
        val second=TypographyBinding(pref.changes,scope){seen.add(it)};scope.cancel();pref.select(TextScale.SMALL)
        assertEquals(listOf(TextScale.STANDARD,TextScale.LARGE),seen);second.close()
    }
}
