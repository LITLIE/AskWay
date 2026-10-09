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
class TripRepository(private val api: com.askway.app.data.AskWayApi, private val expectedUserId: String? = null) {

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
    suspend fun fetchLatest(versionId: String? = null): ApiResult<TripSnapshot?> = try {
        val resp = if (versionId == null) api.latestTrip() else api.tripDetail(versionId)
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
                    onlineJourney = dto.onlineJourney, onlineStatus = dto.onlineStatus
                ))
            }
        } else {
            ApiResult.Business(resp.code, resp.message.ifEmpty { "读取行程失败（code=${resp.code}）" })
        }
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (http: HttpException) {
        httpFailure(http)
    } catch (io: IOException) {
        ApiResult.Transport("网络不可用或后端未启动：${io.message ?: "连接失败"}", io)
    } catch (t: Throwable) {
        ApiResult.Transport("读取行程异常：${t.message ?: t.javaClass.simpleName}", t)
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
        val spots = activities.sortedBy { it.seq }.map { activity ->
            toSpot(activity, attractions[activity.attractionId], guides[activity.attractionId])
        }
        return TripSnapshot(
            versionId = version.versionId,
            versionNo = version.versionNo,
            status = version.status,
            summary = version.summary,
            spots = spots,
            createdAt = version.createdAt,
            fetchedAtMillis = System.currentTimeMillis(),
            userId = version.userId
        )
    }

    /** 单个活动 → Spot（坐标/讲解优先用活动自带，缺省再取景点/讲解表）。 */
    private fun toSpot(
        activity: TripActivityDto,
        attraction: AttractionDto?,
        guide: GuideDto?
    ): Spot {
        val lat = activity.lat ?: attraction?.lat ?: 0.0
        val lng = activity.lng ?: attraction?.lng ?: 0.0
        val radius = activity.triggerRadius ?: guide?.triggerRadius ?: 300
        return Spot(
            activityId = activity.activityId.ifEmpty { "ACT-${activity.seq}" },
            seq = activity.seq,
            attractionId = activity.attractionId,
            name = activity.attractionName?.takeIf { it.isNotBlank() }
                ?: attraction?.name
                ?: activity.attractionId,
            lat = lat,
            lng = lng,
            triggerRadiusMeters = radius.toDouble(),
            stayDurationMin = activity.stayDurationMin,
            plannedArrive = activity.plannedArrive,
            plannedLeave = activity.plannedLeave,
            estFee = activity.estFee,
            legRouteTimeSec = activity.legRouteTime,
            legMode = activity.legMode,
            reason = activity.reason,
            guideText = activity.guideText?.takeIf { it.isNotBlank() } ?: guide?.text ?: "",
            openInfoText = attraction?.openInfo?.text ?: "",
            openInfoUnknown = (attraction?.openInfo?.state ?: "UNKNOWN") == "UNKNOWN",
            feeInfoText = attraction?.feeInfo?.text ?: "",
            feeState = activity.feeState ?: attraction?.feeInfo?.state ?: "UNKNOWN",
            notices = activity.notices,
            waitMinutes = activity.waitMinutes,
            safetyNote = attraction?.safetyNote ?: "",
            busScheduleText = attraction?.busSchedule?.let { if (it.known) it.text else "班次待核实：${it.text}" } ?: "班次待核实",
            verified = attraction?.verifyStatus == "VERIFIED"
        )
    }

    /** 安全获取景点表（失败返回空表，不阻断行程读取）。 */
    private suspend fun safeAttractions(): Map<String, AttractionDto> = try {
        val resp = api.attractions()
        if (resp.code == ErrorCodes.OK) {
            resp.data?.items.orEmpty().associateBy { it.attractionId }
        } else {
            emptyMap()
        }
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (t: Throwable) {
        emptyMap()
    }

    /** 安全获取讲解表（失败返回空表）。 */
    private suspend fun safeGuides(): Map<String, GuideDto> = try {
        val resp = api.guides()
        if (resp.code == ErrorCodes.OK) {
            resp.data?.items.orEmpty().associateBy { it.attractionId }
        } else {
            emptyMap()
        }
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (t: Throwable) {
        emptyMap()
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
