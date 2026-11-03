package com.askway.app.planning

import com.askway.app.data.*
import com.askway.app.data.dto.*
import com.google.gson.JsonParser
import kotlinx.coroutines.CancellationException
import retrofit2.HttpException
import com.askway.app.map.RouteGeometryRefresher

/** All draft proofs are in memory. The immutable session and generation fence every response. */
class PlanningRepository(private val api: PlanningApi, val session: SessionContext, private val isCurrent: () -> Boolean) {
    var state = PlanningState(); private set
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
        if (!comparison.after.validation.passed || !comparison.after.routeComplete || comparison.after.activities.isEmpty() || comparison.proposalToken.isNullOrBlank()) {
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
    fun dismissPreview() { if (!blocked()) state = state.copy(preview = null) }
    fun dismissReview() { if (!blocked()) state = state.copy(review = null, needsRegeneration = true, notice = "交通信息已变化，请重新生成后保存") }
    private fun invalidate(view: ConditionViewDto, notice: String) {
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
        state = state.copy(plan = result.data, preview = null, undoToken = null, previousPlan = null, saved = null,
            review = null, saveExpectedVersionNo = null, needsRegeneration = false, versionConflict = false, error = null,
            notice = result.message.ifBlank { "路线已生成，核对景点和交通后保存" })
        if (baseline() is PlanningOutcome.Stale) return PlanningOutcome.Stale
        return result
    }
    suspend fun preview(overrides: RecomputeOverrides): PlanningOutcome<*> {
        if (blocked() || state.needsRegeneration) return failure("请先完成当前操作或重新生成路线")
        val receipt = state.plan?.planReceipt?.takeIf { it.isNotBlank() } ?: return failure("请先生成可调整的路线")
        val before = state.condition
        val checked = readCondition()
        if (checked !is PlanningOutcome.Data) return checked
        if (!same(before, checked.data)) return failure("旅行条件已变化，请重新生成")
        return previewRequest(RecomputeRequest(receipt, overrides.addMust, overrides.addAvoid, overrides.removeAvoid, overrides.removeMust, overrides.replace, overrides.routeSelection, overrides.routeSelections))
    }
    private suspend fun previewRequest(body: RecomputeRequest): PlanningOutcome<*> {
        val result = request("正在比较调整方案", PendingPlanningOperation.Preview(body), codes = candidates) { api.recompute(body) }
        if (result is PlanningOutcome.Data) state = state.copy(preview = result.data, notice = "比较已准备好；采用后才会更新当前路线")
        return result
    }
    suspend fun adopt(): PlanningOutcome<*> = adopt(automatic=false)
    private suspend fun adopt(automatic: Boolean): PlanningOutcome<*> {
        if (blocked()) return failure("请先完成或重试当前操作")
        val preview = state.preview ?: return failure("请先比较调整方案")
        if (!preview.after.validation.passed || preview.after.activities.isEmpty() || preview.proposalToken.isNullOrBlank()) return failure("此调整尚不可采用，请查看建议")
        pendingAdoptionAutomatic=automatic
        return adoptRequest(AdoptRequest(preview.proposalToken),automatic)
    }
    private suspend fun adoptRequest(body: AdoptRequest, automatic: Boolean): PlanningOutcome<*> {
        val result = request("正在采用调整", PendingPlanningOperation.Adopt(body), uncertain = true) { api.adopt(body) }
        if (result is PlanningOutcome.Data) {
            val data = result.data
            if (!owned(ConditionViewDto(data.afterPreference)) || data.planReceipt.isBlank() || data.undoToken.isBlank()) return uncertainPayload(PendingPlanningOperation.Adopt(body))
            if (!automatic) { resetRepairGeneration(); manualIntentFence=true }
            lastAdoptionAutomatic=automatic
            pendingAdoptionAutomatic=false
            state = state.copy(previousPlan = state.plan, plan = data.after.copy(planReceipt = data.planReceipt), preview = null,
                draft = state.draft?.copy(condition = ConditionViewDto(data.afterPreference)), undoToken = data.undoToken,
                review = null, saved = null, needsRegeneration = false, saveExpectedVersionNo = null, notice = "已采用调整，可撤销上次调整")
        }
        return result
    }
    suspend fun undo(): PlanningOutcome<*> {
        if (blocked()) return failure("请先完成或重试当前操作")
        val token = state.undoToken ?: return failure("暂无可撤销的调整")
        val receipt = state.plan?.planReceipt?.takeIf { it.isNotBlank() } ?: return failure("路线已失效，请重新生成")
        return undoRequest(UndoRequest(token, receipt))
    }
    private suspend fun undoRequest(body: UndoRequest): PlanningOutcome<*> {
        val result = request("正在撤销调整", PendingPlanningOperation.Undo(body), uncertain = true) { api.undo(body) }
        if (result is PlanningOutcome.Data) {
            val preference = result.data.afterPreference
            val receipt = result.data.planReceipt ?: result.data.after.planReceipt
            if (preference == null || !owned(ConditionViewDto(preference)) || receipt.isNullOrBlank()) return uncertainPayload(PendingPlanningOperation.Undo(body))
            if (!lastAdoptionAutomatic) { resetRepairGeneration(); manualIntentFence=true }
            lastAdoptionAutomatic=false
            state = state.copy(plan = result.data.after.copy(planReceipt = receipt), draft = state.draft?.copy(condition = ConditionViewDto(preference)),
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
                        notice = if (data.created) "行程已保存，可以在行程页查看和游览" else "已确认保存，行程页可查看")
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
        val result = request("正在创建新旅行", PendingPlanningOperation.Condition, uncertain = true) { api.newPlanning(NewPlanningRequest(prefId)) }
        if (result is PlanningOutcome.Data) {
            if (!owned(result.data.condition) || result.data.journeyId.isBlank() || result.data.condition.preference.prefId == prefId) return failure("新旅行响应不完整，请刷新草稿")
            resetRepairGeneration(clearManualIntent=true)
            state = PlanningState(draft = result.data, attractions = state.attractions, latestVersionNo = state.latestVersionNo,
                notice = "新旅行已准备好，请告诉我这次的出行想法")
        }
        return result
    }
}
