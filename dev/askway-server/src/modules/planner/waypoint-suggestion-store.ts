/** Ephemeral, bounded sessions; does not acquire the main operation mutex. */
import {randomUUID} from 'node:crypto';
import {AppError,ErrorCode} from '../../shared/errors.js';
import type {SuggestionBuild,WaypointSuggestion,WaypointSuggestionSelection,WaypointSuggestionSet} from './waypoint-recommendations.js';
export interface SuggestionBinding {owner:string;conditionKey:string;basePlanKey:string;expiresAt:number}
const expired=()=>new AppError(ErrorCode.VERSION_CONFLICT,'建议已失效，请重新查看建议');
interface Stored {binding:SuggestionBinding;set:WaypointSuggestionSet}
interface Flight {binding:SuggestionBinding;invalid:boolean;promise:Promise<WaypointSuggestionSet>}
export class WaypointSuggestionStore {
 private sets=new Map<string,Stored>();private flights=new Map<string,Flight>();
 private capacity:number;private timeoutMs:number;
 constructor(options:{capacity?:number;timeoutMs?:number}={}){this.capacity=Math.max(1,Math.min(128,options.capacity??128));this.timeoutMs=Math.max(1,Math.min(5000,options.timeoutMs??5000));}
 private same(a:SuggestionBinding,b:SuggestionBinding){return a.owner===b.owner&&a.conditionKey===b.conditionKey&&a.basePlanKey===b.basePlanKey;}
 private sweep(){for(const [id,r] of this.sets)if(r.binding.expiresAt<=Date.now())this.sets.delete(id);}
 async create(binding:SuggestionBinding,build:(deadlineMs:number,report:(progress:SuggestionBuild)=>void)=>Promise<SuggestionBuild>):Promise<WaypointSuggestionSet>{
  this.sweep();if(!Number.isFinite(binding.expiresAt)||binding.expiresAt<=Date.now())throw expired();
  const active=this.flights.get(binding.owner);
  if(active){if(!active.invalid&&this.same(active.binding,binding))return structuredClone(await active.promise);throw new AppError(ErrorCode.RATE_LIMITED,'建议任务仍在结束，请稍后重新查看',429);}
  for(const r of this.sets.values())if(this.same(r.binding,binding))return structuredClone(r.set);
  if(this.flights.size>=this.capacity)throw new AppError(ErrorCode.RATE_LIMITED,'建议任务繁忙，请稍后重新查看',429);
  const record:Flight={binding:{...binding},invalid:false,promise:undefined!};
  const deadline=Math.min(Date.now()+this.timeoutMs,binding.expiresAt);
  let timer:ReturnType<typeof setTimeout>|undefined;
  let observed:SuggestionBuild={items:[],complete:false,reasons:[],coarseCandidates:0,attemptedTrials:0};
  const actual=Promise.resolve().then(()=>build(deadline,value=>{observed=structuredClone(value)}));
  const timeout=new Promise<SuggestionBuild>(r=>{timer=setTimeout(()=>r({...observed,complete:false,reasons:[...new Set([...observed.reasons,'TIMEOUT' as const])]}),Math.max(1,deadline-Date.now()));});
  record.promise=Promise.race([actual,timeout]).then(result=>{
   if(record.invalid||binding.expiresAt<=Date.now())throw expired();
   const set:WaypointSuggestionSet={...structuredClone(result),suggestionSetId:randomUUID(),conditionKey:binding.conditionKey,basePlanKey:binding.basePlanKey,expiresAt:new Date(binding.expiresAt).toISOString()};
   this.sets.set(set.suggestionSetId,{binding:{...binding},set});while(this.sets.size>this.capacity)this.sets.delete(this.sets.keys().next().value!);return set;
  }).finally(()=>{if(timer)clearTimeout(timer);});
  this.flights.set(binding.owner,record);
  const release=()=>{if(this.flights.get(binding.owner)===record)this.flights.delete(binding.owner);};
  actual.then(release,release); // caller timeout never releases a still-running task.
  return structuredClone(await record.promise);
 }
 get(binding:SuggestionBinding,selection:WaypointSuggestionSelection):WaypointSuggestion{
  this.sweep();const row=this.sets.get(selection.suggestionSetId);
  if(!row||!this.same(row.binding,binding)||row.binding.expiresAt<=Date.now()||binding.expiresAt<=Date.now())throw expired();
  const item=row.set.items.find(s=>s.suggestionId===selection.suggestionId);if(!item)throw expired();return structuredClone(item);
 }
 invalidate(owner:string){for(const [id,row] of this.sets)if(row.binding.owner===owner)this.sets.delete(id);const flight=this.flights.get(owner);if(flight)flight.invalid=true;}
}
export const waypointSuggestionStore=new WaypointSuggestionStore();
