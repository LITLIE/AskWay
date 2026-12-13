import test from 'node:test';
import assert from 'node:assert/strict';
import {rebuildJourney} from '../dist/modules/planner/order.js';
test('allowed-mode requests overlap with at most three concurrent provider calls',async()=>{
  let active=0,peak=0,calls=0;
  const provider={routeTime:async(_from,_to,mode)=>{
    calls++;active++;peak=Math.max(peak,active);await new Promise(resolve=>setTimeout(resolve,20));active--;
    return {mode,source:'amap',seconds:100,meters:1000,walkingMeters:0,geometryQuality:'NONE',geometrySegments:[],gaps:[],alternatives:[]};
  }};
  const pref={tripDate:'2026-11-01',departTime:'09:00',durationLimit:60,budgetAmount:1000,budgetScope:'PER_GROUP',partySize:1,
    walkLimit:10000,mustVisit:[],avoidVisit:[],allowedModes:['WALK','BIKE','BUS','DRIVE','TAXI'],petNeed:false};
  await rebuildJourney(pref,[],{name:'起',coord:{lat:22,lng:113}},{name:'终',coord:{lat:22.01,lng:113.01}},provider,undefined,Date.now()+1000,[]);
  assert.equal(calls,5);assert.equal(peak,3);
});
test('the initially chosen real route is labelled as the plan recommendation without changing provider metrics',async()=>{
  const main={mode:'DRIVE',source:'amap',seconds:200,meters:1000,routeId:'provider-main',label:'推荐',geometryQuality:'NONE',geometrySegments:[],gaps:[]};
  const faster={...main,seconds:100,routeId:'provider-second',label:'方案2'};
  const pref={tripDate:'2026-11-01',departTime:'09:00',durationLimit:60,budgetAmount:1000,budgetScope:'PER_GROUP',partySize:1,
    walkLimit:10000,mustVisit:[],avoidVisit:[],allowedModes:['DRIVE'],petNeed:false};
  const result=await rebuildJourney(pref,[],{name:'起',coord:{lat:22,lng:113}},{name:'终',coord:{lat:22.01,lng:113.01}},
    {routeTime:async()=>({...main,alternatives:[main,faster]})},['DRIVE'],Date.now()+1000,[]);
  const leg=result.legs[0];assert.equal(leg.seconds,100);assert.equal(leg.routeId,'provider-second');
  assert.equal(leg.label,'推荐');assert.equal(leg.alternatives[0].routeId,leg.routeId);
  assert.equal(leg.alternatives.filter(option=>option.label==='推荐').length,1);
});
