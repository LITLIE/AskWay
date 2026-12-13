package com.askway.app.map

import com.askway.app.data.dto.*
import com.google.gson.Gson
import com.google.gson.JsonParser
import org.junit.Assert.*
import org.junit.Test

class AlongRoutePoiContractTest {
    private val gson=Gson()
    private val context="""{"contextId":"synthetic-context","geometryRevision":"1:synthetic-geometry","expiresAt":"2099-01-01T00:00:00.000Z"}"""
    private fun preserves(json: String, type: Class<*>) {
        val value=gson.fromJson(json,type)
        val restored=JsonParser.parseString(gson.toJson(value)).asJsonObject
        assertTrue("Online response must deserialize the session-only context",restored.has("alongRouteContext"))
        assertEquals(JsonParser.parseString(context),restored.get("alongRouteContext"))
    }
    @Test fun generationResponseDeserializesContextOutsideSignedPlanFields() = preserves("""{"alongRouteContext":$context}""",ItineraryDto::class.java)
    @Test fun adoptedResponseDeserializesOuterContext() = preserves("""{"alongRouteContext":$context}""",AdoptDto::class.java)
    @Test fun undoResponseDeserializesOuterContext() = preserves("""{"alongRouteContext":$context}""",RecomputeDto::class.java)
    @Test fun onlineSavedVersionDeserializesContextOutsideOwnedSnapshot() = preserves("""{"alongRouteContext":$context}""",TripLatestDto::class.java)
}
