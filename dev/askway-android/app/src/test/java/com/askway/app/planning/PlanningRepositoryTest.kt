package com.askway.app.planning

import com.askway.app.data.*
import com.askway.app.data.dto.*
import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test
import java.io.IOException
import okhttp3.ResponseBody.Companion.toResponseBody
import retrofit2.HttpException
import retrofit2.Response

class PlanningRepositoryTest {
    private val session = SessionContext(SessionScope.of("https://example.test", "u1"), "jwt", "a", 1)
    private fun condition(stamp: String = "one", id: String = "p1") = ConditionViewDto(
        PreferenceDto(prefId=id,userId="u1",status="CONFIRMED",updatedAt=stamp))
    private fun plan(receipt: String = "receipt") = ItineraryDto(status="OK",planReceipt=receipt,
        activities=listOf(PlannedActivityDto(seq=1,attractionId="a",attractionName="海边")),
        validation=ValidationDto(passed=true), routeComplete=true,
        origin=RoutePointDto("起点",CoordinateDto(22.0,113.0),"origin"),
        destination=RoutePointDto("终点",CoordinateDto(22.1,113.1),"destination"))
    private inner class FakeApi : PlanningApi {
        var current: ConditionViewDto = this@PlanningRepositoryTest.condition()
        var generated = ApiResponse(code=0,data=plan())
        var generateBlock: (suspend () -> Unit)? = null
        var saveFailure: Throwable? = null
        var saveReply = SaveResponseDto(status="SAVED",versionId="v3",versionNo=3,created=true)
        val saves = mutableListOf<SaveTripRequest>()
        var adoptFailure: Throwable? = null
        val adoptions = mutableListOf<AdoptRequest>()
        var draftFailure: Throwable? = null
        var draftCode = 0
        var fieldFailure: Throwable? = null
        var generateFailure: Throwable? = null
        var generateCalls = 0
        var undoFailure: Throwable? = null
        val undos = mutableListOf<UndoRequest>()
        override suspend fun draft(): ApiResponse<PlanningDraftDto> { draftFailure?.let { throw it }; return ApiResponse(code=draftCode,data=if (draftCode == 0) PlanningDraftDto("j1","海边一天",current) else null) }
        override suspend fun newPlanning(body: NewPlanningRequest) = ApiResponse(code=0,data=PlanningDraftDto("j2","新旅行",condition(id="p2")))
        override suspend fun condition() = ApiResponse(code=0,data=current)
        override suspend fun message(body: DialogMessageRequest) = ApiResponse(code=0,data=DialogReplyDto(current.preference,messages=listOf("已记录")))
        override suspend fun field(body: DialogFieldRequest): ApiResponse<DialogReplyDto> { fieldFailure?.let { throw it }; current = current.copy(preference=current.preference.copy(budgetAmount=50, updatedAt="field-edit")); return message(DialogMessageRequest("")) }
        override suspend fun confirm(body: Map<String,String>) = ApiResponse(code=0,data=current)
        override suspend fun generate(body: Map<String,String>): ApiResponse<ItineraryDto> { generateCalls += 1; generateFailure?.let { throw it }; generateBlock?.invoke(); return generated }
        override suspend fun recompute(body: RecomputeRequest) = ApiResponse(code=0,data=RecomputeDto(before=plan(),after=plan(""),proposalToken="proposal",changes=listOf("移除海边")))
        override suspend fun adopt(body: AdoptRequest): ApiResponse<AdoptDto> {
            adoptions += body; adoptFailure?.let { throw it }
            current = condition("adopted")
            return ApiResponse(code=0,data=AdoptDto(plan("adopted-receipt"),current.preference,"adopted-receipt","undo"))
        }
        override suspend fun undo(body: UndoRequest): ApiResponse<RecomputeDto> { undos += body; undoFailure?.let { throw it }; current=condition("restored"); return ApiResponse(code=0,data=RecomputeDto(after=plan("restored"),afterPreference=current.preference,planReceipt="restored")) }
        override suspend fun save(body: SaveTripRequest): ApiResponse<SaveResponseDto> { saves += body; saveFailure?.let { throw it }; return ApiResponse(code=0,data=saveReply) }
        override suspend fun latest() = ApiResponse(code=0,data=TripLatestDto(version=TripVersionDto(versionId="v2",userId="u1",versionNo=2)))
        override suspend fun attractions() = ApiResponse(code=0,data=AttractionListDto())
    }
    private suspend fun ready(api: FakeApi = FakeApi()): PlanningRepository = PlanningRepository(api,session) { true }.also { it.loadDraft(); it.generate() }

    @Test fun timeoutCandidateKeepsPayloadAndCanSave() = runBlocking {
        val api=FakeApi(); api.generated=ApiResponse(code=3003,message="候选",data=plan().copy(status="TIMEOUT_WITH_CANDIDATE"))
        val repository=ready(api)
        assertEquals("TIMEOUT_WITH_CANDIDATE",repository.state.plan?.status)
        assertTrue(repository.state.canSave)
    }
    @Test fun infeasiblePayloadKeepsSuggestionsWithoutSave() = runBlocking {
        val api=FakeApi(); api.generated=ApiResponse(code=3001,data=plan("").copy(status="NO_FEASIBLE",validation=ValidationDto(),adjustments=listOf("减少必去")))
        val repository=ready(api)
        assertEquals(listOf("减少必去"),repository.state.plan?.adjustments)
        assertFalse(repository.state.canSave)
    }
    @Test fun lateAccountResultIsRejected() = runBlocking {
        val api=FakeApi(); var active=true
        val repository=PlanningRepository(api,session) { active }
        repository.loadDraft()
        api.generateBlock={ active=false }
        assertTrue(repository.generate() is PlanningOutcome.Stale)
        assertNull(repository.state.plan)
    }
    @Test fun conditionChangeDuringGenerationInvalidatesCandidate() = runBlocking {
        val api=FakeApi(); val repository=PlanningRepository(api,session) { true }
        repository.loadDraft(); api.generateBlock={ api.current=condition("changed") }
        repository.generate()
        assertNull(repository.state.plan)
        assertEquals("changed",repository.state.condition?.preference?.updatedAt)
        assertFalse(repository.state.canSave)
    }
    @Test fun saveReviewRequiresExplicitAcceptanceAndKeepsBaseline() = runBlocking {
        val api=FakeApi(); val repository=ready(api)
        api.saveReply=SaveResponseDto(status="REVIEW_REQUIRED",refreshedPlan=plan("new"),changes=listOf("时长增加"),canSave=true,reviewToken="review")
        repository.save()
        assertNull(repository.state.saved)
        assertEquals("时长增加",repository.state.review?.changes?.single())
        api.saveReply=SaveResponseDto(status="SAVED",versionId="v3",versionNo=3)
        repository.acceptSaveReview()
        assertEquals(SaveTripRequest(reviewToken="review",expectedVersionNo=2),api.saves.last())
        assertEquals(3,repository.state.saved?.versionNo)
    }
    @Test fun uncertainSaveRetriesExactReceiptAndVersion() = runBlocking {
        val api=FakeApi(); val repository=ready(api); api.saveFailure=IOException("response lost")
        repository.save()
        assertTrue(repository.state.saveUncertain)
        assertFalse(repository.state.canSave)
        api.saveFailure=null; repository.retry()
        assertEquals(2,api.saves.size)
        assertEquals(SaveTripRequest(planReceipt="receipt",expectedVersionNo=2),api.saves.last())
        assertFalse(repository.state.saveUncertain)
        assertEquals("v3",repository.state.saved?.versionId)
    }
    @Test fun uncertainAdoptionRetainsOriginalProposalForRetry() = runBlocking {
        val api=FakeApi(); val repository=ready(api)
        repository.preview(RecomputeOverrides(addAvoid=listOf("a")))
        api.adoptFailure=IOException("response lost"); repository.adopt()
        assertTrue(repository.state.adoptionUncertain)
        assertEquals("proposal",repository.state.preview?.proposalToken)
        api.adoptFailure=null; repository.retry()
        assertEquals(listOf(AdoptRequest("proposal"),AdoptRequest("proposal")),api.adoptions)
        assertEquals("adopted-receipt",repository.state.plan?.planReceipt)
        assertNotNull(repository.state.undoToken)
    }
    @Test fun previewDoesNotReplaceActivePlanOrConditions() = runBlocking {
        val repository=ready(); repository.preview(RecomputeOverrides(addAvoid=listOf("a")))
        assertEquals("receipt",repository.state.plan?.planReceipt)
        assertEquals("one",repository.state.condition?.preference?.updatedAt)
        assertNotNull(repository.state.preview)
    }
    @Test fun externalEndpointCannotBeSavedCrossDevice() = runBlocking {
        val api=FakeApi(); api.generated=ApiResponse(code=0,data=plan().copy(origin=RoutePointDto("外部位置")))
        val repository=ready(api); repository.save()
        assertFalse(repository.state.canSave)
        assertTrue(api.saves.isEmpty())
    }
    @Test fun wrongOwnerDraftNeverPublishes() = runBlocking {
        val api=FakeApi(); api.current=condition().copy(preference=condition().preference.copy(userId="other"))
        val repository=PlanningRepository(api,session) { true }; repository.loadDraft()
        assertNull(repository.state.draft)
        assertEquals(1003,repository.state.error?.code)
    }
    @Test fun cancelledSaveIsUncertainAndCancellationEscapes() = runBlocking {
        val api=FakeApi(); val repository=ready(api); api.saveFailure=CancellationException("closed")
        try { repository.save(); fail("cancel swallowed") } catch (_: CancellationException) { }
        assertTrue(repository.state.saveUncertain)
        assertNotNull(repository.state.pending)
        assertNull(repository.state.busy)
    }
    @Test fun newPlanningRequiresCurrentPreferenceIdentity() = runBlocking {
        val api=FakeApi(); val repository=ready(api); repository.newPlanning()
        assertEquals("p2",repository.state.condition?.preference?.prefId)
        assertNull(repository.state.plan)
        assertNull(repository.state.saved)
    }
    private fun conflict(reason: String) = HttpException(Response.error<Any>(409,
        """{"code":4001,"message":"请重新核对","reason":"$reason","data":null}""".toResponseBody()))
    @Test fun failedConditionRecoveryStillBlocksOldReceipt() = runBlocking {
        val api=FakeApi(); val repository=ready(api)
        api.fieldFailure=IOException("lost field response")
        repository.editField("budgetAmount",50)
        assertTrue(repository.state.conditionUncertain)
        api.draftFailure=IOException("offline")
        repository.retry()
        assertTrue(repository.state.conditionUncertain)
        assertEquals(PendingPlanningOperation.Condition,repository.state.pending)
        assertFalse(repository.state.canSave)
    }
    @Test fun failedConditionRecoveryFromBusinessReplyStillBlocksOldReceipt() = runBlocking {
        val api=FakeApi(); val repository=ready(api)
        api.fieldFailure=IOException("lost field response"); repository.editField("budgetAmount",50)
        api.draftCode=1002; repository.retry()
        assertTrue(repository.state.conditionUncertain)
        assertEquals(PendingPlanningOperation.Condition,repository.state.pending)
        assertFalse(repository.state.canSave)
    }
    @Test fun failedGenerationRetryRunsGenerationAgain() = runBlocking {
        val api=FakeApi(); val repository=PlanningRepository(api,session) { true }; repository.loadDraft()
        api.generateFailure=IOException("offline"); repository.generate()
        api.generateFailure=null; repository.retry()
        assertEquals(2,api.generateCalls)
        assertNotNull(repository.state.plan)
    }
    @Test fun editedConditionImmediatelyDropsReceipt() = runBlocking {
        val api=FakeApi(); val repository=ready(api)
        repository.editField("budgetAmount",50)
        assertNull(repository.state.plan)
        assertTrue(repository.state.needsRegeneration)
        assertEquals(50,repository.state.condition?.preference?.budgetAmount)
        assertFalse(repository.state.canSave)
    }
    @Test fun reviewAcceptanceChecksConditionAgain() = runBlocking {
        val api=FakeApi(); val repository=ready(api)
        api.saveReply=SaveResponseDto(status="REVIEW_REQUIRED",refreshedPlan=plan("review-plan"),canSave=true,reviewToken="review")
        repository.save(); api.current=condition("other-device-change")
        repository.acceptSaveReview()
        assertEquals(1,api.saves.size)
        assertTrue(repository.state.needsRegeneration)
        assertNull(repository.state.review)
    }
    @Test fun uncertainUndoUsesOriginalReceiptAgain() = runBlocking {
        val api=FakeApi(); val repository=ready(api)
        repository.preview(RecomputeOverrides(addAvoid=listOf("a"))); repository.adopt()
        api.undoFailure=IOException("lost response"); repository.undo()
        assertTrue(repository.state.undoUncertain)
        api.undoFailure=null; repository.retry()
        assertEquals(listOf(UndoRequest("undo","adopted-receipt"),UndoRequest("undo","adopted-receipt")),api.undos)
        assertNull(repository.state.undoToken)
        assertEquals("restored",repository.state.plan?.planReceipt)
    }
    @Test fun malformedSaveSuccessRetainsSameRequestForRetry() = runBlocking {
        val api=FakeApi(); val repository=ready(api)
        api.saveReply=SaveResponseDto(status="SAVED")
        repository.save()
        assertTrue(repository.state.saveUncertain)
        assertNull(repository.state.saved)
        api.saveReply=SaveResponseDto(status="SAVED",versionId="v3",versionNo=3)
        repository.retry()
        assertEquals(api.saves.first(),api.saves.last())
        assertEquals("v3",repository.state.saved?.versionId)
    }
    @Test fun saveVersionConflictKeepsBaselineAndRequiresUserReplanning() = runBlocking {
        val api=FakeApi(); val repository=ready(api)
        api.saveFailure=conflict("VERSION_CONFLICT"); repository.save()
        assertTrue(repository.state.versionConflict)
        assertFalse(repository.state.canSave)
        assertEquals(2,repository.state.saveExpectedVersionNo)
        assertFalse(repository.state.saveUncertain)
    }
    @Test fun regenerationConflictMakesReceiptUnsavable() = runBlocking {
        val api=FakeApi(); val repository=ready(api)
        api.saveFailure=conflict("PLAN_REGENERATION_REQUIRED"); repository.save()
        assertTrue(repository.state.needsRegeneration)
        assertFalse(repository.state.canSave)
        assertFalse(repository.state.versionConflict)
    }
}
