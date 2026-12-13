/** Partition library visits between immutable user anchors; never sort the anchor array. */
import type { Attraction, Preference, RoutePoint, RouteStop } from '../../shared/types.js';
import { preferenceStops, routeStopPoint, sameStopCoord } from '../../shared/route-stops.js';
import { haversineMeters } from '../map/geo.js';

export interface VisitTarget { point: RoutePoint; attraction?: Attraction; stop?: RouteStop; stageIndex?: number }
export function visitTargets(pref: Preference, spots: Attraction[], destination: RoutePoint): VisitTarget[] {
  const stops=preferenceStops(pref);
  if(!stops)return [...spots.map(a=>({point:{name:a.name,attractionId:a.attractionId,coord:{lat:a.lat,lng:a.lng}},attraction:a})),{point:destination}];
  const stages:Attraction[][]=Array.from({length:stops.length-1},()=>[]);
  for(const a of spots){
    const coord={lat:a.lat,lng:a.lng},anchor=stops.findIndex(s=>sameStopCoord(s.coord,coord));
    let stage=anchor>=0?Math.max(0,anchor-1):0,best=Infinity;
    if(anchor<0)for(let i=0;i<stages.length;i++){
      const detour=haversineMeters(stops[i]!.coord,coord)+haversineMeters(coord,stops[i+1]!.coord)-haversineMeters(stops[i]!.coord,stops[i+1]!.coord);
      if(detour<best){best=detour;stage=i;}
    }
    stages[stage]!.push(a);
  }
  return stages.flatMap((visits,i)=>{
    const start=stops[i]!,end=stops[i+1]!;
    const first=visits.filter(a=>i===0&&sameStopCoord({lat:a.lat,lng:a.lng},start.coord));
    const last=visits.filter(a=>!first.includes(a)&&sameStopCoord({lat:a.lat,lng:a.lng},end.coord));
    return [...first,...visits.filter(a=>!first.includes(a)&&!last.includes(a)),...last].map(a=>({
      point:{name:a.name,attractionId:a.attractionId,coord:{lat:a.lat,lng:a.lng}},attraction:a,stageIndex:i,
    } as VisitTarget)).concat([{point:routeStopPoint(end),stop:end,stageIndex:i}]);
  });
}
