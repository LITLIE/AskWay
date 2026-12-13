package com.askway.app.planning

import com.askway.app.data.dto.*
import com.askway.app.map.*
import com.askway.app.trip.*
import com.google.gson.Gson
import com.google.gson.JsonParser
import java.io.File
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class AlongRouteSelectionTest {
    private fun stops()=listOf(RouteStopDto("origin","ORIGIN","起点",CoordinateDto(22.0,113.0)),RouteStopDto("end","DESTINATION","终点",CoordinateDto(22.0,113.01)))
    private fun item()=AlongRoutePoiItem("supplier-id-sentinel","合成餐饮","FOOD","050000",CoordinateDto(22.0,113.005),2.0,listOf(RoutePositionDto(1,0,300.0)),4.5,"supplier-tag-sentinel","amap","forged-owned-id")
    @Test fun cancelSelectionIntentNeverMutatesConditionsOrSavedVersion() {
        val memory=AlongRouteSelectionInbox();val point=AlongRouteCandidate.from(item(),emptyList())!!
        memory.offer(AlongRouteSelectionIntent("scope",1,"pref","journey",point,false,1000));memory.clear()
        assertNull(memory.peek())
    }
    @Test fun selectedAmappedPoiProjectsOnlyUserFactsAndNewStopIdOnExplicitApply()=runBlocking {
        val point=AlongRouteCandidate.from(item(),emptyList())!!;assertEquals("POI_SEARCH",point.source);assertNull(point.attractionId)
        val editor=RouteStopEditState("scope","pref",stops()){true};assertTrue(editor.insertWaypoint(point,1,12));var writes=0;var saved:List<RouteStopDto>?=null
        assertTrue(editor.apply {writes++;saved=it;PlanningOutcome.Data(Unit)});assertEquals(1,writes)
        val selected=saved!![1];assertEquals(12,selected.stayMinutes);assertNotEquals(item().id,selected.stopId)
        val serialized=Gson().toJson(saved);for(sentinel in listOf("supplier-id-sentinel","supplier-tag-sentinel","forged-owned-id","rating","typecode","positions")) assertFalse(serialized.contains(sentinel))
    }
    @Test fun fiveWaypointsDuplicateCoordinateAndBusyEditorCannotAdd()=runBlocking {
        val editor=RouteStopEditState("scope","pref",stops()){true};val point=AlongRouteCandidate.from(item(),emptyList())!!
        assertFalse(editor.insertWaypoint(point.copy(coord=stops().first().coord!!),1,0))
        for(i in 0..4)assertTrue(editor.insertWaypoint(point.copy(coord=CoordinateDto(22.001+i*0.001,113.005)),1,0))
        assertFalse(editor.insertWaypoint(point,1,0));editor.close();assertFalse(editor.insertWaypoint(point,1,0))
    }
    @Test fun ownedIdentityMustMatchRealCatalogRatherThanSupplierClaim() {
        val owned=item().copy(source="owned",attractionId="real")
        assertNull(AlongRouteCandidate.from(owned,emptyList()))
        val place=AttractionDto(attractionId="real",name=owned.name,lat=owned.coord.lat,lng=owned.coord.lng,coordSystem="GCJ02")
        assertEquals("LIBRARY",AlongRouteCandidate.from(owned,listOf(place))!!.source)
        assertNull(AlongRouteCandidate.from(owned,listOf(place.copy(lat=21.0))))
    }
    @Test fun crossAccountOrChangedDraftCannotConsumePendingSelection() {
        val inbox=AlongRouteSelectionInbox();inbox.offer(AlongRouteSelectionIntent("scope",1,"pref","journey",AlongRouteCandidate.from(item(),emptyList())!!,false,1000))
        assertNull(inbox.consume("other",1,"pref",1500));assertNull(inbox.peek())
        inbox.offer(AlongRouteSelectionIntent("scope",1,"pref","journey",AlongRouteCandidate.from(item(),emptyList())!!,false,1000))
        assertNull(inbox.consume("scope",1,"other-pref",1500))
    }
    @Test fun ownedSnapshotNeverPersistsOnlineContextOrProviderCollection() {
        val context=AlongRouteContextDto("supplier-context-sentinel","1:supplier-geometry-sentinel","2099-01-01T00:00:00.000Z")
        val snapshot=TripSnapshot("version",1,"READ",SummaryDto(),emptyList(),"",1000,userId="user",routeStops=stops(),alongRouteContext=context)
        val payload=OwnedSnapshotCodec.encode(snapshot)
        for(value in listOf("supplier-context-sentinel","supplier-geometry-sentinel","alongRouteContext","rating","raw","geometrySegments"))assertFalse(payload.contains(value))
        assertNull(OwnedSnapshotCodec.decode(payload)!!.alongRouteContext)
    }
    @Test fun fullSyntheticProviderJsonCannotEscapeRealGsonAndOwnedCodecWhitelist() {
        val fixture=JsonParser.parseString(generateSequence(File(System.getProperty("user.dir")).absoluteFile){it.parentFile}.map {File(it,"fixtures/along-route-pois.json")}.first {it.isFile}.readText()).asJsonObject
        val sentinel=fixture.get("supplierSentinel").asString
        val gson=Gson();val base=TripSnapshot("version",1,"READ",SummaryDto(),emptyList(),"",1000,userId="user",routeStops=stops())
        val input=gson.toJsonTree(base).asJsonObject
        input.add("alongRouteContext",gson.toJsonTree(AlongRouteContextDto(sentinel,"1:$sentinel","2099-01-01T00:00:00.000Z")))
        val items=fixture.getAsJsonObject("sevenStop").getAsJsonArray("items").deepCopy()
        items.forEach {element->for(field in listOf("id","address","tel","rating","tag","raw"))element.asJsonObject.addProperty(field,sentinel)}
        input.add("alongRoutePois",items)
        val online=fixture.getAsJsonObject("sevenStop").getAsJsonObject("journey").deepCopy();online.addProperty("raw",sentinel);input.add("onlineJourney",online)
        for(field in listOf("id","address","tel","rating","tag","raw","geometry"))input.addProperty(field,sentinel)
        val decoded=gson.fromJson(input,TripSnapshot::class.java);val owned=OwnedSnapshotCodec.encode(decoded)
        assertFalse("Provider sentinel must not reach the owned snapshot",owned.contains(sentinel))
        assertTrue("Explicit user-selected route facts must remain intact",base.routeStops==OwnedSnapshotCodec.decode(owned)!!.routeStops)
    }
    @Test fun displayedLongNameNeedsExplicitShortUserFactAndLibraryRenameDropsIdentity() {
        val point=PointCandidate("长".repeat(80),item().coord,"POI_SEARCH")
        assertNull(AlongRouteCandidate.named(point,point.name))
        assertEquals("POI_SEARCH",AlongRouteCandidate.named(point,"用户明确短名称")!!.source)
        val renamed=AlongRouteCandidate.named(point.copy(source="LIBRARY",attractionId="real"),"用户明确短名称")!!
        assertEquals("USER_TEXT",renamed.source);assertNull(renamed.attractionId)
    }
}
