import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rebuildJourney } from '../dist/modules/planner/order.js';
const fixture=JSON.parse(readFileSync(new URL('../../fixtures/route-experience.json',import.meta.url),'utf8'));
test('planner transports the same shared synthetic modes, durations, source and geometry quality as both clients',async()=>{
  assert.equal(fixture.synthetic,true);
  const rows=fixture.legs;
  const facts=rows.slice(0,-1).map(leg=>({attractionId:leg.to.attractionId,name:leg.to.name,lat:leg.to.coord.lat,lng:leg.to.coord.lng,
    stayDurationMin:0,openInfo:{state:'KNOWN',windows:[{start:'00:00',end:'24:00'}]},feeInfo:{state:'KNOWN',amount:0,scope:'PER_PERSON'},
    busReachable:true,busSchedule:{known:true},verifyStatus:'VERIFIED'}));
  const pref={tripDate:'2026-11-01',departTime:'09:00',durationLimit:600,budgetAmount:1000,budgetScope:'PER_GROUP',partySize:2,
    walkLimit:10000,mustVisit:[],avoidVisit:[],allowedModes:rows.map(row=>row.mode),petNeed:false};
  const provider={routeTime:async(from,to,mode)=>{
    const row=rows.find(leg=>leg.mode===mode&&leg.from.coord.lat===from.lat&&leg.to.coord.lat===to.lat);
    assert.ok(row,'each segment must match the shared fixture');return structuredClone(row);
  }};
  const result=await rebuildJourney(pref,facts,rows[0].from,rows.at(-1).to,provider,rows.map(row=>row.mode),Date.now()+1000,facts);
  const serialized=JSON.parse(JSON.stringify(result));
  assert.equal(serialized.legs.length,rows.length);
  for(const key of ['seq','mode','seconds','geometryQuality','source'])assert.deepEqual(serialized.legs.map(leg=>leg[key]),rows.map(leg=>leg[key]),key);
  assert.ok(serialized.legs.every(leg=>Array.isArray(leg.geometrySegments)&&Array.isArray(leg.gaps)&&Array.isArray(leg.alternatives)));
  assert.equal(serialized.legs[2].geometrySegments.length,0);
});
