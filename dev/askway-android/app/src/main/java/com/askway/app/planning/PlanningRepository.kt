package com.askway.app.planning

import com.askway.app.data.*
import com.askway.app.data.dto.*
import com.google.gson.JsonParser
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import retrofit2.HttpException
import com.askway.app.map.RouteGeometryRefresher

/** All draft proofs are in memory. The immutable session and generation fence every response. */
class PlanningRepository(private val api: PlanningApi, val session: SessionContext, private val isCurrent: () -> Boolean) {
    private val savedCacheSignal=MutableStateFlow(0L)
    val savedCacheUpdates=savedCacheSignal.asStateFlow()
    fun publishSavedTripCache(versionId:String,status:com.askway.app.trip.SavedTripCacheStatus) {
        if (!isCurrent() || state.saved?.versionId!=versionId) return
        state=state.copy(savedCacheStatus=status,notice=when(status) {
            com.askway.app.trip.SavedTripCacheStatus.READY -> "行程已保存到本机，可离线查看和游览"
            com.askway.app.trip.SavedTripCacheStatus.PARTIAL -> "行程已保存到本机，部分讲解资料尚未下载，请联网打开行程补齐"
            com.askway.app.trip.SavedTripCacheStatus.UNAVAILABLE -> "行程已保存到服务端，本机离线资料尚未就绪；请联网打开行程下载"
        })
        savedCacheSignal.value++
    }
    private var savedTripCache: (suspend (SaveResponseDto) -> com.askway.app.trip.SavedTripCacheStatus)? = null
    fun bindSavedTripCache(download: suspend (SaveResponseDto) -> com.askway.app.trip.SavedTripCacheStatus) { savedTripCache=download }
    private var waypointApi: WaypointSuggestionApi? = null
    constructor(api: PlanningApi, session: SessionContext, waypointApi: WaypointSuggestionApi, isCurrent: () -> Boolean) :
        this(api, session, isCurrent) { this.waypointApi = waypointApi }
    val waypointSuggestions = WaypointSuggestionState()
    private data class WaypointQuery(val ticket: WaypointSuggestionTicket, val job: Job?,
        val completion: CompletableDeferred<PlanningOutcome<WaypointSuggestionSetDto>>)
    private var waypointQuery: WaypointQuery? = null
    private var waypointPreview: WaypointSuggestionSelectionDto? = null
    private var waypointPreviewJob: Job? = null
    private fun waypointBinding(): WaypointSuggestionBinding? {
        if (!isCurrent()) return null
        val draft = state.draft ?: return null
        val receipt = state.plan?.planReceipt?.takeIf { it.isNotBlank() } ?: return null
        return WaypointSuggestionBinding(session.scope.key, session.epoch, draft.journeyId, draft.condition.preference, receipt)
    }
    val canRequestWaypointSuggestions: Boolean get() {
        val preference = state.condition?.preference ?: return false
        val plan = state.plan ?: return false
        return waypointApi != null && isCurrent() && !state.uncertain && state.busy == null && !state.needsRegeneration && state.preview == null &&
            preference.status == "CONFIRMED" && preference.waypointMode in setOf("AUTO","MIXED") &&
            RouteStops.valid(preference.routeStops,preference.waypointMode) && plan.routeStops == preference.routeStops &&
            plan.waypointMode == preference.waypointMode && plan.validation.passed && plan.routeComplete &&
            plan.status in setOf("OK","TIMEOUT_WITH_CANDIDATE") && !plan.planReceipt.isNullOrBlank()
    }
    val canDismissWaypointSuggestions: Boolean get() = isCurrent() && !state.uncertain &&
        (state.busy == null || waypointPreviewJob != null && state.pending !is PendingPlanningOperation.Adopt &&
            state.pending !is PendingPlanningOperation.Undo && state.pending !is PendingPlanningOperation.Save && state.pending != PendingPlanningOperation.Condition)
    fun visibleWaypointSuggestions(): List<WaypointSuggestionDto> {
        if (waypointSuggestions.result != null && !waypointSuggestions.currentFor(waypointBinding(), System.currentTimeMillis()))
            invalidateWaypointSuggestions("EXPIRED")
        return waypointSuggestions.items
    }
    private fun invalidateWaypointSuggestions(status: String = "IDLE") {
        waypointSuggestions.invalidate(status)
        val query = waypointQuery; waypointQuery = null
        query?.completion?.complete(PlanningOutcome.Stale); query?.job?.cancel()
        waypointPreview = null
    }
    fun cancelWaypointQuery() { if (waypointQuery != null) invalidateWaypointSuggestions("CANCELLED") }
    fun clearWaypointSuggestions() = invalidateWaypointSuggestions()
    suspend fun requestWaypointSuggestions(): PlanningOutcome<WaypointSuggestionSetDto> {
        val binding = waypointBinding() ?: return PlanningOutcome.Stale
        waypointQuery?.takeIf { waypointSuggestions.accepts(it.ticket,binding) }?.let { return it.completion.await() }
        if (!canRequestWaypointSuggestions) return PlanningOutcome.Failure(null,"请先选择自动建议或混合模式并生成可用路线")
        val service = requireNotNull(waypointApi)
        val query = WaypointQuery(waypointSuggestions.begin(binding),currentCoroutineContext()[Job],CompletableDeferred())
        waypointQuery = query
        fun finish(outcome: PlanningOutcome<WaypointSuggestionSetDto>): PlanningOutcome<WaypointSuggestionSetDto> {
            query.completion.complete(outcome); return outcome
        }
        try {
            val response = withTimeout(6_500L) {service.waypointSuggestions(WaypointSuggestionsRequest(binding.baseReceipt))}
            if (!isCurrent() || !waypointSuggestions.accepts(query.ticket,waypointBinding())) {
                if (waypointSuggestions.matches(query.ticket)) waypointSuggestions.invalidate("STALE")
                return finish(PlanningOutcome.Stale)
            }
            val data = response.data
            if (response.code == 0 && data != null && waypointSuggestions.publish(query.ticket,data,binding,System.currentTimeMillis()))
                return finish(PlanningOutcome.Data(data,response.code,response.message))
            val message = waypointSuggestions.error ?: response.message.orEmpty().ifBlank { "建议暂时不可用，请重新查看" }
            waypointSuggestions.fail(query.ticket,message)
            return finish(PlanningOutcome.Failure(response.code,message))
        } catch (_: TimeoutCancellationException) {
            if (!isCurrent() || !waypointSuggestions.accepts(query.ticket,waypointBinding())) return finish(PlanningOutcome.Stale)
            val outcome=PlanningOutcome.Failure(null,"建议等待超时，当前路线保留；可重新查看")
            waypointSuggestions.fail(query.ticket,outcome.message);return finish(outcome)
        } catch (cancelled: CancellationException) {
            if (waypointSuggestions.matches(query.ticket)) waypointSuggestions.invalidate("CANCELLED")
            finish(PlanningOutcome.Stale); throw cancelled
        } catch (error: Exception) {
            if (!isCurrent() || !waypointSuggestions.accepts(query.ticket,waypointBinding())) return finish(PlanningOutcome.Stale)
            val outcome = if (error is HttpException) httpFailure(error,false) else PlanningOutcome.Failure(null,"建议连接失败，请重新查看")
            waypointSuggestions.fail(query.ticket,outcome.message); return finish(outcome)
        } finally { if (waypointQuery === query) waypointQuery = null }
    }
    private fun discardWaypointPreview() {
        if (waypointPreview == null) return
        val pending = state.pending as? PendingPlanningOperation.Preview
        val belongs = pending?.body?.waypointSuggestion != null
        val running = waypointPreviewJob != null
        if (running || belongs) requests.advance()
        waypointPreviewJob?.cancel(); waypointPreviewJob = null; waypointPreview = null
        state = state.copy(preview=null,pending=if(belongs) null else state.pending,
            busy=if(running) null else state.busy,error=if(belongs) null else state.error)
    }
    fun ignoreWaypointSuggestions(): Boolean {
        if (!canDismissWaypointSuggestions) return false
        discardWaypointPreview(); invalidateWaypointSuggestions("IGNORED"); return true
    }
    fun removeWaypointSuggestion(id: String): Boolean {
        if (!canDismissWaypointSuggestions || visibleWaypointSuggestions().none {it.suggestionId==id}) return false
        if (waypointPreview?.suggestionId == id) discardWaypointPreview()
        return waypointSuggestions.remove(id)
    }
    suspend fun previewWaypointSuggestion(id: String): PlanningOutcome<*> {
        val set = waypointSuggestions.result ?: return failure("建议已失效，请重新查看")
        if (visibleWaypointSuggestions().none {it.suggestionId==id}) return failure("建议已移除或失效，请重新查看")
        return preview(RecomputeOverrides(waypointSuggestion=WaypointSuggestionSelectionDto(set.suggestionSetId,id)))
    }
    suspend fun updateRouteSelection(body: RouteStopsConditionRequest): PlanningOutcome<*> {
        if (blocked()) return if (!isCurrent()) PlanningOutcome.Stale else failure("请先完成或重试当前操作")
        if (!RouteStops.valid(body.routeStops,body.waypointMode) || !RouteStops.validMode(state.condition?.preference?.waypointMode))
            return failure("路线点或模式尚未确认有效，请重新核对")
        val service = waypointApi ?: return failure("路线点更新暂不可用，请重新打开规划页")
        val prefId = state.condition?.preference?.prefId ?: return failure("请先恢复旅行条件")
        invalidateWaypointSuggestions()
        val result = request("正在更新路线点和模式",PendingPlanningOperation.Condition,uncertain=true) {service.updateRouteSelection(body)}
        if (result !is PlanningOutcome.Data) return result
        if (!owned(result.data) || result.data.preference.prefId != prefId) return failure("当前旅行已变化，请刷新草稿",4001)
        invalidate(result.data,"已更新路线点和模式，请核对后重新生成")
        val draft = request("正在同步旅行条件") {api.draft()}
        if (draft is PlanningOutcome.Data && owned(draft.data.condition) && draft.data.condition.preference.prefId == prefId) state=state.copy(draft=draft.data)
        else if (draft is PlanningOutcome.Stale) return draft
        return result
    }
    suspend fun applyDiscovery(articleId:String, body:com.askway.app.content.DiscoveryApply,
        call:suspend(String,com.askway.app.content.DiscoveryApply)->ApiResponse<ConditionViewDto>):PlanningOutcome<*> {
        if (blocked()) return if (!isCurrent()) PlanningOutcome.Stale else failure("请先确认当前操作结果，再应用精选路线")
        val pref=state.condition?.preference ?: return failure("请先恢复当前草稿")
        if(pref.prefId!=body.expectedPrefId || pref.updatedAt!=body.expectedUpdatedAt || !com.askway.app.content.ContentRules.validStops(body.stops))
            return failure("草稿或路线点已变化，请重新预览")
        val result=request("正在应用精选路线点",PendingPlanningOperation.Condition,uncertain=true){call(articleId,body)}
        if(result is PlanningOutcome.Data){
            if(!owned(result.data) || result.data.preference.prefId!=pref.prefId) return failure("返回的草稿身份不一致，请重新读取",4001)
            invalidate(result.data,"精选路线点已应用。日期、预算、人数等条件保留，请核对后再生成；尚未生成或保存。")
        }
        return result
    }
    var state = PlanningState(); private set
    /** Transport metadata is deliberately separate from signed plan and condition state. */
    var alongRouteContext: AlongRouteContextDto? = null; private set
    fun geometryContextPublisher(expectedPlan:ItineraryDto,expectedGeneration:Long):(AlongRouteContextDto?)->Boolean = { reference ->
        if(isCurrent() && state.plan===expectedPlan && repairGeneration==expectedGeneration && reference?.valid(System.currentTimeMillis())==true && alongRouteContext?.acceptsNewer(reference)==true) {
            alongRouteContext=reference;true
        }else false
    }
    private val requests = RequestGeneration()
    var repairGeneration: Long = 0; private set
    private var geometryRefresher: RouteGeometryRefresher? = null
    private var automaticRepairAttempted = false
    private var manualIntentFence = false
    // Local origin metadata follows the existing pending token through uncertain retries.
    private var pendingAdoptionAutomatic = false
    private var lastAdoptionAutomatic = false
    private fun resetRepairGeneration(clearManualIntent: Boolean = false) {
        repairGeneration++; geometryRefresher=null; automaticRepairAttempted=false
        if (clearManualIntent) manualIntentFence=false
    }
    fun routeGeometryRefresher(query: suspend (MapRouteRequestDto) -> MapRouteResultDto, onDegraded: (Int,String) -> Unit): RouteGeometryRefresher =
        geometryRefresher ?: RouteGeometryRefresher(query,onDegraded=onDegraded).also { geometryRefresher=it }
    suspend fun autoRepair(selections: List<RouteSelectionDto>, expectedReceipt: String, generation: Long): PlanningOutcome<*> {
        if (blocked() || automaticRepairAttempted || repairGeneration != generation || state.plan?.planReceipt != expectedReceipt ||
            state.pending != null || state.preview != null || state.review != null || state.saved != null || state.needsRegeneration || selections.isEmpty()) return PlanningOutcome.Stale
        if (manualIntentFence || state.undoToken != null && !lastAdoptionAutomatic) {
            state=state.copy(notice="路线已查询；人工调整及撤销入口已保留，新的时间或候选方案需比较采用")
            return PlanningOutcome.Stale
        }
        automaticRepairAttempted=true
        val result=preview(RecomputeOverrides(routeSelections=selections.distinctBy { it.legSeq }.sortedBy { it.legSeq }))
        if (result !is PlanningOutcome.Data) return result
        val comparison=state.preview ?: return PlanningOutcome.Stale
        if (!isCurrent() || repairGeneration != generation || state.plan?.planReceipt != expectedReceipt || state.preview !== result.data) return PlanningOutcome.Stale
        if (!comparison.after.validation.passed || !comparison.after.routeComplete || !comparison.after.hasRouteSelection || comparison.proposalToken.isNullOrBlank()) {
            state=state.copy(preview=null)
            return failure("路线补查未通过行程校验，原方案已保留；缺口路线待查询",3001)
        }
        val adopted=adopt(automatic=true)
        if (adopted is PlanningOutcome.Data) state=state.copy(notice="路线查询结果已应用，到达时间与校验已同步；剩余缺口仍待查询")
        return adopted
    }
    private val candidates = setOf(0, 3001, 3002, 3003)
    private fun owned(view: ConditionViewDto) = view.preference.prefId.isNotBlank() && view.preference.userId == session.scope.userId
    private fun same(a: ConditionViewDto?, b: ConditionViewDto?) = a?.preference == b?.preference
    private fun failure(message: String, code: Int? = null): PlanningOutcome.Failure = PlanningOutcome.Failure(code, message).also {
        state = state.copy(error = it, notice = null)
    }
    private fun blocked() = !isCurrent() || state.busy != null || state.uncertain
    private fun retryable(operation: PendingPlanningOperation?) = operation is PendingPlanningOperation.Generate || operation is PendingPlanningOperation.Preview
    fun setInput(value: String) { state = state.copy(input = value) }
    fun dismissPreview() { if (!blocked()) { if(waypointPreview!=null) discardWaypointPreview() else state = state.copy(preview = null) } }
    fun dismissReview() { if (!blocked()) state = state.copy(review = null, needsRegeneration = true, notice = "交通信息已变化，请重新生成后保存") }
    private fun invalidate(view: ConditionViewDto, notice: String) {
        invalidateWaypointSuggestions()
        alongRouteContext=null
        resetRepairGeneration(clearManualIntent=true)
        state = state.copy(draft = state.draft?.copy(condition = view), plan = null, preview = null, previousPlan = null,
            undoToken = null, review = null, saved = null, saveExpectedVersionNo = null, needsRegeneration = true,
            versionConflict = false, notice = notice)
    }
    private fun uncertainty(operation: PendingPlanningOperation?, value: Boolean) {
        state = state.copy(conditionUncertain = operation == PendingPlanningOperation.Condition && value,
            adoptionUncertain = operation is PendingPlanningOperation.Adopt && value,
            undoUncertain = operation is PendingPlanningOperation.Undo && value,
            saveUncertain = operation is PendingPlanningOperation.Save && value)
    }
    private fun httpFailure(error: HttpException, uncertain: Boolean): PlanningOutcome.Failure {
        val json = try { JsonParser.parseString(error.response()?.errorBody()?.string().orEmpty()).asJsonObject } catch (_: Exception) { null }
        val code = try { json?.get("code")?.asInt } catch (_: Exception) { null }
        val message = try { json?.get("message")?.asString } catch (_: Exception) { null }
        val reason = try { json?.get("reason")?.asString ?: json?.getAsJsonObject("data")?.get("reason")?.asString } catch (_: Exception) { null }
        return PlanningOutcome.Failure(code ?: error.code(), message ?: "服务暂时不可用，请重试", reason,
            uncertain && (error.code() >= 500 || json == null))
    }
    private suspend fun <T> request(label: String, operation: PendingPlanningOperation? = null,
        uncertain: Boolean = false, codes: Set<Int> = setOf(0), call: suspend () -> ApiResponse<T>): PlanningOutcome<T> {
        if (!isCurrent()) return PlanningOutcome.Stale
        if (state.busy != null) return PlanningOutcome.Failure(null, "请等待当前操作完成")
        val generation = requests.advance()
        state = state.copy(busy = label, error = null, notice = null, pending = operation)
        try {
            val response = call()
            if (!isCurrent() || !requests.accepts(generation)) return PlanningOutcome.Stale
            if (response.code in codes && response.data != null) {
                uncertainty(operation, false)
                state = state.copy(pending = null)
                return PlanningOutcome.Data(response.data, response.code, response.message)
            }
            val result = PlanningOutcome.Failure(response.code, response.message.ifBlank { "服务返回不完整，请重试" }, uncertain = uncertain && response.code == 0)
            uncertainty(operation, result.uncertain)
            state = state.copy(error = result, pending = if (result.uncertain || retryable(operation)) operation else null)
            return result
        } catch (cancelled: CancellationException) {
            if (isCurrent() && requests.accepts(generation)) {
                uncertainty(operation, uncertain)
                state = state.copy(pending = if (uncertain) operation else null,
                    error = if (uncertain) PlanningOutcome.Failure(null, "操作结果尚未确认，请重试原请求", uncertain = true) else null)
            }
            throw cancelled
        } catch (error: Exception) {
            if (!isCurrent() || !requests.accepts(generation)) return PlanningOutcome.Stale
            val result = if (error is HttpException) httpFailure(error, uncertain)
                else PlanningOutcome.Failure(null, if (uncertain) "操作结果尚未确认，请重试原请求" else "连接失败，请检查网络后重试", uncertain = uncertain)
            uncertainty(operation, result.uncertain)
            state = state.copy(error = result, pending = if (result.uncertain || retryable(operation)) operation else null,
                needsRegeneration = state.needsRegeneration || result.reason == "PLAN_REGENERATION_REQUIRED",
                versionConflict = state.versionConflict || result.reason == "VERSION_CONFLICT")
            return result
        } finally { if (requests.accepts(generation)) state = state.copy(busy = null) }
    }
    private suspend fun baseline(): PlanningOutcome<*> {
        val result = request("正在核对保存基准") { api.latest() }
        if (result is PlanningOutcome.Data) {
            val version = result.data.normalizedVersion()
            if (version != null && version.userId != session.scope.userId) return failure("行程资料与当前账号不一致", 1003)
            state = state.copy(latestVersionNo = version?.versionNo ?: 0)
        } else if (result is PlanningOutcome.Failure && result.code == 1004) state = state.copy(latestVersionNo = 0, error = null)
        else if (result is PlanningOutcome.Failure) state = state.copy(latestVersionNo = null)
        return result
    }
    suspend fun loadDraft(): PlanningOutcome<*> {
        if (state.uncertain && !state.conditionUncertain) return failure("请先确认上一项操作的结果")
        val recoveringCondition = state.conditionUncertain
        val result = request("正在恢复旅行条件与对话", if (recoveringCondition) PendingPlanningOperation.Condition else null,
            uncertain = recoveringCondition) { api.draft() }
        if (result !is PlanningOutcome.Data) {
            // A failed read cannot establish whether the earlier write reached the server.
            if (recoveringCondition && result !is PlanningOutcome.Stale) {
                uncertainty(PendingPlanningOperation.Condition, true)
                state = state.copy(pending = PendingPlanningOperation.Condition)
            }
            return result
        }
        if (!owned(result.data.condition) || result.data.journeyId.isBlank()) {
            if (recoveringCondition) { uncertainty(PendingPlanningOperation.Condition, true); state = state.copy(pending = PendingPlanningOperation.Condition) }
            return failure("旅行资料与当前账号不一致", 1003)
        }
        if (!same(state.condition, result.data.condition)) invalidate(result.data.condition, "已恢复旅行条件，确认后生成路线")
        state = state.copy(draft = result.data, conditionUncertain = false, pending = null)
        val baseline = baseline()
        if (baseline is PlanningOutcome.Stale) return PlanningOutcome.Stale
        val attractions = request("正在读取景点资料") { api.attractions() }
        if (attractions is PlanningOutcome.Data) state = state.copy(attractions = attractions.data.items)
        else if (attractions is PlanningOutcome.Stale) return attractions
        if (baseline is PlanningOutcome.Failure && baseline.code != 1004) state = state.copy(error = baseline)
        return result
    }
    private suspend fun readCondition(): PlanningOutcome<ConditionViewDto> {
        val result = request("正在核对旅行条件") { api.condition() }
        if (result is PlanningOutcome.Data) {
            if (!owned(result.data)) return failure("旅行条件与当前账号不一致", 1003)
            if (!same(state.condition, result.data)) invalidate(result.data, "旅行条件已变化，请重新生成路线")
        }
        return result
    }
    suspend fun sendMessage(text: String): PlanningOutcome<*> {
        if (text.isBlank() || text.length > 1000) return failure("请填写 1 至 1000 字的旅行需求")
        return edit(DialogMessageRequest(text.trim()), null)
    }
    suspend fun editField(field: String, value: Any?): PlanningOutcome<*> = edit(null, DialogFieldRequest(field, value))
    private suspend fun edit(message: DialogMessageRequest?, field: DialogFieldRequest?): PlanningOutcome<*> {
        if (blocked()) return if (!isCurrent()) PlanningOutcome.Stale else failure("请先完成或重试当前操作")
        val prefId = state.condition?.preference?.prefId ?: return failure("请先恢复旅行条件")
        invalidateWaypointSuggestions()
        val result = request("正在整理旅行条件", PendingPlanningOperation.Condition, uncertain = true) {
            if (message != null) api.message(message) else api.field(requireNotNull(field))
        }
        if (result !is PlanningOutcome.Data) return result
        if (!owned(result.data.condition()) || result.data.preference.prefId != prefId) return failure("当前旅行已变化，请刷新草稿", 4001)
        invalidate(result.data.condition(), "已更新条件，请核对摘要后重新生成")
        state = state.copy(input = if (message != null) "" else state.input)
        val draft = request("正在同步对话") { api.draft() }
        if (draft is PlanningOutcome.Data && owned(draft.data.condition) && draft.data.condition.preference.prefId == prefId) state = state.copy(draft = draft.data)
        else if (draft is PlanningOutcome.Stale) return draft
        return result
    }
    suspend fun generate(): PlanningOutcome<*> {
        if (blocked()) return if (!isCurrent()) PlanningOutcome.Stale else failure("请先完成或重试当前操作")
        invalidateWaypointSuggestions()
        val checked = readCondition()
        if (checked !is PlanningOutcome.Data) return checked
        if (checked.data.missing.isNotEmpty() || checked.data.conflicts.isNotEmpty()) return failure("请先补齐摘要中的缺失项并处理冲突")
        var confirmed = checked.data
        if (confirmed.preference.status != "CONFIRMED") {
            val result = request("正在确认旅行条件", PendingPlanningOperation.Condition, uncertain = true) { api.confirm() }
            if (result !is PlanningOutcome.Data) return result
            if (!owned(result.data) || result.data.preference.prefId != checked.data.preference.prefId) return failure("当前旅行已变化，请刷新草稿", 4001)
            confirmed = result.data
            state = state.copy(draft = state.draft?.copy(condition = confirmed))
        }
        if (confirmed.preference.status != "CONFIRMED") return failure("条件尚未确认，请核对摘要")
        val result = request("正在安排路线", PendingPlanningOperation.Generate(), codes = candidates) { api.generate() }
        if (result !is PlanningOutcome.Data) return result
        val current = readCondition()
        if (current !is PlanningOutcome.Data) return current
        if (!same(confirmed, current.data)) return failure("生成期间条件已变化，请重新生成")
        resetRepairGeneration(clearManualIntent=true)
        alongRouteContext=result.data.alongRouteContext
        state = state.copy(plan = result.data, preview = null, undoToken = null, previousPlan = null, saved = null,
            review = null, saveExpectedVersionNo = null, needsRegeneration = false, versionConflict = false, error = null,
            notice = result.message.ifBlank { "路线已生成，核对景点和交通后保存" })
        if (baseline() is PlanningOutcome.Stale) return PlanningOutcome.Stale
        return result
    }
    suspend fun preview(overrides: RecomputeOverrides): PlanningOutcome<*> {
        if (blocked() || state.needsRegeneration) return failure("请先完成当前操作或重新生成路线")
        if (overrides.waypointSuggestion!=null && listOf(overrides.addMust,overrides.addAvoid,overrides.removeAvoid,overrides.removeMust,
            overrides.replace,overrides.routeSelection,overrides.routeSelections).any {it!=null}) return failure("每次只选择一项调整，请先查看该建议的独立比较")
        val receipt = state.plan?.planReceipt?.takeIf { it.isNotBlank() } ?: return failure("请先生成可调整的路线")
        waypointPreview=overrides.waypointSuggestion
        val ownedPreviewJob=if(waypointPreview!=null) currentCoroutineContext()[Job] else null
        if (ownedPreviewJob!=null) waypointPreviewJob=ownedPreviewJob
        try {
            val before = state.condition
            val checked = readCondition()
            if (checked !is PlanningOutcome.Data) return checked
            if (!same(before, checked.data)) return failure("旅行条件已变化，请重新生成")
            return previewRequest(RecomputeRequest(receipt, overrides.addMust, overrides.addAvoid, overrides.removeAvoid, overrides.removeMust, overrides.replace, overrides.routeSelection, overrides.routeSelections,overrides.waypointSuggestion))
        } finally { if(waypointPreviewJob===ownedPreviewJob) waypointPreviewJob=null }
    }
    private suspend fun previewRequest(body: RecomputeRequest): PlanningOutcome<*> {
        var ownedPreviewJob: Job? = null
        body.waypointSuggestion?.let { selection ->
            if(waypointSuggestions.result?.suggestionSetId!=selection.suggestionSetId || visibleWaypointSuggestions().none {it.suggestionId==selection.suggestionId}) {
                state=state.copy(pending=null);return failure("建议已失效，请重新查看")
            }
            waypointPreview=selection
            ownedPreviewJob=currentCoroutineContext()[Job];waypointPreviewJob=ownedPreviewJob
        }
        try {
            val result = request("正在比较调整方案", PendingPlanningOperation.Preview(body), codes = candidates) { api.recompute(body) }
            if (result is PlanningOutcome.Data) state = state.copy(preview = result.data, notice = "比较已准备好；采用后才会更新当前路线")
            return result
        } finally {if(ownedPreviewJob!=null && waypointPreviewJob===ownedPreviewJob) waypointPreviewJob=null}
    }
    suspend fun adopt(): PlanningOutcome<*> = adopt(automatic=false)
    private suspend fun adopt(automatic: Boolean): PlanningOutcome<*> {
        if (blocked()) return failure("请先完成或重试当前操作")
        val preview = state.preview ?: return failure("请先比较调整方案")
        if (!preview.after.validation.passed || !preview.after.hasRouteSelection || preview.proposalToken.isNullOrBlank()) return failure("此调整尚不可采用，请查看建议")
        pendingAdoptionAutomatic=automatic
        return adoptRequest(AdoptRequest(preview.proposalToken,alongRouteContext?.contextId),automatic)
    }
    private suspend fun adoptRequest(body: AdoptRequest, automatic: Boolean): PlanningOutcome<*> {
        val result = request("正在采用调整", PendingPlanningOperation.Adopt(body), uncertain = true) { api.adopt(body) }
        if (result is PlanningOutcome.Data) {
            val data = result.data
            if (!owned(ConditionViewDto(data.afterPreference)) || data.planReceipt.isBlank() || data.undoToken.isBlank()) return uncertainPayload(PendingPlanningOperation.Adopt(body))
            if (!automatic) { resetRepairGeneration(); manualIntentFence=true }
            lastAdoptionAutomatic=automatic
            invalidateWaypointSuggestions("ADOPTED")
            pendingAdoptionAutomatic=false
            alongRouteContext=data.alongRouteContext
            state = state.copy(previousPlan = state.plan, plan = data.after.copy(planReceipt = data.planReceipt,alongRouteContext=data.alongRouteContext), preview = null,
                draft = state.draft?.copy(condition = ConditionViewDto(data.afterPreference)), undoToken = data.undoToken,
                review = null, saved = null, needsRegeneration = false, saveExpectedVersionNo = null, notice = "已采用调整，可撤销上次调整")
        }
        return result
    }
    suspend fun undo(): PlanningOutcome<*> {
        if (blocked()) return failure("请先完成或重试当前操作")
        val token = state.undoToken ?: return failure("暂无可撤销的调整")
        val receipt = state.plan?.planReceipt?.takeIf { it.isNotBlank() } ?: return failure("路线已失效，请重新生成")
        return undoRequest(UndoRequest(token, receipt,alongRouteContext?.contextId))
    }
    private suspend fun undoRequest(body: UndoRequest): PlanningOutcome<*> {
        val result = request("正在撤销调整", PendingPlanningOperation.Undo(body), uncertain = true) { api.undo(body) }
        if (result is PlanningOutcome.Data) {
            val preference = result.data.afterPreference
            val receipt = result.data.planReceipt ?: result.data.after.planReceipt
            if (preference == null || !owned(ConditionViewDto(preference)) || receipt.isNullOrBlank()) return uncertainPayload(PendingPlanningOperation.Undo(body))
            if (!lastAdoptionAutomatic) { resetRepairGeneration(); manualIntentFence=true }
            invalidateWaypointSuggestions()
            lastAdoptionAutomatic=false
            alongRouteContext=result.data.alongRouteContext
            state = state.copy(plan = result.data.after.copy(planReceipt = receipt,alongRouteContext=result.data.alongRouteContext), draft = state.draft?.copy(condition = ConditionViewDto(preference)),
                undoToken = null, previousPlan = null, preview = null, review = null, saved = null, notice = "已撤销上次调整")
        }
        return result
    }
    suspend fun save(): PlanningOutcome<*> {
        if (!state.canSave) return failure("请先确认条件并生成可保存的路线")
        val before = state.condition
        val checked = readCondition()
        if (checked !is PlanningOutcome.Data) return checked
        if (!same(before, checked.data)) return failure("旅行条件已变化，请重新生成后保存")
        val body = SaveTripRequest(planReceipt = requireNotNull(state.plan?.planReceipt), expectedVersionNo = state.latestVersionNo)
        state = state.copy(saveExpectedVersionNo = body.expectedVersionNo)
        return saveRequest(PendingPlanningOperation.Save(body))
    }
    suspend fun acceptSaveReview(): PlanningOutcome<*> {
        if (blocked()) return failure("请先完成或重试当前操作")
        val review = state.review ?: return failure("暂无待核对的保存方案")
        if (!review.canSave || review.reviewToken.isNullOrBlank() || review.refreshedPlan == null || state.saveExpectedVersionNo == null) return failure("复核后的路线尚不可保存，请重新生成")
        val before = state.condition
        val checked = readCondition()
        if (checked !is PlanningOutcome.Data) return checked
        if (!same(before, checked.data)) return failure("复核期间条件已变化，请重新生成")
        return saveRequest(PendingPlanningOperation.Save(SaveTripRequest(reviewToken = review.reviewToken,
            expectedVersionNo = state.saveExpectedVersionNo), review.refreshedPlan))
    }
    private fun uncertainPayload(operation: PendingPlanningOperation): PlanningOutcome.Failure {
        val result = PlanningOutcome.Failure(null, "响应不完整，操作结果尚未确认，请重试原请求", uncertain = true)
        uncertainty(operation, true)
        state = state.copy(pending = operation, error = result)
        return result
    }
    private suspend fun saveRequest(operation: PendingPlanningOperation.Save): PlanningOutcome<*> {
        val result = request("正在保存行程", operation, uncertain = true) { api.save(operation.body) }
        if (result is PlanningOutcome.Data) {
            val data = result.data
            when (data.status) {
                "SAVED" -> {
                    if (data.versionId.isNullOrBlank() || data.versionNo == null || data.versionNo <= 0) return uncertainPayload(operation)
                    state = state.copy(saved = data, review = null, plan = operation.reviewed ?: state.plan,
                        latestVersionNo = data.versionNo, saveExpectedVersionNo = null, error = null,
                        savedCacheStatus = com.askway.app.trip.SavedTripCacheStatus.UNAVAILABLE,
                        busy = "正在下载离线行程", notice = "服务端已保存，正在准备本机离线资料")
                    var downloaded = com.askway.app.trip.SavedTripCacheStatus.UNAVAILABLE
                    try {
                        downloaded = savedTripCache?.invoke(data) ?: com.askway.app.trip.SavedTripCacheStatus.UNAVAILABLE
                    } catch (cancelled: CancellationException) {
                        if (state.savedCacheStatus==com.askway.app.trip.SavedTripCacheStatus.UNAVAILABLE)
                            state=state.copy(notice="服务端已保存，可联网打开行程检查本机离线资料")
                        throw cancelled
                    } catch (_: Exception) {
                        // A confirmed server save stays confirmed; retrying the POST would risk another revision.
                    } finally {
                        state=state.copy(busy=null)
                    }
                    if (!isCurrent()) return PlanningOutcome.Stale
                    publishSavedTripCache(data.versionId,downloaded)
                }
                "REVIEW_REQUIRED" -> {
                    if (data.refreshedPlan == null || data.canSave && data.reviewToken.isNullOrBlank()) return uncertainPayload(operation)
                    state = state.copy(review = data, saved = null, notice = "交通信息有变化，请核对后再确认保存")
                }
                else -> return uncertainPayload(operation)
            }
        }
        return result
    }
    suspend fun retry(): PlanningOutcome<*> {
        if (!isCurrent()) return PlanningOutcome.Stale
        return when (val operation = state.pending) {
            is PendingPlanningOperation.Adopt -> adoptRequest(operation.body,pendingAdoptionAutomatic)
            is PendingPlanningOperation.Undo -> undoRequest(operation.body)
            is PendingPlanningOperation.Save -> saveRequest(operation)
            is PendingPlanningOperation.Preview -> previewRequest(operation.body)
            is PendingPlanningOperation.Generate -> generate()
            PendingPlanningOperation.Condition -> loadDraft()
            null -> loadDraft()
        }
    }
    suspend fun newPlanning(): PlanningOutcome<*> {
        if (blocked()) return failure("请先完成或重试当前操作")
        val prefId = state.condition?.preference?.prefId ?: return failure("请先恢复当前旅行")
        invalidateWaypointSuggestions()
        val result = request("正在创建新旅行", PendingPlanningOperation.Condition, uncertain = true) { api.newPlanning(NewPlanningRequest(prefId)) }
        if (result is PlanningOutcome.Data) {
            if (!owned(result.data.condition) || result.data.journeyId.isBlank() || result.data.condition.preference.prefId == prefId) return failure("新旅行响应不完整，请刷新草稿")
            resetRepairGeneration(clearManualIntent=true)
            alongRouteContext=null
            state = PlanningState(draft = result.data, attractions = state.attractions, latestVersionNo = state.latestVersionNo,
                notice = "新旅行已准备好，请告诉我这次的出行想法")
        }
        return result
    }
}
