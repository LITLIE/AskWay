package com.askway.app.data

import android.content.Context
import com.askway.app.trip.TripSession
import com.askway.app.trip.TripSnapshot
import com.askway.app.data.dto.SummaryDto
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test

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
}
