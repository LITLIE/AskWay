/** Ephemeral owned query contexts and an independent queue for real POI requests. */
import {createHash,createHmac,randomUUID} from 'node:crypto';
import type {Coord,PlannedActivity,RouteAlternative,RoutePoint,TripLeg} from '../../shared/types.js';
import {AppError,ErrorCode} from '../../shared/errors.js';
import type {MapProvider,MapRequestOptions,RouteEstimate} from './provider.js';
import type {AlongRouteCandidate,AlongRouteContextRef,AlongRouteRefreshIntent,AlongRoutePoiResult,AroundPoiResult,PoiReason} from './along-route-types.js';
import {buildAlongRouteGeometry,filterAlongRoutePois,validPoiCoord} from './poi-geometry.js';
import type {AlongRouteGeometry,AlongRouteJourney} from './poi-geometry.js';
import {LruCache} from './cache.js';
import {mapProvider} from './index.js';
import {LocalMapProvider} from './local.js';
import {appConfig} from '../../config.js';
type Provider=Pick<MapProvider,'kind'|'isOnline'|'poiAround'>;
interface Options {clock?:()=>number;ttlMs?:number;maxContexts?:number;intentTtlMs?:number;maxIntents?:number;pointTimeoutMs?:number;batchTimeoutMs?:number;ownedProvider?:Provider}
interface RefreshIntent {user:string;version:string;expires:number;contextId?:string}
interface Context {id:string;user:string;expires:number;revision:number;geometry:AlongRouteGeometry;journey:AlongRouteJourney;identity:string;salt:string;attempted:number;succeeded:number;failed:number;flight?:{revision:string;promise:Promise<AlongRoutePoiResult>;abort:AbortController}}
interface Cached {candidates:AlongRouteCandidate[];reasons:PoiReason[];incomplete:number[];samples:number}
const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
/** Providers may grow new fields. Only normalized display candidates can enter process caches. */
function projectCandidate(value:AlongRouteCandidate):AlongRouteCandidate[] {
 const text=(v:unknown,max:number)=>typeof v==='string'?v.trim().replace(/\s+/g,' ').slice(0,max):'';
 if(!value||!validPoiCoord(value.coord)||!text(value.name,128)||!text(value.typecode,128)||!['amap','owned'].includes(value.source))return [];
 const attractionId=value.source==='owned'?text(value.attractionId,128):'';
 return [{id:text(value.id,128),name:text(value.name,128),typecode:text(value.typecode,128),coord:{lat:value.coord.lat,lng:value.coord.lng},source:value.source,
  ...(attractionId?{attractionId}:{}),...(typeof value.rating==='number'&&Number.isFinite(value.rating)&&value.rating>0&&value.rating<=5?{rating:value.rating}:{}),
  ...(text(value.summary,256)?{summary:text(value.summary,256)}:{})}];
}
const bindingIdentity=(j:AlongRouteJourney,g:AlongRouteGeometry)=>hash(JSON.stringify([g.digest,j.routeStops,j.origin,j.destination,(j.activities??[]).map(a=>a.attractionId),(j.legs??[]).map(l=>[l.seq,l.from,l.to,l.routeId,l.mode])]));
/** Context memory needs no receipt, conditions, notes, supplier descriptions or signed summary. */
function projectedJourney(j:AlongRouteJourney):AlongRouteJourney {
 const point=(p:RoutePoint):RoutePoint=>({name:p.name,coord:{...p.coord},...(p.stopId?{stopId:p.stopId}:{}),...(p.attractionId?{attractionId:p.attractionId}:{})});
 return {origin:j.origin?point(j.origin):undefined,destination:j.destination?point(j.destination):undefined,
  routeStops:j.routeStops?.map(s=>({stopId:s.stopId,role:s.role,name:s.name,coord:{...s.coord},system:s.system,source:s.source,verified:false,stayMinutes:s.stayMinutes,...(s.attractionId?{attractionId:s.attractionId}:{})})),
  activities:(j.activities??[]).map(a=>({attractionId:a.attractionId} as PlannedActivity)),
  legs:(j.legs??[]).map(l=>({seq:l.seq,stageIndex:l.stageIndex,from:point(l.from),to:point(l.to),fromStopId:l.fromStopId,toStopId:l.toStopId,plannedDepart:l.plannedDepart,plannedArrive:l.plannedArrive,mode:l.mode,seconds:l.seconds,meters:l.meters,walkingMeters:l.walkingMeters,source:l.source,routeId:l.routeId,fare:l.fare?structuredClone(l.fare):undefined,noMovement:l.noMovement,userSelected:l.userSelected,geometryQuality:l.geometryQuality,geometrySegments:l.geometrySegments?structuredClone(l.geometrySegments):undefined,gaps:l.gaps?structuredClone(l.gaps):undefined,degradationReason:l.degradationReason})),
 };
}
function reason(error:unknown,signal?:AbortSignal):PoiReason {if(signal?.aborted)return signal.reason?.name==='TimeoutError'?'TIMEOUT':'CANCELLED';return error instanceof Error&&['TimeoutError','AbortError'].includes(error.name)?'TIMEOUT':error instanceof TypeError?'NETWORK_ERROR':'PARSE_FAILED';}
export class AlongRoutePoiService {
 private readonly contexts=new Map<string,Context>();
 private readonly lineage=new Map<string,{id:string;user:string}>();
 private readonly versions=new Map<string,string>();
 private readonly intents=new Map<string,RefreshIntent>();
 private readonly cache=new LruCache<Cached>(128,600000);
 private readonly active=new Map<string,number>();
 private readonly waiters=new Map<string,Set<()=>void>>();
 private readonly clock:()=>number;
 constructor(private readonly provider:Provider,private readonly options:Options={}){this.clock=options.clock??Date.now;}
 private context(id:string):Context|undefined {const c=this.contexts.get(id);if(!c)return;if(c.expires<=this.clock()){c.flight?.abort.abort();this.contexts.delete(id);return;}this.contexts.delete(id);this.contexts.set(id,c);return c;}
 private ref(c:Context):AlongRouteContextRef{return {contextId:c.id,geometryRevision:`${c.revision}:${hash(`${c.id}:${c.revision}:${c.identity}`)}`,expiresAt:new Date(c.expires).toISOString()};}
 private remember(user:string,token:string|undefined,id:string):void {if(!token)return;const key=hash(token);this.lineage.delete(key);if(this.lineage.size>=1024)this.lineage.delete(this.lineage.keys().next().value!);this.lineage.set(key,{id,user});}
 private fromToken(user:string,token:string|undefined):Context|undefined {if(!token)return;const link=this.lineage.get(hash(token));return link?.user===user?this.context(link.id):undefined;}
 public create(user:string,journey:AlongRouteJourney,meta:{receipt?:string}={}):AlongRouteContextRef {
  const geometry=buildAlongRouteGeometry(journey),projected=projectedJourney(journey),c:Context={id:randomUUID(),user,expires:this.clock()+(this.options.ttlMs??600000),revision:1,geometry,journey:projected,identity:bindingIdentity(projected,geometry),salt:randomUUID(),attempted:0,succeeded:0,failed:0};
  for(const [id,old] of this.contexts)if(old.expires<=this.clock()){old.flight?.abort.abort();this.contexts.delete(id);}
  if(this.contexts.size>=(this.options.maxContexts??128)){const id=this.contexts.keys().next().value!;this.contexts.get(id)?.flight?.abort.abort();this.contexts.delete(id);}
  this.contexts.set(c.id,c);this.remember(user,meta.receipt,c.id);return this.ref(c);
 }
 public bind(user:string,id:string,journey:AlongRouteJourney):AlongRouteContextRef|undefined {
  const c=this.context(id);if(!c||c.user!==user)return;const geometry=buildAlongRouteGeometry(journey),projected=projectedJourney(journey),identity=bindingIdentity(projected,geometry);
  if(identity!==c.identity){c.flight?.abort.abort();c.revision++;c.geometry=geometry;c.identity=identity;c.journey=projected;}return this.ref(c);
 }
 public rememberPreview(user:string,baseReceipt:string|undefined,proposalToken:string|undefined):void {const c=this.fromToken(user,baseReceipt);if(c)this.remember(user,proposalToken,c.id);}
 public adopt(user:string,proposalToken:string,journey:AlongRouteJourney,meta:{receipt?:string;undoToken?:string;contextId?:string}):AlongRouteContextRef|undefined {
  const c=this.fromToken(user,proposalToken);if(!c||meta.contextId&&meta.contextId!==c.id)return;const ref=this.bind(user,c.id,journey);this.remember(user,meta.receipt,c.id);this.remember(user,meta.undoToken,c.id);return ref;
 }
 public undo(user:string,undoToken:string,journey:AlongRouteJourney,receipt?:string,contextId?:string):AlongRouteContextRef|undefined {
  const c=this.fromToken(user,undoToken);if(!c||contextId&&contextId!==c.id)return;const ref=this.bind(user,c.id,journey);this.remember(user,receipt,c.id);return ref;
 }
 private versionKey(user:string,versionId:string):string {return hash(JSON.stringify([user,versionId]));}
 private expireContext(id:string):void {
  this.contexts.get(id)?.flight?.abort.abort();this.contexts.delete(id);
  for(const [key,alias] of this.versions)if(alias===id)this.versions.delete(key);
 }
 private rememberVersion(user:string,versionId:string,id:string):void {
  const key=this.versionKey(user,versionId);this.versions.delete(key);
  if(this.versions.size>=128){const oldest=this.versions.keys().next().value!;this.expireContext(this.versions.get(oldest)!);}
  // Do not hide a still-live version budget behind evicted metadata. Aliases degrade with its context.
  if(!this.contexts.has(id))return;this.versions.set(key,id);
  // Sibling requests prepared before this event are retries of it, even if consumed much later.
  for(const intent of this.intents.values())if(intent.user===user&&intent.version===versionId&&intent.expires>this.clock()&&!intent.contextId)intent.contextId=id;
 }
 /** Called after the original save verified its receipt and committed a genuinely new version. */
 public registerVersion(user:string,versionId:string,receipt:string|undefined,created=true):AlongRouteContextRef|undefined {
  const previous=this.versions.get(this.versionKey(user,versionId));
  if(previous){const c=this.context(previous);return c?.user===user?this.ref(c):undefined;}
  if(!created)return;const c=this.fromToken(user,receipt);if(!c)return;
  this.rememberVersion(user,versionId,c.id);return this.context(c.id)?this.ref(c):undefined;
 }
 /** The adapter authenticates and checks version ownership first. No provider I/O or operation lock. */
 public prepareVersionRefresh(user:string,versionId:string):AlongRouteRefreshIntent {
  for(const [key,intent] of this.intents)if(intent.expires<=this.clock())this.intents.delete(key);
  if(this.intents.size>=(this.options.maxIntents??128))this.intents.delete(this.intents.keys().next().value!);
  const token=randomUUID(),id=this.versions.get(this.versionKey(user,versionId)),c=id?this.context(id):undefined;
  const intent:RefreshIntent={user,version:versionId,expires:this.clock()+(this.options.intentTtlMs??600000),...(c?{contextId:c.id}:{})};
  this.intents.set(hash(token),intent);return {intentToken:token,expiresAt:new Date(intent.expires).toISOString()};
 }
 /** Passive reads bind known live budgets. Only a valid unbound server intent can establish an event. */
 public refreshVersion(user:string,versionId:string,journey:AlongRouteJourney,intentToken?:string):AlongRouteContextRef|undefined {
  const id=this.versions.get(this.versionKey(user,versionId));
  if(intentToken===undefined)return id?this.bind(user,id,journey):undefined;
  const tokenKey=hash(intentToken),intent=this.intents.get(tokenKey);
  if(!intent||intent.expires<=this.clock()||intent.user!==user||intent.version!==versionId){if(intent&&intent.expires<=this.clock())this.intents.delete(tokenKey);return;}
  // Consumed/live-bound tokens are tombstones after context expiry/eviction. Never fall back to create.
  if(intent.contextId)return this.bind(user,intent.contextId,journey);
  const existing=id?this.bind(user,id,journey):undefined;
  if(existing){this.rememberVersion(user,versionId,existing.contextId);return existing;}
  const ref=this.create(user,journey);this.rememberVersion(user,versionId,ref.contextId);return ref;
 }
 private async acquire(user:string,signal:AbortSignal):Promise<void>{
  while(true){signal.throwIfAborted();const count=this.active.get(user)??0;if(count<3){this.active.set(user,count+1);return;}
   await new Promise<void>((resolve,reject)=>{const set=this.waiters.get(user)??new Set<()=>void>();const cleanup=()=>{set.delete(wake);if(!set.size)this.waiters.delete(user);signal.removeEventListener('abort',abort);};const wake=()=>{cleanup();resolve();};const abort=()=>{cleanup();reject(signal.reason);};set.add(wake);this.waiters.set(user,set);signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();});
  }
 }
 private release(user:string):void {const n=(this.active.get(user)??1)-1;if(n>0)this.active.set(user,n);else this.active.delete(user);for(const wake of [...(this.waiters.get(user)??[])])wake();}
 private async point(c:Context,coord:Coord,signal:AbortSignal):Promise<AroundPoiResult>{
  await this.acquire(c.user,signal);
  if(signal.aborted){this.release(c.user);signal.throwIfAborted();}
  if(c.attempted>=6){this.release(c.user);return {items:[],status:'DEGRADED',reasonCode:'REQUEST_LIMIT',pageLimited:false};}
  c.attempted++;const abort=new AbortController(),deadlineMs=Date.now()+(this.options.pointTimeoutMs??3000),timerMs=this.options.pointTimeoutMs??3000;
  const onAbort=()=>abort.abort(signal.reason);signal.addEventListener('abort',onAbort,{once:true});if(signal.aborted)onAbort();
  let timer:ReturnType<typeof setTimeout>|undefined;const operation=Promise.resolve().then(()=>this.provider.poiAround!(coord,{signal:abort.signal,deadlineMs}));
  // The external operation owns its slot, including after the caller's timeout.
  operation.finally(()=>this.release(c.user)).catch(()=>{});
  try {return await Promise.race([operation,new Promise<never>((_resolve,reject)=>{timer=setTimeout(()=>{const error=new DOMException('POI deadline','TimeoutError');abort.abort(error);reject(error);},timerMs);abort.signal.addEventListener('abort',()=>reject(abort.signal.reason),{once:true});})]);}
  catch(error){return {items:[],status:'DEGRADED',reasonCode:reason(error,abort.signal),pageLimited:false};}
  finally{clearTimeout(timer);signal.removeEventListener('abort',onAbort);}
 }
 private unavailable(input:{contextId:string;geometryRevision:string},why:PoiReason):AlongRoutePoiResult {return {...input,status:'UNAVAILABLE',items:[],coverage:{complete:false,candidateSamples:0,selectedSamples:0,attemptedRequests:0,succeededRequests:0,failedRequests:0,cacheHitSamples:0,incompleteLegSeqs:[],reasons:[why]}};}
 public async query(user:string,input:{contextId:string;geometryRevision:string},options:MapRequestOptions={}):Promise<AlongRoutePoiResult>{
  const c=this.context(input.contextId);if(!c)return this.unavailable(input,'CONTEXT_EXPIRED');if(c.user!==user)throw new AppError(ErrorCode.FORBIDDEN,'沿途信息不属于当前账号',403);
  if(input.geometryRevision!==this.ref(c).geometryRevision)return this.unavailable(input,'GEOMETRY_CHANGED');
  if(c.flight?.revision===input.geometryRevision)return c.flight.promise;
  const abort=new AbortController(),onAbort=()=>abort.abort(options.signal?.reason);options.signal?.addEventListener('abort',onAbort,{once:true});if(options.signal?.aborted)onAbort();
  const promise=this.batch(c,input,abort);c.flight={revision:input.geometryRevision,promise,abort};
  try{return await promise;}finally{options.signal?.removeEventListener('abort',onAbort);if(c.flight?.promise===promise)c.flight=undefined;}
 }
 private async batch(c:Context,input:{contextId:string;geometryRevision:string},abort:AbortController):Promise<AlongRoutePoiResult>{
  const geometry=c.geometry,journey=c.journey;
  // The same real segments may belong to journeys with different missing-leg coverage.
  // This bounded geometry profile keeps cached provider failures, but never imports absent legs.
  const key=hash(JSON.stringify(['g3-v1',geometry.digest,{reasons:geometry.reasons,incompleteLegSeqs:geometry.incompleteLegSeqs},['FOOD','PARK','SCENIC','SHOPPING'],Math.floor(this.clock()/600000)]));
  const reasons=new Set<PoiReason>(geometry.reasons),incomplete=new Set(geometry.incompleteLegSeqs);let candidates:AlongRouteCandidate[]=[],cacheHitSamples=0;
  const cached=geometry.segments.length?this.cache.get(key):undefined;
  if(cached){candidates=cached.candidates;cacheHitSamples=cached.samples;cached.reasons.forEach(r=>reasons.add(r));cached.incomplete.forEach(n=>incomplete.add(n));}
  else if(geometry.samples.length&&this.provider.poiAround){
   if(this.provider.kind==='local'||!this.provider.isOnline()){
    try{const local=await this.provider.poiAround(geometry.samples[0]!.coord,{signal:abort.signal});candidates=local.items.flatMap(projectCandidate);reasons.add(local.reasonCode??'LOCAL_MODE');}catch(error){reasons.add(reason(error,abort.signal));}
   }else{
    const timer=setTimeout(()=>abort.abort(new DOMException('POI batch deadline','TimeoutError')),this.options.batchTimeoutMs??7000),results:Array<AroundPoiResult|undefined>=Array(geometry.samples.length);let successes=0;
    await Promise.all(geometry.samples.map(async(sample,index)=>{
     const markIncomplete=()=>sample.positions.forEach(p=>incomplete.add(p.legSeq));
     if(c.attempted>=6){reasons.add('REQUEST_LIMIT');markIncomplete();return;}
     try{const result=await this.point(c,sample.coord,abort.signal);results[index]=result;if(result.status==='ONLINE'){c.succeeded++;successes++;}else{if(result.reasonCode!=='REQUEST_LIMIT')c.failed++;reasons.add(result.reasonCode??'PARSE_FAILED');markIncomplete();}if(result.pageLimited){reasons.add('PAGE_LIMIT');markIncomplete();}}
     catch(error){reasons.add(reason(error,abort.signal));markIncomplete();}
    }));clearTimeout(timer);
    candidates=results.flatMap(r=>r?.items??[]).slice(0,60).flatMap(projectCandidate).map(p=>({...p,id:hash(JSON.stringify([p.id,p.name,p.coord]))}));
    if(successes)this.cache.set(key,{candidates,reasons:[...reasons],incomplete:[...incomplete],samples:successes});
    if(reasons.has('NETWORK_ERROR')||reasons.has('TIMEOUT')||reasons.has('PARSE_FAILED')||reasons.has('INVALID_KEY')||reasons.has('RATE_LIMITED')){
     try{if(this.options.ownedProvider?.poiAround)candidates.push(...(await this.options.ownedProvider.poiAround(geometry.samples[0]!.coord)).items.flatMap(projectCandidate));}catch{}
    }
   }
  }else if(geometry.samples.length)reasons.add('UNCONFIGURED');
  const filtered=filterAlongRoutePois(candidates,geometry,journey);filtered.reasons.forEach(r=>reasons.add(r));
  const items=filtered.items.map(item=>({...item,id:createHmac('sha256',c.salt).update(JSON.stringify([item.id,item.name,item.coord])).digest('hex').slice(0,24)}));
  const complete=!reasons.size,status=items.length?(complete?'READY':'PARTIAL'):complete?'READY':'UNAVAILABLE';
  return {...input,status,items,coverage:{complete,candidateSamples:geometry.candidateSamples,selectedSamples:geometry.samples.length,attemptedRequests:c.attempted,succeededRequests:c.succeeded,failedRequests:c.failed,cacheHitSamples,incompleteLegSeqs:[...incomplete].sort((a,b)=>a-b),reasons:[...reasons].sort()}};
 }
 /** Only a same-identity quote with unchanged business metrics may replace visible geometry. */
 public repair(user:string,id:string,from:Coord,to:Coord,response:RouteEstimate):AlongRouteContextRef|undefined {
  const c=this.context(id);if(!c||c.user!==user)return;
  const fare=(r:RouteAlternative|TripLeg|RouteEstimate)=>JSON.stringify(r.fare?[r.fare.state??(r.fare.amount==null?'UNKNOWN':'KNOWN'),r.fare.amount??'',r.fare.scope,r.fare.source]:[]);
  const same=(a:Coord,b:Coord)=>a.lat===b.lat&&a.lng===b.lng;
  const journey=structuredClone(c.journey);let changed=false;
  journey.legs=(journey.legs??[]).map(leg=>{
   if(!same(leg.from.coord,from)||!same(leg.to.coord,to)||leg.source!=='amap'||!leg.routeId)return leg;
   const quote=[response,...(response.alternatives??[])].find(r=>r.routeId===leg.routeId&&r.mode===leg.mode);
   if(!quote||quote.source!=='amap'||quote.seconds!==leg.seconds||quote.meters!==leg.meters||quote.walkingMeters!==leg.walkingMeters||fare(quote)!==fare(leg)||!buildAlongRouteGeometry({legs:[{...leg,...quote}]}).segments.length)return leg;
   changed=true;return {...leg,geometryQuality:quote.geometryQuality,geometrySegments:quote.geometrySegments,gaps:quote.gaps,polyline:quote.geometryQuality==='FULL'?quote.polyline:undefined,steps:quote.steps,transitLines:quote.transitLines,queriedAt:quote.queriedAt,degradationReason:quote.degradationReason};
  });return changed?this.bind(user,id,journey):undefined;
 }
}
export const alongRoutePoiService=new AlongRoutePoiService(mapProvider,{ownedProvider:new LocalMapProvider()});
export function createAlongRouteContext(user:string,journey:AlongRouteJourney,receipt?:string):AlongRouteContextRef {return alongRoutePoiService.create(user,journey,{receipt});}
export function queryAlongRoutePois(user:string,input:{contextId:string;geometryRevision:string},options?:MapRequestOptions):Promise<AlongRoutePoiResult>{
 return alongRoutePoiService.query(user,input,options).then(result=>appConfig.mapProvider==='amap'&&!appConfig.amapWebKey&&result.coverage.reasons.includes('LOCAL_MODE')?{...result,coverage:{...result.coverage,reasons:result.coverage.reasons.map(r=>r==='LOCAL_MODE'?'UNCONFIGURED':r)}}:result);
}



