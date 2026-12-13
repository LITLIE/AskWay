package com.askway.app.trip

import com.askway.app.data.AskWayApi
import com.askway.app.data.ErrorCodes
import com.askway.app.data.VersionRefreshApi
import com.askway.app.data.dto.ApiResponse
import com.askway.app.data.dto.TripLatestDto
import com.askway.app.data.dto.VersionRefreshIntentDto
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import retrofit2.HttpException
import java.io.IOException

/** One explicit user operation. Retry/concurrent reads retain one server-issued permission in memory. */
class VersionOnlineRefreshOperation(
    @Transient private val versionId:String,
    @Transient private val gateway:VersionRefreshApi,
    @Transient private val ordinaryApi:AskWayApi,
    @Transient private val isCurrent:()->Boolean={true},
    @Transient private val clock:()->Long=System::currentTimeMillis
) {
    @Transient private val mutex=Mutex()
    @Transient private var prepared=false
    @Transient private var intent:VersionRefreshIntentDto?=null
    @Transient private var blockedCode:Int?=null
    @Transient private var published=false
    @Transient @Volatile private var closed=false

    private fun requireCurrent() {if(closed||!isCurrent())throw CancellationException("在线刷新操作已失效")}
    private fun failure(code:Int)=ApiResponse<TripLatestDto>(code=code,message="读取行程失败（code=$code）")
    private fun httpCode(status:Int)=when(status){401->ErrorCodes.UNAUTHORIZED;403->ErrorCodes.FORBIDDEN;404->ErrorCodes.NOT_FOUND;409->ErrorCodes.VERSION_CONFLICT;else->ErrorCodes.INTERNAL_ERROR}

    suspend fun readResponse():ApiResponse<TripLatestDto> = mutex.withLock {
        requireCurrent()
        if(!prepared) {
            // Set before transport: a lost prepare response must never cause automatic permission renewal.
            prepared=true
            try {
                val response=gateway.prepareIntent(versionId,emptyMap())
                if(response.code==ErrorCodes.OK)intent=response.data
                else if(response.code in listOf(ErrorCodes.UNAUTHORIZED,ErrorCodes.FORBIDDEN))blockedCode=response.code
            }catch(cancelled:CancellationException){throw cancelled}
            catch(http:HttpException){if(http.code() in listOf(401,403))blockedCode=httpCode(http.code())}
            catch(_:Exception){/* Optional intent unavailable: ordinary main-route reads remain usable. */}
            requireCurrent()
        }
        blockedCode?.let {return@withLock failure(it)}
        val token=intent?.validTransportToken(clock())
        val response=try {
            if(token==null)ordinaryApi.tripDetail(versionId)else gateway.refreshVersion(versionId,token)
        }catch(cancelled:CancellationException){throw cancelled}
        catch(http:HttpException){requireCurrent();return@withLock failure(httpCode(http.code()))}
        catch(_:Exception){requireCurrent();throw IOException("本次在线路线读取未完成，请重试本次操作")}
        requireCurrent()
        val safe=if(response.code==ErrorCodes.OK)response else failure(response.code)
        // Compatibility/expired/failed permissions do not borrow a context from an ordinary read.
        if(token==null)safe.copy(data=safe.data?.copy(alongRouteContext=null))else safe
    }
    val publicationAcknowledged:Boolean get()=published
    /** HTTP completion is not publication: rejection/local-store/UI failure retains this same intent. */
    suspend fun <T> publishSelection(candidate:T,accepts:(T)->Boolean,store:suspend(T)->T,publish:(T)->Unit):Boolean=mutex.withLock {
        requireCurrent();if(!accepts(candidate))return@withLock false
        val stored=store(candidate);requireCurrent()
        publish(stored);requireCurrent()
        published=true;true
    }
    fun close() {closed=true;intent=null}
    override fun toString()="VersionOnlineRefreshOperation"
}
