/** Authenticated, bounded, process-only route quotes; no persistence and no raw provider logging. */
import type { Coord, RouteAlternative, TravelMode } from '../../shared/types.js';
import type { MapProvider, MapRequestOptions, RouteEstimate } from './provider.js';
import { LocalMapProvider } from './local.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';

type Calendar = {tripDate?:string;departTime?:string};
const quotes = new Map<string, {route: RouteAlternative;family:RouteAlternative[];expires: number;calendar:Calendar}>();
const running = new Map<string, number>();
const QUOTE_TTL = 3 * 60000;
const MAX_QUOTES = 1000;
function key(user: string, from: Coord, to: Coord, mode: TravelMode, id: string, strategy: string): string {
  return JSON.stringify([user,from.lat,from.lng,to.lat,to.lng,mode,strategy,id]);
}
export function rememberRouteQuote(user: string, from: Coord, to: Coord, route: RouteEstimate, now = Date.now(), strategy = 'normal', calendar:Calendar={}): void {
  const family=(route.alternatives ?? []).slice(0,3).map(option=>{
    const {alternatives:_recursive,...choice}=option as RouteEstimate;
    return {...choice,routeId:option.routeId,label:option.label} as RouteAlternative;
  });
  for (const option of [route, ...(route.alternatives ?? [])]) {
    if (option.source !== 'amap' || !option.routeId) continue;
    for (const [id, old] of quotes) if (old.expires <= now) quotes.delete(id);
    const id = key(user,from,to,option.mode,option.routeId,strategy);
    quotes.delete(id);
    if (quotes.size >= MAX_QUOTES) quotes.delete(quotes.keys().next().value!);
    const {alternatives:_alternatives, ...choice} = option as RouteEstimate;
    quotes.set(id,{route:{...choice,routeId:option.routeId,label:option.label ?? '推荐'},family,expires:now+QUOTE_TTL,calendar:{...calendar}});
  }
}
export function findRouteQuote(user: string, from: Coord, to: Coord, mode: TravelMode, id: string, now = Date.now(), calendar?:Calendar): (RouteAlternative & {alternatives:RouteAlternative[]}) | undefined {
  for (const strategy of ['normal','fast','cheap']) {
    const idKey=key(user,from,to,mode,id,strategy), value=quotes.get(idKey);
    if (!value || value.expires <= now) { quotes.delete(idKey); continue; }
    if (calendar && (value.calendar.tripDate!==calendar.tripDate || value.calendar.departTime!==calendar.departTime)) continue;
    return {...value.route,alternatives:value.family};
  }
  return undefined;
}

/** Separate from planner operations: up to three route queries per account, each at most 3s. */
export async function queryRouteWithBudget(user: string, provider: Pick<MapProvider,'routeTime'>, from: Coord, to: Coord,
  mode: TravelMode, options: MapRequestOptions): Promise<RouteEstimate> {
  const active=running.get(user) ?? 0;
  if (active >= 3 || running.size >= 4096 && !running.has(user)) throw new AppError(ErrorCode.RATE_LIMITED,'路线查询最多同时处理三段，请稍后重试',429);
  running.set(user,active+1);
  const controller=new AbortController(), deadlineMs=Date.now()+3000;
  const localNow=new Date(Date.now()+8*3600000).toISOString();
  const calendar={tripDate:options.tripDate ?? localNow.slice(0,10),departTime:options.departTime ?? localNow.slice(11,16)};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const operation=Promise.resolve().then(()=>provider.routeTime(from,to,mode,{...options,...calendar,deadlineMs,signal:controller.signal}));
  // Keep the slot until the actual provider finishes, even if an uncooperative provider ignores timeout.
  operation.finally(()=>{
    const count=(running.get(user) ?? 1)-1;
    if(count<=0)running.delete(user);else running.set(user,count);
  }).catch(()=>{});
  try {
    const timeout=new Promise<never>((_resolve,reject)=>{ timer=setTimeout(()=>{controller.abort();reject(new DOMException('Route deadline','TimeoutError'));},3000); });
    const result=await Promise.race([operation,timeout]);
    rememberRouteQuote(user,from,to,result,Date.now(),options.routePreference ?? 'normal',calendar);
    return result;
  } catch(error) {
    const reason=error instanceof AppError && error.code===ErrorCode.NO_FEASIBLE_PLAN ? 'NO_RESULT' :
      Date.now() >= deadlineMs || error instanceof Error && ['TimeoutError','AbortError'].includes(error.name) ? 'TIMEOUT' : 'PARSE_FAILED';
    logger.warn({event:'route-query-degraded',reasonCode:reason,mode});
    const estimate=await new LocalMapProvider().routeTime(from,to,mode);
    return {...estimate,source:'estimate',geometryQuality:'NONE',geometrySegments:[],gaps:[],alternatives:[],degradationReason:reason};
  } finally { clearTimeout(timer); }
}
