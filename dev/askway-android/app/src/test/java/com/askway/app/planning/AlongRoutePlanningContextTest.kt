package com.askway.app.planning

import com.askway.app.data.*
import com.askway.app.data.dto.*
import com.google.gson.Gson
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class AlongRoutePlanningContextTest {
    private val ref=AlongRouteContextDto("synthetic-context","1:geometry","2099-01-01T00:00:00.000Z")
    private class Api(private val ref:AlongRouteContextDto):PlanningApi {
        private val stops=listOf(RouteStopDto("origin","ORIGIN","起点",CoordinateDto(22.0,113.0)),RouteStopDto("end","DESTINATION","终点",CoordinateDto(22.0,113.01)))
        var pref=PreferenceDto(prefId="pref",userId="user",status="CONFIRMED",routeStops=stops)
        var adopted:AdoptRequest?=null;var undone:UndoRequest?=null
        private fun plan()=ItineraryDto(planReceipt="synthetic-receipt",status="OK",validation=ValidationDto(passed=true),routeStops=stops,routeComplete=true,alongRouteContext=ref)
        private fun <T> ok(value:T)=ApiResponse(0,"",value)
        override suspend fun draft()=ok(PlanningDraftDto("journey","合成旅行",ConditionViewDto(pref)))
        override suspend fun condition()=ok(ConditionViewDto(pref))
        override suspend fun confirm(body:Map<String,String>)=condition()
        override suspend fun generate(body:Map<String,String>)=ok(plan())
        override suspend fun attractions()=ok(AttractionListDto())
        override suspend fun latest()=ApiResponse<TripLatestDto>(1004,"没有已保存安排",null)
        override suspend fun recompute(body:RecomputeRequest)=ok(RecomputeDto(before=plan(),after=plan(),proposalToken="synthetic-proposal"))
        override suspend fun adopt(body:AdoptRequest):ApiResponse<AdoptDto> {adopted=body;return ok(AdoptDto(plan(),pref,"synthetic-adopted-receipt","synthetic-undo",ref.copy(geometryRevision="2:adopted")))}
        override suspend fun undo(body:UndoRequest):ApiResponse<RecomputeDto> {undone=body;return ok(RecomputeDto(after=plan(),afterPreference=pref,planReceipt="synthetic-restored-receipt",alongRouteContext=ref.copy(geometryRevision="3:restored")))}
        override suspend fun field(body:DialogFieldRequest):ApiResponse<DialogReplyDto> {pref=pref.copy(partySize=body.value as Int);return ok(DialogReplyDto(preference=pref))}
        override suspend fun newPlanning(body:NewPlanningRequest):ApiResponse<PlanningDraftDto> {pref=pref.copy(prefId="new-pref");return ok(PlanningDraftDto("new-journey","新旅行",ConditionViewDto(pref)))}
        override suspend fun message(body:DialogMessageRequest):ApiResponse<DialogReplyDto> = error("Unused test transport operation")
        override suspend fun save(body:SaveTripRequest):ApiResponse<SaveResponseDto> = error("Unused test transport operation")
    }
    private fun repository(api:Api)=PlanningRepository(api,SessionContext(SessionScope.of("https://synthetic.example","user"),"synthetic-session-token","account",1)){true}
    @Test fun productionAdoptUndoCarryOuterContextWithoutResettingItsIdentity()=runBlocking {
        val api=Api(ref);val repository=repository(api)
        assertTrue(repository.loadDraft() is PlanningOutcome.Data);assertTrue(repository.generate() is PlanningOutcome.Data)
        assertTrue(repository.preview(RecomputeOverrides(addAvoid=listOf("synthetic-attraction"))) is PlanningOutcome.Data)
        assertTrue(repository.adopt() is PlanningOutcome.Data)
        assertEquals(ref.contextId,api.adopted!!.alongRouteContextId);assertEquals(2L,repository.alongRouteContext!!.revisionCounter)
        assertTrue(repository.undo() is PlanningOutcome.Data);assertEquals(ref.contextId,api.undone!!.alongRouteContextId);assertEquals(3L,repository.alongRouteContext!!.revisionCounter)
        val publish=repository.geometryContextPublisher(repository.state.plan!!,repository.repairGeneration)
        publish(ref.copy(geometryRevision="4:newer"));publish(ref.copy(geometryRevision="2:late"))
        assertEquals(4L,repository.alongRouteContext!!.revisionCounter)
        val keys=Gson().toJsonTree(api.adopted).asJsonObject.keySet()
        assertEquals(setOf("proposalToken","alongRouteContextId"),keys)
    }
    @Test fun conditionEditAndNewDraftClearContextBeforeFurtherPoiConsumption()=runBlocking {
        val api=Api(ref);val repository=repository(api);repository.loadDraft();repository.generate()
        assertTrue(repository.editField("partySize",2) is PlanningOutcome.Data);assertNull(repository.alongRouteContext);assertNull(repository.state.plan)
        repository.generate();assertNotNull(repository.alongRouteContext)
        assertTrue(repository.newPlanning() is PlanningOutcome.Data);assertNull(repository.alongRouteContext);assertNull(repository.state.plan)
    }
    @Test fun lateOldGeometryPublisherCannotAdvanceNewlyAdoptedPlanContext()=runBlocking {
        val api=Api(ref);val repository=repository(api);repository.loadDraft();repository.generate()
        val plan=repository.state.plan!!;val generation=repository.repairGeneration
        val capture=repository.javaClass.methods.firstOrNull {it.name=="geometryContextPublisher" && it.parameterCount==2}
        assertNotNull("Geometry completion must be tied to its original plan and repair generation",capture)
        @Suppress("UNCHECKED_CAST")
        val publisher=capture!!.invoke(repository,plan,generation) as (AlongRouteContextDto?)->Boolean
        repository.preview(RecomputeOverrides(addAvoid=listOf("synthetic-attraction")));repository.adopt()
        assertFalse(publisher(ref.copy(geometryRevision="99:late-old-geometry")));assertEquals(2L,repository.alongRouteContext!!.revisionCounter)
        val adopted=repository.state.plan!!
        @Suppress("UNCHECKED_CAST")
        val current=capture.invoke(repository,adopted,repository.repairGeneration) as (AlongRouteContextDto?)->Boolean
        assertTrue(current(ref.copy(geometryRevision="3:current-geometry")))
        assertTrue("Context publication must not rewrite the signed plan",repository.state.plan===adopted)
    }
}
