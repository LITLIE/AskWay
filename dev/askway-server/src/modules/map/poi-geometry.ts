/** Bounded real-segment sampling and metre-based projection; never joins missing roads. */
import {createHash} from 'node:crypto';
import type {Coord,Journey,TripLeg} from '../../shared/types.js';
import type {AlongRouteCandidate,AlongRoutePoi,PoiCategory,PoiReason,RoutePosition} from './along-route-types.js';
import {haversineMeters} from './geo.js';
export type AlongRouteJourney=Partial<Journey>&{legs?:TripLeg[]};
interface Segment {legSeq:number;segmentIndex:number;points:Coord[];lengths:number[];length:number;count:number}
export interface AlongRouteGeometry {segments:Segment[];samples:Array<RoutePosition&{coord:Coord;positions:RoutePosition[]}>;candidateSamples:number;incompleteLegSeqs:number[];reasons:PoiReason[];digest:string}
const R=6371000,RAD=Math.PI/180;
export function validPoiCoord(c:unknown):c is Coord {const p=c as Coord;return Boolean(p)&&typeof p==='object'&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;}
function indexes(n:number,max:number):number[]{const k=Math.min(n,max);return k<=1?(k?[0]:[]):Array.from({length:k},(_,i)=>Math.round(i*(n-1)/(k-1)));}
function goodSegment(s:unknown):s is {points:Coord[]} {const p=(s as {points?:Coord[]})?.points;return Array.isArray(p)&&p.length>=2&&p.length<=4096&&p.every(validPoiCoord)&&p.some(c=>c.lat!==p[0]!.lat||c.lng!==p[0]!.lng);}
const wrap=(d:number)=>((d+540)%360)-180;
function coordinateAt(s:Segment,offset:number):Coord {if(offset<=0)return {...s.points[0]!};if(offset>=s.length)return {...s.points.at(-1)!};let distance=0;for(let i=1;i<s.points.length;i++){const length=s.lengths[i-1]!;if(!length)continue;if(offset<=distance+length||i===s.points.length-1){const t=Math.min(1,Math.max(0,(offset-distance)/length));const a=s.points[i-1]!,b=s.points[i]!;return {lat:a.lat+(b.lat-a.lat)*t,lng:wrap(a.lng+wrap(b.lng-a.lng)*t)};}distance+=length;}return {...s.points.at(-1)!};}
export function buildAlongRouteGeometry(journey:AlongRouteJourney):AlongRouteGeometry {
 const segments:Segment[]=[],logical:Array<RoutePosition&{coord:Coord}>=[],reasons=new Set<PoiReason>(),incomplete=new Set<number>();let points=0;
 const legs=Array.isArray(journey.legs)?journey.legs:[];
 if(legs.length>128){return {segments:[],samples:[],candidateSamples:0,incompleteLegSeqs:legs.slice(0,128).map(l=>l.seq),reasons:['INVALID_GEOMETRY'],digest:'invalid'};}
 for(const leg of [...legs].sort((a,b)=>a.seq-b.seq)){
  const raw=leg.geometrySegments;
  if(leg.noMovement||leg.degradationReason==='OFFLINE_GEOMETRY'||leg.source!=='amap'||!['FULL','PARTIAL'].includes(leg.geometryQuality??'')){incomplete.add(leg.seq);reasons.add('NO_GEOMETRY');continue;}
  if(!Array.isArray(raw)||!raw.length||leg.geometryQuality==='FULL'&&(raw.length>128||points+raw.reduce((sum,s)=>sum+(Array.isArray(s?.points)?s.points.length:0),0)>16384||raw.some(s=>!goodSegment(s))||Boolean(leg.gaps?.length))){incomplete.add(leg.seq);reasons.add('INVALID_GEOMETRY');continue;}
  if(raw.length>128){incomplete.add(leg.seq);reasons.add('INVALID_GEOMETRY');}
  const selected:Segment[]=[];
  raw.slice(0,128).forEach((s,segmentIndex)=>{
   if(!goodSegment(s)||points+s.points.length>16384){incomplete.add(leg.seq);reasons.add('INVALID_GEOMETRY');return;}
   points+=s.points.length;const lengths=s.points.slice(1).map((p,i)=>haversineMeters(s.points[i]!,p));const length=lengths.reduce((a,b)=>a+b,0);
   const count=Math.floor(length/400)+1+(length%400>1e-7?1:0);selected.push({legSeq:leg.seq,segmentIndex,points:s.points.map(p=>({...p})),lengths,length,count});
  });
  if(leg.geometryQuality==='PARTIAL'){reasons.add('PARTIAL_GEOMETRY');incomplete.add(leg.seq);}
  if(!selected.length){reasons.add('NO_GEOMETRY');incomplete.add(leg.seq);continue;}
  segments.push(...selected);const total=selected.reduce((n,s)=>n+s.count,0);if(total>8){reasons.add('SAMPLE_LIMIT');incomplete.add(leg.seq);}
  for(const idx of indexes(total,8)){let cursor=idx;for(const s of selected){if(cursor>=s.count){cursor-=s.count;continue;}const offsetMeters=Math.min(cursor*400,s.length);logical.push({legSeq:s.legSeq,segmentIndex:s.segmentIndex,offsetMeters,coord:coordinateAt(s,offsetMeters)});break;}}
 }
 if(logical.length>24){reasons.add('SAMPLE_LIMIT');logical.forEach(s=>incomplete.add(s.legSeq));}
 const candidates=indexes(logical.length,24).map(i=>logical[i]!);
 if(candidates.length>6){reasons.add('SAMPLE_LIMIT');candidates.forEach(s=>incomplete.add(s.legSeq));}
 const selected=indexes(candidates.length,6).map(i=>candidates[i]!);
 const samples=selected.filter((s,i)=>selected.findIndex(o=>o.coord.lat===s.coord.lat&&o.coord.lng===s.coord.lng)===i).map(s=>({...s,
  positions:candidates.filter(o=>o.coord.lat===s.coord.lat&&o.coord.lng===s.coord.lng).map(o=>({legSeq:o.legSeq,segmentIndex:o.segmentIndex,offsetMeters:o.offsetMeters})),
 }));
 if(!segments.length&&!reasons.size)reasons.add('NO_GEOMETRY');
 const digest=createHash('sha256').update(JSON.stringify(segments.map(s=>[s.legSeq,s.segmentIndex,s.points]))).digest('hex');
 return {segments,samples,candidateSamples:candidates.length,incompleteLegSeqs:[...incomplete].sort((a,b)=>a-b),reasons:[...reasons].sort(),digest};
}
function projection(p:Coord,a:Coord,b:Coord):{distance:number;t:number}{
 const cos=Math.cos((a.lat+b.lat)/2*RAD),x=wrap(b.lng-a.lng)*RAD*R*cos,y=(b.lat-a.lat)*RAD*R,px=wrap(p.lng-a.lng)*RAD*R*cos,py=(p.lat-a.lat)*RAD*R;
 const size=x*x+y*y,t=size?Math.max(0,Math.min(1,(px*x+py*y)/size)):0;
 return {distance:t===0?haversineMeters(p,a):t===1?haversineMeters(p,b):Math.hypot(px-t*x,py-t*y),t};
}
export function categoryForType(typecode:string):PoiCategory|undefined {const codes=typecode.split(/[|;,]/);if(codes.some(c=>/^1101/.test(c)))return 'PARK';if(codes.some(c=>/^061|^060/.test(c)))return 'SHOPPING';if(codes.some(c=>/^050/.test(c)))return 'FOOD';if(codes.some(c=>/^110/.test(c)))return 'SCENIC';return undefined;}
const nameText=(s:string)=>s.trim().replace(/\s+/g,' ');
export function filterAlongRoutePois(candidates:AlongRouteCandidate[],geometry:AlongRouteGeometry,journey:AlongRouteJourney):{items:AlongRoutePoi[];reasons:PoiReason[]} {
 const anchors=[...(journey.routeStops??[]),...(journey.origin?[journey.origin]:[]),...(journey.destination?[journey.destination]:[]),...(journey.legs??[]).flatMap(l=>[l.from,l.to])].filter(p=>validPoiCoord(p?.coord));
 const identities=new Set((journey.activities??[]).map(a=>a.attractionId).concat(anchors.flatMap(a=>a.attractionId?[a.attractionId]:[])));
 const rows:AlongRoutePoi[]=[];
 for(const c of candidates){
  if(!c||typeof c.name!=='string'||!c.name.trim()||!validPoiCoord(c.coord)||typeof c.typecode!=='string')continue;
  const category=categoryForType(c.typecode);if(!category)continue;
  if(c.source==='owned'&&c.attractionId&&identities.has(c.attractionId)||anchors.some(a=>haversineMeters(a.coord,c.coord)<=30))continue;
  const positions:RoutePosition[]=[];let closest=Infinity;
  for(const s of geometry.segments){
   const hits:Array<{distance:number;offsetMeters:number}>=[];let offset=0;
   for(let i=1;i<s.points.length;i++){const length=s.lengths[i-1]!;if(length){const hit=projection(c.coord,s.points[i-1]!,s.points[i]!);closest=Math.min(closest,hit.distance);hits.push({distance:hit.distance,offsetMeters:offset+hit.t*length});}offset+=length;}
   // Consecutive short edges describe one passage. Keep local minima, including distinct crossings.
   for(let i=0;i<hits.length;i++){const hit=hits[i]!;
    if(hit.distance>100+1e-6||hit.distance>(hits[i-1]?.distance??Infinity)+1e-6||hit.distance>(hits[i+1]?.distance??Infinity)+1e-6)continue;
    const at={legSeq:s.legSeq,segmentIndex:s.segmentIndex,offsetMeters:hit.offsetMeters};
    const previous=positions.at(-1);
    if(!previous||previous.legSeq!==at.legSeq||previous.segmentIndex!==at.segmentIndex||Math.abs(previous.offsetMeters-at.offsetMeters)>=.01)positions.push(at);
   }
  }
  const boundedPositions=indexes(positions.length,64).map(i=>positions[i]!);
  if(!positions.length||closest>100+1e-6)continue;
  rows.push({id:typeof c.id==='string'?c.id:'',name:nameText(c.name).slice(0,128),typecode:c.typecode.slice(0,128),coord:{...c.coord},category,distanceToRouteMeters:Math.round(closest*1000)/1000,positions:boundedPositions,source:c.source==='owned'?'owned':'amap',...(c.source==='owned'&&c.attractionId?{attractionId:c.attractionId}:{}),...(typeof c.rating==='number'&&Number.isFinite(c.rating)&&c.rating>0&&c.rating<=5?{rating:c.rating}:{}),...(typeof c.summary==='string'&&c.summary.trim()?{summary:c.summary.trim().slice(0,256)}:{})});
 }
 const order=(a:AlongRoutePoi,b:AlongRoutePoi)=>a.positions[0]!.legSeq-b.positions[0]!.legSeq||a.positions[0]!.segmentIndex-b.positions[0]!.segmentIndex||a.positions[0]!.offsetMeters-b.positions[0]!.offsetMeters||a.distanceToRouteMeters-b.distanceToRouteMeters||a.name.localeCompare(b.name)||a.typecode.localeCompare(b.typecode)||a.coord.lat-b.coord.lat||a.coord.lng-b.coord.lng||a.id.localeCompare(b.id);
 rows.sort(order);const unique:AlongRoutePoi[]=[];
 for(const row of rows){const other=unique.find(u=>u.name===row.name||haversineMeters(u.coord,row.coord)<=30);if(other){if(haversineMeters(other.coord,row.coord)<=.01)for(const position of row.positions)if(other.positions.length<64&&!other.positions.some(p=>p.legSeq===position.legSeq&&p.segmentIndex===position.segmentIndex&&Math.abs(p.offsetMeters-position.offsetMeters)<.01))other.positions.push(position);continue;}unique.push(row);}
 const counts=new Map<PoiCategory,number>(),items:AlongRoutePoi[]=[];let limited=false;
 for(const row of unique){if((counts.get(row.category)??0)>=8||items.length>=20){limited=true;continue;}counts.set(row.category,(counts.get(row.category)??0)+1);items.push(row);}
 return {items,reasons:limited?['RESULT_LIMIT']:[]};
}
