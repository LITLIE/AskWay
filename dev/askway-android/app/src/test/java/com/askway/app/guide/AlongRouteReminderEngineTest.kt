package com.askway.app.guide

import org.junit.Assert.*
import org.junit.Test

/** Invented candidates exercise the same two-phase engine used by the foreground UI. */
class AlongRouteReminderEngineTest {
    private fun candidate(id: String="one",name: String="合成公园",lat: Double=22.0,direct: Double=100.0,ahead: Double=100.0,angle: Double=0.0)=
        ReminderCandidate(id,name,lat,113.0,direct,ahead,angle)
    private fun input(candidates: List<ReminderCandidate>,fix: Long=100_000,now: Long=fix)=
        ReminderInput(now,fix,2f,true,true,true,true,candidates)
    private fun shown(engine: AlongRouteReminderEngine,c: ReminderCandidate,fix: Long): Boolean {
        val selected=engine.evaluate(input(listOf(c),fix)) ?: return false
        return engine.commit(selected,fix)
    }
    @Test fun evaluationOnlySelectsNearestAndUiCommitAloneTakesQuota() {
        val engine=AlongRouteReminderEngine();val near=candidate("near",direct=25.0);val far=candidate("far",direct=140.0)
        assertEquals(near,engine.evaluate(input(listOf(far,near))));assertEquals(0,engine.count)
        assertTrue(engine.commit(near,100_000));assertEquals(1,engine.count);assertFalse(engine.commit(near,100_001))
    }
    @Test fun directAngleAndAheadBoundariesAreStrictAndIndependent() {
        assertNotNull(AlongRouteReminderEngine().evaluate(input(listOf(candidate(direct=150.0,angle=59.999,ahead=0.001)))))
        for(c in listOf(candidate(direct=150.001),candidate(angle=60.0),candidate(angle=-0.1),candidate(ahead=0.0),candidate(ahead=-0.001)))
            assertNull(AlongRouteReminderEngine().evaluate(input(listOf(c))))
    }
    @Test fun invisibleDisabledOldViewOrUnreliableMotionCannotProducePendingWork() {
        val original=input(listOf(candidate()))
        for(blocked in listOf(original.copy(enabled=false),original.copy(visible=false),original.copy(currentView=false),original.copy(reliableMotion=false))) {
            val engine=AlongRouteReminderEngine();assertNull(engine.evaluate(blocked));assertEquals(0,engine.count)
            assertFalse(engine.commit(candidate(),100_000))
        }
    }
    @Test fun freshPositiveAccuracyAndTimestampKeepTheExistingLocationGate() {
        val original=input(listOf(candidate()),100_000,130_000)
        assertNotNull(AlongRouteReminderEngine().evaluate(original.copy(accuracyMeters=50f)))
        for(bad in listOf(original.copy(nowElapsed=130_001),original.copy(fixElapsed=130_001),original.copy(fixElapsed=0),
            original.copy(accuracyMeters=0f),original.copy(accuracyMeters=50.001f),original.copy(accuracyMeters=Float.NaN),original.copy(accuracyMeters=Float.POSITIVE_INFINITY)))
            assertNull(AlongRouteReminderEngine().evaluate(bad))
    }
    @Test fun malformedCandidateFactsAndNumbersCannotBecomeReminderEvents() {
        val original=candidate()
        for(bad in listOf(original.copy(id=""),original.copy(normalizedName="  "),original.copy(lat=91.0),original.copy(lng=181.0),
            original.copy(lat=Double.NaN),original.copy(directMeters=Double.NaN),original.copy(directMeters=-1.0),
            original.copy(signedAheadMeters=Double.POSITIVE_INFINITY),original.copy(angleDegrees=Double.NaN)))
            assertNull(AlongRouteReminderEngine().evaluate(input(listOf(bad))))
    }
    @Test fun oneFixCannotCommitTwoDifferentPointsOrDuplicateCallbacks() {
        val engine=AlongRouteReminderEngine();val first=candidate();val second=candidate("two","另一个合成地点",22.01)
        assertTrue(shown(engine,first,100_000));assertNull(engine.evaluate(input(listOf(second),100_000,100_001)))
        assertEquals(1,engine.count);assertTrue(shown(engine,second,100_002));assertEquals(2,engine.count)
    }
    @Test fun pendingEvaluationIsRepeatableButClearRequiresANewFix() {
        val engine=AlongRouteReminderEngine();val c=candidate()
        assertEquals(c,engine.evaluate(input(listOf(c))));assertEquals(c,engine.evaluate(input(listOf(c))))
        assertEquals(0,engine.count);engine.clearPending();assertFalse(engine.commit(c,100_000))
        assertNull(engine.evaluate(input(listOf(c),100_000,100_001)));assertTrue(shown(engine,c,100_002))
    }
    @Test fun changingTheCurrentFixInvalidatesThePreviousPendingCandidate() {
        val engine=AlongRouteReminderEngine();val old=candidate();val next=candidate("next","下一合成地点",22.01)
        engine.evaluate(input(listOf(old)));assertEquals(next,engine.evaluate(input(listOf(next),100_001)))
        assertFalse(engine.commit(old,100_001));assertTrue(engine.commit(next,100_001));assertEquals(1,engine.count)
    }
    @Test fun commitRechecksCandidateIdentityAndCurrentLocationAge() {
        val engine=AlongRouteReminderEngine();val c=candidate();engine.evaluate(input(listOf(c)))
        assertFalse(engine.commit(c.copy(lat=22.1),100_000));assertEquals(0,engine.count)
        assertTrue(engine.commit(c,100_000));assertEquals(1,engine.count)
        val stale=AlongRouteReminderEngine();stale.evaluate(input(listOf(c)));assertFalse(stale.commit(c,130_001));assertEquals(0,stale.count)
    }
    @Test fun oldOrFutureFixesDoNotPoisonTheNextFreshEvaluation() {
        val engine=AlongRouteReminderEngine();val first=candidate();val next=candidate("next","下一地点",22.01)
        assertTrue(shown(engine,first,100_000))
        assertNull(engine.evaluate(input(listOf(next),99_999,100_001)))
        assertNull(engine.evaluate(input(listOf(next),999_999,100_002)))
        assertTrue(shown(engine,next,100_003));assertEquals(2,engine.count)
    }
    @Test fun disabledFramesAreDiscardedWithoutBacklogOrQuotaReset() {
        val engine=AlongRouteReminderEngine();val c=candidate()
        engine.evaluate(input(listOf(c)));assertNull(engine.evaluate(input(listOf(c),100_001).copy(enabled=false)))
        assertFalse(engine.commit(c,100_001));assertNull(engine.evaluate(input(listOf(c),100_001).copy(enabled=true)))
        assertEquals(0,engine.count);assertTrue(shown(engine,c,100_002));assertEquals(1,engine.count)
    }
    @Test fun theSamePlaceIsOncePerJourneyEvenAfterTenMinutesAndAnIdChange() {
        val engine=AlongRouteReminderEngine();assertTrue(shown(engine,candidate(),100_000))
        assertFalse(shown(engine,candidate("new-id"),700_001));assertEquals(1,engine.count)
    }
    @Test fun aDifferentPointDoesNotHaveAGlobalTenMinuteCooldown() {
        val engine=AlongRouteReminderEngine();assertTrue(shown(engine,candidate(),100_000))
        assertTrue(shown(engine,candidate("other","不同地点",22.01),100_001));assertEquals(2,engine.count)
    }
    @Test fun normalizedNamesCollapseWhitespaceWhileKeepingG3CaseSemantics() {
        val engine=AlongRouteReminderEngine();assertTrue(shown(engine,candidate(name="  Park   A  "),100_000))
        assertFalse(shown(engine,candidate("same-name","Park A",22.02),100_001))
        assertTrue(shown(engine,candidate("different-case","park A",22.03),100_002));assertEquals(2,engine.count)
    }
    @Test fun coordinateDedupUsesTheG3ThirtyMeterBoundaryAcrossChangedIdsAndNames() {
        val engine=AlongRouteReminderEngine();assertTrue(shown(engine,candidate(),100_000))
        val within=22.0+Math.toDegrees(29.999/6_371_000.0);val outside=22.0+Math.toDegrees(30.001/6_371_000.0)
        assertFalse(shown(engine,candidate("within","改名地点",within),100_001))
        assertTrue(shown(engine,candidate("outside","另一个地点",outside),100_002));assertEquals(2,engine.count)
    }
    @Test fun sixShownPointsExhaustTheJourneyAndClearingUiNeverRestoresQuota() {
        val engine=AlongRouteReminderEngine()
        repeat(6) {index -> assertTrue(shown(engine,candidate("id-$index","合成地点$index",22.0+index*0.01),100_000+index.toLong()))}
        assertEquals(6,engine.count);engine.clearPending()
        assertFalse(shown(engine,candidate("seventh","第七地点",23.0),800_000));assertEquals(6,engine.count)
    }
}
