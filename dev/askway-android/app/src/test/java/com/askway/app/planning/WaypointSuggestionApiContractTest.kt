package com.askway.app.planning

import com.askway.app.data.ApiClient
import com.askway.app.data.SessionContext
import com.askway.app.data.SessionScope
import com.askway.app.data.dto.*
import com.google.gson.Gson
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import java.io.InputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.util.Collections
import java.util.Locale
import java.util.concurrent.atomic.AtomicReference
import kotlin.concurrent.thread
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

/** The actual Retrofit factory talks only to a synthetic loopback HTTP server. */
class WaypointSuggestionApiContractTest {
    private data class Captured(val method: String,val path: String,val authorization: String?,val body: JsonObject)
    private fun line(input: InputStream): String {
        val bytes=ArrayList<Byte>()
        while(bytes.size<8192) {val next=input.read();if(next<0) error("Unexpected HTTP header EOF");if(next==10) return bytes.toByteArray().toString(Charsets.US_ASCII).trimEnd('\r');bytes.add(next.toByte())}
        error("Oversized synthetic HTTP header")
    }
    @Test fun capturedOwnerAndStrictPostPatchPayloadsTraverseTheActualRetrofitFactory() = runBlocking {
        val gson=Gson()
        val points=listOf(
            RouteStopDto("o","ORIGIN","合成起点",CoordinateDto(22.0,113.0),source="MAP_PICK"),
            RouteStopDto("d","DESTINATION","合成终点",CoordinateDto(22.3,113.3),source="MAP_PICK")
        )
        val requests=Collections.synchronizedList(mutableListOf<Captured>())
        val server=ServerSocket(0,2,InetAddress.getByName("127.0.0.1"))
        val serverFailure=AtomicReference<Throwable?>()
        val worker=thread(name="g4-synthetic-http",isDaemon=true) {
            try {repeat(2) {server.accept().use {peer ->
                peer.soTimeout=10_000;val input=peer.getInputStream();val request=line(input).split(' ')
                val headers=linkedMapOf<String,String>()
                while(true) {val header=line(input);if(header.isEmpty()) break;headers[header.substringBefore(':').lowercase(Locale.ROOT)]=header.substringAfter(':').trim()}
                val length=headers["content-length"]?.toIntOrNull() ?: error("Synthetic request must have Content-Length")
                require(length in 1..64_000);val payload=ByteArray(length);var offset=0
                while(offset<length) {val read=input.read(payload,offset,length-offset);if(read<0) error("Unexpected HTTP body EOF");offset+=read}
                requests.add(Captured(request[0],request[1],headers["authorization"],JsonParser.parseString(payload.toString(Charsets.UTF_8)).asJsonObject))
                val data=if(request[1]=="/api/plan/waypoint-suggestions")
                    gson.toJsonTree(WaypointSuggestionSetDto("loopback-set","condition-key","plan-key","2099-01-01T00:00:00.000Z",
                        complete=true,reasons=listOf("NO_CANDIDATE"))) else
                    gson.toJsonTree(ConditionViewDto(PreferenceDto(prefId="pref",userId="loopback-owner",status="DRAFT",routeStops=points,waypointMode="AUTO")))
                val response=JsonObject().apply {addProperty("code",0);addProperty("message","OK");add("data",data)}.toString().toByteArray(Charsets.UTF_8)
                val output=peer.getOutputStream()
                output.write("HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: ${response.size}\r\nConnection: close\r\n\r\n".toByteArray(Charsets.US_ASCII))
                output.write(response);output.flush()
            }}} catch(error: Throwable) {serverFailure.set(error)}
        }
        try {
            val session=SessionContext(SessionScope.of("http://127.0.0.1:${server.localPort}","loopback-owner"),"synthetic-captured-token","account",9)
            val api=ApiClient.createWaypointSuggestionService(session)
            val suggestions=api.waypointSuggestions(WaypointSuggestionsRequest("synthetic-base-proof"))
            assertEquals(0,suggestions.code);assertEquals("loopback-set",suggestions.data!!.suggestionSetId)
            val changed=api.updateRouteSelection(RouteStopsConditionRequest(points,"AUTO"))
            val changedPreference=requireNotNull(changed.data).preference
            assertEquals("AUTO",changedPreference.waypointMode);assertEquals(points,changedPreference.routeStops)
        } finally {server.close();worker.join(10_000)}
        assertNull(serverFailure.get())
        assertEquals(2,requests.size)
        assertEquals("POST",requests[0].method);assertEquals("/api/plan/waypoint-suggestions",requests[0].path)
        assertEquals(setOf("basePlanReceipt"),requests[0].body.keySet());assertEquals("synthetic-base-proof",requests[0].body.get("basePlanReceipt").asString)
        assertEquals("PATCH",requests[1].method);assertEquals("/api/condition",requests[1].path)
        assertEquals(setOf("routeStops","waypointMode"),requests[1].body.keySet());assertEquals("AUTO",requests[1].body.get("waypointMode").asString)
        assertTrue(requests.all {it.authorization=="Bearer synthetic-captured-token"})
    }
}
