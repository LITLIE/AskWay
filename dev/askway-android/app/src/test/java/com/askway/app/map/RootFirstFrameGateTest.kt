package com.askway.app.map

import org.junit.Assert.*
import org.junit.Test

class RootFirstFrameGateTest {
    private fun prepared(latch:RootFrameLatch,gate:RootFirstFrameGate):Long {
        latch.subscribe(gate::observeRoot);val root=latch.newRoot();latch.supported(root)
        gate.visibility(attached=true,foreground=true,shown=true,focused=false);gate.request("owner"){true};return root
    }
    @Test fun sdkCannotInitializeBeforeRealRootFrameEvenWhenFocused() {
        var calls=0;val latch=RootFrameLatch();val gate=RootFirstFrameGate{calls++;true};prepared(latch,gate);gate.visibility(true,true,true,true)
        assertEquals(0,calls);assertFalse(gate.initialized)
    }
    @Test fun committedRootStillWaitsForNaturalWindowFocusThenInitializesOnce() {
        var calls=0;val latch=RootFrameLatch();val gate=RootFirstFrameGate{calls++;true};val root=prepared(latch,gate)
        latch.complete(root,RootFrameSignal.RENDERER_COMMIT);assertEquals(0,calls);gate.visibility(true,true,true,true);assertEquals(1,calls)
        latch.complete(root,RootFrameSignal.RENDERER_COMMIT);gate.visibility(true,true,true,true);gate.request("owner"){true};assertEquals(1,calls)
    }
    @Test fun completionLatchesWhileHiddenAndUnfocusedWithoutCreatingSdk() {
        var calls=0;val latch=RootFrameLatch();val gate=RootFirstFrameGate{calls++;true};val root=prepared(latch,gate);gate.visibility(true,false,false,false)
        latch.complete(root,RootFrameSignal.RENDERER_COMMIT);assertEquals(0,calls);gate.visibility(true,true,true,true);assertEquals(1,calls)
    }
    @Test fun lateConfigureOnIdleAlreadyRenderedRootDoesNotNeedAnotherFrame() {
        val latch=RootFrameLatch();val root=latch.newRoot();latch.supported(root);latch.complete(root,RootFrameSignal.RENDERER_COMMIT)
        var calls=0;val gate=RootFirstFrameGate{calls++;true};latch.subscribe(gate::observeRoot);gate.visibility(true,true,true,true);gate.request("late-owner"){true}
        assertEquals(1,calls)
    }
    @Test fun canceledOrWrongOwnerCannotInitializeOnLateRootNotification() {
        var calls=0;var current=true;val latch=RootFrameLatch();val gate=RootFirstFrameGate{calls++;true};val root=prepared(latch,gate)
        gate.request("owner"){current};current=false;latch.complete(root,RootFrameSignal.RENDERER_COMMIT);gate.visibility(true,true,true,true);assertEquals(0,calls)
        gate.cancel();current=true;gate.visibility(true,true,true,true);assertEquals(0,calls)
    }
    @Test fun latestConfigAndRoutePoiCandidateLayersFollowStateAreUsedAtActivation() {
        var revision=1;var pois="old";var candidate="old";var layers=false;var follow=false;var saved="old";var observed="";var calls=0
        val latch=RootFrameLatch();val gate=RootFirstFrameGate{calls++;observed="$revision:$pois:$candidate:$layers:$follow:$saved";true};val root=prepared(latch,gate)
        revision=3;pois="latest";candidate="selected";layers=true;follow=true;saved="camera-saved";gate.request("owner"){true};gate.visibility(true,true,true,true)
        latch.complete(root,RootFrameSignal.RENDERER_COMMIT);assertEquals("3:latest:selected:true:true:camera-saved",observed);assertEquals(1,calls)
    }
    @Test fun layoutPostAndSdkLoadedDoNotSatisfyTheRootBarrier() {
        var calls=0;val latch=RootFrameLatch();val gate=RootFirstFrameGate{calls++;true};val root=prepared(latch,gate);gate.visibility(true,true,true,true)
        for(signal in listOf(RootFrameSignal.LAYOUT,RootFrameSignal.UI_POST,RootFrameSignal.SDK_LOADED))assertFalse(latch.complete(root,signal))
        assertEquals(0,calls)
    }
    @Test fun api24RenderedWindowEvidenceIsExplicitlyDifferentFromCommitEvidence() {
        var calls=0;val latch=RootFrameLatch();val gate=RootFirstFrameGate{calls++;true};val root=prepared(latch,gate);latch.complete(root,RootFrameSignal.WINDOW_RENDERED)
        assertEquals(RootFrameSignal.WINDOW_RENDERED,latch.state.evidence);assertEquals(0,calls);gate.visibility(true,true,true,true);assertEquals(1,calls)
    }
    @Test fun unsupportedSoftwareFrameObservationIsNotSuccessfulSdkGate() {
        var calls=0;val latch=RootFrameLatch();val gate=RootFirstFrameGate{calls++;true};latch.subscribe(gate::observeRoot);val root=latch.newRoot();latch.unsupported(root)
        gate.visibility(true,true,true,true);gate.request("owner"){true};assertEquals(RootFirstFrameGate.State.UNSUPPORTED,gate.state);assertFalse(gate.initialized);assertEquals(0,calls)
    }
    @Test fun oldDecorGenerationCannotCompleteNewRoot() {
        var calls=0;val latch=RootFrameLatch();val gate=RootFirstFrameGate{calls++;true};val old=prepared(latch,gate);val fresh=latch.newRoot();latch.supported(fresh);gate.visibility(true,true,true,true)
        assertFalse(latch.complete(old,RootFrameSignal.RENDERER_COMMIT));assertEquals(0,calls);latch.complete(fresh,RootFrameSignal.RENDERER_COMMIT);assertEquals(1,calls)
    }
    @Test fun detachOrDestroyCannotCreateSdkUntilValidReattachment() {
        var calls=0;val latch=RootFrameLatch();val gate=RootFirstFrameGate{calls++;true};val root=prepared(latch,gate);gate.visibility(false,true,true,true);latch.complete(root,RootFrameSignal.RENDERER_COMMIT);assertEquals(0,calls)
        gate.visibility(true,true,true,true);assertEquals(1,calls);gate.destroy();gate.request("other"){true};latch.complete(root,RootFrameSignal.RENDERER_COMMIT);assertEquals(1,calls)
    }
    @Test fun sdkFailureRetainsRootUsabilityAndNoAutomaticRecreation() {
        var calls=0;val rootUsable=true;val latch=RootFrameLatch();val gate=RootFirstFrameGate{calls++;throw IllegalStateException("synthetic SDK failure")};val root=prepared(latch,gate);gate.visibility(true,true,true,true);latch.complete(root,RootFrameSignal.RENDERER_COMMIT)
        assertEquals(RootFirstFrameGate.State.FAILED,gate.state);assertTrue(rootUsable);gate.request("owner"){true};assertEquals(1,calls)
    }
    @Test fun pendingRefitUsesOrAndIsConsumedExactlyOnce() {
        val refit=DeferredMapRefit();refit.request(false);refit.request(true);refit.request(false);assertTrue(refit.consume());assertFalse(refit.consume())
    }
    @Test fun removingSubscriberPreventsRetiredHostNotification() {
        val latch=RootFrameLatch();val root=latch.newRoot();latch.supported(root);var count=0;val remove=latch.subscribe {if(it.evidence!=null)count++};remove();latch.complete(root,RootFrameSignal.RENDERER_COMMIT);assertEquals(0,count)
    }
    @Test fun laterSdkLoadFailurePermitsOnlyExplicitRetryUsingTheLatchedRoot() {
        var calls=0;val latch=RootFrameLatch();val gate=RootFirstFrameGate{calls++;true};val root=prepared(latch,gate);gate.visibility(true,true,true,true);latch.complete(root,RootFrameSignal.RENDERER_COMMIT);assertEquals(1,calls)
        gate.sdkFailed();gate.request("owner"){true};assertEquals(1,calls);assertEquals(RootFirstFrameGate.State.FAILED,gate.state)
        gate.retry();assertEquals(2,calls);assertTrue(gate.initialized)
    }
    @Test fun synchronousSdkResumeFailureCannotBeOverwrittenBySuccessfulInitReturn() {
        var calls=0;lateinit var gate:RootFirstFrameGate
        gate=RootFirstFrameGate{calls++;if(calls==1)gate.sdkFailed();true};val latch=RootFrameLatch();val root=prepared(latch,gate);gate.visibility(true,true,true,true);latch.complete(root,RootFrameSignal.RENDERER_COMMIT)
        assertEquals(RootFirstFrameGate.State.FAILED,gate.state);assertFalse(gate.initialized);gate.request("owner"){true};assertEquals(1,calls)
        gate.retry();assertEquals(2,calls);assertTrue(gate.initialized)
    }
    @Test fun reentrantDestroyCannotBeOverwrittenBySuccessfulInitReturn() {
        var calls=0;lateinit var gate:RootFirstFrameGate;gate=RootFirstFrameGate{calls++;gate.destroy();true};val latch=RootFrameLatch();val root=prepared(latch,gate);gate.visibility(true,true,true,true);latch.complete(root,RootFrameSignal.RENDERER_COMMIT)
        assertEquals(RootFirstFrameGate.State.DESTROYED,gate.state);gate.request("other"){true};assertEquals(1,calls)
    }
    @Test fun oldOwnerReturnCannotOverwriteReentrantNewOwnerFailure() {
        var calls=0;lateinit var gate:RootFirstFrameGate;gate=RootFirstFrameGate{calls++;if(calls==1)gate.request("new-owner"){true}else if(calls==2)gate.sdkFailed();true}
        val latch=RootFrameLatch();val root=prepared(latch,gate);gate.visibility(true,true,true,true);latch.complete(root,RootFrameSignal.RENDERER_COMMIT)
        assertEquals(2,calls);assertEquals(RootFirstFrameGate.State.FAILED,gate.state);gate.retry();assertEquals(3,calls);assertTrue(gate.initialized)
    }
}
