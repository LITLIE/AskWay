import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AmapMapProvider } from '../dist/modules/map/amap.js';

const from = { lng: 113.57, lat: 22.26 }, to = { lng: 113.573, lat: 22.263 };
const ab = '113.57,22.26;113.571,22.261';
const bc = '113.571,22.261;113.572,22.262';
const cd = '113.572,22.262;113.573,22.263';
const walkingStep = (polyline, distance = '100') => ({ instruction: '沿道路步行', road: '测试道路',
  distance, duration: '60', cost: { duration: '60' }, ...(polyline === undefined ? {} : { polyline }) });

async function route(mode, pathOrTransit) {
  const previous = global.fetch;
  const payload = mode === 'BUS' ? { status: '1', route: { transits: [pathOrTransit] } }
    : mode === 'BIKE' ? { errcode: 0, data: { paths: [pathOrTransit] } }
      : { status: '1', route: { paths: [pathOrTransit] } };
  global.fetch = async () => ({ ok: true, json: async () => payload });
  try {
    const provider = new AmapMapProvider({ kind: 'local', isOnline: () => false,
      routeTime: async (_from, _to, requestedMode) => ({ seconds: 99, meters: 99, mode: requestedMode, source: 'estimate' }) },
    { apiKey: 'synthetic-geometry-key', baseUrl: 'https://controlled.invalid' });
    return await provider.routeTime(from, to, mode);
  } finally { global.fetch = previous; }
}

function assertOnlineMetrics(result, mode, seconds = 180, meters = 300) {
  assert.equal(result.source, 'amap', 'geometry failure must not discard valid online route metrics');
  assert.equal(result.mode, mode);
  assert.equal(result.seconds, seconds);
  assert.equal(result.meters, meters);
  assert.ok(Number.isFinite(Date.parse(result.queriedAt)));
}

for (const mode of ['WALK', 'BIKE']) {
  test(`${mode}: missing middle geometry never bridges access and exit chunks`, async () => {
    const result = await route(mode, { duration: '180', distance: '300', steps: [walkingStep(ab), walkingStep(undefined), walkingStep(cd)] });
    assertOnlineMetrics(result, mode);
    assert.equal(result.steps.length, 3);
    assert.equal(result.polyline, undefined);
  });
  test(`${mode}: disconnected valid chunks are not one continuous route`, async () => {
    const result = await route(mode, { duration: '180', distance: '300', steps: [walkingStep(ab), walkingStep(cd)] });
    assertOnlineMetrics(result, mode);
    assert.equal(result.polyline, undefined);
  });
  test(`${mode}: non-string geometry cannot become object text inside a route`, async () => {
    const result = await route(mode, { duration: '180', distance: '300', steps: [walkingStep(ab), walkingStep({ invalid: bc }), walkingStep(cd)] });
    assertOnlineMetrics(result, mode);
    assert.equal(result.polyline, undefined);
  });
  test(`${mode}: malformed and out-of-range coordinates invalidate the whole path`, async () => {
    for (const invalid of ['113.571,22.261;broken', '113.571,22.261;181,22.262', '113.571,22.261;113.572,NaN', '113.571,22.261;113.572,22.262;']) {
      const result = await route(mode, { duration: '180', distance: '300', steps: [walkingStep(ab), walkingStep(invalid), walkingStep(cd)] });
      assertOnlineMetrics(result, mode);
      assert.equal(result.polyline, undefined, invalid);
    }
  });
  test(`${mode}: complete contiguous geometry retains the supplied path`, async () => {
    const result = await route(mode, { duration: '180', distance: '300', steps: [walkingStep(ab), walkingStep(bc), walkingStep(cd)] });
    assertOnlineMetrics(result, mode);
    assert.equal(result.polyline, [ab, bc, cd].join(';'));
  });
}

function transit() {
  return { distance: '300', walking_distance: '200', cost: { duration: '240', transit_fee: '2' }, segments: [
    { walking: { distance: '100', steps: [walkingStep(ab)] }, bus: { buslines: [{ name: '测试公交', distance: '100',
      cost: { duration: '120' }, departure_stop: { name: '上车站' }, arrival_stop: { name: '下车站' }, polyline: bc }] } },
    { walking: { distance: '100', steps: [walkingStep(cd)] } },
  ] };
}
function assertTransitMetrics(result) {
  assertOnlineMetrics(result, 'BUS', 240, 300);
  assert.equal(result.walkingMeters, 200);
  assert.deepEqual(result.fare, { amount: 2, scope: 'PER_PERSON', source: 'amap' });
}

test('BUS: missing selected busline geometry never joins access and egress as a road', async () => {
  const fixture = transit(); delete fixture.segments[0].bus.buslines[0].polyline;
  const result = await route('BUS', fixture);
  assertTransitMetrics(result);
  assert.equal(result.transitLines[0].name, '测试公交');
  assert.equal(result.steps.length, 3);
  assert.equal(result.polyline, undefined);
});
test('BUS: malformed nonempty bus components cannot disappear between walking paths', async () => {
  for (const invalid of ['unsupported-provider-component', [{ buslines: [] }],
    { buslines: 'malformed' }, { buslines: { invalid: true }, distance: '0' }]) {
    const fixture = transit();
    fixture.segments[0].walking.steps.push(walkingStep(bc));
    fixture.segments[0].bus = invalid;
    const result = await route('BUS', fixture);
    assertTransitMetrics(result);
    assert.equal(result.polyline, undefined, JSON.stringify(invalid));
  }
});
test('BUS: missing railway geometry does not splice neighboring walking paths', async () => {
  const fixture = transit(); delete fixture.segments[0].bus;
  fixture.segments[0].railway = { name: '测试铁路', distance: '100', time: '120', departure_stop: { name: '上车站' }, arrival_stop: { name: '下车站' } };
  const result = await route('BUS', fixture);
  assertTransitMetrics(result);
  assert.equal(result.transitLines[0].name, '测试铁路');
  assert.equal(result.polyline, undefined);
});
test('BUS: supported railway geometry retains a complete path and instructions', async () => {
  const fixture = transit(); delete fixture.segments[0].bus;
  fixture.segments[0].railway = { name: '测试铁路', distance: '100', time: '120', polyline: { polyline: bc }, departure_stop: { name: '上车站' }, arrival_stop: { name: '下车站' } };
  const result = await route('BUS', fixture);
  assertTransitMetrics(result);
  assert.equal(result.polyline, [ab, bc, cd].join(';'));
  assert.ok(result.steps.some(step => step.instruction.includes('测试铁路')));
});
test('BUS: invalid and disconnected geometry is suppressed while online metrics remain', async () => {
  for (const path of ['113.571,22.261;181,22.262', '113.575,22.265;113.572,22.262']) {
    const fixture = transit(); fixture.segments[0].bus.buslines[0].polyline = path;
    const result = await route('BUS', fixture);
    assertTransitMetrics(result);
    assert.equal(result.polyline, undefined, path);
  }
});
test('BUS: positive walking component with no steps is an unknown section', async () => {
  const fixture = transit(); fixture.segments.splice(1, 0, { walking: { distance: '20', steps: [] } });
  const result = await route('BUS', fixture);
  assertTransitMetrics(result);
  assert.equal(result.polyline, undefined);
});
test('BUS: an unsupported moving component invalidates a whole-route polyline', async () => {
  for (const component of [{ distance: '20', duration: '30' }, 'unsupported-provider-component']) {
    const fixture = transit(); fixture.segments[0].taxi = component;
    const result = await route('BUS', fixture);
    assertTransitMetrics(result);
    assert.equal(result.polyline, undefined);
  }
});
test('BUS: valid nested geometry and selected bus alternative keep the full path', async () => {
  const fixture = transit(); fixture.segments[0].walking.steps[0].polyline = { polyline: ab };
  fixture.segments[0].bus.buslines[0].polyline = { polyline: bc };
  fixture.segments[0].bus.buslines.push({ name: '未选择的其他线路', distance: '100' });
  fixture.segments[0].distance = '200'; fixture.segments[0].duration = '180';
  fixture.segments[0].entrance = { name: '入口' }; fixture.segments[0].exit = { name: '出口' };
  const result = await route('BUS', fixture);
  assertTransitMetrics(result);
  assert.equal(result.polyline, [ab, bc, cd].join(';'));
});
test('tiny coordinate roundoff is accepted, but no long joining road is fabricated', async () => {
  const rounded = '113.5710005,22.2610005;113.572,22.262';
  const result = await route('WALK', { duration: '180', distance: '300', steps: [walkingStep(ab), walkingStep(rounded), walkingStep(cd)] });
  assertOnlineMetrics(result, 'WALK');
  assert.equal(result.geometryQuality,'FULL');
  assert.equal(result.geometrySegments.length,3);
  assert.equal(result.gaps.length,0);
  assert.equal(result.polyline,undefined,'offset boundaries must never become a compatibility joining edge');
});
test('explicit zero-distance step needs no geometry between connected movement steps', async () => {
  const result = await route('WALK', { duration: '180', distance: '300', steps: [walkingStep(ab), walkingStep(undefined, '0'), walkingStep(bc), walkingStep(cd)] });
  assertOnlineMetrics(result, 'WALK');
  assert.equal(result.polyline, [ab, bc, cd].join(';'));
});

for (const mode of ['WALK', 'BIKE', 'BUS']) {
  test(`${mode}: submeter provider step endpoint offsets retain complete supplied roads`, async () => {
    const shifted = '113.571,22.261009;113.572,22.262';
    const fixture = mode === 'BUS' ? transit() : { duration: '180', distance: '300', steps: [walkingStep(ab), walkingStep(shifted), walkingStep(cd)] };
    if (mode === 'BUS') fixture.segments[0].bus.buslines[0].polyline = shifted;
    const result = await route(mode, fixture);
    if (mode === 'BUS') assertTransitMetrics(result); else assertOnlineMetrics(result, mode);
    assert.equal(result.geometryQuality,'FULL');
    assert.equal(result.geometrySegments.length,3);
    assert.equal(result.gaps.length,0);
    assert.equal(result.polyline,undefined,'retain separate supplied roads rather than bridge a submeter offset');
  });
}
test('two-meter join budget never accepts a larger missing road section', async () => {
  for (const shifted of ['113.571,22.261019;113.572,22.262', '113.57102,22.26101;113.572,22.262']) {
    const result = await route('WALK', { duration: '180', distance: '300', steps: [walkingStep(ab), walkingStep(shifted), walkingStep(cd)] });
    assertOnlineMetrics(result, 'WALK');
    assert.equal(result.polyline, undefined);
  }
});
