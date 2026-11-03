import test from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '../dist/modules/validator/service.js';
const from={name:'起点',coord:{lat:22,lng:113}},to={name:'终点',coord:{lat:22.01,lng:113.01}};
const pref={tripDate:'2026-11-01',departTime:'09:00',budgetAmount:200,budgetScope:'PER_GROUP',partySize:3,
  durationLimit:600,walkLimit:10000,mustVisit:[],avoidVisit:[],allowedModes:['DRIVE','TAXI'],petNeed:false};
function check(mode,fare){
  return validate([],pref,{attractions:[],origin:from,destination:to,legs:[{seq:1,from,to,mode,
    seconds:120,meters:300,source:'amap',geometryQuality:'NONE',plannedDepart:'2026-11-01T01:00:00.000Z',
    plannedArrive:'2026-11-01T01:02:00.000Z',fare}]});
}
test('driving unknown fuel and parking are uncertainties, never invalid zero/free fare',()=>{
  const result=check('DRIVE',{state:'UNKNOWN',scope:'PER_GROUP',source:'amap'});
  assert.equal(result.passed,true);
  assert.ok(result.uncertainties.some(x=>x.code==='DRIVE_COST_UNKNOWN'));
  assert.equal(result.verdict,'ESTIMATED');
});
test('taxi quote charges the vehicle once for a group of three',()=>{
  const result=check('TAXI',{amount:36,scope:'PER_GROUP',source:'amap'});
  assert.equal(result.passed,true);
  assert.equal(result.metrics.totalFee,36);
});
test('missing taxi cost remains explicitly unknown and a per-person taxi quote is rejected',()=>{
  const result=check('TAXI',{state:'UNKNOWN',scope:'PER_GROUP',source:'amap'});
  assert.equal(result.passed,true);
  assert.ok(result.uncertainties.some(x=>x.code==='TAXI_FARE_UNKNOWN'));
  assert.equal(check('TAXI',{amount:36,scope:'PER_PERSON',source:'amap'}).passed,false);
});
