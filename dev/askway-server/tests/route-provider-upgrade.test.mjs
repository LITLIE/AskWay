import test from 'node:test';
import assert from 'node:assert/strict';
import * as geometry from '../dist/modules/map/route-geometry.js';
import { AmapMapProvider } from '../dist/modules/map/amap.js';
import { logger } from '../dist/shared/logger.js';

// Synthetic coordinates/instructions are test inputs, never evidence of a live AMap route.
const from={lat:22.26,lng:113.57},to={lat:22.263,lng:113.573};
const ab='113.57,22.26;113.571,22.261',bc='113.571,22.261;113.572,22.262',cd='113.572,22.262;113.573,22.263';
function segments(pieces) {
  assert.equal(typeof geometry.segmentRouteGeometry,'function','continuous geometry parser must exist');
  return geometry.segmentRouteGeometry(pieces,{from,to});
}
test('missing middle geometry preserves only the two supplied road chunks',()=>{
  const result=segments([{polyline:ab},{distance:'10'},{polyline:cd}]);
  assert.equal(result.geometryQuality,'PARTIAL');
  assert.equal(result.geometrySegments.length,2);
  assert.deepEqual(result.geometrySegments[0].points,[from,{lat:22.261,lng:113.571}]);
  assert.deepEqual(result.gaps[0],{from:{lat:22.261,lng:113.571},to:{lat:22.262,lng:113.572},reason:'MISSING_POLYLINE',stepIndex:1});
  assert.equal(result.polyline,undefined);
});
test('an invalid middle coordinate splits one step without filtering or bridging',()=>{
  const result=segments([{polyline:`${ab};bad;${cd}`}]);
  assert.equal(result.geometryQuality,'PARTIAL');
  assert.equal(result.geometrySegments.length,2);
  assert.equal(result.geometrySegments[0].points.length,2);
  assert.equal(result.geometrySegments[1].points.length,2);
  assert.equal(result.gaps[0].reason,'INVALID_COORDINATE');
  assert.deepEqual(result.geometrySegments.map(s=>s.stepIndexes),[[0],[0]]);
});
test('all malformed geometry is NONE and has the requested gap endpoints',()=>{
  const result=segments([{polyline:'bad;181,22;113,NaN'}]);
  assert.equal(result.geometryQuality,'NONE');
  assert.deepEqual(result.geometrySegments,[]);
  assert.equal(result.gaps[0].reason,'INVALID_COORDINATE');
  assert.deepEqual(result.gaps[0].from,from);
  assert.deepEqual(result.gaps.at(-1).to,to);
});
test('a disconnected valid step creates an explicit gap',()=>{
  const result=segments([{polyline:ab},{polyline:cd}]);
  assert.equal(result.geometryQuality,'PARTIAL');
  assert.equal(result.gaps[0].reason,'DISCONNECTED_STEPS');
  assert.equal(result.geometrySegments.length,2);
});
test('submeter offsets keep separate supplied chunks without an invented joining segment',()=>{
  const shifted='113.571,22.261009;113.572,22.262';
  const result=segments([{polyline:ab},{polyline:shifted},{polyline:cd}]);
  assert.equal(result.geometryQuality,'FULL');
  assert.equal(result.geometrySegments.length,3);
  assert.equal(result.gaps.length,0);
  assert.deepEqual(result.geometrySegments[1].points[0],{lat:22.261009,lng:113.571});
});
test('a positive missing final step is a gap to the requested destination',()=>{
  const result=segments([{polyline:ab},{distance:'20'}]);
  assert.equal(result.geometryQuality,'PARTIAL');
  assert.deepEqual(result.gaps.at(-1).to,to);
});
test('zero movement metadata does not remove an otherwise complete road',()=>{
  const result=segments([{polyline:ab},{distance:'0'},{polyline:bc},{polyline:cd}]);
  assert.equal(result.geometryQuality,'FULL');
  assert.equal(result.geometrySegments.length,3);
  assert.equal(result.gaps.length,0);
});

const fallback={kind:'local',isOnline:()=>false,routeTime:async(_a,_b,mode)=>({seconds:90,meters:100,mode,source:'estimate'})};
const drivePath=(duration='180')=>({distance:'300',cost:{duration},steps:[{instruction:'保持原始指令',road_name:'测试道路',step_distance:'300',cost:{duration},navi:{action:'左转'},polyline:`${ab};113.572,22.262;113.573,22.263`}]});
async function withResponse(payload,action,options={}) {
  const previous=global.fetch;const calls=[];
  global.fetch=async(url)=>{calls.push(new URL(url));return{ok:true,json:async()=>payload}};
  try{return await action(new AmapMapProvider(fallback,{apiKey:'synthetic-key',baseUrl:'https://controlled.invalid',...options}),calls)}
  finally{global.fetch=previous}
}
for(const mode of ['DRIVE','TAXI'])test(`${mode} uses actual v5 driving fields and requested show_fields`,async()=>{
  await withResponse({status:'1',route:{taxi_cost:'28.50',paths:[drivePath()]}},async(provider,calls)=>{
    const result=await provider.routeTime(from,to,mode);
    assert.equal(calls[0].pathname,'/v5/direction/driving');
    assert.equal(calls[0].searchParams.get('show_fields'),'cost,polyline,navi,tmcs');
    assert.equal(calls[0].searchParams.get('strategy'),'32');
    assert.equal(result.source,'amap');assert.equal(result.seconds,180);assert.equal(result.meters,300);
    assert.equal(result.geometryQuality,'FULL');
    assert.equal(result.steps[0].instruction,'保持原始指令');
    assert.equal(result.steps[0].roadName,'测试道路');
    assert.equal(result.steps[0].maneuver,'LEFT');
    assert.equal(result.steps[0].distanceMeters,300);
    if(mode==='TAXI')assert.deepEqual(result.fare,{amount:28.5,scope:'PER_GROUP',source:'amap'});
    else{assert.equal(result.fare.state,'UNKNOWN');assert.equal(result.fare.amount,undefined)}
  });
});
test('missing taxi_cost remains unknown and never uses tolls or a computed local fare',async()=>{
  await withResponse({status:'1',route:{paths:[drivePath()]}},async provider=>{
    const result=await provider.routeTime(from,to,'TAXI');
    assert.equal(result.source,'amap');assert.equal(result.fare.state,'UNKNOWN');assert.equal(result.fare.amount,undefined);
  });
});
test('driving candidates contain at most three actual paths and the selected recommendation',async()=>{
  await withResponse({status:'1',route:{taxi_cost:'30',paths:[drivePath('180'),drivePath('200'),drivePath('220'),drivePath('240')]}},async provider=>{
    const result=await provider.routeTime(from,to,'DRIVE',{alternatives:3});
    assert.equal(result.alternatives.length,3);
    assert.equal(result.alternatives[0].routeId,result.routeId);
    assert.equal(result.alternatives[0].label,'推荐');
    assert.deepEqual(result.alternatives.map(r=>r.seconds),[180,200,220]);
    assert.ok(result.alternatives.every(r=>r.roadSummary==='测试道路'));
    assert.ok(result.alternatives.every(r=>r.alternatives===undefined));
  });
});
for(const mode of ['WALK','BIKE'])test(`${mode} one-path response has explicit empty alternatives and original instruction`,async()=>{
  const path={distance:'300',duration:'180',steps:[{instruction:'向左但没有导航动作字段',road:'测试道路',distance:'300',duration:'180',polyline:`${ab};113.572,22.262;113.573,22.263`}]};
  const payload=mode==='WALK'?{status:'1',route:{paths:[path]}}:{errcode:0,data:{paths:[path]}};
  await withResponse(payload,async provider=>{
    const result=await provider.routeTime(from,to,mode);
    assert.deepEqual(result.alternatives,[]);
    assert.equal(result.steps[0].maneuver,'UNKNOWN','maneuver must not be inferred from instruction text');
    assert.equal(result.steps[0].instruction,path.steps[0].instruction);
  });
});
test('route cache separates mode and strategy',async()=>{
  await withResponse({status:'1',route:{taxi_cost:'30',paths:[drivePath()]}},async(provider,calls)=>{
    await provider.routeTime(from,to,'DRIVE',{routePreference:'normal'});
    await provider.routeTime(from,to,'DRIVE',{routePreference:'normal'});
    await provider.routeTime(from,to,'DRIVE',{routePreference:'fast'});
    await provider.routeTime(from,to,'TAXI',{routePreference:'normal'});
    assert.equal(calls.length,3);
    assert.equal(calls[1].searchParams.get('strategy'),'38');
  },{cacheTtlMs:60000});
});
test('invalid key returns a reason code and never logs provider error raw text',async()=>{
  const previous=logger.warn,logs=[];logger.warn=(...args)=>logs.push(args);
  try{await withResponse({status:'0',infocode:'10001',info:'synthetic-key;113.57,22.26;private-polyline'},async provider=>{
    const result=await provider.routeTime(from,to,'TAXI');
    assert.equal(result.source,'estimate');assert.equal(result.degradationReason,'INVALID_KEY');
    assert.equal(result.geometryQuality,'NONE');assert.deepEqual(result.geometrySegments,[]);
    assert.equal(result.polyline,undefined);assert.deepEqual(result.alternatives,[]);
    const output=JSON.stringify(logs);assert.ok(!output.includes('synthetic-key'));assert.ok(!output.includes('113.57'));assert.ok(!output.includes('private-polyline'));
  })}finally{logger.warn=previous}
});
test('missing key returns UNCONFIGURED without provider geometry even with a polluted fallback',async()=>{
  const provider=new AmapMapProvider({...fallback,routeTime:async(_a,_b,mode)=>({seconds:90,meters:100,mode,source:'estimate',polyline:ab,geometryQuality:'FULL',geometrySegments:[{points:[from,to],stepIndexes:[0]}]})},{apiKey:'',baseUrl:'https://controlled.invalid'});
  const result=await provider.routeTime(from,to,'DRIVE');
  assert.equal(result.degradationReason,'UNCONFIGURED');assert.equal(result.geometryQuality,'NONE');
  assert.deepEqual(result.geometrySegments,[]);assert.equal(result.polyline,undefined);
});
test('driving branches share identical requests because this API has no departure-calendar parameter',async()=>{
  await withResponse({status:'1',route:{taxi_cost:'30',paths:[drivePath()]}},async(provider,calls)=>{
    await provider.routeTime(from,to,'DRIVE',{routePreference:'normal',tripDate:'2026-11-01',departTime:'09:00'});
    await provider.routeTime(from,to,'DRIVE',{routePreference:'normal',tripDate:'2026-11-01',departTime:'09:01'});
    assert.equal(calls.length,1);
    assert.equal(calls[0].searchParams.has('date'),false);assert.equal(calls[0].searchParams.has('time'),false);
  },{cacheTtlMs:60000});
});
