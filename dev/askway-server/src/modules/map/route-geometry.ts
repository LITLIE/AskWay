import { haversineMeters, parseAmapLocation } from './geo.js';
import type { Coord, GeometryGapReason, GeometryQuality, RouteGeometryGap, RouteGeometrySegment } from '../../shared/types.js';

export interface GeometryPiece { polyline?: unknown; distance?: unknown; stepIndex?: number; reason?: GeometryGapReason }
export interface SegmentedGeometry {geometryQuality:GeometryQuality;geometrySegments:RouteGeometrySegment[];gaps:RouteGeometryGap[];polyline?:string}
const JOIN_TOLERANCE_METERS=2;
function zero(value: unknown): boolean {
  return (typeof value==='number' || typeof value==='string' && /^\d+(?:\.\d+)?$/.test(value.trim())) && Number(value)===0;
}
function polylineText(value: unknown): string {
  if(typeof value==='string')return value.trim();
  if(value && typeof value==='object' && !Array.isArray(value)) {
    const nested=(value as {polyline?:unknown}).polyline;
    if(typeof nested==='string')return nested.trim();
  }
  return '';
}
type Atom={points:Coord[];stepIndex:number}|{reason:GeometryGapReason;stepIndex:number;anchor?:Coord};
function same(a:Coord,b:Coord):boolean{return a.lat===b.lat && a.lng===b.lng;}

/** Invalid tokens split runs. No surviving points are joined across an invalid token. */
export function segmentRouteGeometry(pieces:GeometryPiece[],bounds?:{from:Coord;to:Coord}):SegmentedGeometry {
  const atoms:Atom[]=[];
  pieces.forEach((piece,index)=>{
    const stepIndex=piece.stepIndex ?? index,value=polylineText(piece.polyline);
    if(!value && zero(piece.distance))return;
    if(!value){atoms.push({reason:piece.reason ?? 'MISSING_POLYLINE',stepIndex});return;}
    let run:Coord[]=[];
    const flush=()=>{
      if(run.length>=2 && run.some(point=>!same(point,run[0]!)))atoms.push({points:run,stepIndex});
      else if(run.length && !zero(piece.distance))atoms.push({reason:'INSUFFICIENT_POINTS',anchor:run[0],stepIndex});
      run=[];
    };
    for(const token of value.split(';')){
      const point=parseAmapLocation(token.trim());
      if(point)run.push(point);
      else{flush();atoms.push({reason:'INVALID_COORDINATE',stepIndex});}
    }
    flush();
  });
  if(!atoms.length && !pieces.length)atoms.push({reason:'MISSING_POLYLINE',stepIndex:0});
  const geometrySegments:RouteGeometrySegment[]=[],gaps:RouteGeometryGap[]=[];
  let anchor=bounds?.from;
  let pending:{reason:GeometryGapReason;stepIndex:number}[]=[];
  let hasMissing=false;
  function flushGaps(next:Coord|undefined):void {
    if(pending.length){
      hasMissing=true;
      const start=anchor ?? next;
      if(start && next)for(const gap of pending)gaps.push({from:start,to:next,reason:gap.reason,...(gap.stepIndex>=0 ? {stepIndex:gap.stepIndex} : {})});
      pending=[];
    }
  }
  for(const atom of atoms){
    if('reason' in atom){
      pending.push({reason:atom.reason,stepIndex:atom.stepIndex});
      if(atom.anchor){flushGaps(atom.anchor);anchor=atom.anchor;}
      continue;
    }
    const first=atom.points[0]!;
    if(pending.length)flushGaps(first);
    else if(anchor && haversineMeters(anchor,first)>JOIN_TOLERANCE_METERS){
      gaps.push({from:anchor,to:first,reason:'DISCONNECTED_STEPS',...(geometrySegments.length ? {stepIndex:atom.stepIndex} : {})});
    }
    geometrySegments.push({points:atom.points,stepIndexes:atom.stepIndex>=0 ? [atom.stepIndex] : []});anchor=atom.points.at(-1)!;
  }
  if(pending.length)flushGaps(bounds?.to ?? anchor);
  else if(bounds && anchor && geometrySegments.length && haversineMeters(anchor,bounds.to)>JOIN_TOLERANCE_METERS){
    gaps.push({from:anchor,to:bounds.to,reason:'DISCONNECTED_STEPS'});
  }
  const geometryQuality:GeometryQuality=!geometrySegments.length ? 'NONE' : gaps.length || hasMissing ? 'PARTIAL' : 'FULL';
  // Compatibility text exists only when all original boundaries are literally equal.
  const connected=geometrySegments.every((segment,index)=>index===0 || same(geometrySegments[index-1]!.points.at(-1)!,segment.points[0]!));
  const polyline=geometryQuality==='FULL' && connected ? geometrySegments.flatMap(segment=>segment.points).map(point=>`${point.lng},${point.lat}`).join(';') : undefined;
  return {geometryQuality,geometrySegments,gaps,...(polyline ? {polyline} : {})};
}
export function joinRouteGeometry(pieces:GeometryPiece[]):string|undefined {return segmentRouteGeometry(pieces).polyline;}
