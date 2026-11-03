import { useEffect, useMemo, useState } from 'react';
import type { RouteSelection, TripLeg } from '../../api/types';
import { queryRouteGeometry } from '../../api/endpoints';
import { mergeRouteGeometry, repairRouteGeometry, routeQueryCalendar } from './route-repair';
import type { RouteRepairResult } from './route-repair';

interface GeometrySession {key:string;sequences:Set<number>;results:Record<number,RouteRepairResult>}
// A single active plan cache survives page remounts; account/receipt changes discard it. Memory only.
let cachedSession: GeometrySession = {key:'',sequences:new Set(),results:{}};

/** Response geometry lives only in React memory. The active plan and its receipt remain the execution basis. */
export function useRouteGeometry(legs: TripLeg[] | undefined, sessionKey: string, options: {enabled: boolean}) {
  const [state,setState] = useState<{key:string;results:Record<number,RouteRepairResult>}>({key:'',results:{}});
  const [running,setRunning] = useState(false);
  if (cachedSession.key !== sessionKey) cachedSession = {key:sessionKey,sequences:new Set(),results:{}};
  const session = cachedSession;
  useEffect(() => {
    const controller = new AbortController();
    setState(current=>current.key === sessionKey ? current : {key:sessionKey,results:session.results});
    if (!options.enabled || !legs?.length) { setRunning(false);return () => controller.abort(); }
    setRunning(true);
    // Defer work to the microtask so React StrictMode's discarded first mount sends no request.
    void Promise.resolve().then(async () => {
      if (controller.signal.aborted) return;
      await repairRouteGeometry(legs.filter(leg=>!session.sequences.has(leg.seq)), (leg,signal) => {
        session.sequences.add(leg.seq);
        return queryRouteGeometry({from:leg.from.coord,to:leg.to.coord,mode:leg.mode,strategy:'normal',alternatives:3,...routeQueryCalendar(leg)}, {signal});
      },
        (seq,result) => {
          session.results = {...session.results,[seq]:result};
          setState(current => current.key === sessionKey ? {key:sessionKey,results:session.results} : current);
        },controller.signal);
      if (!controller.signal.aborted) setRunning(false);
    });
    return () => controller.abort();
  }, [legs,sessionKey,options.enabled]);
  const results = state.key === sessionKey ? state.results : session.results;
  const currentResults = useMemo(()=>legs?.map(leg=>{
    const result=results[leg.seq];
    return result?.quote ? mergeRouteGeometry(leg,result.quote) : result ? {...result,leg:{...leg,degradationReason:result.leg.degradationReason}} : undefined;
  }),[legs,results]);
  const displayLegs = useMemo(() => legs?.map((leg,index) => currentResults?.[index]?.leg ?? leg),[legs,currentResults]);
  const changedLegSeqs = (currentResults ?? []).filter(result => result?.kind === 'changed').map(result => result!.leg.seq);
  const quoteRef = (result:RouteRepairResult | undefined):RouteSelection[]=>result?.kind !== 'failed' && result?.quote?.source === 'amap' && result.quote.routeId ? [{legSeq:result.leg.seq,routeId:result.quote.routeId}] : [];
  const routeSelections = useMemo(()=>(currentResults ?? []).flatMap(result=>result?.autoEligible === false ? [] : quoteRef(result)),[currentResults]);
  const manualRouteSelections = useMemo(()=>(currentResults ?? []).flatMap(result=>result?.kind === 'changed' ? quoteRef(result) : []),[currentResults]);
  const protectedLegSeqs = (currentResults ?? []).filter(result=>result?.kind === 'changed' && result.autoEligible === false).map(result=>result!.leg.seq);
  return {legs:displayLegs,changedLegSeqs,routeSelections,manualRouteSelections,protectedLegSeqs,running};
}
