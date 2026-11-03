package com.askway.app.map

import com.askway.app.data.dto.TripLegDto
import com.askway.app.trip.RouteDetails
import com.google.gson.Gson
import com.google.gson.JsonParser
import java.io.File
import org.junit.Assert.*
import org.junit.Test

/** Reads the exact shared fixture consumed by server and Web; synthetic data proves contract handling only. */
class SharedRouteContractTest {
    @Test fun sharedMalformedAndLegacyBoundariesUseTheSameQualityAcrossClients() {
        val file=generateSequence(File(requireNotNull(System.getProperty("user.dir"))).absoluteFile) { it.parentFile }
            .map { File(it,"fixtures/route-experience.json") }.first { it.isFile }
        val fixture=JsonParser.parseString(file.readText(Charsets.UTF_8)).asJsonObject
        fixture.getAsJsonArray("edgeCases").forEach { value ->
            val row=value.asJsonObject;val id=row.get("id").asString
            val leg=Gson().fromJson(row.get("leg"),TripLegDto::class.java)
            val expected=row.getAsJsonObject("expected")
            val route=MapRouteGeometry.build(listOf(leg),emptyList())
            assertEquals(id,expected.get("geometryQuality").asString,route.qualities.single().quality)
            assertEquals(id,expected.get("solidSegments").asInt,route.roadCount)
            assertEquals(id,expected.get("dashedSegments").asInt,route.schematicCount)
        }
    }
    @Test fun sharedFiveModeFixturePreservesLegCountTimeSourceAndQualityAndEnforcesGaps() {
        val file=generateSequence(File(requireNotNull(System.getProperty("user.dir"))).absoluteFile) { it.parentFile }
            .map { File(it,"fixtures/route-experience.json") }.firstOrNull { it.isFile }
            ?: error("Shared fixtures/route-experience.json was not found from the test working directory")
        val fixture=JsonParser.parseString(file.readText(Charsets.UTF_8)).asJsonObject
        assertTrue(fixture.get("synthetic").asBoolean)
        val legs=fixture.getAsJsonArray("legs").map { Gson().fromJson(it,TripLegDto::class.java) }
        val expected=fixture.getAsJsonObject("expected")
        assertEquals(5,legs.size)
        assertEquals(expected.get("legCount").asInt,legs.size)
        assertEquals(listOf("WALK","BIKE","BUS","DRIVE","TAXI"),legs.map { it.mode })
        assertEquals(listOf(120,240,780,360,420),legs.map { it.seconds })
        assertEquals(listOf("FULL","PARTIAL","NONE","FULL","NONE"),legs.map { it.geometryQuality })
        assertEquals(listOf("amap","amap","estimate","amap","amap"),legs.map { it.source })
        assertEquals(expected.getAsJsonArray("modes").map { it.asString },legs.map { it.mode })
        assertEquals(expected.getAsJsonArray("seconds").map { it.asInt },legs.map { it.seconds })
        assertEquals(expected.getAsJsonArray("geometryQualities").map { it.asString },legs.map { it.geometryQuality })
        val route=MapRouteGeometry.build(legs,emptyList())
        assertEquals(legs.map { it.geometryQuality },route.qualities.map { it.quality })
        assertEquals(4,route.roadCount)
        assertEquals(3,route.schematicCount)
        legs.filter { it.geometryQuality == "NONE" }.forEach { leg ->
            val paths=route.paths.filter { it.legSeq == leg.seq }
            assertTrue(paths.isNotEmpty())
            assertFalse(paths.any { it.road })
            assertTrue(RouteDetails.geometryStatus(leg).contains("路线待查询"))
        }
        val bikePaths=route.paths.filter { it.legSeq == 2 }
        assertEquals(2,bikePaths.count { it.road })
        assertEquals(1,bikePaths.count { !it.road })
        assertEquals("MISSING_POLYLINE",bikePaths.single { !it.road }.reason)
        assertNull(legs.single { it.mode == "DRIVE" }.fare!!.amount)
        assertEquals("PER_GROUP",legs.single { it.mode == "TAXI" }.fare!!.scope)
        assertEquals(2,legs.single { it.mode == "DRIVE" }.alternatives.size)
        assertTrue(MapRouteGeometry.build(legs,emptyList(),offline=true).paths.isEmpty())
    }
}
