package com.askway.app.trip

import com.askway.app.data.*
import com.askway.app.data.dto.*
import com.google.gson.Gson
import kotlinx.coroutines.*
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.*
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query
import java.io.IOException

class VersionOnlineRefreshOperationTest {
    private val opaque = "server-issued-synthetic-token-0001"
    private val expiry = "1970-01-01T00:10:00Z"
    private fun detail(owner:String="owner") = TripLatestDto(
        version=TripVersionDto(versionId="version",userId=owner,versionNo=1),
        activities=listOf(TripActivityDto(activityId="activity",attractionId="owned",seq=1)),
        alongRouteContext=AlongRouteContextDto("context","1:revision","1970-01-01T00:10:00Z"))
    private open class Ordinary : AskWayApi {
        var reads=0
        override suspend fun tripDetail(versionId:String):ApiResponse<TripLatestDto>{reads++;return ApiResponse(code=0,data=TripLatestDto(version=TripVersionDto(versionId=versionId,userId="owner"),activities=listOf(TripActivityDto(activityId="activity",attractionId="owned",seq=1)),alongRouteContext=AlongRouteContextDto("old","old","old")))}
        override suspend fun latestTrip()=tripDetail("version")
        override suspend fun register(body:RegisterRequest)=ApiResponse(code=0,data=SessionDto())
        override suspend fun login(body:LoginRequest)=ApiResponse(code=0,data=SessionDto())
        override suspend fun me()=ApiResponse(code=0,data=UserDto(userId="owner"))
        override suspend fun health()=ApiResponse(code=0,data=HealthDto())
        override suspend fun attractions()=ApiResponse(code=0,data=AttractionListDto())
        override suspend fun guides()=ApiResponse(code=0,data=GuideListDto())
        override suspend fun searchPlaces(body:PlaceSearchRequest):ApiResponse<PlaceSearchDto> = error("unused")
    }
    private open inner class Gateway : VersionRefreshApi {
        var prepares=0;var reads=0;val versions=mutableListOf<String>();val tokens=mutableListOf<String>()
        override suspend fun prepareIntent(versionId:String,body:Map<String,String>):ApiResponse<VersionRefreshIntentDto>{prepares++;assertTrue(body.isEmpty());versions+=versionId;return ApiResponse(code=0,data=VersionRefreshIntentDto(opaque,expiry))}
        override suspend fun refreshVersion(versionId:String,intentToken:String):ApiResponse<TripLatestDto>{reads++;versions+=versionId;tokens+=intentToken;return ApiResponse(code=0,data=detail())}
    }
    private fun operation(gateway:VersionRefreshApi,ordinary:AskWayApi=Ordinary(),current:()->Boolean={true},clock:()->Long={0}) =
        VersionOnlineRefreshOperation("version",gateway,ordinary,current,clock)

    @Test fun passiveRepositoryReadNeverPreparesIntent()=runBlocking {
        val ordinary=Ordinary();val gateway=Gateway();assertTrue(TripRepository(ordinary,"owner").fetchLatest("version") is ApiResult.Success)
        assertEquals(1,ordinary.reads);assertEquals(0,gateway.prepares)
    }
    @Test fun explicitOperationPreparesOnceAndReadsExactVersionAndOpaqueToken()=runBlocking {
        val ordinary=Ordinary();val gateway=Gateway();val operation=operation(gateway,ordinary)
        val result=TripRepository(ordinary,"owner").fetchLatest("version",operation::readResponse)
        assertTrue(result is ApiResult.Success);assertEquals(1,gateway.prepares);assertEquals(1,gateway.reads);assertEquals(0,ordinary.reads)
        assertTrue(gateway.versions.all {it=="version"});assertTrue(gateway.tokens.single()==opaque)
        val snapshot=(result as ApiResult.Success).data!!;assertEquals("activity",snapshot.spots.single().activityId)
        assertFalse(OwnedSnapshotCodec.encode(snapshot).contains(opaque));assertFalse(OwnedSnapshotCodec.encode(snapshot).contains("alongRouteContext"))
    }
    @Test fun concurrentReadsShareOnePrepareAndSameToken()=runBlocking {
        val gate=CompletableDeferred<Unit>();val gateway=object:Gateway(){override suspend fun prepareIntent(versionId:String,body:Map<String,String>):ApiResponse<VersionRefreshIntentDto>{val response=super.prepareIntent(versionId,body);gate.await();return response}}
        val operation=operation(gateway);val a=async {operation.readResponse()};val b=async {operation.readResponse()};yield();assertEquals(1,gateway.prepares);gate.complete(Unit);a.await();b.await()
        assertEquals(1,gateway.prepares);assertEquals(2,gateway.reads);assertTrue(gateway.tokens.all {it==opaque})
    }
    @Test fun transportRetryUsesSameTokenAndDoesNotExposeMessageOrCause()=runBlocking {
        val marker="SYNTHETIC_INTENT_FAILURE_SENTINEL";val ordinary=Ordinary();val gateway=object:Gateway(){override suspend fun refreshVersion(versionId:String,intentToken:String):ApiResponse<TripLatestDto>{val response=super.refreshVersion(versionId,intentToken);if(reads==1)throw IOException(marker);return response}}
        val operation=operation(gateway,ordinary);val repository=TripRepository(ordinary,"owner");val first=repository.fetchLatest("version",operation::readResponse) as ApiResult.Transport
        assertFalse(first.message.contains(marker));assertNull(first.cause);assertTrue(repository.fetchLatest("version",operation::readResponse) is ApiResult.Success)
        assertEquals(1,gateway.prepares);assertEquals(0,ordinary.reads);assertTrue(gateway.tokens.size==2&&gateway.tokens.all {it==opaque})
    }
    @Test fun oldServer404FallsBackToOrdinaryOwnedSnapshotWithoutContext()=runBlocking {
        val ordinary=Ordinary();val gateway=object:Gateway(){override suspend fun prepareIntent(versionId:String,body:Map<String,String>):ApiResponse<VersionRefreshIntentDto>{prepares++;throw HttpException(Response.error<VersionRefreshIntentDto>(404,"{}".toResponseBody()))}}
        val operation=operation(gateway,ordinary);val repository=TripRepository(ordinary,"owner");repeat(2){val result=repository.fetchLatest("version",operation::readResponse) as ApiResult.Success;assertNotNull(result.data);assertNull(result.data!!.alongRouteContext)}
        assertEquals(1,gateway.prepares);assertEquals(2,ordinary.reads);assertEquals(0,gateway.reads)
    }
    @Test fun intentBusinessFailureDoesNotMintAgainAndKeepsMainSnapshotUsable()=runBlocking {
        val ordinary=Ordinary();val gateway=object:Gateway(){override suspend fun prepareIntent(versionId:String,body:Map<String,String>):ApiResponse<VersionRefreshIntentDto>{prepares++;return ApiResponse(code=1001,message="SYNTHETIC_PRIVATE_MESSAGE")}}
        val operation=operation(gateway,ordinary);repeat(2){assertNull(operation.readResponse().data!!.alongRouteContext)};assertEquals(1,gateway.prepares);assertEquals(2,ordinary.reads)
    }
    @Test fun expiredTokenRetryFallsBackWithoutAutomaticRenewal()=runBlocking {
        var now=0L;val ordinary=Ordinary();val gateway=object:Gateway(){override suspend fun refreshVersion(versionId:String,intentToken:String):ApiResponse<TripLatestDto>{super.refreshVersion(versionId,intentToken);throw IOException("synthetic")}}
        val operation=operation(gateway,ordinary,clock={now});try{operation.readResponse();fail("expected transport failure")}catch(_:IOException){}
        now=600001;assertNull(operation.readResponse().data!!.alongRouteContext);assertEquals(1,gateway.prepares);assertEquals(1,gateway.reads);assertEquals(1,ordinary.reads)
    }
    @Test fun intentDtoAndOperationNeverSerializeOrPrintOpaqueToken()=runBlocking {
        val dto=Gson().fromJson("{\"intentToken\":\"$opaque\",\"expiresAt\":\"$expiry\"}",VersionRefreshIntentDto::class.java)
        assertFalse(dto.toString().contains(opaque));assertFalse(Gson().toJson(dto).contains(opaque));assertEquals("{}",Gson().toJson(dto))
        val gateway=object:Gateway(){override suspend fun prepareIntent(versionId:String,body:Map<String,String>):ApiResponse<VersionRefreshIntentDto>{prepares++;return ApiResponse(code=0,data=dto)}};val operation=operation(gateway);operation.readResponse()
        assertTrue(gateway.tokens.single()==opaque);assertFalse(operation.toString().contains(opaque));assertEquals("{}",Gson().toJson(operation))
    }
    @Test fun hugeAndMalformedIntentFieldsNeverReachTransportOrStoredObjects()=runBlocking {
        val marker="SYNTHETIC_LARGE_INTENT_SENTINEL";val raw=marker.repeat(20000);val dto=Gson().fromJson("{\"intentToken\":\"$raw\",\"expiresAt\":\"$expiry\",\"raw\":\"$raw\"}",VersionRefreshIntentDto::class.java)
        val ordinary=Ordinary();val gateway=object:Gateway(){override suspend fun prepareIntent(versionId:String,body:Map<String,String>):ApiResponse<VersionRefreshIntentDto>{prepares++;return ApiResponse(code=0,data=dto)}};val operation=operation(gateway,ordinary)
        assertNull(operation.readResponse().data!!.alongRouteContext);assertEquals(0,gateway.reads);assertEquals(1,ordinary.reads);assertFalse(Gson().toJson(dto).contains(marker));assertFalse(dto.toString().contains(marker));assertEquals("{}",Gson().toJson(operation))
        for(json in listOf("{}","{\"intentToken\":null}","{\"intentToken\":123,\"expiresAt\":[]}")){val malformed=Gson().fromJson(json,VersionRefreshIntentDto::class.java);assertEquals("{}",Gson().toJson(malformed))}
    }
    @Test fun repositoryStillRejectsDifferentOwnerFromIntentRead()=runBlocking {
        val ordinary=Ordinary();val gateway=object:Gateway(){override suspend fun refreshVersion(versionId:String,intentToken:String)=ApiResponse(code=0,data=detail("other-owner"))}
        assertEquals(ErrorCodes.FORBIDDEN,(TripRepository(ordinary,"owner").fetchLatest("version",operation(gateway)::readResponse) as ApiResult.Business).code)
    }
    @Test fun unauthorizedIntentPreparePreservesAuthBoundaryWithoutOrdinaryFallback()=runBlocking {
        val ordinary=Ordinary();val gateway=object:Gateway(){override suspend fun prepareIntent(versionId:String,body:Map<String,String>):ApiResponse<VersionRefreshIntentDto>{prepares++;throw HttpException(Response.error<VersionRefreshIntentDto>(401,"{\"message\":\"SYNTHETIC_PRIVATE_MESSAGE\"}".toResponseBody()))}}
        val result=TripRepository(ordinary,"owner").fetchLatest("version",operation(gateway,ordinary)::readResponse) as ApiResult.Business;assertEquals(ErrorCodes.UNAUTHORIZED,result.code);assertFalse(result.message.contains("SYNTHETIC_PRIVATE_MESSAGE"));assertEquals(0,ordinary.reads)
    }
    @Test fun cancellationPropagatesAndDoesNotPrepareAgain()=runBlocking {
        val cancelled=CancellationException("view stopped");val gateway=object:Gateway(){override suspend fun prepareIntent(versionId:String,body:Map<String,String>):ApiResponse<VersionRefreshIntentDto>{prepares++;throw cancelled}}
        val ordinary=Ordinary();val operation=operation(gateway,ordinary);try{operation.readResponse();fail("cancellation swallowed")}catch(actual:CancellationException){assertSame(cancelled,actual)}
        operation.readResponse();assertEquals(1,gateway.prepares);assertEquals(1,ordinary.reads)
    }
    @Test fun scopeChangeDuringPrepareRejectsOldOperationBeforeVersionRead()=runBlocking {
        var current=true;val gateway=object:Gateway(){override suspend fun prepareIntent(versionId:String,body:Map<String,String>):ApiResponse<VersionRefreshIntentDto>{val response=super.prepareIntent(versionId,body);current=false;return response}}
        try{operation(gateway,current={current}).readResponse();fail("old scope completed")}catch(_:CancellationException){};assertEquals(0,gateway.reads)
    }
    @Test fun viewOrVersionChangeDuringReadCannotPublishOldSnapshot()=runBlocking {
        var current=true;val gateway=object:Gateway(){override suspend fun refreshVersion(versionId:String,intentToken:String):ApiResponse<TripLatestDto>{val response=super.refreshVersion(versionId,intentToken);current=false;return response}}
        var published=false;try{operation(gateway,current={current}).readResponse();published=true}catch(_:CancellationException){};assertFalse(published)
    }
    @Test fun closeMakesOperationUnavailableWithoutMorePrepareOrRead()=runBlocking {
        val gateway=Gateway();val operation=operation(gateway);operation.readResponse();operation.close();try{operation.readResponse();fail("closed operation read")}catch(_:CancellationException){};assertEquals(1,gateway.prepares);assertEquals(1,gateway.reads)
    }
    @Test fun retrofitAnnotationsKeepOriginalApiAndUseExactIntentPathAndQuery() {
        val methods=VersionRefreshApi::class.java.methods;val prepare=methods.single {it.name=="prepareIntent"};val read=methods.single {it.name=="refreshVersion"}
        assertEquals("api/trips/{versionId}/along-route-refresh-intent",prepare.getAnnotation(POST::class.java).value)
        assertEquals("api/trips/{versionId}?refreshRoute=true",read.getAnnotation(GET::class.java).value)
        assertEquals("versionId",prepare.parameterAnnotations[0].filterIsInstance<Path>().single().value)
        assertEquals("alongRouteRefreshIntent",read.parameterAnnotations[1].filterIsInstance<Query>().single().value)
        assertEquals(1,AskWayApi::class.java.methods.single {it.name=="tripDetail"}.parameterAnnotations.count {a->a.any {it is Path}})
    }
    @Test fun actualRetrofitGatewaySendsEmptyPrepareAndSameVersionTokenQueryWithoutVendorIo()=runBlocking {
        val paths=mutableListOf<String>();var bodiesEmpty=true;var validQuery=false
        val client=OkHttpClient.Builder().addInterceptor {chain->val request=chain.request();paths+=request.url.encodedPath
            val json=if(request.method=="POST"){val buffer=okio.Buffer();request.body!!.writeTo(buffer);bodiesEmpty=bodiesEmpty&&buffer.readUtf8()=="{}";"{\"code\":0,\"data\":{\"intentToken\":\"$opaque\",\"expiresAt\":\"$expiry\"}}"}else{validQuery=request.url.queryParameter("refreshRoute")=="true"&&request.url.queryParameter("alongRouteRefreshIntent")==opaque;"{\"code\":0,\"data\":{\"version\":{\"versionId\":\"version\",\"userId\":\"owner\"},\"activities\":[]}}"}
            okhttp3.Response.Builder().request(request).protocol(Protocol.HTTP_1_1).code(200).message("OK").body(json.toResponseBody()).build()}.build()
        val gateway=Retrofit.Builder().baseUrl("http://synthetic.invalid/").client(client).addConverterFactory(GsonConverterFactory.create()).build().create(VersionRefreshApi::class.java)
        assertEquals(0,operation(gateway).readResponse().code);assertTrue(paths==listOf("/api/trips/version/along-route-refresh-intent","/api/trips/version"));assertTrue(bodiesEmpty);assertTrue(validQuery)
    }
    @Test fun expiryParserSupportsDeclaredApi24WithoutApi26OnlyTimeClasses() {
        val bytes=VersionRefreshIntentDto::class.java.getResourceAsStream("VersionRefreshIntentDto.class")!!.use {it.readBytes()}.toString(Charsets.ISO_8859_1)
        assertFalse("API24 has no java.time and this project does not enable core desugaring",bytes.contains("java/time/"))
        assertTrue(VersionRefreshIntentDto(opaque,"1970-01-01T00:10:00.000Z").validTransportToken(0)==opaque)
        for(value in listOf("1970-13-01T00:10:00.000Z","1970-01-01T00:10:00.000Z suffix","1970-01-01T00:10:00.000+08:00"))assertNull(VersionRefreshIntentDto(opaque,value).validTransportToken(0))
    }
    @Test fun rejectedSelectionCannotAcknowledgeOrLoseSameOperationIntent()=runBlocking {
        val gateway=Gateway();val operation=operation(gateway);operation.readResponse();var stored=false;var published=false
        assertFalse(operation.publishSelection("wrong-version",accepts={false},store={stored=true;it},publish={published=true}))
        assertFalse(operation.publicationAcknowledged);assertFalse(stored);assertFalse(published);operation.readResponse();assertEquals(1,gateway.prepares);assertTrue(gateway.tokens.size==2&&gateway.tokens.all {it==opaque})
    }
    @Test fun localStoreFailureKeepsSameOperationIntentForRetry()=runBlocking {
        val gateway=Gateway();val operation=operation(gateway);operation.readResponse();var published=false
        try{operation.publishSelection("same-version",accepts={true},store={throw IOException("synthetic local publication failure")},publish={published=true});fail("local publication failure swallowed")}catch(_:IOException){}
        assertFalse(operation.publicationAcknowledged);assertFalse(published);operation.readResponse();assertEquals(1,gateway.prepares);assertTrue(gateway.tokens.size==2&&gateway.tokens.all {it==opaque})
    }
    @Test fun viewChangeAfterStoreOrUiPublicationFailureCannotAcknowledge()=runBlocking {
        var current=true;val gateway=Gateway();val operation=operation(gateway,current={current});operation.readResponse();var published=false
        try{operation.publishSelection("same-version",accepts={true},store={current=false;it},publish={published=true});fail("old view published")}catch(_:CancellationException){}
        assertFalse(operation.publicationAcknowledged);assertFalse(published);current=true
        try{operation.publishSelection("same-version",accepts={true},store={it},publish={throw IllegalStateException("synthetic UI failure")});fail("UI failure swallowed")}catch(_:IllegalStateException){}
        assertFalse(operation.publicationAcknowledged);operation.readResponse();assertEquals(1,gateway.prepares)
    }
    @Test fun publicationAcknowledgesOnlyAfterAcceptedStoreAndSuccessfulUiPublication()=runBlocking {
        val gateway=Gateway();val operation=operation(gateway);operation.readResponse();val events=mutableListOf<String>()
        assertTrue(operation.publishSelection("same-version",accepts={events+="accept";true},store={events+="store";assertFalse(operation.publicationAcknowledged);it},publish={events+="publish";assertFalse(operation.publicationAcknowledged)}))
        assertTrue(operation.publicationAcknowledged);assertEquals(listOf("accept","store","publish"),events);operation.close()
        try{operation.readResponse();fail("published/closed operation read")}catch(_:CancellationException){};assertEquals(1,gateway.prepares)
    }
    @Test fun rejectedOrFailedLocalPublicationRetryDoesNotGrantAnotherPermission()=runBlocking {
        for(rejected in listOf(true,false)) {
            val gateway=Gateway();var active=operation(gateway);active.readResponse()
            try{active.publishSelection("same-version",accepts={!rejected},store={throw IOException("synthetic room failure")},publish={})}catch(_:IOException){}
            // Consumers retire only a published operation. Early HTTP acknowledgement wrongly opens a new one.
            if(active.publicationAcknowledged){active.close();active=operation(gateway)}
            active.readResponse();assertEquals("A failed or rejected publication is a retry of the same operation",1,gateway.prepares)
            assertTrue(gateway.tokens.size==2&&gateway.tokens.all {it==opaque})
        }
    }
}
