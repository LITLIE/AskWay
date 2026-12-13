/** Pure estimate: importing the planner must not initialize database or environment configuration. */
import type { Coord, TravelMode } from '../../shared/types.js';
import type { RouteEstimate } from './provider.js';
import { haversineMeters } from './geo.js';
const SPEED_KMH:Record<TravelMode,number>={WALK:5,BIKE:15,BUS:20,DRIVE:30,TAXI:30};
export function estimateRoute(from:Coord,to:Coord,mode:TravelMode):RouteEstimate {
  const meters=Math.round(haversineMeters(from,to)*1.3);
  return {seconds:Math.round(meters/(SPEED_KMH[mode]*1000/3600)),meters,mode,source:'estimate',
    geometryQuality:'NONE',geometrySegments:[],gaps:[],alternatives:[],degradationReason:'UNCONFIGURED',
    fallbackReason:'使用本地估算（直线距离×绕行系数×经验速度），非实时路况',
    ...(['DRIVE','TAXI'].includes(mode) ? {fare:{state:'UNKNOWN' as const,scope:'PER_GROUP' as const,source:'estimate' as const}} : {})};
}
