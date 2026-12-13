package com.askway.app.trip

import com.askway.app.data.ApiResult
import com.askway.app.data.ErrorCodes
import com.askway.app.data.dto.ApiResponse
import com.askway.app.data.dto.AttractionDto
import com.askway.app.data.dto.GuideDto
import com.askway.app.data.dto.HealthDto
import com.askway.app.data.dto.LoginRequest
import com.askway.app.data.dto.RegisterRequest
import com.askway.app.data.dto.SessionDto
import com.askway.app.data.dto.TripActivityDto
import com.askway.app.data.dto.TripVersionDto
import com.askway.app.data.dto.TripLatestDto
import java.io.IOException
import kotlinx.coroutines.CancellationException
import retrofit2.HttpException
import com.google.gson.JsonParser

/**
 * TripRepository —— 行程数据仓库（网络 + 本地 join）。
 *
 * 职责：
 *   - 封装认证（登录/注册）与行程/内容拉取，统一转换为 [ApiResult]
 *   - 读取 GET /api/trips/latest 后，与 GET /api/attractions、GET /api/guides 做本地 join，
 *     生成执行端可直接消费的 [TripSnapshot]（即便后端未富化 activity，也能拿到坐标与讲解）
 *
 * 所有网络异常均被捕获并映射为 [ApiResult.Transport]，绝不向上抛异常。
 */
class TripRepository(
    private val api: com.askway.app.data.AskWayApi,
    private val expectedUserId: String? = null,
    private val cachedSnapshot: suspend (String) -> TripSnapshot? = { null }
) {

    /** 登录。 */
    suspend fun login(account: String, password: String): ApiResult<SessionDto> =
        call { api.login(LoginRequest(account, password)) }

    /** 注册。 */
    suspend fun register(account: String, password: String, nickname: String): ApiResult<SessionDto> =
        call { api.register(RegisterRequest(account, password, nickname)) }

    /** 健康检查（用于展示后端连通性）。 */
    suspend fun health(): ApiResult<HealthDto> = call { api.health() }

    /**
     * 拉取最新行程快照。
     *
     * 返回 [ApiResult.Success] 且 data 为 null 表示「后端无行程」；
     * 业务错误（未认证 1002 / 越权 1003 / 无 1004）以 [ApiResult.Business] 返回。
     */
    suspend fun fetchLatest(versionId: String? = null, readResponse: (suspend () -> ApiResponse<TripLatestDto>)? = null): ApiResult<TripSnapshot?> = try {
        val resp = readResponse?.invoke() ?: if (versionId == null) api.latestTrip() else api.tripDetail(versionId)
        if (resp.code == ErrorCodes.OK) {
            val dto = resp.data
            val version = dto?.normalizedVersion()
            if (dto == null || version == null || version.versionId.isEmpty()) {
                ApiResult.Success(null)
            } else if (expectedUserId != null && version.userId != expectedUserId) {
                ApiResult.Business(ErrorCodes.FORBIDDEN, "行程归属与当前账号不一致")
            } else {
                ApiResult.Success(buildSnapshot(version, dto.activities).copy(
                    origin = dto.origin, destination = dto.destination, legs = dto.legs,
                    timeZone = dto.timeZone ?: version.summary.timeZone, warnings = dto.warnings,
                    onlineJourney = dto.onlineJourney, onlineStatus = dto.onlineStatus,
                    routeStops = dto.routeStops, waypointMode = dto.waypointMode, stayEvents = dto.stayEvents,
                    alongRouteContext = dto.alongRouteContext,
                    tripDate = (version.confirmedPrefSnapshot?.get("tripDate") as? String)?.takeIf { it.isNotBlank() }
                ))
            }
        } else {
            ApiResult.Business(resp.code, if(readResponse!=null) "读取行程失败（code=${resp.code}）" else resp.message.ifEmpty { "读取行程失败（code=${resp.code}）" })
        }
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (http: HttpException) {
        if(readResponse==null)httpFailure(http)else ApiResult.Business(when(http.code()){401->ErrorCodes.UNAUTHORIZED;403->ErrorCodes.FORBIDDEN;404->ErrorCodes.NOT_FOUND;else->ErrorCodes.INTERNAL_ERROR},"读取行程失败（HTTP ${http.code()}）")
    } catch (io: IOException) {
        if(readResponse==null)ApiResult.Transport("网络不可用或后端未启动：${io.message ?: "连接失败"}", io)else ApiResult.Transport("本次在线路线读取未完成，可重试本次操作")
    } catch (t: Throwable) {
        if(readResponse==null)ApiResult.Transport("读取行程异常：${t.message ?: t.javaClass.simpleName}", t)else ApiResult.Transport("本次在线路线读取未完成，可重试本次操作")
    }

    /**
     * 组装行程快照：活动 + 景点 + 讲解 三方 join。
     */
    private suspend fun buildSnapshot(
        version: TripVersionDto,
        activities: List<TripActivityDto>
    ): TripSnapshot {
        val attractions = safeAttractions()
        val guides = safeGuides()
        val ordered = activities.sortedBy { it.seq }
        // The loader is bound by the UI to this exact server/user Room scope. Validate the
        // returned identity again before using content; never borrow from another version.
        val previous = if (attractions.failed || guides.failed) cachedSnapshot(version.versionId)?.takeIf {
            it.userId == version.userId && it.versionId == version.versionId &&
                it.spots.map { spot -> spot.activityId to spot.attractionId } ==
                ordered.map { activity -> activity.activityId.ifEmpty { "ACT-${activity.seq}" } to activity.attractionId }
        } else null
        val priorSpots = previous?.spots.orEmpty().associateBy { it.activityId }
        val spots = ordered.map { activity ->
            toSpot(activity, attractions.items[activity.attractionId], guides.items[activity.attractionId],
                priorSpots[activity.activityId.ifEmpty { "ACT-${activity.seq}" }],attractions.failed,guides.failed)
        }
        return TripSnapshot(
            versionId = version.versionId,
            versionNo = version.versionNo,
            status = version.status,
            summary = version.summary,
            spots = spots,
            createdAt = version.createdAt,
            fetchedAtMillis = System.currentTimeMillis(),
            userId = version.userId,
            contentWarnings = buildList {
                val recovery = if (previous != null) "已保留本机已下载资料" else "部分资料尚未下载"
                if (attractions.failed) add("景点资料更新失败，$recovery；请联网后重试刷新")
                if (guides.failed) add("讲解内容更新失败，$recovery；请联网后重试刷新")
            }
        )
    }

    /** 单个活动 → Spot（坐标/讲解优先用活动自带，缺省再取景点/讲解表）。 */
    private fun toSpot(
        activity: TripActivityDto,
        attraction: AttractionDto?,
        guide: GuideDto?,
        previous: Spot?,
        attractionFailed: Boolean,
        guideFailed: Boolean
    ): Spot {
        val oldAttraction = previous?.takeIf { attractionFailed }
        val oldGuide = previous?.takeIf { guideFailed }
        val lat = activity.lat ?: attraction?.lat ?: oldAttraction?.lat ?: 0.0
        val lng = activity.lng ?: attraction?.lng ?: oldAttraction?.lng ?: 0.0
        val radius = activity.triggerRadius?.toDouble() ?: guide?.triggerRadius?.toDouble() ?: oldGuide?.triggerRadiusMeters ?: 300.0
        return Spot(
            activityId = activity.activityId.ifEmpty { "ACT-${activity.seq}" },
            seq = activity.seq,
            attractionId = activity.attractionId,
            name = activity.attractionName?.takeIf { it.isNotBlank() }
                ?: attraction?.name
                ?: oldAttraction?.name
                ?: activity.attractionId,
            lat = lat,
            lng = lng,
            triggerRadiusMeters = radius,
            stayDurationMin = activity.stayDurationMin,
            plannedArrive = activity.plannedArrive,
            plannedLeave = activity.plannedLeave,
            estFee = activity.estFee,
            legRouteTimeSec = activity.legRouteTime,
            legMode = activity.legMode,
            reason = activity.reason,
            // A successful empty response is authoritative. Only failed reads use old content.
            guideText = activity.guideText ?: guide?.text ?: oldGuide?.guideText ?: "",
            openInfoText = attraction?.openInfo?.text ?: oldAttraction?.openInfoText ?: "",
            openInfoUnknown = attraction?.openInfo?.let { it.state == "UNKNOWN" } ?: oldAttraction?.openInfoUnknown ?: true,
            feeInfoText = attraction?.feeInfo?.text ?: oldAttraction?.feeInfoText ?: "",
            feeState = activity.feeState ?: attraction?.feeInfo?.state ?: oldAttraction?.feeState ?: "UNKNOWN",
            notices = activity.notices,
            waitMinutes = activity.waitMinutes,
            safetyNote = attraction?.safetyNote ?: oldAttraction?.safetyNote ?: "",
            busScheduleText = attraction?.busSchedule?.let { if (it.known) it.text else "班次待核实：${it.text}" } ?: oldAttraction?.busScheduleText ?: "班次待核实",
            verified = attraction?.let { it.verifyStatus == "VERIFIED" } ?: oldAttraction?.verified ?: false,
            stageIndex = activity.stageIndex
        )
    }

    /** 安全获取景点表（失败返回空表，不阻断行程读取）。 */
    private data class ContentRead<T>(val items: Map<String,T>, val failed: Boolean = false)
    private suspend fun safeAttractions(): ContentRead<AttractionDto> = try {
        val resp = api.attractions()
        if (resp.code == ErrorCodes.OK && resp.data != null) {
            ContentRead(resp.data.items.associateBy { it.attractionId })
        } else {
            ContentRead(emptyMap(),true)
        }
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (t: Throwable) {
        ContentRead(emptyMap(),true)
    }

    /** 安全获取讲解表（失败返回空表）。 */
    private suspend fun safeGuides(): ContentRead<GuideDto> = try {
        val resp = api.guides()
        if (resp.code == ErrorCodes.OK && resp.data != null) {
            ContentRead(resp.data.items.associateBy { it.attractionId })
        } else {
            ContentRead(emptyMap(),true)
        }
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (t: Throwable) {
        ContentRead(emptyMap(),true)
    }

    /** 通用调用包装：统一异常与 code 处理。 */
    private suspend fun <T> call(block: suspend () -> ApiResponse<T>): ApiResult<T> = try {
        val resp = block()
        if (resp.code == ErrorCodes.OK) {
            val payload = resp.data
            if (payload == null) {
                ApiResult.Business(resp.code, resp.message.ifEmpty { "服务返回空数据" })
            } else {
                ApiResult.Success(payload)
            }
        } else {
            ApiResult.Business(resp.code, resp.message.ifEmpty { "请求失败（code=${resp.code}）" })
        }
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (http: HttpException) {
        httpFailure(http)
    } catch (io: IOException) {
        ApiResult.Transport("网络不可用或后端未启动：${io.message ?: "连接失败"}", io)
    } catch (t: Throwable) {
        ApiResult.Transport("请求异常：${t.message ?: t.javaClass.simpleName}", t)
    }

    private fun httpFailure(error: HttpException): ApiResult.Business {
        val fallbackCode = when (error.code()) {
            401 -> ErrorCodes.UNAUTHORIZED
            403 -> ErrorCodes.FORBIDDEN
            404 -> ErrorCodes.NOT_FOUND
            else -> ErrorCodes.INTERNAL_ERROR
        }
        return try {
            val body = JsonParser.parseString(error.response()?.errorBody()?.string() ?: "{}").asJsonObject
            val code = body.get("code")?.asInt?.takeIf { it > 0 } ?: fallbackCode
            val message = body.get("message")?.asString?.takeIf { it.isNotBlank() } ?: "服务请求失败（HTTP ${error.code()}）"
            ApiResult.Business(code, message)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            ApiResult.Business(fallbackCode, "服务请求失败（HTTP ${error.code()}）")
        }
    }
}
