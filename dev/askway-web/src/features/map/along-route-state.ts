import type { AlongRouteContext, AlongRoutePoi, AlongRoutePoiResult, Attraction, Coord, PoiCategory, TripLeg } from '../../api/types';
import type { PointCandidate } from '../condition/route-stop-selection';
import { canSelectLocation, type LocationSample } from './location-state';
import { candidateFromPoi } from '../condition/route-stop-selection';

export const POI_CATEGORIES: PoiCategory[] = ['SCENIC', 'PARK', 'SHOPPING', 'FOOD'];
export const POI_LABELS: Record<PoiCategory, string> = { SCENIC: '景点', PARK: '公园', SHOPPING: '购物', FOOD: '餐饮' };
export const POI_SYMBOLS: Record<PoiCategory, string> = { SCENIC: '景', PARK: '树', SHOPPING: '购', FOOD: '餐' };
export const POI_COLORS: Record<PoiCategory, string> = { SCENIC: '#a14890', PARK: '#287b39', SHOPPING: '#a56513', FOOD: '#b94436' };
const finiteCoord = (p: Coord) => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
const text = (value: unknown, limit: number) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, limit) : '';
const activeContext = (context: AlongRouteContext | null | undefined) => !!context && !!context.contextId && !!context.geometryRevision && Date.parse(context.expiresAt) > Date.now();

/** Transport optional fields are normalized and raw supplier data is never retained. */
export function normalizeAlongRouteResult(value: AlongRoutePoiResult): AlongRoutePoiResult {
  if (!value || !['READY', 'PARTIAL', 'UNAVAILABLE'].includes(value.status) || !Array.isArray(value.items) || !value.coverage || !Array.isArray(value.coverage.reasons)) throw new Error('沿途信息格式暂不可用');
  const items: AlongRoutePoi[] = value.items.slice(0, 20).flatMap(item => {
    if (!item || !finiteCoord(item.coord) || !text(item.name, 128) || !POI_CATEGORIES.includes(item.category) || !['amap','owned'].includes(item.source) || !Number.isFinite(item.distanceToRouteMeters) || item.distanceToRouteMeters < 0 || item.distanceToRouteMeters > 100 || !Array.isArray(item.positions)) return [];
    const positions = item.positions.slice(0, 64).filter(p => p && Number.isInteger(p.legSeq) && p.legSeq >= 1 && Number.isInteger(p.segmentIndex) && p.segmentIndex >= 0 && Number.isFinite(p.offsetMeters) && p.offsetMeters >= 0).map(p => ({legSeq:p.legSeq,segmentIndex:p.segmentIndex,offsetMeters:p.offsetMeters}));
    if (!positions.length) return [];
    return [{ id:text(item.id,128), name:text(item.name,128), category:item.category, typecode:text(item.typecode,32), coord:{lat:item.coord.lat,lng:item.coord.lng}, distanceToRouteMeters:item.distanceToRouteMeters, positions, source:item.source,
      ...(item.source === 'owned' && typeof item.attractionId === 'string' ? {attractionId:text(item.attractionId,64)} : {}),
      ...(typeof item.rating === 'number' && Number.isFinite(item.rating) && item.rating >= 0 && item.rating <= 5 ? {rating:item.rating} : {}),
      ...(text(item.summary,256) ? {summary:text(item.summary,256)} : {}) }];
  });
  const count = (n: number, max=1000) => Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0;
  return {contextId:text(value.contextId,128),geometryRevision:text(value.geometryRevision,128),status:value.status,items,
    coverage:{complete:value.coverage.complete === true,candidateSamples:count(value.coverage.candidateSamples,24),selectedSamples:count(value.coverage.selectedSamples,6),attemptedRequests:count(value.coverage.attemptedRequests,6),succeededRequests:count(value.coverage.succeededRequests,6),failedRequests:count(value.coverage.failedRequests,6),cacheHitSamples:count(value.coverage.cacheHitSamples,6),incompleteLegSeqs:(value.coverage.incompleteLegSeqs ?? []).filter(n=>Number.isInteger(n)&&n>=1).slice(0,128),reasons:value.coverage.reasons.filter(v=>typeof v==='string').slice(0,32)}};
}
export interface AlongPoiState { status:'IDLE'|'LOADING'|'READY'|'PARTIAL'|'UNAVAILABLE'; result:AlongRoutePoiResult|null; message:string }
type Fetcher = (context: Pick<AlongRouteContext,'contextId'|'geometryRevision'>) => Promise<AlongRoutePoiResult>;
/** Bounded process memory is shared between page mounts, never a persisted query cache. */
export class AlongRoutePoiStore {
  private entries = new Map<string,{expires:number;settled:boolean;promise:Promise<AlongRoutePoiResult>}>();
  query(scope:string,context:AlongRouteContext,fetcher:Fetcher,retry=false) {
    const key=JSON.stringify([scope,context.contextId,context.geometryRevision]);
    for(const [id,entry] of this.entries) if(entry.expires<=Date.now()) this.entries.delete(id);
    const existing=this.entries.get(key);if(existing&&(!retry||!existing.settled)) return existing.promise;
    const promise=Promise.resolve().then(()=>fetcher({contextId:context.contextId,geometryRevision:context.geometryRevision})).then(normalizeAlongRouteResult);
    const entry={expires:Date.parse(context.expiresAt),settled:false,promise:promise.then(value=>{entry.settled=true;return value;},error=>{entry.settled=true;throw error;})};
    this.entries.set(key,entry);
    while(this.entries.size>128) this.entries.delete(this.entries.keys().next().value!);
    return entry.promise;
  }
}
const sharedStore = new AlongRoutePoiStore();
export class AlongRoutePoiController {
  state:AlongPoiState={status:'IDLE',result:null,message:''};
  private scope='';private cacheScope='';private context:AlongRouteContext|null=null;private revision=0;private eligible=true;
  constructor(private fetcher:Fetcher,private store=sharedStore){}
  bind(scope:string,context:AlongRouteContext|null|undefined,eligible=true,cacheScope=scope) {
    const key=JSON.stringify([scope,context?.contextId,context?.geometryRevision,context?.expiresAt,eligible,cacheScope]);
    if(key===this.scope)return false;
    this.scope=key;this.cacheScope=cacheScope;this.context=context??null;this.eligible=eligible;this.revision++;
    this.state={status:activeContext(context)&&eligible?'IDLE':'UNAVAILABLE',result:null,message:eligible?'沿途信息暂不可用；主路线仍可使用。':'仅展示当前已采用路线的沿途信息。'};return true;
  }
  retry(){return this.load(true);}
  async load(retry=false) {
    const context=this.context,revision=this.revision;
    if(!this.eligible||!activeContext(context)){this.state={status:'UNAVAILABLE',result:null,message:'沿途查询已过期或缺少在线路线；主路线仍可使用。'};return;}
    if(this.state.result&&!retry)return;
    this.state={status:'LOADING',result:null,message:'正在加载沿途信息…'};
    try {
      const result=await this.store.query(this.cacheScope,context!,this.fetcher,retry);
      if(revision!==this.revision)return;
      if(!activeContext(context)||result.contextId!==context!.contextId||result.geometryRevision!==context!.geometryRevision)throw new Error('沿途信息已过期，当前路线仍可使用。');
      this.state={status:result.status,result,message:result.status==='READY'?'按有限采样取得沿途信息。':result.status==='PARTIAL'?'沿途信息不完整，部分路段或请求未覆盖。':'沿途信息暂不可用；主路线仍可使用。'};
    }catch{if(revision===this.revision)this.state={status:'UNAVAILABLE',result:null,message:'沿途信息暂不可用或已过期；主路线仍可使用。'};}
  }
}

export type AlongPoiSelection = Omit<PointCandidate,'targetStopId'>;
/** Only an explicitly selected name and coordinate become a user fact. */
export function candidateFromAlongPoi(poi:AlongRoutePoi,catalog:Attraction[]):AlongPoiSelection|null {
  const selected=candidateFromPoi({id:'',name:poi.name,coord:poi.coord,source:poi.source==='owned'?'estimate':'amap',...(poi.source==='owned'?{attractionId:poi.attractionId}:{})},catalog,'');
  return selected?{name:selected.name,coord:{...selected.coord},source:selected.source,...(selected.source==='LIBRARY'?{attractionId:selected.attractionId}:{})}:null;
}
export function poiJoinBlockReason(selection:AlongPoiSelection|null,stops:import('../../api/types').RouteStop[]|null|undefined,busy:boolean):string|null {
  if(busy)return '当前操作处理中，请稍后加入。';
  if(!selection)return '地点资料无法作为合法候选加入。';
  if((stops?.filter(s=>s.role==='WAYPOINT').length??0)>=5)return '已达到5个途经点上限，请先调整路线点。';
  if(stops?.some(s=>Math.abs(s.coord.lat-selection.coord.lat)<.000001&&Math.abs(s.coord.lng-selection.coord.lng)<.000001))return '当前路线已有该坐标的地点，请在编辑器核对重复访问与停留。';
  return null;
}
const comparePos = (a:AlongRoutePoi['positions'][number],b:AlongRoutePoi['positions'][number])=>a.legSeq-b.legSeq||a.segmentIndex-b.segmentIndex||a.offsetMeters-b.offsetMeters;
export interface ForegroundPoiEntry {poi:AlongRoutePoi;aheadMeters?:number;passed?:boolean}
export interface ForegroundPoiView {mode:'FORWARD'|'ROUTE_ORDER';message:string;entries:ForegroundPoiEntry[]}
/** This local projection consumes G2's existing fix and never creates or uploads location. */
export function foregroundPois(items:AlongRoutePoi[],legs:TripLeg[]|undefined,fix:LocationSample|null,now:number,tracker?:ForegroundPoiTracker):ForegroundPoiView {
  const ordered=[...items].sort((a,b)=>comparePos([...a.positions].sort(comparePos)[0]!,[...b.positions].sort(comparePos)[0]!)||a.id.localeCompare(b.id));
  const fallback=(message:string):ForegroundPoiView=>({mode:'ROUTE_ORDER',message,entries:ordered.map(poi=>({poi}))});
  const unreliable=(message:string)=>{tracker?.reset();return fallback(message);};
  if(!canSelectLocation(fix,now))return unreliable('无新鲜精确位置，按路线顺序展示；不估算前方距离。');
  if(!legs?.length||legs.some(l=>l.source!=='amap'||l.noMovement||l.geometryQuality!=='FULL'||l.gaps?.length||!l.geometrySegments?.length))return unreliable('路线存在缺口或无可靠连续距离，按路线顺序展示。');
  const meters=(a:Coord,b:Coord)=>Math.hypot((b.lng-a.lng)*Math.cos((a.lat+b.lat)*Math.PI/360)*111195,(b.lat-a.lat)*111195);
  const bases=new Map<string,number>(),projections:{distance:number;progress:number;position:AlongRoutePoi['positions'][number]}[]=[];let total=0,points=0,previous:Coord|undefined;
  for(const l of [...legs].sort((a,b)=>a.seq-b.seq))for(let s=0;s<l.geometrySegments!.length;s++){
    const line=l.geometrySegments![s]!.points;points+=line.length;if(line.length<2||line.length>4096||points>16384||line.some(p=>!finiteCoord(p)))return unreliable('路线几何暂不能可靠定位，按路线顺序展示。');
    if(previous&&meters(previous,line[0]!)>5)return unreliable('路线片段间不连续，按路线顺序展示，不跨缺口估算距离。');previous=line[line.length-1];
    bases.set(l.seq+':'+s,total);
    for(let i=1;i<line.length;i++){
      const a=line[i-1]!,b=line[i]!,length=meters(a,b);if(!length)continue;
      const scale=Math.cos(fix!.lat*Math.PI/180)*111195,dx=(b.lng-a.lng)*scale,dy=(b.lat-a.lat)*111195,px=(fix!.lng-a.lng)*scale,py=(fix!.lat-a.lat)*111195;
      const t=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy)));projections.push({distance:Math.hypot(px-t*dx,py-t*dy),progress:total+t*length,position:{legSeq:l.seq,segmentIndex:s,offsetMeters:total-bases.get(l.seq+':'+s)!+t*length}});total+=length;
    }
  }
  projections.sort((a,b)=>a.distance-b.distance);const nearest=projections[0];
  if(!nearest||nearest.distance>100)return unreliable('当前位置未可靠匹配路线，按路线顺序展示。');
  if(projections.some(p=>p.distance<=nearest.distance+15&&Math.abs(p.progress-nearest.progress)>120))return unreliable('路线自交或折返，前方位置有歧义，按路线顺序展示。');
  const continuity=tracker?.inspectUnique(nearest.position,nearest.progress,fix!,now,legs.find(leg=>leg.seq===nearest.position.legSeq)?.mode);if(continuity)return fallback(continuity);
  const entries=ordered.map<ForegroundPoiEntry>(poi=>{
    const offsets=poi.positions.flatMap(p=>bases.has(p.legSeq+':'+p.segmentIndex)?[bases.get(p.legSeq+':'+p.segmentIndex)!+p.offsetMeters-nearest.progress]:[]).sort((a,b)=>a-b);
    const next=offsets.find(n=>n>=-5);return {poi,...(next!==undefined?{aheadMeters:Math.max(0,next),passed:false}:offsets.length?{passed:true}:{})};
  }).sort((a,b)=>Number(!!a.passed)-Number(!!b.passed)||(a.aheadMeters??Infinity)-(b.aheadMeters??Infinity));
  return {mode:'FORWARD',message:'按当前有效位置和真实路线投影排序；沿线距离仅供参考。',entries};
}
export function clusterAlongPois(items:AlongRoutePoi[],zoom:number):AlongRoutePoi[][] {
  if(zoom>13)return items.map(item=>[item]);
  const cells=new Map<string,AlongRoutePoi[]>(),size=.008*Math.pow(2,13-zoom);
  for(const item of items){const key=Math.floor(item.coord.lng/size)+':'+Math.floor(item.coord.lat/size);const group=cells.get(key)??[];group.push(item);cells.set(key,group);}
  return [...cells.values()];
}

/** The cross-page intent contains only one user-selected projection and its target draft identity. */
let draftIntent:{selection:AlongPoiSelection;userId:string;prefId:string}|null=null;
export function rememberPoiDraftIntent(selection:AlongPoiSelection,userId:string,prefId:string) {
  draftIntent={selection:{name:selection.name,coord:{...selection.coord},source:selection.source,...(selection.source==='LIBRARY'?{attractionId:selection.attractionId}:{})},userId,prefId};
}
export function takePoiDraftIntent(userId:string,prefId:string):AlongPoiSelection|null {
  const intent=draftIntent;draftIntent=null;
  return intent&&intent.userId===userId&&intent.prefId===prefId?intent.selection:null;
}


/** Server revisions use counter:digest. Only same-context references can be compared. */
export function newerAlongContext(current:AlongRouteContext|undefined,next:AlongRouteContext|undefined):AlongRouteContext|undefined {
  if(!current)return next;if(!next||current.contextId!==next.contextId)return current;
  const counter=(value:string)=>/^\d+:/.test(value)?Number(value.split(':',1)[0]):0;
  return counter(next.geometryRevision)>counter(current.geometryRevision)?next:current;
}




export interface TrustedRouteMatch {position:AlongRoutePoi['positions'][number];progressMeters:number;elapsedMillis:number}
/** One recent unique route match, never native coordinates, visits, tracks or persisted state. */
export class ForegroundPoiTracker {
  #binding='';#owners=new WeakMap<TripLeg[],number>();#nextOwner=0;#owner=0;#expires=0;#eligible=false;
  #previous:TrustedRouteMatch|null=null;
  #decision:{elapsedMillis:number;reason:string|null}|null=null;
  get previous():TrustedRouteMatch|null{return this.#previous?{...this.#previous,position:{...this.#previous.position}}:null;}
  reset(){this.#previous=null;this.#decision=null;}
  #geometryOwner(legs:TripLeg[]|undefined){if(!legs)return 0;let owner=this.#owners.get(legs);if(owner===undefined){owner=++this.#nextOwner;this.#owners.set(legs,owner);}return owner;}
  bind(scope:string,context:AlongRouteContext|null|undefined,legs:TripLeg[]|undefined,enabled=true) {
    const binding=JSON.stringify([scope,context?.contextId,context?.geometryRevision,context?.expiresAt,enabled]);
    const owner=this.#geometryOwner(legs);if(binding!==this.#binding||owner!==this.#owner)this.reset();
    this.#binding=binding;this.#owner=owner;this.#expires=context?Date.parse(context.expiresAt):0;
    this.#eligible=enabled&&!!legs?.length&&this.#expires>Date.now();if(!this.#eligible)this.reset();
  }
  sort(items:AlongRoutePoi[],legs:TripLeg[]|undefined,fix:LocationSample|null,now:number):ForegroundPoiView {
    const owner=this.#geometryOwner(legs);if(owner!==this.#owner){this.reset();this.#owner=owner;}
    if(!this.#eligible||this.#expires<=Date.now()){this.reset();return {...foregroundPois(items,legs,null,now),message:'缺少在线路线或有效位置，按路线顺序展示。'};}
    return foregroundPois(items,legs,fix,now,this);
  }
  inspectUnique(position:AlongRoutePoi['positions'][number],progressMeters:number,fix:LocationSample,now:number,mode?:TripLeg['mode']):string|null {
    if(this.#previous&&now-this.#previous.elapsedMillis>30000)this.reset();
    const elapsed=fix.elapsedMillis;
    if(this.#decision&&elapsed<this.#decision.elapsedMillis)return '位置时间不一致，按路线顺序展示。';
    if(this.#decision?.elapsedMillis===elapsed){
      if(!this.#decision.reason&&this.#previous&&Math.abs(progressMeters-this.#previous.progressMeters)>1)this.#decision={elapsedMillis:elapsed,reason:'同一位置时间的路线匹配不一致，按路线顺序展示。'};
      return this.#decision.reason;
    }
    let reason:string|null=null;
    if(this.#previous){
      const delta=progressMeters-this.#previous.progressMeters,seconds=(elapsed-this.#previous.elapsedMillis)/1000;
      const maxSpeed={WALK:5,BIKE:20,BUS:50,DRIVE:65,TAXI:65}[mode??'DRIVE']??65;
      if(delta< -Math.max(60,fix.accuracyMeters*2))reason='位置出现明显反向变化，按路线顺序展示。';
      else if(delta>200+Math.max(0,seconds)*maxSpeed+fix.accuracyMeters*2)reason='位置变化较大，暂按路线顺序展示。';
    }
    this.#decision={elapsedMillis:elapsed,reason};
    if(!reason)this.#previous={position:{...position},progressMeters,elapsedMillis:elapsed};
    return reason;
  }
}

