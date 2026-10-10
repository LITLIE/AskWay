import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AmapMapProvider } from '../dist/modules/map/amap.js';
import { parseAmapLocation } from '../dist/modules/map/geo.js';
const a={lat:22.26,lng:113.57},b={lat:22.27,lng:113.58};
const fixture=()=>({status:'1',infocode:'10000',route:{transits:[{distance:'2800',walking_distance:'420',cost:{duration:'1300',transit_fee:'2'},segments:[{walking:{steps:[{instruction:'步行至上车站',road:'情侣中路',distance:'420',cost:{duration:'300'},polyline:'113.57,22.26;113.571,22.261'}]},bus:{buslines:[{name:'9路',departure_stop:{name:'海滨公园'},arrival_stop:{name:'珠海渔女'},via_num:'2',distance:'2380',cost:{duration:'1000'},polyline:'113.571,22.261;113.58,22.27'}]}}]}]}});
const fallback={kind:'local',async routeTime(_a,_b,mode){return{seconds:99,meters:99,mode,source:'estimate'}},isOnline(){return false}};
async function withFetch(payload,fn){const original=global.fetch;let requested;global.fetch=async url=>{requested=new URL(url);return{ok:true,json:async()=>payload}};try{return await fn(new AmapMapProvider(fallback,{apiKey:'fixture-key',baseUrl:'https://restapi.amap.com'}),()=>requested)}finally{global.fetch=original}}
test('public transit uses real v5 duration, fare, transfer walking and stop instructions',async()=>withFetch(fixture(),async(provider,url)=>{
  const r=await provider.routeTime(a,b,'BUS',{tripDate:'2026-10-11',departTime:'09:00'});
  assert.equal(r.source,'amap');assert.equal(url().pathname,'/v5/direction/transit/integrated');
  assert.equal(url().searchParams.get('date'),'2026-10-11');assert.equal(url().searchParams.get('time'),'09:00');
  assert.equal(r.seconds,1300);assert.equal(r.meters,2800);assert.equal(r.walkingMeters,420);
  assert.deepEqual(r.fare,{amount:2,scope:'PER_PERSON',source:'amap'});
  assert.equal(r.transitLines[0].departureStop,'海滨公园');assert.equal(r.transitLines[0].arrivalStop,'珠海渔女');
  assert.ok(r.steps.some(s=>s.instruction.includes('9路')));assert.ok(r.polyline);assert.ok(Number.isFinite(Date.parse(r.queriedAt)));
}));
test('missing transit fare stays unknown instead of a free journey',async()=>{const f=fixture();delete f.route.transits[0].cost.transit_fee;await withFetch(f,async p=>{const r=await p.routeTime(a,b,'BUS');assert.equal(r.source,'amap');assert.equal(r.fare,undefined)})});
test('explicit zero transit fare is preserved and fastest complete candidate is chosen',async()=>{const f=fixture();const fast=structuredClone(f.route.transits[0]);fast.cost={duration:'900',transit_fee:'0'};f.route.transits.push(fast);await withFetch(f,async p=>{const r=await p.routeTime(a,b,'BUS');assert.equal(r.seconds,900);assert.equal(r.fare.amount,0)})});
test('successful response with no route never fabricates a local feasible transit route',async()=>withFetch({status:'1',route:{transits:[]}},p=>assert.rejects(()=>p.routeTime(a,b,'BUS'),e=>e.code===3001)));
test('malformed transit duration degrades explicitly without pretending a zero route',async()=>{const f=fixture();f.route.transits[0].cost.duration=[];await withFetch(f,async p=>{const r=await p.routeTime(a,b,'BUS');assert.equal(r.source,'estimate');assert.ok(r.fallbackReason)})});
test('already-aborted public transit request neither fetches nor falls back',async()=>{const ac=new AbortController();ac.abort();let called=false;const original=global.fetch;global.fetch=async()=>{called=true;throw Error('should not fetch')};try{const p=new AmapMapProvider(fallback,{apiKey:'fixture-key',baseUrl:'https://restapi.amap.com'});await assert.rejects(()=>p.routeTime(a,b,'BUS',{signal:ac.signal}));assert.equal(called,false)}finally{global.fetch=original}});
test('v5 nested polyline objects retain walking and bus geometry',async()=>{const f=fixture(),s=f.route.transits[0].segments[0];s.walking.steps[0].polyline={polyline:s.walking.steps[0].polyline};s.bus.buslines[0].polyline={polyline:s.bus.buslines[0].polyline};await withFetch(f,async p=>{const r=await p.routeTime(a,b,'BUS');assert.ok(r.polyline?.includes('113.58,22.27'));assert.ok(r.polyline?.startsWith('113.57,22.26'))})});
test('cheap preference selects known lower fare without treating missing fare as free',async()=>{const f=fixture();const fast=structuredClone(f.route.transits[0]);fast.cost={duration:'800'};const cheap=structuredClone(f.route.transits[0]);cheap.cost={duration:'1500',transit_fee:'1'};f.route.transits.push(fast,cheap);await withFetch(f,async p=>{const r=await p.routeTime(a,b,'BUS',{routePreference:'cheap'});assert.equal(r.fare.amount,1);assert.equal(r.seconds,1500)})});

test('city-restricted v3 POI search uses city and citylimit and never invents a zero coordinate',async()=>{
 const payload={status:'1',pois:[{id:'good',name:'真实格式地点',location:'113.57,22.26'},{id:'missing',name:'缺坐标'},{id:'invalid',location:'200,95'},{id:'array',location:[]}]};
 await withFetch(payload,async(p,url)=>{
   const result=await p.poiSearch('地点','珠海');assert.equal(url().searchParams.get('city'),'珠海');assert.equal(url().searchParams.get('citylimit'),'true');assert.equal(url().searchParams.has('region'),false);
   assert.deepEqual(result.map(p=>p.id),['good']);assert.deepEqual(result[0].coord,{lat:22.26,lng:113.57});
 });
});
test('AMap coordinate parsing rejects non-finite, out-of-range, partial and non-string values',()=>{
 for(const value of [undefined,null,[],{},'','Infinity,22','113,Infinity','181,22','113,-91','113junk,22','113,22junk',',22','113,'])assert.equal(parseAmapLocation(value),null,String(value));
 assert.deepEqual(parseAmapLocation(' 113.57 , 22.26 '),{lat:22.26,lng:113.57});
});
