package com.askway.app.data

import android.content.Context
import com.askway.app.trip.TripSession
import com.askway.app.trip.TripSnapshot
import com.askway.app.data.dto.SummaryDto
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking

class SessionContinuityTest {
    private val prefs = AppPrefs.get(Context())
    @Before fun setUp() { prefs.clearSession(); prefs.setServer("https://one.example/") }
    private fun login() {
        prefs.installSession(prefs.baseUrl,"old-token","u1","alice")
        val scope = prefs.session()!!.scope
        TripSession.select(scope.key,TripSnapshot("v1",1,"CONFIRMED",SummaryDto(),emptyList(),"",0,userId="u1"))
    }
    @Test fun failedRenewalRetainsOfflineIdentityAndSelectedExecutionButInvalidatesOldRequests() {
        login()
        val old = prefs.session()!!
        assertTrue(prefs.beginAuthentication("alice",false))
        // A failed HTTP call never installs a replacement session.
        assertEquals("u1",prefs.session()?.scope?.userId)
        assertEquals("old-token",prefs.session()?.token)
        assertEquals("v1",TripSession.execution(old.scope.key)?.versionId)
        assertFalse(prefs.isCurrent(old))
        assertTrue(prefs.isCurrent(prefs.session()!!))
    }
    @Test fun changedAccountRegistrationLogoutAndServerCannotExposePriorExecution() {
        login(); val scope=prefs.session()!!.scope
        assertFalse(prefs.beginAuthentication("bob",false))
        assertNull(prefs.session()); assertNull(TripSession.execution(scope.key))
        login(); assertFalse(prefs.beginAuthentication("alice",true)); assertNull(prefs.session())
        login(); prefs.clearSession(); assertNull(prefs.session()); assertNull(TripSession.execution(scope.key))
        login(); prefs.setServer("https://two.example/"); assertNull(prefs.session()); assertNull(TripSession.execution(scope.key))
    }

    @Test fun visibleConsumerReceivesLoginCompletedAfterItSubscribedWhileLoggedOut() = runBlocking {
        val sessions = mutableListOf<SessionContext?>()
        val observer = launch(Dispatchers.Unconfined) { prefs.sessionEpoch.collect { sessions += prefs.session() } }
        try {
            assertEquals(listOf<SessionContext?>(null), sessions)
            prefs.installSession(prefs.baseUrl, "new-token", "u2", "bob")
            assertEquals(2, sessions.size)
            assertEquals("u2", sessions.last()?.scope?.userId)
            assertEquals("new-token", sessions.last()?.token)
            assertTrue(prefs.isCurrent(sessions.last()!!))
        } finally { observer.cancel() }
    }

    @Test fun visibleConsumerRebindsForBothRenewalStartAndReplacementToken() = runBlocking {
        login()
        val sessions = mutableListOf<SessionContext?>()
        val observer = launch(Dispatchers.Unconfined) { prefs.sessionEpoch.collect { sessions += prefs.session() } }
        try {
            prefs.beginAuthentication("alice", false)
            assertEquals(2, sessions.size)
            assertEquals("old-token", sessions.last()?.token)
            assertFalse(prefs.isCurrent(sessions.first()!!))
            prefs.installSession(prefs.baseUrl, "renewed-token", "u1", "alice")
            assertEquals(3, sessions.size)
            assertEquals("renewed-token", sessions.last()?.token)
            assertTrue(prefs.isCurrent(sessions.last()!!))
        } finally { observer.cancel() }
    }

    @Test fun visibleConsumerClearsIdentityWhenLogoutCompletes() = runBlocking {
        login()
        val sessions = mutableListOf<SessionContext?>()
        val observer = launch(Dispatchers.Unconfined) { prefs.sessionEpoch.collect { sessions += prefs.session() } }
        try {
            prefs.clearSession()
            assertEquals(2, sessions.size)
            assertNull(sessions.last())
            assertNull(TripSession.execution(sessions.first()!!.scope.key))
        } finally { observer.cancel() }
    }

    @Test fun serverChangePublishesOnlyAfterTheNewOriginAndClearedIdentityAreReady() = runBlocking {
        login()
        val states = mutableListOf<Pair<String, SessionContext?>>()
        val observer = launch(Dispatchers.Unconfined) { prefs.sessionEpoch.collect { states += prefs.baseUrl to prefs.session() } }
        try {
            assertTrue(prefs.setServer("https://two.example/"))
            assertEquals(2, states.size)
            assertEquals("https://two.example/", states.last().first)
            assertNull(states.last().second)
            assertFalse(prefs.setServer("https://two.example/"))
            assertEquals(2, states.size)
        } finally { observer.cancel() }
    }
}
