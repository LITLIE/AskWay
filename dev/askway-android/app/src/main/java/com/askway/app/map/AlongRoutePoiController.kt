package com.askway.app.map

import com.askway.app.data.dto.*
import com.askway.app.location.LocationFix
import kotlinx.coroutines.*

class AlongRoutePoiQueryException(val reason:String):Exception()
data class AlongRoutePoiBatch(val contextId:String?,val geometryRevision:String?,val status:String?,val items:List<AlongRoutePoiItem>,val coverage:AlongRouteCoverageDto)
data class AlongRoutePoiViewIdentity(val owner:String,val binding:String,val context:String,val revision:String,val geometry:String)
/** Bounded process-memory single flight, leased by visible consumers. No file/database cache. */
class AlongRoutePoiStore(private val background:CoroutineScope=CoroutineScope(SupervisorJob()+Dispatchers.IO)) {
    private val jobs=CoroutineScope(background.coroutineContext+SupervisorJob(background.coroutineContext[Job]))
    private val reasons=setOf("NO_GEOMETRY","PARTIAL_GEOMETRY","INVALID_GEOMETRY","SAMPLE_LIMIT","REQUEST_LIMIT","RESULT_LIMIT","PAGE_LIMIT","UNCONFIGURED","LOCAL_MODE","NETWORK_ERROR","TIMEOUT","RATE_LIMITED","INVALID_KEY","PARSE_FAILED","CANCELLED","CONTEXT_EXPIRED","GEOMETRY_CHANGED")
    private data class Entry(val deferred:Deferred<AlongRoutePoiBatch>,val expiresAt:Long,var users:Int=0)
    private val entries=LinkedHashMap<String,Entry>(16,0.75f,true)
    suspend fun load(owner:String,ref:AlongRouteContextDto,geometry:String,retry:Boolean,query:suspend ()->AlongRoutePoiResultDto):AlongRoutePoiBatch {
        val key=owner+"|"+ref.contextId+"|"+ref.geometryRevision+"|"+geometry
        val entry=synchronized(entries) {
            val now=System.currentTimeMillis()
            entries.entries.removeAll {(_,entry)->entry.users==0 && entry.expiresAt<=now}
            if(retry && entries[key]?.deferred?.isCompleted==true)entries.remove(key)
            entries[key] ?: Entry(jobs.async(start=CoroutineStart.LAZY){
                try {project(query())}catch(cancelled:CancellationException){throw cancelled}
                catch(error:Exception){throw AlongRoutePoiQueryException(if(error is AlongRoutePoiQueryException)error.reason else "NETWORK_ERROR")}
            },ref.expiresAtMillis() ?: now).also {entries[key]=it}
        }
        synchronized(entries){entry.users++;while(entries.size>32){val oldest=entries.entries.firstOrNull {it.value.users==0} ?: break;oldest.value.deferred.cancel();entries.remove(oldest.key)}}
        try{return entry.deferred.await()}finally{synchronized(entries){entry.users--;if(entry.users==0 && !entry.deferred.isCompleted){entry.deferred.cancel();entries.remove(key)}}}
    }
    private fun project(dto:AlongRoutePoiResultDto):AlongRoutePoiBatch {
        val coverage=dto.coverage ?: AlongRouteCoverageDto()
        return AlongRoutePoiBatch(dto.contextId?.takeIf {it.length<=128},dto.geometryRevision?.takeIf {it.length<=192},dto.status?.takeIf {it.length<=32},
            dto.items.orEmpty().take(80).mapNotNull(AlongRoutePoiItem::from).take(20),coverage.copy(
                incompleteLegSeqs=coverage.incompleteLegSeqs.orEmpty().filter {it in 1..128}.take(128),
                reasons=coverage.reasons.orEmpty().take(24).map {if(it in reasons)it else "PARSE_FAILED"}.distinct()))
    }
    fun close(){synchronized(entries){entries.values.forEach {it.deferred.cancel()};entries.clear()};jobs.cancel()}
}
object AlongRoutePoiMemory {val store=AlongRoutePoiStore()}
class AlongRoutePoiController(private val scope:CoroutineScope,private val store:AlongRoutePoiStore=AlongRoutePoiMemory.store,
    private val query:suspend (AlongRoutePoiRequestDto)->AlongRoutePoiResultDto,private val isCurrent:()->Boolean,
    private val changed:(AlongRoutePoiState)->Unit,private val nowMillis:()->Long=System::currentTimeMillis) {
    var state=AlongRoutePoiState();private set
    private var identity:AlongRoutePoiViewIdentity?=null;private var reference:AlongRouteContextDto?=null
    val viewIdentity get()=identity
    private var legs=emptyList<TripLegDto>();private var active=true;private var offline=false;private var closed=false
    private var eligible=false;private var blockedReason:String?=null
    private var request:Job?=null;private var expiration:Job?=null;private var generation=0L
    private var fix:LocationFix?=null;private var elapsed=0L
    private var progressSummary:AlongRouteTourProgress?=null
    private var previousProjection:AlongRouteTrustedProjection?=null
    private var previousEligible=false
    private fun order(items:List<AlongRoutePoiItem>,nowElapsed:Long):AlongRoutePoiOrder {
        if(previousProjection?.let {it.view!=identity || nowElapsed-it.elapsedMillis !in 0..30_000}==true)previousProjection=null
        val ordered=AlongRoutePoiGeometry.order(items,legs,fix,nowElapsed,progressSummary,previousProjection,identity)
        if(ordered.projection!=null && previousEligible)previousProjection=ordered.projection
        else if(ordered.reason!="PREVIOUS_CONFLICT")previousProjection=null
        return ordered
    }
    private fun publish(value:AlongRoutePoiState){state=value;if(!closed && isCurrent())changed(value)}
    fun bind(owner:String,binding:String,ref:AlongRouteContextDto?,legs:List<TripLegDto>,offline:Boolean,tourProgress:AlongRouteTourProgress?=null) {
        if(closed)return
        val geometry=AlongRoutePoiGeometry.fingerprint(legs)
        val next=AlongRoutePoiViewIdentity(owner,binding,ref?.contextId.orEmpty(),ref?.geometryRevision.orEmpty(),geometry)
        if(next==identity && this.offline==offline){tourProgress?.let {updateTourProgress(it,elapsed)};if(active && state.reason=="HIDDEN")start();return}
        val geometryChanged=identity?.let {it.owner==owner && it.binding==binding && it.context==next?.context && it.revision==next.revision && it.geometry!=geometry}==true
        val staleRevision=identity?.let {it.owner==owner && it.binding==binding && it.context==next?.context && it.revision!=next.revision && (ref?.revisionCounter ?: 0)<=(reference?.revisionCounter ?: 0)}==true
        generation++;request?.cancel();expiration?.cancel();identity=next;reference=ref;this.legs=legs;this.offline=offline
        previousProjection=null;previousEligible=false;progressSummary=tourProgress?.takeIf {it.view==next && it.versionId==binding && !offline}
        val reason=when {offline->"OFFLINE";!isCurrent()->"SCOPE_CHANGED";ref?.valid(nowMillis())!=true->if(ref==null)"NO_CONTEXT" else "CONTEXT_EXPIRED";AlongRoutePoiGeometry.trustedSegments(legs).isEmpty()->"NO_GEOMETRY";geometryChanged || staleRevision->"GEOMETRY_CHANGED";!active->"HIDDEN";else->null}
        eligible=reason==null || reason=="HIDDEN";blockedReason=reason?.takeUnless {it=="HIDDEN"}
        publish(state.copy(status=if(reason==null)"LOADING" else "UNAVAILABLE",items=emptyList(),selectedId=null,order=AlongRoutePoiOrder(emptyList()),coverage=AlongRouteCoverageDto(),reason=reason))
        if(reason==null)start()
    }
    private fun start(retry:Boolean=false) {
        val captured=identity ?: return;val ref=reference ?: return
        if(closed || !eligible || !active || offline || !isCurrent() || !ref.valid(nowMillis()) || AlongRoutePoiGeometry.trustedSegments(legs).isEmpty() || request?.isActive==true)return
        val fence=++generation
        publish(state.copy(status="LOADING",reason=null))
        expiration?.cancel();expiration=scope.launch {delay(((ref.expiresAtMillis() ?: nowMillis())-nowMillis()).coerceIn(1,600_000));if(identity==captured && generation==fence){generation++;eligible=false;blockedReason="CONTEXT_EXPIRED";previousProjection=null;previousEligible=false;progressSummary=null;request?.cancel();publish(state.copy(status="UNAVAILABLE",items=emptyList(),order=AlongRoutePoiOrder(emptyList()),selectedId=null,reason="CONTEXT_EXPIRED"))}}
        request=scope.launch {
            try {
                val result=store.load(captured.owner,ref,captured.geometry,retry){query(AlongRoutePoiRequestDto(captured.context,captured.revision))}
                if(!accepts(captured,fence))return@launch
                if(result.contextId!=captured.context || result.geometryRevision!=captured.revision){publish(state.copy(status="UNAVAILABLE",items=emptyList(),order=AlongRoutePoiOrder(emptyList()),reason="GEOMETRY_CHANGED"));return@launch}
                val coverage=result.coverage
                val legal=result.status in setOf("READY","PARTIAL","UNAVAILABLE") && coverage.attemptedRequests in 0..6 && coverage.selectedSamples in 0..6 && coverage.candidateSamples in 0..24
                if(!legal){publish(state.copy(status="UNAVAILABLE",reason="PARSE_FAILED"));return@launch}
                val counts=mutableMapOf<String,Int>()
                val items=if(result.status=="UNAVAILABLE")emptyList() else result.items.filter {AlongRoutePoiGeometry.validPositions(it,legs)}.distinctBy {it.id}.filter {item->val count=counts[item.category] ?: 0;if(count>=8)false else{counts[item.category]=count+1;true}}.take(20)
                publish(state.copy(status=result.status ?: "UNAVAILABLE",items=items,coverage=coverage,selectedId=null,reason=null,order=order(items,elapsed)))
            }catch(cancelled:CancellationException){throw cancelled}
            catch(error:Exception){if(accepts(captured,fence))publish(state.copy(status="UNAVAILABLE",items=emptyList(),order=AlongRoutePoiOrder(emptyList()),reason=if(error is AlongRoutePoiQueryException)error.reason else "NETWORK_ERROR"))}
        }
    }
    private fun accepts(captured:AlongRoutePoiViewIdentity,fence:Long)=!closed && active && !offline && isCurrent() && identity==captured && generation==fence && reference?.valid(nowMillis())==true
    fun clusterMembers(ids:List<String>,captured:AlongRoutePoiViewIdentity?):List<AlongRoutePoiItem> =
        if(closed || !active || !isCurrent() || captured==null || captured!=identity)emptyList()
        else state.visibleItems.filter {it.id in ids.take(20)}
    fun selectClusterMember(ids:List<String>,id:String,captured:AlongRoutePoiViewIdentity?):Boolean {
        if(clusterMembers(ids,captured).none {it.id==id})return false
        select(id);return true
    }
    fun retry(){if(state.coverage.attemptedRequests<6 && state.status!="LOADING")start(true)}
    fun visible(value:Boolean){if(closed || active==value)return;active=value;if(!value){generation++;previousProjection=null;previousEligible=false;progressSummary=null;request?.cancel();expiration?.cancel();publish(state.copy(status="UNAVAILABLE",items=emptyList(),order=AlongRoutePoiOrder(emptyList()),selectedId=null,reason="HIDDEN"))}else if(eligible)start()else publish(state.copy(reason=blockedReason))}
    fun categories(values:Set<String>){publish(state.copy(categories=values.intersect(AlongRoutePoiItem.categories),selectedId=state.selectedId?.takeIf {id->state.items.any {it.id==id && it.category in values}}))}
    fun select(id:String?){publish(state.copy(selectedId=id?.takeIf {value->state.visibleItems.any {it.id==value}}))}
    fun updateLocation(value:LocationFix?,nowElapsed:Long){fix=value;elapsed=nowElapsed;previousEligible=value!=null && com.askway.app.location.LocationDisplayGate.invalidReason(value,nowElapsed)==null && value.accuracyMeters<=50
        if(!previousEligible)previousProjection=null
        if(state.items.isNotEmpty())publish(state.copy(order=order(state.items,nowElapsed)))}
    fun updateTourProgress(summary:AlongRouteTourProgress?,nowElapsed:Long):Boolean {
        if(closed || offline || !isCurrent() || summary==null || summary.view!=identity || summary.versionId!=identity?.binding)return false
        val normalized=summary.copy(passedLegSeqs=summary.passedLegSeqs.filter {it in 1..128}.take(128).toSet(),inconsistent=summary.inconsistent || summary.passedLegSeqs.size>128 || summary.passedLegSeqs.any {it !in 1..128})
        progressSummary=normalized;elapsed=nowElapsed
        if(state.items.isNotEmpty())publish(state.copy(order=order(state.items,nowElapsed)))
        return true
    }
    fun close(){generation++;request?.cancel();expiration?.cancel();closed=true;identity=null;reference=null;legs=emptyList();fix=null;previousProjection=null;previousEligible=false;progressSummary=null;state=AlongRoutePoiState()}
}
