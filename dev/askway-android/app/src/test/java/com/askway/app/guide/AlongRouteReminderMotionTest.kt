package com.askway.app.guide

import com.askway.app.data.dto.*
import com.askway.app.location.LocationFix
import com.askway.app.map.*
import kotlin.math.*
import org.junit.Assert.*
import org.junit.Test

/** Synthetic GCJ coordinates; the production motion adapter performs all projection and bearing work. */
class AlongRouteReminderMotionTest {
    private val radius=6_371_000.0
    private fun point(north: Double,east: Double=0.0)=CoordinateDto(22.0+Math.toDegrees(north/radius),113.0+Math.toDegrees(east/(radius*cos(Math.toRadians(22.0)))))
    private fun leg(seq: Int=1,start: Double=0.0,end: Double=1_000.0)=TripLegDto(seq=seq,from=RoutePointDto("A",point(start)),to=RoutePointDto("B",point(end)),
        source="amap",geometryQuality="FULL",geometrySegments=listOf(RouteGeometrySegmentDto(listOf(point(start),point(end)))))
    private fun view(legs: List<TripLegDto>)=AlongRoutePoiViewIdentity("synthetic-owner","version-1","context-1","1:geometry",AlongRoutePoiGeometry.fingerprint(legs))
    private fun fix(north: Double,time: Long,accuracy: Float=2f,east: Double=0.0)=point(north,east).let {LocationFix(it.lat,it.lng,accuracy,time,"synthetic")}
    private fun item(offset: Double,id: String="poi",north: Double=offset,east: Double=0.0,legSeq: Int=1)=AlongRoutePoiItem(id,"合成公园","PARK","",point(north,east),
        abs(east),listOf(RoutePositionDto(legSeq,0,offset)),null,null,"amap",null)
    private fun moving(items: List<AlongRoutePoiItem>,first: Double=0.0,last: Double=20.0): ReminderMotionResult {
        val legs=listOf(leg());val view=view(legs);val motion=AlongRouteReminderMotion()
        assertFalse(motion.observe(fix(first,1_000),1_000,view,legs,items).reliable)
        return motion.observe(fix(last,3_000),3_000,view,legs,items)
    }
    @Test fun twoReliableMovingFixesProduceStrictForwardDistanceAndBearingFromRealGeometry() {
        val result=moving(listOf(item(60.0)))
        assertTrue(result.reliable);val candidate=result.candidates.single()
        assertEquals(40.0,candidate.signedAheadMeters,0.01);assertEquals(40.0,candidate.directMeters,0.01);assertEquals(0.0,candidate.angleDegrees,0.01)
        val engine=AlongRouteReminderEngine();val pending=engine.evaluate(ReminderInput(3_000,3_000,2f,true,true,true,result.reliable,result.candidates))
        assertNotNull(pending);assertTrue(engine.commit(pending!!,3_000));assertEquals(1,engine.count)
    }
    @Test fun aG3BehindThirtyMeterClampNeverBecomesAStrictForwardReminder() {
        val legs=listOf(leg());val view=view(legs);val behind=item(19.0,"behind");val current=fix(20.0,3_000)
        val ordered=AlongRoutePoiGeometry.order(listOf(behind),legs,current,3_000,view=view)
        assertEquals("AHEAD",ordered.mode);assertEquals(0.0,ordered.rows.single().aheadMeters!!,0.00001)
        assertTrue(moving(listOf(behind)).candidates.isEmpty());assertTrue(moving(listOf(item(20.0,"same-offset"))).candidates.isEmpty())
    }
    @Test fun directDistanceIsNotReplacedByTheShorterAlongRouteDifference() {
        val allowed=moving(listOf(item(120.0,north=120.0,east=80.0)))
        assertTrue(allowed.reliable);assertEquals(100.0,allowed.candidates.single().signedAheadMeters,0.02)
        assertTrue(allowed.candidates.single().directMeters in 127.0..129.0)
        val beyond=moving(listOf(item(140.0,north=140.0,east=100.0)))
        assertTrue(beyond.reliable);assertTrue(beyond.candidates.isEmpty())
    }
    private fun ray(origin: CoordinateDto,bearing: Double,meters: Double): CoordinateDto {
        val angle=meters/radius;val theta=Math.toRadians(bearing);val lat=Math.toRadians(origin.lat);val lng=Math.toRadians(origin.lng)
        val nextLat=asin(sin(lat)*cos(angle)+cos(lat)*sin(angle)*cos(theta))
        val nextLng=lng+atan2(sin(theta)*sin(angle)*cos(lat),cos(angle)-sin(lat)*sin(nextLat))
        return CoordinateDto(Math.toDegrees(nextLat),Math.toDegrees(nextLng))
    }
    @Test fun threeHundredFiftyNineAndOneDegreeBearingsHaveATwoDegreeCircularDifference() {
        val origin=point(0.0);val end=ray(origin,359.0,1_000.0);val current=ray(origin,359.0,20.0);val poi=ray(current,1.0,100.0)
        val legs=listOf(leg().copy(from=RoutePointDto("A",origin),to=RoutePointDto("B",end),geometrySegments=listOf(RouteGeometrySegmentDto(listOf(origin,end)))))
        val place=item(120.0).copy(coord=poi);val motion=AlongRouteReminderMotion();val view=view(legs)
        motion.observe(LocationFix(origin.lat,origin.lng,2f,1_000,"synthetic"),1_000,view,legs,listOf(place))
        val result=motion.observe(LocationFix(current.lat,current.lng,2f,3_000,"synthetic"),3_000,view,legs,listOf(place))
        assertTrue(result.reliable);assertEquals(2.0,result.candidates.single().angleDegrees,0.001)
    }
    @Test fun theTwoToFifteenSecondWindowIsInclusiveAndAnOlderAnchorIsReplaced() {
        val legs=listOf(leg());val view=view(legs);val items=listOf(item(80.0));val motion=AlongRouteReminderMotion()
        motion.observe(fix(0.0,1_000),1_000,view,legs,items)
        assertFalse(motion.observe(fix(20.0,2_999),2_999,view,legs,items).reliable)
        assertTrue(motion.observe(fix(20.0,3_000),3_000,view,legs,items).reliable)
        val last=AlongRouteReminderMotion();last.observe(fix(0.0,1_000),1_000,view,legs,items)
        assertTrue(last.observe(fix(20.0,16_000),16_000,view,legs,items).reliable)
        val expired=AlongRouteReminderMotion();expired.observe(fix(0.0,1_000),1_000,view,legs,items)
        assertFalse(expired.observe(fix(20.0,16_001),16_001,view,legs,items).reliable)
        assertTrue(expired.observe(fix(40.0,18_001),18_001,view,legs,items).reliable)
    }
    @Test fun movementMustExceedFiveMetersAndTheSumOfBothAccuracyRadii() {
        val legs=listOf(leg());val view=view(legs);val items=listOf(item(80.0));val motion=AlongRouteReminderMotion()
        motion.observe(fix(0.0,1_000,6f),1_000,view,legs,items)
        assertFalse(motion.observe(fix(10.0,3_000,6f),3_000,view,legs,items).reliable)
        assertTrue(motion.observe(fix(20.0,5_000,6f),5_000,view,legs,items).reliable)
        val tiny=AlongRouteReminderMotion();tiny.observe(fix(0.0,1_000,1f),1_000,view,legs,items)
        assertFalse(tiny.observe(fix(4.9,3_000,1f),3_000,view,legs,items).reliable)
        assertTrue(tiny.observe(fix(5.1,5_000,1f),5_000,view,legs,items).reliable)
    }
    @Test fun stationaryFixesNeverInventDirectionButABoundedAnchorCanWaitForRealMovement() {
        val legs=listOf(leg());val view=view(legs);val items=listOf(item(80.0));val motion=AlongRouteReminderMotion()
        for(index in 0..8) assertFalse(motion.observe(fix(0.0,1_000+index*2_000L),1_000+index*2_000L,view,legs,items).reliable)
        assertTrue(motion.observe(fix(20.0,19_000),19_000,view,legs,items).reliable)
    }
    @Test fun reverseTravelCannotTriggerAndForwardTravelCanRecoverFromTheLastValidFix() {
        val legs=listOf(leg());val view=view(legs);val items=listOf(item(80.0));val motion=AlongRouteReminderMotion()
        motion.observe(fix(20.0,1_000),1_000,view,legs,items)
        assertFalse(motion.observe(fix(10.0,3_000),3_000,view,legs,items).reliable)
        assertTrue(motion.observe(fix(20.0,5_000),5_000,view,legs,items).reliable)
    }
    @Test fun duplicateAndOlderFixesDoNotEmitAnotherMotionEvent() {
        val legs=listOf(leg());val view=view(legs);val items=listOf(item(80.0));val motion=AlongRouteReminderMotion()
        motion.observe(fix(0.0,1_000),1_000,view,legs,items);assertTrue(motion.observe(fix(20.0,3_000),3_000,view,legs,items).reliable)
        assertFalse(motion.observe(fix(20.0,3_000),3_001,view,legs,items).reliable)
        assertFalse(motion.observe(fix(10.0,2_000),3_001,view,legs,items).reliable)
        assertTrue(motion.observe(fix(40.0,5_000),5_000,view,legs,items).reliable)
    }
    @Test fun staleCoarseFutureInvalidOrOffRouteFixesOnlyKeepThePoiList() {
        val legs=listOf(leg());val view=view(legs);val items=listOf(item(80.0))
        val cases=listOf(fix(20.0,3_000,51f) to 3_000L,fix(20.0,3_000) to 33_001L,fix(20.0,3_001) to 3_000L,
            LocationFix(Double.NaN,113.0,2f,3_000,"synthetic") to 3_000L,fix(20.0,3_000,Float.NaN) to 3_000L,fix(20.0,3_000,east=150.0) to 3_000L)
        for((bad,now) in cases) {val motion=AlongRouteReminderMotion();motion.observe(fix(0.0,1_000),1_000,view,legs,items)
            val result=motion.observe(bad,now,view,legs,items);assertFalse(result.reliable);assertTrue(result.candidates.isEmpty())}
    }
    @Test fun aContextVersionOrOwnerChangeClearsCurrentMotionWithoutReusingTheOldProjection() {
        val legs=listOf(leg());val first=view(legs);val items=listOf(item(100.0))
        for(changed in listOf(first.copy(context="other"),first.copy(binding="version-2"),first.copy(owner="other-owner"),first.copy(revision="2:geometry"))) {
            val motion=AlongRouteReminderMotion();motion.observe(fix(0.0,1_000),1_000,first,legs,items)
            assertTrue(motion.observe(fix(20.0,3_000),3_000,first,legs,items).reliable)
            assertFalse(motion.observe(fix(40.0,5_000),5_000,changed,legs,items).reliable)
            assertTrue(motion.observe(fix(60.0,7_000),7_000,changed,legs,items).reliable)
        }
    }
    @Test fun missingOrMismatchedCurrentViewAndProgressCannotGuessAPosition() {
        val legs=listOf(leg());val view=view(legs);val items=listOf(item(80.0))
        for(bad in listOf<AlongRoutePoiViewIdentity?>(null,view.copy(geometry="old-geometry"),view.copy(binding="")))
            assertFalse(AlongRouteReminderMotion().observe(fix(20.0,3_000),3_000,bad,legs,items).reliable)
        val progress=AlongRouteTourProgress(view,view.binding,setOf(1),inconsistent=true)
        val motion=AlongRouteReminderMotion();motion.observe(fix(0.0,1_000),1_000,view,legs,items)
        assertFalse(motion.observe(fix(20.0,3_000),3_000,view,legs,items,progress).reliable)
    }
    @Test fun gapsNoMovementAndRejectedOversizedGeometryNeverProduceDirection() {
        val normal=leg();val items=listOf(item(80.0));val view=view(listOf(normal))
        val invalid=object:AbstractList<CoordinateDto>() {override val size=4097;override fun get(index: Int): CoordinateDto=throw AssertionError("Rejected geometry must not be iterated")}
        val cases=listOf(normal.copy(geometryQuality="PARTIAL",gaps=listOf(RouteGeometryGapDto(point(0.0),point(10.0)))),
            normal.copy(noMovement=true),normal.copy(geometrySegments=listOf(RouteGeometrySegmentDto(invalid))))
        for(leg in cases) assertFalse(AlongRouteReminderMotion().observe(fix(20.0,3_000),3_000,view,listOf(leg),items).reliable)
    }
    @Test fun smallAndLargeSelfCrossingsRemainAmbiguousWithoutChangingG3Order() {
        for(size in listOf(10.0,100.0)) {
            val points=listOf(point(-size,-size),point(size,size),point(size,-size),point(-size,size))
            val legs=listOf(leg().copy(geometrySegments=listOf(RouteGeometrySegmentDto(points))));val view=view(legs);val items=listOf(item(50.0))
            if(size==10.0) assertEquals("AHEAD",AlongRoutePoiGeometry.order(items,legs,fix(0.0,3_000),3_000,view=view).mode)
            val motion=AlongRouteReminderMotion();motion.observe(fix(-size*0.8,1_000,east=-size*0.8),1_000,view,legs,items)
            assertFalse(motion.observe(fix(0.0,3_000),3_000,view,legs,items).reliable)
        }
    }
    @Test fun multiplePoiOccurrencesAreNotGuessedAndNegativeOffsetsStayInvalid() {
        val ambiguous=item(60.0).copy(positions=listOf(RoutePositionDto(1,0,60.0),RoutePositionDto(1,0,80.0)))
        assertTrue(moving(listOf(ambiguous)).candidates.isEmpty())
        val negative=item(60.0).copy(positions=listOf(RoutePositionDto(1,0,-1.0)))
        assertTrue(moving(listOf(negative)).candidates.isEmpty())
    }
    @Test fun continuousLegBoundariesKeepRealLegSequencesAndGlobalOffsets() {
        val legs=listOf(leg(2,0.0,100.0),leg(5,100.0,200.0));val view=view(legs);val items=listOf(item(40.0,legSeq=5,north=140.0))
        val motion=AlongRouteReminderMotion();motion.observe(fix(80.0,1_000),1_000,view,legs,items)
        val result=motion.observe(fix(110.0,3_000),3_000,view,legs,items)
        assertTrue(result.reliable);assertEquals(30.0,result.candidates.single().signedAheadMeters,0.01)
        val discontinuous=listOf(leg(2,0.0,100.0),leg(5,120.0,200.0));val other=AlongRouteReminderMotion()
        assertFalse(other.observe(fix(80.0,1_000),1_000,view(discontinuous),discontinuous,items).reliable)
    }
    @Test fun aJumpCannotTakeThePlaceOfTwoReliableMovementSamples() {
        val legs=listOf(leg());val view=view(legs);val items=listOf(item(500.0));val motion=AlongRouteReminderMotion()
        motion.observe(fix(0.0,1_000),1_000,view,legs,items)
        assertFalse(motion.observe(fix(400.0,3_000),3_000,view,legs,items).reliable)
    }
}
