import { useEffect, useRef, useState } from 'react';
import type { AlongRouteContext } from '../../api/types';
import { queryAlongRoutePois } from '../../api/endpoints';
import { AlongRoutePoiController } from './along-route-state';

/** Loading does not hold the planning workflow and stays shared across page remounts. */
export function useAlongRoutePois(scopeKey:string,context:AlongRouteContext|null|undefined,enabled=true,accountScope=scopeKey) {
  const ref=useRef<AlongRoutePoiController|null>(null);
  if(!ref.current)ref.current=new AlongRoutePoiController(queryAlongRoutePois);
  const controller=ref.current;
  controller.bind(scopeKey,context,enabled,accountScope);
  const [,redraw]=useState(0);
  useEffect(()=>{
    let active=true;
    // StrictMode's discarded render does not start a request.
    void Promise.resolve().then(async()=>{
      if(!active)return;
      const task=controller.load();if(active)redraw(n=>n+1);
      await task;if(active)redraw(n=>n+1);
    });
    return()=>{active=false;};
  },[controller,scopeKey,context?.contextId,context?.geometryRevision,context?.expiresAt,enabled,accountScope]);
  useEffect(()=>{
    if(!context)return;
    const delay=Date.parse(context.expiresAt)-Date.now();
    if(delay<=0)return;
    const timer=setTimeout(()=>{controller.bind(scopeKey,null,enabled,accountScope);redraw(n=>n+1);},Math.min(delay+1,2147483647));
    return()=>clearTimeout(timer);
  },[controller,scopeKey,context?.contextId,context?.geometryRevision,context?.expiresAt,enabled,accountScope]);
  return {...controller.state,canRetry:enabled&&!!context&&Date.parse(context.expiresAt)>Date.now()&&(!controller.state.result||controller.state.result.coverage.attemptedRequests<6),retry:async()=>{
    const task=controller.retry();redraw(n=>n+1);await task;redraw(n=>n+1);
  }};
}


