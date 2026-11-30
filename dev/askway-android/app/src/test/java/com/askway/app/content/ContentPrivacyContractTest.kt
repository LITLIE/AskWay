package com.askway.app.content

import com.google.gson.Gson
import com.google.gson.JsonParser
import org.junit.Assert.*
import org.junit.Test

class ContentPrivacyContractTest {
    @Test fun publicPostContainsOnlyExplicitContentAndNeverTripCredentials() {
        val body=PostBody("旅行片段","海边的风","STORY","海边散步",listOf("ZH-01"),listOf("image-1"),"request-1")
        val json=JsonParser.parseString(Gson().toJson(body)).asJsonObject
        assertEquals(setOf("title","body","type","topic","attractionIds","mediaIds","clientRequestId"),json.keySet())
        for(privateField in listOf("tripId","versionId","origin","destination","tripDate","budgetAmount","partySize","token","track"))assertFalse(json.has(privateField))
    }
    @Test fun routePreviewNeverCreatesCoordinatesOrPublishesPrivateConditionFields() {
        val body=DiscoveryApply("p1","version",listOf(DiscoveryStop("ZH-01",0),DiscoveryStop("ZH-02",30)),"apply-1")
        val json=JsonParser.parseString(Gson().toJson(body)).asJsonObject
        assertEquals(setOf("expectedPrefId","expectedUpdatedAt","stops","clientRequestId"),json.keySet())
        assertEquals(setOf("attractionId","stayMinutes"),json.getAsJsonArray("stops")[0].asJsonObject.keySet())
        assertTrue(ContentRules.validStops(body.stops));assertFalse(ContentRules.validStops(listOf(DiscoveryStop("a",0),DiscoveryStop("a",20))))
    }
    @Test fun mediaRequestDoesNotEmbedAuthenticationInPublicUrl() {
        val value=Gson().toJson(MediaBody("travel.jpg","image/jpeg","YWJj"))
        assertEquals(setOf("filename","mimeType","dataBase64"),JsonParser.parseString(value).asJsonObject.keySet())
        assertFalse(ContentRules.imageTypes.contains("image/svg+xml"))
    }
}
