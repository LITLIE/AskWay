package com.askway.app.guide

import com.askway.app.data.dto.*
import com.askway.app.location.LocationFix
import com.askway.app.map.*
import kotlin.math.*
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test

/** Production motion/session/engine and presenter boundary, without Android widgets or a second location source. */
class AlongRouteReminderLifecycleTest {
    private fun point(meters:Double)=CoordinateDto(22.0+Math.toDegrees(meters/6_371_000.0),113.0)
    private fun fix(meters:Double,time:Long)=point(meters).let{LocationFix(it.lat,it.lng,1f,time,"controlled")}
    private val legs=listOf(TripLegDto(seq=1,source="amap",geometryQuality="FULL",from=RoutePointDto("起点",point(0.0)),to=RoutePointDto("终点",point(1000.0)),geometrySegments=listOf(RouteGeometrySegmentDto(listOf(point(0.0),point(1000.0))))))
    private val poi=AlongRoutePoiItem("poi","合成公园","PARK","110000",point(100.0),0.0,listOf(RoutePositionDto(1,0,100.0)),null,null,"amap",null)
    private fun frame(version:String="v1",journey:String="j1")=ReminderFrame("owner",journey,AlongRoutePoiViewIdentity("owner:1",version,"ctx-$version","1:rev",AlongRoutePoiGeometry.fingerprint(legs)),legs,listOf(poi),null,true,true,true,false)
    @Before fun owner(){AlongRouteReminderSessions.clear();AlongRouteReminderSessions.activateOwner("owner")}
    private fun moving(adapter:AlongRouteReminderAdapter,frame:ReminderFrame=frame(),start:Long=1000){adapter.onLocation(fix(0.0,start),start,frame);adapter.onLocation(fix(20.0,start+3000),start+3000,frame)}
    @Test fun presenterConfirmationCommitsOnlyOneRealCandidateAndRetainsVisibleTipUntilDismissed(){
        val shows=mutableListOf<String>();val adapter=AlongRouteReminderAdapter({shows.add(it.id);true},{})
        moving(adapter);assertEquals(listOf("poi"),shows);assertEquals(1,adapter.count);assertEquals("poi",adapter.presented?.id)
        adapter.onLocation(fix(30.0,7000),7000,frame());assertEquals(1,shows.size);assertEquals(1,adapter.count)
        adapter.dismiss();assertNull(adapter.presented);assertEquals(1,adapter.count)
    }
    @Test fun hiddenPlannerStaleViewDisabledAndBusyAudioNeverPresentOrConsumeBudget(){
        for(changed in listOf(frame().copy(visible=false),frame().copy(current=false),frame().copy(enabled=false),frame().copy(audioBusy=true),frame().copy(journeyId=null))){
            var shows=0;val adapter=AlongRouteReminderAdapter({shows++;true},{})
            moving(adapter,changed);assertEquals(0,shows);assertEquals(0,adapter.count)
        }
    }
    @Test fun failedVisiblePresentationAndChangedOwnerDuringPresentationDoNotCommit(){
        val failed=AlongRouteReminderAdapter({false},{})
        moving(failed);assertEquals(0,failed.count);assertNull(failed.presented)
        var current=true;val raced=AlongRouteReminderAdapter({current=false;true},{})
        raced.onLocation(fix(0.0,1000),1000,frame()){current}
        raced.onLocation(fix(20.0,4000),4000,frame()){current}
        assertEquals(0,raced.count);assertNull(raced.presented)
    }
    @Test fun offImmediatelyClearsTipAndReenableDoesNotReplayTheShownPlace(){
        var visible=false;var shows=0;val adapter=AlongRouteReminderAdapter({visible=true;shows++;true},{visible=false})
        moving(adapter);assertTrue(visible);adapter.onEnabledChanged(false);assertFalse(visible);assertNull(adapter.presented);assertEquals(1,adapter.count)
        moving(adapter,frame().copy(enabled=false),8000);assertEquals(1,shows)
        adapter.onEnabledChanged(true);moving(adapter,frame(),16000);assertEquals(1,shows);assertEquals(1,adapter.count)
    }
    @Test fun versionContextFragmentAndOtherJourneyReturnNeverRefillTheOriginalQuota(){
        val first=AlongRouteReminderAdapter({true},{})
        moving(first);assertEquals(1,first.count);first.updateFrame(frame("v2"));assertEquals(1,first.count)
        moving(first,frame("v2"),8000);assertEquals(1,first.count)
        first.updateFrame(frame("other","j2"));assertEquals(0,first.count);first.updateFrame(frame());assertEquals(1,first.count);first.close()
        val recreated=AlongRouteReminderAdapter({true},{})
        moving(recreated,frame(),16000);assertEquals(1,recreated.count);assertNull(recreated.presented)
    }
    @Test fun sourceInvisibilityAndAudioStartClearCurrentWorkWithoutTouchingVisitState(){
        var shown=false;val adapter=AlongRouteReminderAdapter({shown=true;true},{shown=false})
        moving(adapter);adapter.updateFrame(frame().copy(audioBusy=true));assertFalse(shown);assertEquals(1,adapter.count)
        adapter.updateFrame(frame().copy(visible=false));assertNull(adapter.presented);assertEquals(1,adapter.count)
    }
    @Test fun geometryRevisionChangeInvalidatesMotionAndAccountSwitchCannotUseAnOldFrame(){
        var shows=0;val adapter=AlongRouteReminderAdapter({shows++;true},{})
        adapter.onLocation(fix(0.0,1000),1000,frame())
        val changed=frame().copy(view=frame().view?.copy(revision="2:new"))
        adapter.onLocation(fix(20.0,4000),4000,changed);assertEquals(0,shows)
        AlongRouteReminderSessions.activateOwner("other")
        adapter.onLocation(fix(30.0,7000),7000,frame());assertEquals(0,shows);assertNull(adapter.presented)
    }
    @Test fun removingTheDisplayedCategoryOrCandidateImmediatelyClearsTheTipButNotItsQuota(){
        var shown=false;val adapter=AlongRouteReminderAdapter({shown=true;true},{shown=false})
        moving(adapter);assertTrue(shown);adapter.updateFrame(frame().copy(items=emptyList()))
        assertFalse(shown);assertNull(adapter.presented);assertEquals(1,adapter.count)
    }
}
