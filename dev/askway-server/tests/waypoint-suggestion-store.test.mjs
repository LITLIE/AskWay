import test from 'node:test';
import assert from 'node:assert/strict';
const module=await import('../dist/modules/planner/waypoint-suggestion-store.js').catch(()=>({}));
test('G4-12 suggestion sessions use a bounded independent store',()=>assert.equal(typeof module.WaypointSuggestionStore,'function'));
const deferred=()=>{let resolve;return {promise:new Promise(r=>resolve=r),resolve}};
const result={items:[{suggestionId:'item-1',stop:{stopId:'stable-stop'}}],complete:true,reasons:[]};
const binding=(patch={})=>({owner:'u1',conditionKey:'c1',basePlanKey:'p1',expiresAt:Date.now()+10000,...patch});
test('G4-06 same-owner duplicate query merges and owner/condition/base/expiry/restart fences reject old IDs',async()=>{
 assert.equal(typeof module.WaypointSuggestionStore,'function');
 const store=new module.WaypointSuggestionStore(),b=binding(),wait=deferred();let calls=0;
 const first=store.create(b,()=>{calls++;return wait.promise}),second=store.create(b,()=>{calls++;return wait.promise});wait.resolve(result);
 const [a,z]=await Promise.all([first,second]);assert.deepEqual(a,z);assert.equal(calls,1);assert.ok(Date.parse(a.expiresAt)<=b.expiresAt);
 const selection={suggestionSetId:a.suggestionSetId,suggestionId:'item-1'};assert.equal(store.get(b,selection).stop.stopId,'stable-stop');
 for(const patch of [{owner:'u2'},{conditionKey:'c2'},{basePlanKey:'p2'},{expiresAt:Date.now()-1}])assert.throws(()=>store.get({...b,...patch},selection));
 assert.throws(()=>new module.WaypointSuggestionStore().get(b,selection));store.invalidate('u1');assert.throws(()=>store.get(b,selection));
});
test('G4-12 timeout retains the actual task slot until completion and never republishes invalidated results',async()=>{
 assert.equal(typeof module.WaypointSuggestionStore,'function');const store=new module.WaypointSuggestionStore({timeoutMs:20}),wait=deferred(),b=binding();let calls=0;
 const first=await store.create(b,()=>{calls++;return wait.promise});assert.equal(first.items.length,0);assert.ok(first.reasons.includes('TIMEOUT'));
 await assert.rejects(()=>store.create(binding({basePlanKey:'other'}),async()=>{calls++;return result}));assert.equal(calls,1);
 store.invalidate('u1');wait.resolve(result);await new Promise(r=>setTimeout(r,0));assert.throws(()=>store.get(b,{suggestionSetId:first.suggestionSetId,suggestionId:'item-1'}));
 const next=await store.create(binding({basePlanKey:'other'}),async()=>result);assert.equal(next.items.length,1);
});
test('G4-06 pending invalidation and bounded eviction fail closed',async()=>{
 assert.equal(typeof module.WaypointSuggestionStore,'function');const store=new module.WaypointSuggestionStore({capacity:1}),wait=deferred(),b=binding();
 const pending=store.create(b,()=>wait.promise);store.invalidate('u1');wait.resolve(result);await assert.rejects(()=>pending);
 const a=await store.create(b,async()=>result);await store.create(binding({owner:'u2'}),async()=>result);assert.throws(()=>store.get(b,{suggestionSetId:a.suggestionSetId,suggestionId:'item-1'}));
});
test('G4-12 timeout reports actual shortlist/trial progress and already verified partial suggestions',async()=>{
 assert.equal(typeof module.WaypointSuggestionStore,'function');const store=new module.WaypointSuggestionStore({timeoutMs:20}),wait=deferred(),b=binding();
 const pending=store.create(b,(_deadline,report)=>{if(report)report({...result,coarseCandidates:12,attemptedTrials:2});return wait.promise;});
 try{const partial=await pending;assert.equal(partial.coarseCandidates,12);assert.equal(partial.attemptedTrials,2);assert.equal(partial.items.length,1);assert.equal(partial.complete,false);assert.ok(partial.reasons.includes('TIMEOUT'));}
 finally{wait.resolve(result);await new Promise(r=>setTimeout(r,0));}
});
