package com.askway.app.guide

import org.junit.Assert.*
import org.junit.Test

class AlongRouteReminderSessionTest {
    private fun shown(session: AlongRouteReminderSession,id: String="poi",fix: Long=100_000): Boolean {
        val candidate=ReminderCandidate(id,"合成地点$id",22.0,113.0,100.0,100.0,0.0)
        val pending=session.engine.evaluate(ReminderInput(fix,fix,2f,true,true,true,true,listOf(candidate))) ?: return false
        return session.engine.commit(pending,fix)
    }
    @Test fun missingStableJourneyOrInactiveOwnerNeverCreatesAnAutomaticSession() {
        AlongRouteReminderSessions.clear();assertNull(AlongRouteReminderSessions.forJourney("owner","journey"))
        AlongRouteReminderSessions.activateOwner("owner")
        assertNull(AlongRouteReminderSessions.forJourney("owner",null));assertNull(AlongRouteReminderSessions.forJourney("owner","  "))
        assertNull(AlongRouteReminderSessions.forJourney("other-owner","journey"));assertNotNull(AlongRouteReminderSessions.forJourney("owner","journey"))
        AlongRouteReminderSessions.clear()
    }
    @Test fun fragmentRebuildAndCurrentViewResetKeepTheSameEngineAndVisitCounter() {
        AlongRouteReminderSessions.clear();AlongRouteReminderSessions.activateOwner("owner")
        val first=AlongRouteReminderSessions.forJourney("owner","journey");assertNotNull(first)
        assertTrue(shown(first!!));first.clearCurrent()
        val rebuilt=AlongRouteReminderSessions.forJourney("owner","journey")
        assertSame(first,rebuilt);assertEquals(1,rebuilt!!.engine.count);assertFalse(shown(rebuilt,"renamed-id",100_001))
        AlongRouteReminderSessions.clear()
    }
    @Test fun switchingJourneysAndReturningNeverGivesThePreviousJourneyNewQuota() {
        AlongRouteReminderSessions.clear();AlongRouteReminderSessions.activateOwner("owner")
        val first=AlongRouteReminderSessions.forJourney("owner","first");assertNotNull(first);assertTrue(shown(first!!))
        val second=AlongRouteReminderSessions.forJourney("owner","second");assertNotNull(second);assertEquals(0,second!!.engine.count)
        assertTrue(shown(second));assertSame(first,AlongRouteReminderSessions.forJourney("owner","first"));assertEquals(1,first.engine.count)
        AlongRouteReminderSessions.activateOwner("owner");assertSame(first,AlongRouteReminderSessions.forJourney("owner","first"))
        AlongRouteReminderSessions.clear()
    }
    @Test fun changingOwnerClearsVisitsAndAStaleOwnerLookupCannotResetTheNewOwner() {
        AlongRouteReminderSessions.clear();AlongRouteReminderSessions.activateOwner("owner-a")
        val old=AlongRouteReminderSessions.forJourney("owner-a","journey");assertNotNull(old);assertTrue(shown(old!!))
        AlongRouteReminderSessions.activateOwner("owner-b")
        val current=AlongRouteReminderSessions.forJourney("owner-b","journey");assertNotNull(current);assertEquals(0,current!!.engine.count);assertTrue(shown(current))
        assertNull(AlongRouteReminderSessions.forJourney("owner-a","journey"));assertSame(current,AlongRouteReminderSessions.forJourney("owner-b","journey"))
        assertEquals(1,current.engine.count);AlongRouteReminderSessions.clear()
    }
    @Test fun clearCurrentCancelsPendingButDoesNotResetAlreadyShownPlaces() {
        val session=AlongRouteReminderSession();val candidate=ReminderCandidate("pending","合成待展示",22.0,113.0,100.0,100.0,0.0)
        assertNotNull(session.engine.evaluate(ReminderInput(100_000,100_000,2f,true,true,true,true,listOf(candidate))))
        session.clearCurrent();assertFalse(session.engine.commit(candidate,100_000));assertEquals(0,session.engine.count)
        assertTrue(shown(session,"shown",100_001));session.clearCurrent();assertEquals(1,session.engine.count)
    }
    @Test fun aFullRegistryRejectsNewSessionsWithoutEvictingExistingJourneyCounters() {
        AlongRouteReminderSessions.clear();AlongRouteReminderSessions.activateOwner("owner")
        val first=AlongRouteReminderSessions.forJourney("owner","journey-0");assertNotNull(first);assertTrue(shown(first!!))
        for(index in 1..127) assertNotNull(AlongRouteReminderSessions.forJourney("owner","journey-$index"))
        assertNull(AlongRouteReminderSessions.forJourney("owner","journey-128"))
        assertSame(first,AlongRouteReminderSessions.forJourney("owner","journey-0"));assertEquals(1,first.engine.count)
        AlongRouteReminderSessions.clear()
    }
}
