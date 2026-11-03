import test from 'node:test';
import assert from 'node:assert/strict';
import { conditionPatchSchema, mapRouteSchema, recomputeSchema } from '../dist/shared/validation.js';
import { LocalMapProvider } from '../dist/modules/map/local.js';

test('conditions accept all registered modes without a three-mode limit', () => {
  const result = conditionPatchSchema.safeParse({allowedModes:['WALK','BIKE','BUS','DRIVE','TAXI']});
  assert.equal(result.success, true);
  assert.equal(result.data.allowedModes.length, 5);
});
test('map route accepts driving strategy and bounded alternatives', () => {
  const result = mapRouteSchema.safeParse({from:{lat:22,lng:113},to:{lat:22.1,lng:113.1},mode:'TAXI',strategy:'fast',alternatives:3});
  assert.equal(result.success, true);
  assert.equal(result.data.strategy, 'fast');
  assert.equal(result.data.alternatives, 3);
});
test('local driving remains an estimate with NONE geometry and unknown fare', async () => {
  const route = await new LocalMapProvider().routeTime({lat:22,lng:113},{lat:22.1,lng:113.1},'DRIVE');
  assert.ok(Number.isFinite(route.seconds));
  assert.equal(route.source, 'estimate');
  assert.equal(route.geometryQuality, 'NONE');
  assert.deepEqual(route.geometrySegments, []);
  assert.equal(route.fare?.state, 'UNKNOWN');
  assert.equal(route.fare?.amount, undefined);
});
test('map route retains its calendar inputs and rejects unbounded quota or unsupported strategy',()=>{
  const base={from:{lat:22,lng:113},to:{lat:22.1,lng:113.1},mode:'DRIVE',strategy:'cheap',alternatives:2,tripDate:'2026-11-01',departTime:'09:30'};
  const parsed=mapRouteSchema.safeParse(base);assert.equal(parsed.success,true);assert.equal(parsed.data.tripDate,'2026-11-01');assert.equal(parsed.data.departTime,'09:30');
  for(const patch of [{alternatives:0},{alternatives:4},{strategy:'imagined'},{tripDate:'2026-02-30'},{departTime:'25:00'}]) assert.equal(mapRouteSchema.safeParse({...base,...patch}).success,false);
});
test('recompute retains server route identities and rejects simultaneous selection and refresh',()=>{
  const selected=recomputeSchema.safeParse({basePlanReceipt:'signed',routeSelection:{legSeq:2,routeId:'quote-id'}});assert.equal(selected.success,true);assert.deepEqual(selected.data.routeSelection,{legSeq:2,routeId:'quote-id'});
  const refreshed=recomputeSchema.safeParse({basePlanReceipt:'signed',routeRefresh:{legSeq:2}});assert.equal(refreshed.success,true);assert.deepEqual(refreshed.data.routeRefresh,{legSeq:2});
  assert.equal(recomputeSchema.safeParse({basePlanReceipt:'signed',routeSelection:{legSeq:2,routeId:'quote-id'},routeRefresh:{legSeq:2}}).success,false);
  assert.equal(recomputeSchema.safeParse({routeSelection:{legSeq:0,routeId:'quote-id'}}).success,false);
});
