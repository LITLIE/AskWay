package com.askway.app.data

import android.content.Context
import com.askway.app.guide.*
import com.askway.app.trip.TripSession
import com.askway.app.trip.TripSnapshot
import com.askway.app.data.dto.SummaryDto
import com.askway.app.ui.typography.TextScale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** AppPrefs is real; Context/SharedPreferences are the existing JVM boundary substitutes. */
class TextScaleSessionTest {
    private fun newPrefs(context:Context):AppPrefs = AppPrefs::class.java.getDeclaredConstructor(Context::class.java).apply {isAccessible=true}.newInstance(context)
    @Test fun corruptedEnumOrWrongStoredTypeFallsBackWithoutWritingOrClearingOtherPreferences() {
        for(value in listOf("broken",true)) {
            val context=Context();val sp=context.getSharedPreferences("askway_prefs",Context.MODE_PRIVATE)
            if(value is String)sp.edit().putString("text_scale",value).apply() else sp.edit().putBoolean("text_scale",true).apply()
            sp.edit().putBoolean("along_route_reminders_enabled",false).apply()
            val pref=newPrefs(context)
            assertEquals(TextScale.STANDARD,pref.textScale);assertFalse(pref.alongRouteRemindersEnabled)
            if(value is String)assertEquals("broken",sp.getString("text_scale",null)) else assertTrue(sp.getBoolean("text_scale",false))
        }
    }
    @Test fun selectedTierSurvivesReconstructionAccountAndServerChanges() {
        val context=Context();val pref=newPrefs(context)
        pref.textScale=TextScale.LARGE
        assertEquals("LARGE",context.getSharedPreferences("askway_prefs",0).getString("text_scale",null))
        assertEquals(TextScale.LARGE,newPrefs(context).textScale)
        pref.installSession(pref.baseUrl,"synthetic-token","synthetic-one","one")
        pref.clearSession();assertEquals(TextScale.LARGE,pref.textScale)
        pref.installSession(pref.baseUrl,"synthetic-token","synthetic-two","two")
        assertEquals(TextScale.LARGE,pref.textScale)
        pref.setServer("https://typography-test.example/");assertEquals(TextScale.LARGE,pref.textScale)
    }
    @Test fun tiersDoNotAdvanceSessionOrReplaceExecutionOrRefundSixReminders() = runBlocking {
        val pref=newPrefs(Context());pref.installSession(pref.baseUrl,"synthetic-token","synthetic-owner","owner")
        val session=pref.session()!!;val epoch=pref.epoch
        val snapshot=TripSnapshot("synthetic-version",1,"CONFIRMED",SummaryDto(),emptyList(),"",0,userId="synthetic-owner")
        TripSession.select(session.scope.key,snapshot)
        val reminder=AlongRouteReminderSessions.forJourney(session.scope.key,"synthetic-journey")!!
        repeat(6) {i ->
            val now=100_000L+i*1000
            val c=ReminderCandidate("synthetic-$i","合成地点$i",22.0+i*0.001,113.0,100.0,100.0,0.0)
            assertEquals(c,reminder.engine.evaluate(ReminderInput(now,now,5f,true,true,true,true,listOf(c))))
            assertTrue(reminder.engine.commit(c,now))
        }
        val epochs=mutableListOf<Long>();val reminderChanges=mutableListOf<Boolean>()
        val job=launch(Dispatchers.Unconfined){pref.sessionEpoch.collect {epochs.add(it)}}
        val reminderJob=launch(Dispatchers.Unconfined){pref.alongRouteReminderChanges.collect {reminderChanges.add(it)}}
        try {
            pref.textScale=TextScale.SMALL;pref.textScale=TextScale.LARGE;pref.textScale=TextScale.STANDARD
            assertEquals(listOf(epoch),epochs);assertEquals(listOf(true),reminderChanges)
            assertEquals(epoch,pref.epoch);assertEquals(session,pref.session());assertTrue(pref.isCurrent(session))
            assertSame(snapshot,TripSession.execution(session.scope.key))
            assertSame(reminder,AlongRouteReminderSessions.forJourney(session.scope.key,"synthetic-journey"));assertEquals(6,reminder.engine.count)
            val seventh=ReminderCandidate("synthetic-7","合成地点7",22.02,113.0,100.0,100.0,0.0)
            assertNull(reminder.engine.evaluate(ReminderInput(110_000,110_000,5f,true,true,true,true,listOf(seventh))))
        } finally {job.cancel();reminderJob.cancel()}
    }
}
