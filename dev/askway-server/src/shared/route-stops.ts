/** User choices only; this module has no database, provider, or planner dependency. */
import { z } from 'zod';
import type { Attraction, Coord, Preference, RoutePoint, RouteStop } from './types.js';
import { WAYPOINT_MODES } from './types.js';
import { AppError, ErrorCode } from './errors.js';

export function sameStopCoord(a: Coord, b: Coord): boolean {
  return Math.abs(a.lat-b.lat)<0.000001 && Math.abs(a.lng-b.lng)<0.000001;
}
export const routeStopSchema = z.object({
  stopId:z.string().trim().min(1).max(64),
  role:z.enum(['ORIGIN','WAYPOINT','DESTINATION']),
  name:z.string().trim().min(1).max(64),
  coord:z.object({lat:z.number().finite().min(-90).max(90),lng:z.number().finite().min(-180).max(180)}),
  system:z.literal('GCJ02'),source:z.enum(['LIBRARY','POI_SEARCH','MAP_PICK','MY_LOCATION','USER_TEXT']),
  verified:z.literal(false).default(false),attractionId:z.string().trim().min(1).max(128).optional(),
  stayMinutes:z.number().int().min(0).max(1440).default(0),note:z.string().trim().max(256).optional(),
}).superRefine((s,ctx)=>{
  if((s.source==='LIBRARY')!==!!s.attractionId)ctx.addIssue({code:'custom',path:['attractionId'],message:'库内点必须引用真实景点；库外点不能携带 attractionId'});
});
export const waypointModeSchema = z.enum(WAYPOINT_MODES);
export const routeStopsSchema=z.array(routeStopSchema).min(2).max(7).superRefine((rows,ctx)=>{
  const ids=new Set<string>();
  rows.forEach((s,i)=>{
    const role=i===0?'ORIGIN':i===rows.length-1?'DESTINATION':'WAYPOINT';
    if(s.role!==role)ctx.addIssue({code:'custom',path:[i,'role'],message:'起点、途经点、终点角色必须与数组顺序一致'});
    if(ids.has(s.stopId))ctx.addIssue({code:'custom',path:[i,'stopId'],message:'stopId 不能重复'});
    ids.add(s.stopId);
    for(let j=0;j<i;j++)if(sameStopCoord(s.coord,rows[j]!.coord)&&s.stayMinutes===rows[j]!.stayMinutes&&(s.note??'')===(rows[j]!.note??''))
      ctx.addIssue({code:'custom',path:[i,'coord'],message:'重复坐标且停留语义相同，请确认后显式删除重复点'});
  });
  if(rows[0]&&rows.at(-1)&&sameStopCoord(rows[0].coord,rows.at(-1)!.coord))ctx.addIssue({code:'custom',path:[rows.length-1,'coord'],message:'新路线起点与终点不能同址'});
});
/** Rebuild the projection instead of retaining unknown supplier properties. */
export function normalizeRouteStops(value: unknown, facts?: Attraction[]): RouteStop[] {
  const parsed=routeStopsSchema.safeParse(value);
  if(!parsed.success)throw new AppError(ErrorCode.VALIDATION_FAILED,parsed.error.issues.map(i=>`routeStops.${i.path.join('.')}: ${i.message}`).join('; '));
  if(facts)for(const s of parsed.data)if(s.source==='LIBRARY'){
    const fact=facts.find(a=>a.attractionId===s.attractionId);
    if(!fact||!sameStopCoord(s.coord,{lat:fact.lat,lng:fact.lng}))throw new AppError(ErrorCode.VALIDATION_FAILED,'routeStops.attractionId: 库内身份或坐标与景点目录不一致');
  }
  return parsed.data;
}
export function routeStopPoint(s: RouteStop): RoutePoint {
  return {name:s.name,coord:{lat:s.coord.lat,lng:s.coord.lng},stopId:s.stopId,...(s.attractionId?{attractionId:s.attractionId}:{})};
}
export function preferenceStops(pref: Preference, facts?: Attraction[]): RouteStop[] | undefined {
  if(pref.waypointMode !== undefined && !waypointModeSchema.safeParse(pref.waypointMode).success)throw new AppError(ErrorCode.VALIDATION_FAILED,'waypointMode: 未知途经模式，请使用 MANUAL/AUTO/MIXED');
  if(!pref.routeStops)return undefined;
  const stops=normalizeRouteStops(pref.routeStops,facts);
  if(pref.origin!==stops[0]!.name||pref.destination!==stops.at(-1)!.name)throw new AppError(ErrorCode.VALIDATION_FAILED,'routeStops: 起终点与兼容字段冲突');
  return stops;
}
