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
        val recomputes = mutableListOf<RecomputeRequest>()
        var recomputeReply: RecomputeDto? = null
        var adoptedPlan: ItineraryDto? = null
        var undonePlan: ItineraryDto? = null
        var adoptedReceipt = "adopted-receipt"
        var adoptedUndoToken = "undo"
        override suspend fun draft(): ApiResponse<PlanningDraftDto> { draftFailure?.let { throw it }; return ApiResponse(code=draftCode,data=if (draftCode == 0) PlanningDraftDto("j1","海边一天",current) else null) }
        override suspend fun newPlanning(body: NewPlanningRequest) = ApiResponse(code=0,data=PlanningDraftDto("j2","新旅行",condition(id="p2")))
        override suspend fun condition() = ApiResponse(code=0,data=current)
        override suspend fun message(body: DialogMessageRequest) = ApiResponse(code=0,data=DialogReplyDto(current.preference,messages=listOf("已记录")))
        override suspend fun field(body: DialogFieldRequest): ApiResponse<DialogReplyDto> { fieldFailure?.let { throw it }; current = current.copy(preference=current.preference.copy(budgetAmount=50, updatedAt="field-edit")); return message(DialogMessageRequest("")) }
        override suspend fun confirm(body: Map<String,String>) = ApiResponse(code=0,data=current)
        override suspend fun generate(body: Map<String,String>): ApiResponse<ItineraryDto> { generateCalls += 1; generateFailure?.let { throw it }; generateBlock?.invoke(); return generated }
        override suspend fun recompute(body: RecomputeRequest): ApiResponse<RecomputeDto> { recomputes += body; return ApiResponse(code=0,data=recomputeReply ?: RecomputeDto(before=plan(),after=plan(""),proposalToken="proposal",changes=listOf("移除海边"))) }
        override suspend fun adopt(body: AdoptRequest): ApiResponse<AdoptDto> {
            adoptions += body; adoptFailure?.let { throw it }
            current = condition("adopted")
            return ApiResponse(code=0,data=AdoptDto(adoptedPlan ?: plan(adoptedReceipt),current.preference,adoptedReceipt,adoptedUndoToken))
        }
        override suspend fun undo(body: UndoRequest): ApiResponse<RecomputeDto> { undos += body; undoFailure?.let { throw it }; current=condition("restored"); return ApiResponse(code=0,data=RecomputeDto(after=undonePlan ?: plan("restored"),afterPreference=current.preference,planReceipt="restored")) }
        override suspend fun save(body: SaveTripRequest): ApiResponse<SaveResponseDto> { saves += body; saveFailure?.let { throw it }; return ApiResponse(code=0,data=saveReply) }
        override suspend fun latest() = ApiResponse(code=0,data=TripLatestDto(version=TripVersionDto(versionId="v2",userId="u1",versionNo=2)))
        override suspend fun attractions() = ApiResponse(code=0,data=AttractionListDto())
    }
    private suspend fun ready(api: FakeApi = FakeApi()): PlanningRepository = PlanningRepository(api,session) { true }.also { it.loadDraft(); it.generate() }

    @Test fun segmentAlternativeReusesCompareAdoptUndoAndServerSchedule() = runBlocking {
        val api=FakeApi()
        val before=plan().copy(legs=listOf(TripLegDto(seq=1,mode="TAXI",seconds=90,routeId="recommended")),summary=SummaryDto(totalMinutes=2))
        val after=before.copy(planReceipt="",legs=listOf(TripLegDto(seq=1,mode="TAXI",seconds=180,routeId="second")),summary=SummaryDto(totalMinutes=3))
        api.generated=ApiResponse(code=0,data=before)
        api.recomputeReply=RecomputeDto(before=before,after=after,proposalToken="proposal")
        api.adoptedPlan=after.copy(planReceipt="adopted-receipt")
        api.undonePlan=before.copy(planReceipt="restored")
        val repository=ready(api)
        repository.preview(RecomputeOverrides(routeSelection=RouteSelectionDto(1,"second")))
        assertEquals(RecomputeRequest("receipt",routeSelection=RouteSelectionDto(1,"second")),api.recomputes.single())
        assertEquals(90,repository.state.plan!!.legs.single().seconds)
        assertEquals(180,repository.state.preview!!.after.legs.single().seconds)
        repository.adopt()
        assertEquals(180,repository.state.plan!!.legs.single().seconds)
        assertEquals(3,repository.state.plan!!.summary.totalMinutes)
        assertEquals("undo",repository.state.undoToken)
        repository.undo()
        assertEquals(90,repository.state.plan!!.legs.single().seconds)
        assertEquals(2,repository.state.plan!!.summary.totalMinutes)
        assertNull(repository.state.undoToken)
    }
    @Test fun supplementalBatchAutomaticallyUsesExistingPreviewAdoptAndNewReceiptOncePerGeneration() = runBlocking {
        val api=FakeApi(); val before=plan().copy(legs=listOf(TripLegDto(seq=1,seconds=90,geometryQuality="NONE",source="estimate")))
        val after=before.copy(planReceipt="",legs=listOf(TripLegDto(seq=1,seconds=180,source="amap",geometryQuality="FULL",routeId="queried")))
        api.generated=ApiResponse(code=0,data=before)
        api.recomputeReply=RecomputeDto(before=before,after=after,proposalToken="proposal")
        api.adoptedPlan=after.copy(planReceipt="adopted-receipt")
        val repository=ready(api);val generation=repository.repairGeneration
        val selections=listOf(RouteSelectionDto(1,"queried"))
        repository.autoRepair(selections,"receipt",generation)
        assertEquals(RecomputeRequest("receipt",routeSelections=selections),api.recomputes.single())
        assertEquals(180,repository.state.plan!!.legs.single().seconds)
        assertEquals("adopted-receipt",repository.state.plan!!.planReceipt)
        assertEquals("undo",repository.state.undoToken)
        repository.autoRepair(selections,"adopted-receipt",generation)
        assertEquals(1,api.recomputes.size);assertEquals(1,api.adoptions.size)
    }
    @Test fun automaticRepairNeverOverwritesAManualComparison() = runBlocking {
        val api=FakeApi();val repository=ready(api)
        repository.preview(RecomputeOverrides(addAvoid=listOf("a")))
        val manual=repository.state.preview
        repository.autoRepair(listOf(RouteSelectionDto(1,"queried")),"receipt",repository.repairGeneration)
        assertSame(manual,repository.state.preview);assertEquals(1,api.recomputes.size);assertTrue(api.adoptions.isEmpty())
    }
    @Test fun failedAutomaticBatchValidationRetainsOriginalPlanAndDoesNotAdopt() = runBlocking {
        val api=FakeApi();val repository=ready(api);val before=repository.state.plan
        api.recomputeReply=RecomputeDto(before=plan(),after=plan("").copy(validation=ValidationDto()),proposalToken="proposal")
        repository.autoRepair(listOf(RouteSelectionDto(1,"queried")),"receipt",repository.repairGeneration)
        assertEquals(1,api.recomputes.size);assertTrue(api.adoptions.isEmpty())
        assertSame(before,repository.state.plan);assertNull(repository.state.preview)
        assertTrue(repository.state.error?.message?.contains("待查询") == true)
    }
    @Test fun uncertainAutomaticAdoptionRetriesOriginalTokenWithoutAnotherQueryOrPreview() = runBlocking {
        val api=FakeApi();val repository=ready(api);api.adoptFailure=IOException("response lost")
        repository.autoRepair(listOf(RouteSelectionDto(1,"queried")),"receipt",repository.repairGeneration)
        assertTrue(repository.state.adoptionUncertain)
        assertEquals(1,api.recomputes.size)
        api.adoptFailure=null;repository.retry()
        assertEquals(listOf(AdoptRequest("proposal"),AdoptRequest("proposal")),api.adoptions)
        assertEquals(1,api.recomputes.size)
        assertEquals("adopted-receipt",repository.state.plan?.planReceipt)
    }
    @Test fun regeneratedPlanRejectsAnOldAutomaticRepairFence() = runBlocking {
        val api=FakeApi();val repository=ready(api);val old=repository.repairGeneration
        repository.generate()
        assertTrue(repository.repairGeneration > old)
        repository.autoRepair(listOf(RouteSelectionDto(1,"queried")),"receipt",old)
        assertTrue(api.recomputes.isEmpty());assertTrue(api.adoptions.isEmpty())
    }
    @Test fun automaticAdoptionRetainsTheRepositoryQueryFenceAcrossViewRefresherRecreation() = runBlocking {
        val api=FakeApi()
        val from=RoutePointDto("甲",CoordinateDto(22.2,113.5));val to=RoutePointDto("乙",CoordinateDto(22.3,113.6))
        val half=CoordinateDto(22.25,113.55)
        val before=plan().copy(legs=listOf(TripLegDto(seq=1,from=from,to=to,mode="DRIVE",seconds=90,meters=100,source="estimate",geometryQuality="NONE")))
        val partial=MapRouteResultDto(mode="DRIVE",seconds=180,meters=100,source="amap",routeId="queried",geometryQuality="PARTIAL",
            geometrySegments=listOf(RouteGeometrySegmentDto(listOf(from.coord,half),listOf(0))),gaps=listOf(RouteGeometryGapDto(half,to.coord,"MISSING_POLYLINE")))
        val after=before.copy(planReceipt="",legs=listOf(before.legs.single().copy(source="amap",seconds=180,routeId="queried",geometryQuality="PARTIAL",
            geometrySegments=partial.geometrySegments,gaps=partial.gaps,plannedDepart="2026-11-01T01:10:00.000Z")))
        api.generated=ApiResponse(code=0,data=before);api.recomputeReply=RecomputeDto(before=before,after=after,proposalToken="proposal")
        api.adoptedPlan=after.copy(planReceipt="adopted-receipt")
        val repository=ready(api);val generation=repository.repairGeneration;var queries=0
        val first=repository.routeGeometryRefresher({ queries++;partial }) { _,_ -> }
        val result=first.refresh(before.legs)
        repository.autoRepair(result.quoteSelections,"receipt",generation)
        val remounted=repository.routeGeometryRefresher({ queries++;partial }) { _,_ -> }
        assertSame(first,remounted)
        assertEquals(generation,repository.repairGeneration)
        assertFalse(remounted.hasPending(repository.state.plan!!.legs))
        remounted.refresh(repository.state.plan!!.legs)
        assertEquals(1,queries)
    }

    private fun repairLeg() = TripLegDto(seq=2,from=RoutePointDto("甲",CoordinateDto(22.2,113.5),"a"),
        to=RoutePointDto("乙",CoordinateDto(22.3,113.6),"b"),mode="DRIVE",seconds=90,meters=100,
        source="estimate",geometryQuality="NONE")
    private fun partialQuote(request: MapRouteRequestDto) = MapRouteResultDto(mode=request.mode,seconds=180,meters=100,
        source="amap",routeId="queried-${request.mode}",geometryQuality="PARTIAL",
        geometrySegments=listOf(RouteGeometrySegmentDto(listOf(request.from,CoordinateDto(22.25,113.55)),listOf(0))),
        gaps=listOf(RouteGeometryGapDto(CoordinateDto(22.25,113.55),request.to,"MISSING_POLYLINE")))

    @Test fun manualAdoptionStartsANewQueryBatchForReusedSeqWithNewEndpointOrMode() = runBlocking {
        for (changeMode in listOf(false,true)) {
            val api=FakeApi();val before=plan().copy(legs=listOf(repairLeg()))
            api.generated=ApiResponse(code=0,data=before)
            val repository=ready(api);var queries=0
            val first=repository.routeGeometryRefresher({ queries++;partialQuote(it) }) { _,_ -> }
            val initial=first.refresh(before.legs)
            api.recomputeReply=RecomputeDto(before=before,after=before,proposalToken="automatic-proposal")
            api.adoptedPlan=before
            repository.autoRepair(initial.quoteSelections,"receipt",repository.repairGeneration)
            val priorGeneration=repository.repairGeneration
            val manualLeg=if (changeMode) repairLeg().copy(mode="BUS",routeId="new-bus") else
                repairLeg().copy(to=RoutePointDto("丙",CoordinateDto(22.4,113.7),"c"),routeId="new-endpoint")
            val after=before.copy(planReceipt="",legs=listOf(manualLeg))
            api.recomputeReply=RecomputeDto(before=repository.state.plan!!,after=after,proposalToken="manual-proposal")
            api.adoptedPlan=after
            repository.preview(RecomputeOverrides(replace=ReplaceAttractionDto("b","c")))
            repository.adopt()
            val next=repository.routeGeometryRefresher({ queries++;partialQuote(it) }) { _,_ -> }
            assertNotSame(first,next)
            assertTrue(repository.repairGeneration > priorGeneration)
            assertTrue(next.hasPending(repository.state.plan!!.legs))
            val supplemental=next.refresh(repository.state.plan!!.legs)
            next.refresh(repository.state.plan!!.legs)
            assertEquals(2,queries)
            api.recomputeReply=RecomputeDto(before=repository.state.plan!!,after=after,proposalToken="next-auto-proposal")
            repository.autoRepair(supplemental.quoteSelections,"adopted-receipt",repository.repairGeneration)
            assertEquals(2,api.adoptions.size)
        }
    }

    @Test fun uncertainManualAdoptionResetsQueryFenceOnlyAfterOriginalTokenRetrySucceeds() = runBlocking {
        val api=FakeApi();val before=plan().copy(legs=listOf(repairLeg()))
        api.generated=ApiResponse(code=0,data=before);val repository=ready(api);var queries=0
        val first=repository.routeGeometryRefresher({ queries++;partialQuote(it) }) { _,_ -> }
        first.refresh(before.legs);val generation=repository.repairGeneration
        api.adoptedPlan=before.copy(legs=listOf(repairLeg().copy(mode="BUS")))
        repository.preview(RecomputeOverrides(routeSelection=RouteSelectionDto(2,"second")))
        api.adoptFailure=IOException("lost response");repository.adopt()
        assertEquals(generation,repository.repairGeneration)
        api.adoptFailure=null;repository.retry()
        assertEquals(listOf(AdoptRequest("proposal"),AdoptRequest("proposal")),api.adoptions)
        val next=repository.routeGeometryRefresher({ queries++;partialQuote(it) }) { _,_ -> }
        assertNotSame(first,next);assertTrue(repository.repairGeneration > generation)
        next.refresh(repository.state.plan!!.legs)
        assertEquals(2,queries)
    }

    @Test fun manualUndoStartsANewQueryBatchForTheRestoredRoute() = runBlocking {
        val api=FakeApi();val before=plan().copy(legs=listOf(repairLeg()))
        api.generated=ApiResponse(code=0,data=before);val repository=ready(api);var queries=0
        val first=repository.routeGeometryRefresher({ queries++;partialQuote(it) }) { _,_ -> };first.refresh(before.legs)
        api.adoptedPlan=before.copy(legs=listOf(repairLeg().copy(mode="BUS")))
        repository.preview(RecomputeOverrides(routeSelection=RouteSelectionDto(2,"second")));repository.adopt()
        val adopted=repository.routeGeometryRefresher({ queries++;partialQuote(it) }) { _,_ -> }
        adopted.refresh(repository.state.plan!!.legs);val generation=repository.repairGeneration
        api.undonePlan=before;api.undoFailure=IOException("lost undo response");repository.undo()
        assertEquals(generation,repository.repairGeneration)
        api.undoFailure=null;repository.retry()
        assertEquals(listOf(UndoRequest("undo","adopted-receipt"),UndoRequest("undo","adopted-receipt")),api.undos)
        val restored=repository.routeGeometryRefresher({ queries++;partialQuote(it) }) { _,_ -> }
        assertNotSame(adopted,restored);assertTrue(repository.repairGeneration > generation)
        restored.refresh(repository.state.plan!!.legs);restored.refresh(repository.state.plan!!.legs)
        assertEquals(3,queries)
    }

    @Test fun automaticUndoAndUncertainRetriesRetainTheOriginalQueryFence() = runBlocking {
        val api=FakeApi();val before=plan().copy(legs=listOf(repairLeg()))
        api.generated=ApiResponse(code=0,data=before);api.adoptedPlan=before;api.undonePlan=before
        val repository=ready(api);var queries=0
        val first=repository.routeGeometryRefresher({ queries++;partialQuote(it) }) { _,_ -> }
        val result=first.refresh(before.legs);val generation=repository.repairGeneration
        api.adoptFailure=IOException("lost auto response")
        repository.autoRepair(result.quoteSelections,"receipt",generation)
        api.adoptFailure=null;repository.retry()
        api.undoFailure=IOException("lost auto undo response");repository.undo()
        api.undoFailure=null;repository.retry()
        val remounted=repository.routeGeometryRefresher({ queries++;partialQuote(it) }) { _,_ -> }
        assertSame(first,remounted);assertEquals(generation,repository.repairGeneration)
        assertFalse(remounted.hasPending(repository.state.plan!!.legs))
        remounted.refresh(repository.state.plan!!.legs)
        repository.autoRepair(result.quoteSelections,"restored",generation)
        assertEquals(1,queries);assertEquals(1,api.recomputes.size)
        assertEquals(2,api.adoptions.size);assertEquals(2,api.undos.size)
    }

    @Test fun geometryRepairAfterManualAdoptionPreservesItsOriginalUndoAndPreviousPlan() = runBlocking {
        val api=FakeApi()
        val manualLeg=TripLegDto(seq=1,from=plan().origin!!,to=repairLeg().from,mode="DRIVE",seconds=90,meters=100,
            source="amap",routeId="route-1",geometryQuality="FULL",geometrySegments=listOf(RouteGeometrySegmentDto(listOf(plan().origin!!.coord,repairLeg().from.coord),listOf(0))))
        val before=plan().copy(legs=listOf(manualLeg,repairLeg()))
        val after=before.copy(planReceipt="",summary=SummaryDto(totalMinutes=5),legs=listOf(manualLeg.copy(routeId="route-2",seconds=120,userSelected=true),repairLeg()))
        api.generated=ApiResponse(code=0,data=before);api.recomputeReply=RecomputeDto(before=before,after=after,proposalToken="manual-proposal")
        api.adoptedPlan=after;api.adoptedReceipt="manual-receipt";api.adoptedUndoToken="manual-undo"
        val repository=ready(api)
        repository.preview(RecomputeOverrides(routeSelection=RouteSelectionDto(1,"route-2")));repository.adopt()
        val manualPlan=repository.state.plan;val previous=repository.state.previousPlan
        var queries=0
        val refresher=repository.routeGeometryRefresher({ queries++;partialQuote(it) }) { _,_ -> }
        val refreshed=refresher.refresh(manualPlan!!.legs)
        assertEquals(2,refresher.refresh(manualPlan.legs).legs.size);assertEquals(1,queries)
        api.recomputeReply=RecomputeDto(before=manualPlan,after=after.copy(summary=SummaryDto(totalMinutes=7)),proposalToken="automatic-proposal")
        api.adoptedReceipt="automatic-receipt";api.adoptedUndoToken="automatic-undo"
        repository.autoRepair(refreshed.quoteSelections,"manual-receipt",repository.repairGeneration)
        assertEquals(1,api.recomputes.size);assertEquals(1,api.adoptions.size)
        assertSame(manualPlan,repository.state.plan);assertSame(previous,repository.state.previousPlan)
        assertEquals("route-2",repository.state.plan!!.legs.first().routeId)
        assertEquals("manual-undo",repository.state.undoToken)
        assertNull(repository.state.busy);assertNull(repository.state.pending);assertNull(repository.state.preview)
        assertTrue(repository.state.canSave)
        assertTrue(repository.state.notice?.contains("比较") == true)
        api.undonePlan=before;repository.undo()
        assertEquals(UndoRequest("manual-undo","manual-receipt"),api.undos.single())
        assertEquals(before.legs,repository.state.plan!!.legs);assertEquals("restored",repository.state.plan!!.planReceipt)
    }

    @Test fun manualUndoRestoredPlanCanQueryGeometryOnceWithoutAutomaticAdoption() = runBlocking {
        val api=FakeApi();val before=plan().copy(legs=listOf(repairLeg()))
        api.generated=ApiResponse(code=0,data=before);api.adoptedPlan=before.copy(summary=SummaryDto(totalMinutes=5));api.undonePlan=before
        val repository=ready(api)
        repository.preview(RecomputeOverrides(routeSelection=RouteSelectionDto(2,"second")));repository.adopt();repository.undo()
        val restored=repository.state.plan!!;var queries=0
        val refresher=repository.routeGeometryRefresher({ queries++;partialQuote(it) }) { _,_ -> }
        val refreshed=refresher.refresh(restored.legs);refresher.refresh(restored.legs)
        api.recomputeReply=RecomputeDto(before=restored,after=before.copy(summary=SummaryDto(totalMinutes=9)),proposalToken="post-undo-auto")
        repository.autoRepair(refreshed.quoteSelections,"restored",repository.repairGeneration)
        assertEquals(1,queries);assertEquals(1,api.recomputes.size);assertEquals(1,api.adoptions.size)
        assertSame(restored,repository.state.plan);assertNull(repository.state.undoToken)
        assertTrue(repository.state.canSave);assertNull(repository.state.busy)
    }

    @Test fun explicitRegenerationAfterManualUndoAllowsInitialAutomaticRepairAgain() = runBlocking {
        val api=FakeApi();val before=plan().copy(legs=listOf(repairLeg()))
        api.generated=ApiResponse(code=0,data=before);api.undonePlan=before
        val repository=ready(api)
        repository.preview(RecomputeOverrides(routeSelection=RouteSelectionDto(2,"second")));repository.adopt();repository.undo()
        repository.generate()
        var queries=0
        val refreshed=repository.routeGeometryRefresher({ queries++;partialQuote(it) }) { _,_ -> }.refresh(repository.state.plan!!.legs)
        api.recomputeReply=RecomputeDto(before=before,after=before.copy(summary=SummaryDto(totalMinutes=7)),proposalToken="new-generation-auto")
        repository.autoRepair(refreshed.quoteSelections,"receipt",repository.repairGeneration)
        assertEquals(1,queries);assertEquals(2,api.recomputes.size);assertEquals(2,api.adoptions.size)
        assertEquals("adopted-receipt",repository.state.plan?.planReceipt)
    }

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
