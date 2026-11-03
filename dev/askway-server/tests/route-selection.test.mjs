import test from 'node:test';
import assert from 'node:assert/strict';
const module=await import('../dist/modules/planner/route-selection.js').catch(()=>({}));
const origin={name:'起点',coord:{lat:22,lng:113}},stop={name:'景点',attractionId:'stop',coord:{lat:22.01,lng:113.01}},destination={name:'终点',coord:{lat:22.02,lng:113.02}};
const pref={tripDate:'2026-11-01',departTime:'09:00',budgetScope:'PER_GROUP',budgetAmount:100,partySize:3,
  durationLimit:180,walkLimit:5000,mustVisit:['stop'],avoidVisit:[],allowedModes:['DRIVE'],petNeed:false};
const facts=[{attractionId:'stop',name:'景点',lat:stop.coord.lat,lng:stop.coord.lng,stayDurationMin:10,
  openInfo:{state:'KNOWN',windows:[{start:'00:00',end:'24:00'}]},feeInfo:{state:'KNOWN',amount:0,scope:'PER_PERSON'},verifyStatus:'VERIFIED'}];
const primary={mode:'DRIVE',source:'amap',seconds:120,meters:1000,routeId:'recommended',label:'推荐',geometryQuality:'FULL',geometrySegments:[],gaps:[],fare:{state:'UNKNOWN',scope:'PER_GROUP',source:'amap'}};
const slower={...primary,seconds:601,meters:1300,routeId:'alternative-2',label:'方案2'};
const before={status:'OK',origin,destination,routeComplete:true,timeZone:'Asia/Shanghai',activities:[{seq:1,attractionId:'stop',attractionName:'景点',stayDurationMin:10,
  plannedArrive:'2026-11-01T01:02:00.000Z',plannedLeave:'2026-11-01T01:12:00.000Z',estFee:0,legRouteTime:120,legMode:'DRIVE',legMeters:1000,legSource:'amap',reason:'fixture'}],
  legs:[{...primary,seq:1,from:origin,to:stop,plannedDepart:'2026-11-01T01:00:00.000Z',plannedArrive:'2026-11-01T01:02:00.000Z',alternatives:[primary,slower]},
    {...primary,seq:2,from:stop,to:destination,plannedDepart:'2026-11-01T01:12:00.000Z',plannedArrive:'2026-11-01T01:14:00.000Z'}],summary:{},warnings:[],explanations:[],adjustments:[],estimated:true,validation:{}};
test('choosing an actual leg option recomputes all subsequent clocks and independent metrics',()=>{
  assert.equal(typeof module.selectJourneyRoute,'function');
  const result=module.selectJourneyRoute(pref,before,1,slower,facts);
  assert.equal(result.legs[0].routeId,'alternative-2');assert.equal(result.activities[0].legRouteTime,601);
  assert.equal(result.activities[0].plannedArrive,'2026-11-01T01:11:00.000Z');
  assert.equal(result.legs[1].plannedDepart,'2026-11-01T01:21:00.000Z');
  assert.equal(result.legs[1].plannedArrive,'2026-11-01T01:23:00.000Z');
  assert.equal(result.validation.passed,true);assert.equal(result.summary.totalMinutes,23);
  assert.equal(before.legs[0].seconds,120);
});
test('a selected option cannot change the leg mode or bypass opening constraints',()=>{
  assert.equal(typeof module.selectJourneyRoute,'function');
  assert.throws(()=>module.selectJourneyRoute(pref,before,1,{...slower,mode:'TAXI'},facts));
  assert.throws(()=>module.selectJourneyRoute(pref,before,1,slower,[{...facts[0],openInfo:{state:'KNOWN',windows:[{start:'09:00',end:'09:05'}]}}]));
});
test('a repair batch validates its final total fee atomically rather than an intermediate partial substitution',()=>{
  const taxiFare=amount=>({amount,scope:'PER_GROUP',source:'amap'});
  const taxiPlan={...before,activities:before.activities.map(activity=>({...activity,legMode:'TAXI'})),
    legs:before.legs.map(leg=>({...leg,mode:'TAXI',fare:taxiFare(10)}))};
  const result=module.selectJourneyRoutes({...pref,allowedModes:['TAXI'],budgetAmount:30},taxiPlan,
    [{legSeq:1,option:{...primary,mode:'TAXI',fare:taxiFare(25)}},{legSeq:2,option:{...primary,mode:'TAXI',fare:taxiFare(5)}}],facts);
  assert.equal(result.summary.totalFee,30);assert.equal(result.validation.passed,true);
});
test('later BUS choices retain their query time and become explicitly uncertain when a preceding duration changes',()=>{
  const busPlan={...before,legs:before.legs.map((leg,index)=>index===1 ? {...leg,mode:'BUS',walkingMeters:20,
    fare:{amount:2,scope:'PER_PERSON',source:'amap'},queryDepart:leg.plannedDepart} : leg)};
  const result=module.selectJourneyRoute({...pref,allowedModes:['DRIVE','BUS']},busPlan,1,slower,facts);
  assert.equal(result.legs[1].queryDepart,'2026-11-01T01:12:00.000Z');
  assert.equal(result.legs[1].plannedDepart,'2026-11-01T01:21:00.000Z');
  assert.ok(result.validation.uncertainties.some(item=>item.code==='TRANSIT_QUERY_TIME_CHANGED'));
  assert.equal(result.validation.verdict,'ESTIMATED');
});
test('adopting a new query family replaces the old candidates and keeps exactly one recommendation',()=>{
  const recommended={...primary,routeId:'fresh-main',label:'推荐'},second={...slower,routeId:'fresh-second',label:'方案2'};
  const result=module.selectJourneyRoute(pref,before,1,{...recommended,alternatives:[recommended,second]},facts);
  assert.deepEqual(result.legs[0].alternatives.map(option=>option.routeId),['fresh-main','fresh-second']);
  assert.equal(result.legs[0].alternatives.filter(option=>option.label==='推荐').length,1);
  assert.ok(result.legs[0].alternatives.every(option=>option.alternatives===undefined),'individual alternatives cannot carry the whole candidate family');
});
