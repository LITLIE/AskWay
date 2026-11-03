import test from 'node:test';
import assert from 'node:assert/strict';
import {order} from '../dist/modules/planner/order.js';
const facts=Array.from({length:7},(_,i)=>({attractionId:`PF${i}`,name:`合成测试站${i}`,lat:22.3+i*.003,lng:113.5,stayDurationMin:10,
  openInfo:{state:'KNOWN',windows:[{start:'00:00',end:'24:00'}]},feeInfo:{state:'KNOWN',amount:0,scope:'PER_PERSON'},
  busReachable:true,busSchedule:{known:false},verifyStatus:'VERIFIED'}));
const point=fact=>({name:fact.name,attractionId:fact.attractionId,coord:{lat:fact.lat,lng:fact.lng}});
const pref={tripDate:'2026-11-01',departTime:'08:00',durationLimit:900,budgetScope:'PER_GROUP',budgetAmount:10000,partySize:2,
  walkLimit:200000,mustVisit:facts.map(fact=>fact.attractionId),avoidVisit:[],allowedModes:['BUS'],petNeed:false};
test('a stalled seven-stop provider still returns an honest complete estimated candidate before the main deadline',async()=>{
  let calls=0;
  const provider={kind:'amap',routeTime:()=>{calls++;return new Promise(()=>{})}};
  const started=Date.now();
  const result=await order({pref,candidates:facts,attractions:facts,origin:point(facts[0]),destination:point(facts.at(-1)),provider,deadlineMs:started+180});
  assert.equal(result.timedOut,true);assert.equal(result.activities.length,7);assert.equal(result.legs.length,8);assert.equal(result.routeComplete,true);
  assert.ok(Date.now()-started<210);assert.ok(calls>0);
  for(const leg of result.legs.filter(leg=>!leg.noMovement)){
    assert.equal(leg.source,'estimate');assert.equal(leg.geometryQuality,'NONE');assert.equal(leg.degradationReason,'TIMEOUT');
    assert.deepEqual(leg.geometrySegments,[]);assert.equal(leg.polyline,undefined);
  }
});
