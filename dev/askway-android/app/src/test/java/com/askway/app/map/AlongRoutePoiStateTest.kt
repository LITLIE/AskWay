package com.askway.app.map

import com.askway.app.data.dto.*
import com.askway.app.location.LocationFix
import com.google.gson.Gson
import com.google.gson.JsonParser
import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test
import java.io.File

class AlongRoutePoiStateTest {
    private fun progress(control:AlongRoutePoiController,version:String,passed:Set<Int>,inconsistent:Boolean=false):Any {
        val type=runCatching {Class.forName("com.askway.app.map.AlongRouteTourProgress")}.getOrNull()
        assertNotNull("POI order must consume a bounded current-version progress summary",type)
        return type!!.constructors.first {it.parameterCount==4}.newInstance(control.viewIdentity,version,passed,inconsistent)
    }
    private fun updateProgress(control:AlongRoutePoiController,value:Any,now:Long):Boolean {
        val method=control.javaClass.methods.firstOrNull {it.name=="updateTourProgress" && it.parameterCount==2}
        assertNotNull("Existing progress callback needs a local-only consumer",method)
        return method!!.invoke(control,value,now) as Boolean
    }
    private suspend fun until(predicate:()->Boolean) {repeat(100){if(predicate())return;yield()};assertTrue("Asynchronous milestone must complete",predicate())}
    private fun fixture()=JsonParser.parseString(generateSequence(File(System.getProperty("user.dir")).absoluteFile) { it.parentFile }
        .map { File(it,"fixtures/along-route-pois.json") }.first { it.isFile }.readText()).asJsonObject.getAsJsonObject("sevenStop")
    private val context=AlongRouteContextDto("ctx","1:geometry","2099-01-01T00:00:00.000Z")
    private fun legs()=Gson().fromJson(fixture().get("journey"),ItineraryDto::class.java).legs
    private fun result(ref: AlongRouteContextDto=context)=Gson().fromJson("""{"contextId":"${ref.contextId}","geometryRevision":"${ref.geometryRevision}","status":"READY","coverage":{"complete":true,"attemptedRequests":6},"items":${fixture().get("items")}}""",AlongRoutePoiResultDto::class.java)
    @Test fun twoPageConsumersShareOneInFlightRequestAndCompletedMemory() = runBlocking {
        var calls=0; val gate=CompletableDeferred<AlongRoutePoiResultDto>(); val store=AlongRoutePoiStore(this)
        val query:suspend (AlongRoutePoiRequestDto)->AlongRoutePoiResultDto={calls++;gate.await()}
        val first=AlongRoutePoiController(this,store,query,{true},{}, {1000})
        val second=AlongRoutePoiController(this,store,query,{true},{}, {1000})
        first.bind("account","pref",context,legs(),false); second.bind("account","version",context,legs(),false); until {calls==1}
        assertEquals(1,calls); first.visible(false); gate.complete(result()); until {second.state.status=="READY"}
        assertEquals(12,second.state.items.size); second.updateLocation(null,2000); second.categories(setOf("FOOD")); second.select(second.state.items.first().id)
        assertEquals(1,calls); first.visible(true); until {first.state.status=="READY"}; assertEquals(1,calls)
        first.close(); second.close(); store.close()
    }
    @Test fun newScopeNeverPublishesOldNonCancellableResponse() = runBlocking {
        val old=CompletableDeferred<AlongRoutePoiResultDto>(); var calls=0; val store=AlongRoutePoiStore(this)
        val control=AlongRoutePoiController(this,store,{calls++; if(calls==1) withContext(NonCancellable) {old.await()} else result()}, {true},{},{1000})
        control.bind("old-account","pref",context,legs(),false); until {calls==1}
        control.bind("new-account","pref",context,legs(),false); until {calls==2 && control.state.status=="READY"}
        val current=control.state; old.complete(result(context.copy(geometryRevision="9:old"))); yield(); yield()
        assertTrue("Late old-scope response must not replace current state",current==control.state); assertEquals(2,calls); control.close(); store.close()
    }
    @Test fun mismatchedRevisionAndOfflineResultCannotRemainOnMap() = runBlocking {
        val store=AlongRoutePoiStore(this);var calls=0
        val control=AlongRoutePoiController(this,store,{calls++; result(context.copy(geometryRevision="2:other"))},{true},{},{1000})
        control.bind("account","pref",context,legs(),false);until {control.state.status!="LOADING"}
        assertTrue(control.state.items.isEmpty()); assertEquals("GEOMETRY_CHANGED",control.state.reason)
        control.bind("account","pref",context,legs(),true); assertEquals(1,calls); assertTrue(control.state.items.isEmpty())
        control.close();store.close()
    }
    @Test fun cancelledOnlyConsumerReleasesTransportWithoutAutomaticRetry() = runBlocking {
        val store=AlongRoutePoiStore(this);var cancelled=false;var calls=0
        val control=AlongRoutePoiController(this,store,{calls++;try {awaitCancellation()}finally{cancelled=true}},{true},{},{1000})
        control.bind("account","pref",context,legs(),false);until {calls==1};control.visible(false);until {cancelled}
        assertTrue(cancelled); assertEquals(1,calls); assertTrue(control.state.items.isEmpty());control.close();store.close()
    }
    @Test fun estimatedFakeFullGeometryProducesZeroPoiQueries() = runBlocking {
        val store=AlongRoutePoiStore(this);var calls=0
        val control=AlongRoutePoiController(this,store,{calls++;result()},{true},{},{1000})
        control.bind("account","pref",context,legs().map {it.copy(source="estimate",geometryQuality="FULL")},false)
        yield();assertEquals(0,calls);assertEquals("NO_GEOMETRY",control.state.reason);control.close();store.close()
    }
    @Test fun optionalFieldsKeepValidItemWhileArraysNullAndEmptyAreOmitted() {
        val item=fixture().getAsJsonArray("items")[0].asJsonObject.deepCopy()
        for(value in listOf("[]","null","\"\"","{}")) {
            item.add("rating",JsonParser.parseString(value));item.add("summary",JsonParser.parseString(value))
            val parsed=AlongRoutePoiItem.from(Gson().fromJson(item,AlongRoutePoiDto::class.java))
            assertNotNull(parsed);assertNull(parsed!!.rating);assertNull(parsed.summary)
        }
        item.addProperty("rating","4.5");item.addProperty("summary","<b>普通文本</b>")
        val parsed=AlongRoutePoiItem.from(Gson().fromJson(item,AlongRoutePoiDto::class.java))!!
        assertEquals(4.5,parsed.rating!!,0.0);assertEquals("<b>普通文本</b>",parsed.summary)
    }
    @Test fun revisionAcceptanceNeverRollsBackMonotonicContextCounter() {
        assertTrue(context.acceptsNewer(context.copy(geometryRevision="2:next")))
        assertFalse(context.acceptsNewer(context.copy(geometryRevision="1:other")))
        assertFalse(context.acceptsNewer(context.copy(contextId="other",geometryRevision="3:other")))
    }
    @Test fun sameRevisionChangedGeometryCannotRequeryOnRetryOrResume() = runBlocking {
        val store=AlongRoutePoiStore(this);var calls=0
        val control=AlongRoutePoiController(this,store,{calls++;result()},{true},{},{1000})
        val before=legs();control.bind("account","pref",context,before,false);until {control.state.status=="READY"}
        val changed=before.toMutableList();val first=changed.first();val segments=first.geometrySegments.toMutableList();val points=segments.first().points.toMutableList()
        points[0]=points[0].copy(lat=points[0].lat+0.00001);segments[0]=segments[0].copy(points=points);changed[0]=first.copy(geometrySegments=segments)
        control.bind("account","pref",context,changed,false);assertEquals("GEOMETRY_CHANGED",control.state.reason)
        control.retry();control.visible(false);control.visible(true);repeat(100){yield()}
        assertEquals(1,calls);assertTrue(control.state.items.isEmpty());control.close();store.close()
    }
    @Test fun mapListSelectionAndCategoryChangesNeverStartQueries() = runBlocking {
        val store=AlongRoutePoiStore(this);var calls=0
        val control=AlongRoutePoiController(this,store,{calls++;result()},{true},{},{1000})
        control.bind("account","pref",context,legs(),false);until {control.state.status=="READY"}
        val food=control.state.items.first {it.category=="FOOD"};control.select(food.id);assertEquals(food.id,control.state.selectedId)
        control.categories(setOf("PARK"));assertNull(control.state.selectedId);assertTrue(control.state.visibleItems.all {it.category=="PARK"});assertEquals(1,calls)
        control.close();store.close()
    }
    @Test fun expiredContextIsLocallyUnavailableWithZeroExternalRequests() = runBlocking {
        val store=AlongRoutePoiStore(this);var calls=0
        val control=AlongRoutePoiController(this,store,{calls++;result()},{true},{},{2_000_000_000_000})
        control.bind("account","pref",context.copy(expiresAt="2000-01-01T00:00:00.000Z"),legs(),false)
        assertEquals("CONTEXT_EXPIRED",control.state.reason);control.retry();assertEquals(0,calls);control.close();store.close()
    }
    @Test fun lowerRevisionCannotRebindAnAlreadyNewerDisplayedContext() = runBlocking {
        val store=AlongRoutePoiStore(this);var calls=0;val newer=context.copy(geometryRevision="2:newer")
        val control=AlongRoutePoiController(this,store,{calls++;result(newer)},{true},{},{1000})
        control.bind("account","pref",newer,legs(),false);until {control.state.status=="READY"}
        control.bind("account","pref",context,legs(),false);repeat(100){yield()}
        assertTrue(control.state.items.isEmpty());assertEquals(1,calls);assertEquals("GEOMETRY_CHANGED",control.state.reason)
        control.close();store.close()
    }
    @Test fun validEightyCharacterNameRemainsAvailableForMapDetailsAndNavigation() {
        val json=fixture().getAsJsonArray("items")[0].asJsonObject.deepCopy();json.addProperty("name","长".repeat(80))
        val item=AlongRoutePoiItem.from(Gson().fromJson(json,AlongRoutePoiDto::class.java))
        assertNotNull("Display name limit must follow the along-route DTO",item);assertEquals(80,item!!.name.length)
    }
    @Test fun sharedCacheDropsMalformedOptionalJsonRatherThanRetainingProviderArray()=runBlocking {
        val store=AlongRoutePoiStore(this);val sentinel="SYNTHETIC_PROVIDER_OPTIONAL_SENTINEL"
        val array=JsonParser.parseString("["+List(500){"\"$sentinel\""}.joinToString(",")+"]")
        val incoming=result();val items=incoming.items!!.toMutableList();items[0]=items[0].copy(rating=array,summary=array)
        val cached=store.load("account",context,"geometry",false){incoming.copy(items=items)}
        assertFalse("Memory cache must contain the necessary normalized projection",Gson().toJson(cached).contains(sentinel));store.close()
    }
    @Test fun sharedCacheDoesNotKeepRawTransportErrorOrCause()=runBlocking {
        val store=AlongRoutePoiStore(this);val sentinel="SYNTHETIC_TRANSPORT_PAYLOAD_SENTINEL"
        val failure=runCatching {store.load("account",context,"geometry",false){throw IllegalStateException(sentinel)}}.exceptionOrNull()
        assertNotNull(failure);assertFalse(failure!!.message.orEmpty().contains(sentinel));assertNull(failure.cause);store.close()
    }
    @Test fun clusterMembersAllowSecondSelectionWithoutRequestsAndRejectOldViewScope()=runBlocking {
        val store=AlongRoutePoiStore(this);var calls=0
        val control=AlongRoutePoiController(this,store,{calls++;result()},{true},{},{1000})
        val geometry=legs();control.bind("account","version",context,geometry,false);until {control.state.status=="READY"}
        val group=AlongRoutePoiClusters.group(control.state.visibleItems,12f).first {it.ids.size>=2}
        val getter=control.javaClass.methods.firstOrNull {it.name=="getViewIdentity"}
        val membersMethod=control.javaClass.methods.firstOrNull {it.name=="clusterMembers" && it.parameterCount==2}
        val selectMethod=control.javaClass.methods.firstOrNull {it.name=="selectClusterMember" && it.parameterCount==3}
        assertNotNull("Cluster popup must capture its current view identity",getter);assertNotNull(membersMethod);assertNotNull(selectMethod)
        val captured=getter!!.invoke(control)
        @Suppress("UNCHECKED_CAST")
        val members=membersMethod!!.invoke(control,group.ids,captured) as List<AlongRoutePoiItem>
        assertEquals(group.ids.toSet(),members.map {it.id}.toSet());assertTrue(members.size>=2)
        val beforeOrder=control.state.order;val beforeGeometry=AlongRoutePoiGeometry.fingerprint(geometry)
        assertTrue(selectMethod!!.invoke(control,group.ids,members[1].id,captured) as Boolean)
        assertEquals(members[1].id,control.state.selectedId);assertEquals(1,calls)
        assertTrue("Cluster selection must not change local position ordering",beforeOrder==control.state.order)
        assertEquals(beforeGeometry,AlongRoutePoiGeometry.fingerprint(geometry))
        control.bind("account","another-version",context,geometry,false);until {control.state.status=="READY"}
        @Suppress("UNCHECKED_CAST")
        val oldMembers=membersMethod.invoke(control,group.ids,captured) as List<AlongRoutePoiItem>
        assertTrue(oldMembers.isEmpty());assertFalse(selectMethod.invoke(control,group.ids,members[1].id,captured) as Boolean);assertEquals(1,calls)
        control.close();store.close()
    }
    @Test fun currentVersionProgressConflictDowngradesWithoutQueriesOrGeometryMutation()=runBlocking {
        val store=AlongRoutePoiStore(this);var calls=0;val geometry=legs()
        val control=AlongRoutePoiController(this,store,{calls++;result()},{true},{},{1000})
        control.bind("account","version",context,geometry,false);until {control.state.status=="READY"}
        val start=geometry.first().geometrySegments.first().points.first()
        control.updateLocation(LocationFix(start.lat,start.lng,10f,1000,"synthetic"),1100);assertEquals("AHEAD",control.state.order.mode)
        val fingerprint=AlongRoutePoiGeometry.fingerprint(geometry)
        assertTrue(updateProgress(control,progress(control,"version",setOf(geometry.first().seq)),1200))
        assertEquals("PROGRESS_CONFLICT",control.state.order.reason);assertEquals("ROUTE_ORDER",control.state.order.mode)
        assertTrue(control.state.rows.all {it.aheadMeters==null});assertEquals(1,calls);assertEquals(fingerprint,AlongRoutePoiGeometry.fingerprint(geometry))
        assertEquals(12,control.state.items.size);control.close();store.close()
    }
    @Test fun oldVersionProgressDoesNotAffectCurrentUniqueProjection()=runBlocking {
        val store=AlongRoutePoiStore(this);val geometry=legs();val control=AlongRoutePoiController(this,store,{result()},{true},{},{1000})
        control.bind("account","current-version",context,geometry,false);until {control.state.status=="READY"}
        val start=geometry.first().geometrySegments.first().points.first();control.updateLocation(LocationFix(start.lat,start.lng,10f,1000,"synthetic"),1100)
        assertFalse(updateProgress(control,progress(control,"old-version",setOf(1)),1200));assertEquals("AHEAD",control.state.order.mode)
        control.close();store.close()
    }
    @Test fun inconsistentManualProgressCannotInventAnAheadPosition()=runBlocking {
        val store=AlongRoutePoiStore(this);val geometry=legs();val control=AlongRoutePoiController(this,store,{result()},{true},{},{1000})
        control.bind("account","version",context,geometry,false);until {control.state.status=="READY"}
        val start=geometry.first().geometrySegments.first().points.first();control.updateLocation(LocationFix(start.lat,start.lng,10f,1000,"synthetic"),1100)
        updateProgress(control,progress(control,"version",emptySet(),true),1200)
        assertEquals("ROUTE_ORDER",control.state.order.mode);assertEquals("PROGRESS_CONFLICT",control.state.order.reason)
        control.close();store.close()
    }
    @Test fun contradictoryFreshUniquePreviousProjectionDoesNotHideBehindItems()=runBlocking {
        val store=AlongRoutePoiStore(this);val geometry=legs();val control=AlongRoutePoiController(this,store,{result()},{true},{},{1000})
        control.bind("account","version",context,geometry,false);until {control.state.status=="READY"}
        val end=geometry.first().geometrySegments.first().points.last();val start=geometry.first().geometrySegments.first().points.first()
        control.updateLocation(LocationFix(end.lat,end.lng,10f,1000,"synthetic"),1100)
        control.updateLocation(LocationFix(start.lat,start.lng,10f,2000,"synthetic"),2100)
        assertEquals("ROUTE_ORDER",control.state.order.mode);assertEquals("PREVIOUS_CONFLICT",control.state.order.reason)
        assertEquals(12,control.state.rows.size);control.close();store.close()
    }
    @Test fun previousProjectionExpiresAndDoesNotCrossHiddenViewLifetime()=runBlocking {
        val store=AlongRoutePoiStore(this);val geometry=legs();val control=AlongRoutePoiController(this,store,{result()},{true},{},{1000})
        control.bind("account","version",context,geometry,false);until {control.state.status=="READY"}
        val end=geometry.first().geometrySegments.first().points.last();val start=geometry.first().geometrySegments.first().points.first()
        control.updateLocation(LocationFix(end.lat,end.lng,10f,1000,"synthetic"),1100)
        control.updateLocation(LocationFix(start.lat,start.lng,10f,32_001,"synthetic"),32_100);assertEquals("AHEAD",control.state.order.mode)
        control.updateLocation(LocationFix(end.lat,end.lng,10f,62_200,"synthetic"),62_300)
        control.visible(false);control.visible(true);until {control.state.status=="READY"}
        control.updateLocation(LocationFix(start.lat,start.lng,10f,63_200,"synthetic"),63_300);assertEquals("AHEAD",control.state.order.mode)
        control.close();store.close()
    }
    @Test fun uniqueProjectionRecordContainsNoCoordinatesOrTrajectory()=runBlocking {
        val store=AlongRoutePoiStore(this);val geometry=legs();val control=AlongRoutePoiController(this,store,{result()},{true},{},{1000})
        control.bind("account","version",context,geometry,false);until {control.state.status=="READY"}
        val start=geometry.first().geometrySegments.first().points.first();control.updateLocation(LocationFix(start.lat,start.lng,10f,1000,"synthetic"),1100)
        val getter=control.state.order.javaClass.methods.firstOrNull {it.name=="getProjection"}
        assertNotNull("Unique projection needs one bounded memory-only record",getter)
        val record=getter!!.invoke(control.state.order);assertNotNull(record)
        val keys=Gson().toJsonTree(record).asJsonObject.keySet();assertTrue(keys.none {it in setOf("lat","lng","coord","points","history","trajectory")})
        control.close();store.close()
    }
    @Test fun activityProgressSummaryKeepsOnlyUniqueActualLegsAndFlagsUnknownOrAmbiguousTargets() {
        val view=AlongRoutePoiViewIdentity("account","version","ctx","1:geometry","digest")
        val known=AlongRouteTourProgress.fromActivityProgress(view,"version",setOf("activity-a"),mapOf("activity-a" to listOf(1)))
        assertEquals(setOf(1),known.passedLegSeqs);assertFalse(known.inconsistent)
        val inconsistent=AlongRouteTourProgress.fromActivityProgress(view,"version",setOf("activity-a","activity-b","missing"),mapOf("activity-a" to listOf(1),"activity-b" to listOf(2,3)))
        assertEquals(setOf(1),inconsistent.passedLegSeqs);assertTrue(inconsistent.inconsistent)
        val oversized=AlongRouteTourProgress.fromActivityProgress(view,"version",(1..600).map {"activity-$it"}.toSet(),(1..600).associate {"activity-$it" to listOf(it)})
        assertTrue(oversized.inconsistent);assertTrue(oversized.passedLegSeqs.size<=128)
    }
}
