package com.askway.app.planning

import com.askway.app.data.*
import com.askway.app.data.dto.*
import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test
import java.util.ArrayDeque

class AlongRouteColdHandoffTest {
    private val session=SessionContext(SessionScope.of("http://synthetic.invalid/","owner"),"synthetic-session","owner",1)
    private fun stops()=listOf(RouteStopDto("o","ORIGIN","start",CoordinateDto(22.2,113.2),source="USER_TEXT"),RouteStopDto("d","DESTINATION","end",CoordinateDto(22.21,113.21),source="USER_TEXT"))
    private fun draft(pref:String="pref",journey:String="journey")=PlanningDraftDto(journeyId=journey,condition=ConditionViewDto(PreferenceDto(prefId=pref,userId="owner",routeStops=stops())))
    private fun intent(newDraft:Boolean=false)=AlongRouteSelectionIntent(session.scope.key,session.epoch,"pref","journey",PointCandidate("selected",CoordinateDto(22.205,113.205),"POI_SEARCH"),newDraft,1000)
    private inner class Api : PlanningApi {
        val draftGate=CompletableDeferred<Unit>();val newGate=CompletableDeferred<Unit>();var newWrites=0;var otherWrites=0
        override suspend fun draft():ApiResponse<PlanningDraftDto>{draftGate.await();return ApiResponse(code=0,data=this@AlongRouteColdHandoffTest.draft())}
        override suspend fun newPlanning(body:NewPlanningRequest):ApiResponse<PlanningDraftDto>{newWrites++;assertEquals("pref",body.expectedPrefId);newGate.await();return ApiResponse(code=0,data=this@AlongRouteColdHandoffTest.draft("new-pref","new-journey"))}
        override suspend fun latest()=ApiResponse<TripLatestDto>(code=1004)
        override suspend fun attractions()=ApiResponse(code=0,data=AttractionListDto())
        override suspend fun condition()=ApiResponse(code=0,data=this@AlongRouteColdHandoffTest.draft().condition)
        override suspend fun message(body:DialogMessageRequest):ApiResponse<DialogReplyDto>{otherWrites++;error("unused")}
        override suspend fun field(body:DialogFieldRequest):ApiResponse<DialogReplyDto>{otherWrites++;error("unused")}
        override suspend fun confirm(body:Map<String,String>):ApiResponse<ConditionViewDto>{otherWrites++;error("unused")}
        override suspend fun generate(body:Map<String,String>):ApiResponse<ItineraryDto>{otherWrites++;error("unused")}
        override suspend fun recompute(body:RecomputeRequest):ApiResponse<RecomputeDto> = error("unused")
        override suspend fun adopt(body:AdoptRequest):ApiResponse<AdoptDto> = error("unused")
        override suspend fun undo(body:UndoRequest):ApiResponse<RecomputeDto> = error("unused")
        override suspend fun save(body:SaveTripRequest):ApiResponse<SaveResponseDto> = error("unused")
    }
    private fun drain(queue:ArrayDeque<()->Unit>){while(queue.isNotEmpty())queue.removeFirst().invoke()}

    @Test fun coldDraftLoadDeliversExactlyOnceAfterJobEndsAndDoesNotWriteConditions()=runBlocking {
        val api=Api();val repository=PlanningRepository(api,session){true};val inbox=AlongRouteSelectionInbox();inbox.offer(intent());val completion=AlongRouteOperationCompletion();val queue=ArrayDeque<()->Unit>()
        var busy=true;var delivered:AlongRouteSelectionIntent?=null;var count=0;lateinit var job:Job
        fun consume(){if(busy||job.isActive||repository.state.busy!=null||repository.state.uncertain)return;val pref=repository.state.condition?.preference ?: return;inbox.consume(session.scope.key,session.epoch,pref.prefId,1100)?.let {delivered=it;count++}}
        job=launch(start=CoroutineStart.LAZY){try{repository.loadDraft()}finally{busy=false;consume()}}
        completion.arm(job,{!busy&&repository.state.condition!=null},{queue.addLast(it)},{consume()});job.start();yield();assertEquals(0,count);assertNull(repository.state.condition)
        api.draftGate.complete(Unit);job.join();assertEquals(0,count);assertFalse(job.isActive);drain(queue);drain(queue);assertEquals(1,count);assertEquals(0,api.newWrites);assertEquals(0,api.otherWrites)
        val pref=repository.state.condition!!.preference;assertEquals(2,pref.routeStops!!.size)
        val editor=RouteStopEditState(session.scope.key,pref.prefId,pref.routeStops!!){true};assertTrue(editor.insertWaypoint(delivered!!.point,1,17));assertEquals(3,editor.stops.size);assertEquals(17,editor.stops[1].stayMinutes)
    }
    @Test fun staleOwnerViewOrCancelledJobCannotConsumeQueuedHandoff()=runBlocking {
        for(invalidate in listOf(false,true)) {val completion=AlongRouteOperationCompletion();val queue=ArrayDeque<()->Unit>();val job=Job();var current=true;var delivered=0;completion.arm(job,{current},{queue.addLast(it)},{delivered++});job.complete();if(invalidate)completion.invalidate()else current=false;drain(queue);assertEquals(0,delivered)}
        val completion=AlongRouteOperationCompletion();val queue=ArrayDeque<()->Unit>();val job=Job();var count=0;completion.arm(job,{true},{queue.addLast(it)},{count++});job.cancel();drain(queue);assertEquals(0,count)
    }
    @Test fun newerBusyOperationAndExpiredOrWrongPrefHandoffsRemainRejected()=runBlocking {
        val completion=AlongRouteOperationCompletion();val queue=ArrayDeque<()->Unit>();val first=Job();val second=Job();var busy=true;var count=0
        completion.arm(first,{!busy},{queue.addLast(it)},{count++});first.complete();completion.arm(second,{!busy},{queue.addLast(it)},{count++});drain(queue);assertEquals(0,count);busy=false;second.complete();drain(queue);assertEquals(1,count)
        val inbox=AlongRouteSelectionInbox();inbox.offer(intent());assertNull(inbox.consume(session.scope.key,session.epoch,"changed-pref",1100));inbox.offer(intent());assertNull(inbox.consume(session.scope.key,session.epoch,"pref",121001))
    }
    @Test fun explicitNewDraftHandoffWaitsForItsOwnCompletedCreationBeforeInsertion()=runBlocking {
        val api=Api();val repository=PlanningRepository(api,session){true};api.draftGate.complete(Unit);assertTrue(repository.loadDraft() is PlanningOutcome.Data)
        val inbox=AlongRouteSelectionInbox();inbox.offer(intent(true));val selected=inbox.consume(session.scope.key,session.epoch,"pref",1100)!!;assertTrue(selected.newDraft)
        val completion=AlongRouteOperationCompletion();val queue=ArrayDeque<()->Unit>();var busy=true;var inserted=0;var result:PlanningOutcome<*>?=null
        val job=launch(start=CoroutineStart.LAZY){try{result=repository.newPlanning()}finally{busy=false}}
        completion.arm(job,{!busy&&repository.state.busy==null},{queue.addLast(it)},{val created=(result as? PlanningOutcome.Data<*>)?.data as? PlanningDraftDto;assertNotNull(created);assertTrue(repository.state.condition?.preference?.prefId==created!!.condition.preference.prefId);val editor=RouteStopEditState(session.scope.key,created.condition.preference.prefId,created.condition.preference.routeStops!!){true};assertTrue(editor.insertWaypoint(selected.point,1,0));inserted++})
        job.start();yield();assertEquals(0,inserted);api.newGate.complete(Unit);job.join();assertEquals(0,inserted);drain(queue);drain(queue);assertEquals(1,inserted);assertEquals(1,api.newWrites);assertEquals(0,api.otherWrites)
    }
}
