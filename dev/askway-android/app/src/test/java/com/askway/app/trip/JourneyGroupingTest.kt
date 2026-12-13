package com.askway.app.trip

import com.askway.app.data.dto.*
import org.junit.Assert.*
import org.junit.Test

class JourneyGroupingTest {
    private fun snapshot(id: String, number: Int, journey: String? = "j1", title: String? = "珠海海边一日") =
        TripSnapshot(id, number, "CONFIRMED", SummaryDto(), emptyList(), "2026-10-16T00:00:00Z", number.toLong(),
            userId = "user-a", journeyId = journey, journeyTitle = title)

    @Test fun revisionsOfOneJourneyShareOneCard() {
        val cards = JourneyGrouping.merge(emptyList(), listOf(snapshot("v1", 1), snapshot("v2", 2)), null, "user-a")
        assertEquals(1, cards.size)
        assertEquals(listOf("v2", "v1"), cards.single().versions.map { it.versionId })
    }

    @Test fun differentJourneysRemainSeparateEvenWithSameTitle() {
        val cards = JourneyGrouping.merge(emptyList(), listOf(snapshot("v1", 1), snapshot("v2", 2, "j2")), null, "user-a")
        assertEquals(setOf("j1", "j2"), cards.map { it.journeyId }.toSet())
    }

    @Test fun legacyVersionsRemainTogetherAndAvailableOffline() {
        val cards = JourneyGrouping.merge(emptyList(), listOf(snapshot("v1", 1, null, null), snapshot("v2", 2, null, null)), null, "user-a")
        assertTrue(cards.single().legacy)
        assertEquals(2, cards.single().versions.count { it.snapshot != null })
    }

    @Test fun cloudRefreshOffersRevisionWithoutSelectingIt() {
        val old = snapshot("v1", 1)
        TripSession.activate("scope-a")
        TripSession.select("scope-a", old)
        val remote = JourneyDto("j1", "珠海海边一日", "2026-10-16", listOf(
            TripVersionDto("v1", "user-a", 1), TripVersionDto("v2", "user-a", 2)), "v2", 2)
        val cards = JourneyGrouping.merge(listOf(remote), listOf(old), old, "user-a")
        assertEquals("v2", cards.single().versions.first().versionId)
        assertEquals("v1", cards.single().executionVersionId)
        assertEquals("v1", TripSession.execution("scope-a")?.versionId)
        TripSession.clear()
    }

    @Test fun rejectsAnotherOwnersCachedOrCloudVersion() {
        val other = snapshot("v-other", 99).copy(userId = "user-b")
        val remote = JourneyDto("j2", "他人旅行", null, listOf(TripVersionDto("v-other", "user-b", 99)))
        assertTrue(JourneyGrouping.merge(listOf(remote), listOf(other), null, "user-a").isEmpty())
    }

    @Test fun cloudJourneyIdentityKeepsCachedRevisionOnOneCard() {
        val saved = snapshot("v1", 1, "outdated-local-id")
        val remote = JourneyDto("j-current", "旅行名称", "2026-10-16", listOf(TripVersionDto("v1", "user-a", 1)))
        val cards = JourneyGrouping.merge(listOf(remote), listOf(saved), saved, "user-a")
        assertEquals(1, cards.size)
        assertEquals("j-current", cards.single().journeyId)
        assertEquals("v1", cards.single().executionVersionId)
        assertEquals(saved, cards.single().versions.single().snapshot)
    }

    @Test fun migratedHistoryGroupIsExplicitlyMarkedLegacy() {
        val remote = JourneyDto("J-history-user-a", "历史行程", null,
            listOf(TripVersionDto("old-v", "user-a", 7)))
        val cards = JourneyGrouping.merge(listOf(remote), emptyList(), null, "user-a")
        assertTrue(cards.single().legacy)
    }

    @Test fun foreignExecutionNeverMarksAnOwnedCardActive() {
        val foreign = snapshot("v1", 1).copy(userId = "user-b")
        val remote = JourneyDto("j1", "我的旅行", null, listOf(TripVersionDto("v1", "user-a", 1)))
        val cards = JourneyGrouping.merge(listOf(remote), emptyList(), foreign, "user-a")
        assertNull(cards.single().executionVersionId)
        assertNull(cards.single().versions.single().snapshot)
    }

    @Test fun codecRoundTripRetainsJourneyIdentityWithoutRetainingOnlinePayload() {
        val saved = snapshot("v1", 1).copy(onlineStatus = "available", onlineJourney = OnlineJourneyDto())
        val encoded = OwnedSnapshotCodec.encode(saved)
        val restored = OwnedSnapshotCodec.decode(encoded)!!
        assertEquals("j1", restored.journeyId)
        assertEquals("珠海海边一日", restored.journeyTitle)
        assertNull(restored.onlineJourney)
        assertFalse(encoded.contains("onlineJourney"))
    }

    @Test fun codecStillRestoresSchemaTwoWithoutInventingJourneyIdentity() {
        val restored = OwnedSnapshotCodec.decode("""{"schema":2,"versionId":"old-v","versionNo":7,"status":"READ","userId":"user-a","createdAt":"","fetchedAtMillis":1,"spots":[],"warnings":[],"contentWarnings":[]}""")!!
        assertNull(restored.journeyId)
        assertTrue(JourneyGrouping.merge(emptyList(), listOf(restored), null, "user-a").single().legacy)
    }
}
