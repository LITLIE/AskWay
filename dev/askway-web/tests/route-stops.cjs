/** Real production functions, callback state and TSX render behavior; not browser E2E. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { harness, all, texts, nodes } = require('./ui-regressions.cjs');
const { createHarness, deferred } = require('./state-regressions.cjs');
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../../fixtures/route-stops.json'), 'utf8'));
const clone = value => JSON.parse(JSON.stringify(value));
const stops = id => clone(fixture.cases.find(item => item.id === id).routeStops);
function journey(id = 'web-two') {
  const routeStops = stops(id);
  return { routeStops, waypointMode: 'MANUAL', origin: routeStops[0], destination: routeStops.at(-1), routeComplete: true,
    timeZone: 'Asia/Shanghai', activities: [], planReceipt: 'signed-stops', status: 'OK', estimated: true,
    summary: { totalMinutes: 45, totalFee: 0, walkMeters: 2000, spotCount: 0, travelModes: ['WALK'] },
    validation: { passed: true, violations: [] }, warnings: [], adjustments: [], explanations: [],
    stayEvents: [{ stopId: 'fixture-w1', stageIndex: 0, stayMinutes: 15, plannedArrive: '2026-11-05T01:10:00Z', plannedLeave: '2026-11-05T01:25:00Z' }],
    legs: routeStops.slice(1).map((stop, index) => ({ seq: index + 1, stageIndex: index, from: routeStops[index], to: stop,
      fromStopId: routeStops[index].stopId, toStopId: stop.stopId, mode: 'WALK', seconds: 600, meters: 800, source: 'estimate',
      plannedDepart: '2026-11-05T01:00:00Z', plannedArrive: '2026-11-05T01:10:00Z', routeId: `r-${index}`,
      alternatives: [{ routeId: `r-alt-${index}`, label: '合成候选', mode: 'WALK', seconds: 700, meters: 900, source: 'estimate' }] })) };
}
function invalid(item) {
  const result = stops(item.baseCase);
  if (item.mutation === 'six-waypoints') result.splice(-1, 0, { ...result[1], stopId: 'sixth', coord: { lat: 22.246, lng: 113.346 } });
  else Object.assign(result[item.index], item.patch);
  return result;
}
function conditionApp(preference = {}) {
  return { token: 'A', busy: false, attractions: [], attractionName: id => id, condition: { preference: { prefId: 'pref-A', userId: 'A', status: 'DRAFT', fieldStates: {}, mustVisit: [], avoidVisit: [], ...preference }, missing: [], conflicts: [] } };
}
function editor(preference = {}, custom = {}) {
  const app = conditionApp(preference), parent = harness('src/features/condition/ConditionCard.tsx', app);
  const trigger = all(parent.render(), 'Button').find(node => texts(node) === '设置路线点');
  assert.ok(trigger, 'ConditionCard must expose the route stop editor'); trigger.props.onClick();
  const node = nodes(parent.render()).find(node => node.type?.name === 'RouteStopEditor');
  assert.ok(node, 'opening routes must render RouteStopEditor');
  const props = { ...node.props, ...custom };
  const child = parent.mountChild(node.type, props);
  return { app, parent, props, render: child.render };
}
const button = (tree, label) => all(tree, 'Button').find(node => texts(node) === label);
const rows = tree => nodes(tree).filter(node => node.props?.['data-route-stop-index'] != null);
function input(tree, index, label) {
  return all(rows(tree)[index], 'TextField').find(node => (node.props.inputProps?.['aria-label'] ?? '').includes(label));
}
const cases = [];
for (const fixtureCase of fixture.cases) {
  cases.push([`map keeps all ${fixtureCase.id} route anchors in authoritative order`, () => {
    const map = harness('src/features/map/types.ts').exports;
    const points = map.buildPointsFromPlan([], [], journey(fixtureCase.id));
    assert.deepEqual(Array.from(points, point => point.id), fixtureCase.expected.stopIds);
    assert.deepEqual(Array.from(points, point => [point.lat, point.lng]), fixtureCase.routeStops.map(stop => [stop.coord.lat, stop.coord.lng]));
  }]);
  cases.push([`valid ${fixtureCase.id} external anchors may be saved`, () => {
    assert.equal(harness('src/utils/tripSave.ts').exports.tripSaveBlockReason(journey(fixtureCase.id)), null);
  }]);
}
for (const item of fixture.invalidCases) cases.push([`invalid ${item.id} anchors are blocked before save`, () => {
  const value = journey(item.baseCase); value.routeStops = invalid(item);
  assert.ok(harness('src/utils/tripSave.ts').exports.tripSaveBlockReason(value));
}]);
cases.push(
  ['offline selection snapshot preserves each anchor without invented geometry', () => {
    const map = harness('src/features/map/types.ts').exports;
    const value = journey(); delete value.legs;
    const points = map.buildPointsFromTrip([], value, true);
    assert.deepEqual(Array.from(points, point => point.id), ['fixture-o', 'fixture-w1', 'fixture-w2', 'fixture-d']);
    assert.equal(points.slice(1).every(point => map.routeLines(points[0], point).length === 0), true);
  }],
  ['pure anchor timeline renders every route segment, explicit stay and distinct same-name stops', () => {
    const value = journey(), tree = harness('src/features/itinerary/Timeline.tsx').render({ ...value, actionable: true });
    assert.deepEqual(nodes(tree).filter(node => node.props?.['data-stop-id']).map(node => node.props['data-stop-id']), ['fixture-o', 'fixture-w1', 'fixture-w2', 'fixture-d']);
    assert.deepEqual(nodes(tree).filter(node => node.type?.name === 'LegRow').map(node => node.props.leg.seq), [1, 2, 3]);
    assert.match(texts(tree), /用户停留 15/); assert.match(texts(tree), /仅经过/); assert.match(texts(tree), /未核验/); assert.match(texts(tree), /由你选定.*位置可能变化/);
  }],
  ['multiple legs in one stage associate native activity by endpoint rather than seq', () => {
    const value = journey('one'), activity = { seq: 9, stageIndex: 0, attractionId: 'native', attractionName: '真实库内活动', plannedArrive: '2026-11-05T01:05:00Z', stayDurationMin: 5, estFee: 0, feeState: 'KNOWN', reason: '合成测试' };
    const native = { name: activity.attractionName, attractionId: 'native', coord: { lat: 22.21, lng: 113.31 } };
    value.activities = [activity]; value.legs = [{ ...value.legs[0], seq: 1, to: native, toStopId: undefined }, { ...value.legs[0], seq: 2, from: native, fromStopId: undefined }, { ...value.legs[1], seq: 3 }];
    const tree = harness('src/features/itinerary/Timeline.tsx').render({ ...value, actionable: true, onRemove() {}, onMakeMust() {}, onReplace() {} });
    assert.deepEqual(nodes(tree).filter(node => node.type?.name === 'LegRow').map(node => node.props.leg?.seq), [1, 2, 3]);
    assert.match(texts(tree), /真实库内活动/); assert.ok(button(tree, '移出')); assert.ok(button(tree, '换一个景点')); assert.ok(button(tree, '设为必去'));
  }],
  ['pure anchor save button is enabled under the existing confirmed receipt and validator gates', () => {
    const plan = journey(), app = { ...conditionApp({ status: 'CONFIRMED' }), itinerary: plan, routeGeometryForTest: { legs: plan.legs, running: false, routeSelections: [], changedLegSeqs: [] } };
    const tree = harness('src/features/itinerary/ItineraryPanel.tsx', app).render();
    assert.equal(all(tree, 'Button').find(node => texts(node).includes('保存为新版本')).props.disabled, false);
    assert.equal(nodes(tree).find(node => node.type?.name === 'Timeline').props.routeStops, plan.routeStops);
  }],
  ['saved and comparison timelines receive the ordered route stop fields', () => {
    const value = journey(), detail = { ...value, version: { versionId: 'v1', versionNo: 1, summary: { routeSnapshotKind: 'SELECTION_ONLY' }, confirmedPrefSnapshot: {}, createdAt: '2026-11-05T00:00:00Z' } };
    const saved = harness('src/features/trips/TripsPage.tsx', { token: 'A', versions: [], latestTrip: detail, busy: false }).render();
    assert.equal(nodes(saved).find(node => node.type?.name === 'Timeline').props.routeStops, value.routeStops);
    const comparison = harness('src/features/itinerary/PlanComparison.tsx').render({ before: value, after: value, changes: [], afterLabel: '候选', attractions: [] });
    assert.equal(nodes(comparison).find(node => node.type?.name === 'Timeline').props.stayEvents, value.stayEvents);
    assert.match(texts(comparison), /合成起点.*同名合成地点.*合成终点/);
  }],
  ['editor retains unresolved coordinates as empty draft and never applies zero coercion', async () => {
    let applied = 0; const h = editor({ origin: '未解析起点', destination: '未解析终点' }, { onApply: async () => { applied++; return true; } });
    assert.equal(rows(h.render()).length, 2); assert.equal(input(h.render(), 0, '纬度').props.value, '');
    await button(h.render(), '应用路线点').props.onClick(); assert.equal(applied, 0); assert.match(texts(h.render()), /坐标/);
  }],
  ['editor keeps stable identities across add, reorder, stay editing and removal', async () => {
    let saved; const h = editor({ routeStops: stops('one') }, { onApply: async value => { saved = value; return true; } });
    button(h.render(), '添加途经点').props.onClick();
    for (const [label, value] of [['名称', '新途经点'], ['纬度', '22.23'], ['经度', '113.33'], ['停留分钟', '8']]) input(h.render(), 2, label).props.onChange({ target: { value } });
    button(rows(h.render())[2], '上移').props.onClick();
    assert.equal(input(h.render(), 1, '名称').props.value, '新途经点');
    await button(h.render(), '应用路线点').props.onClick();
    assert.equal(saved[2].stopId, 'fixture-w1'); assert.equal(saved[1].stayMinutes, 8); assert.equal(saved[0].stopId, 'fixture-o');
    button(rows(h.render())[1], '删除途经点').props.onClick(); assert.equal(rows(h.render()).length, 3);
  }],
  ['editor limits five waypoints and preserves failed apply drafts', async () => {
    let closed = 0; const h = editor({ routeStops: stops('five') }, { onApply: async () => false, onClose: () => closed++ });
    assert.equal(button(h.render(), '添加途经点').props.disabled, true);
    input(h.render(), 1, '名称').props.onChange({ target: { value: '保留失败编辑' } });
    await button(h.render(), '应用路线点').props.onClick(); assert.equal(closed, 0); assert.equal(input(h.render(), 1, '名称').props.value, '保留失败编辑');
  }],
  ['library coordinate edits become USER_TEXT with no borrowed identity', async () => {
    let saved; const library = { attractionId: 'real-id', name: '库内选项', lat: 22.2, lng: 113.3 };
    const h = editor({ routeStops: stops('zero') }, { attractions: [library], onApply: async value => { saved = value; return true; } });
    const select = all(rows(h.render())[0], 'TextField').find(node => node.props.select);
    select.props.onChange({ target: { value: 'real-id' } });
    input(h.render(), 0, '纬度').props.onChange({ target: { value: '22.201' } });
    await button(h.render(), '应用路线点').props.onClick();
    assert.equal(saved[0].source, 'USER_TEXT'); assert.equal(saved[0].attractionId, undefined); assert.equal(saved[0].verified, false);
  }],
  ['pure anchor plan reaches save API and retries the same receipt after a lost response', async () => {
    const h = createHarness(); await h.login(); Object.assign(h.plan, journey()); await h.render().generate();
    const sent = []; h.api.saveTrip = async payload => { sent.push(payload); if (sent.length === 1) throw Error('lost'); return { status: 'SAVED', versionId: 'v1', versionNo: 1, created: false }; };
    await h.render().persistTrip(0); assert.equal(h.render().saveUncertain, true);
    await h.render().persistTrip(0); assert.equal(h.render().savedReceipt.versionNo, 1); assert.equal(JSON.stringify(sent[0]), JSON.stringify(sent[1]));
  }],
  ['editor switching account or preference immediately closes and discards the old draft', () => {
    for (const field of ['token', 'prefId']) {
      const app = conditionApp({ routeStops: stops('one') }), h = harness('src/features/condition/ConditionCard.tsx', app);
      button(h.render(), '设置路线点').props.onClick(); assert.ok(nodes(h.render()).find(node => node.type?.name === 'RouteStopEditor'));
      if (field === 'token') app.token = 'B'; else app.condition.preference.prefId = 'pref-B';
      assert.equal(nodes(h.render()).some(node => node.type?.name === 'RouteStopEditor'), false);
    }
  }],
  ['editor local changes and cancel never mutate the confirmed preference', () => {
    const existing = stops('one'); let applied = 0, closed = 0;
    const h = editor({ routeStops: existing, status: 'CONFIRMED' }, { onApply: async () => { applied++; return true; }, onClose: () => closed++ });
    input(h.render(), 1, '名称').props.onChange({ target: { value: '尚未应用' } });
    button(h.render(), '取消').props.onClick(); assert.equal(applied, 0); assert.equal(closed, 1); assert.equal(existing[1].name, '合成途经一');
  }],
  ['editor applies once during a pending save and closes only after success', async () => {
    const pending = deferred(); let applied = 0, closed = 0;
    const h = editor({ routeStops: stops('zero') }, { onApply: async () => { applied++; return pending.promise; }, onClose: () => closed++ });
    const apply = button(h.render(), '应用路线点').props.onClick;
    const first = apply(); await apply(); assert.equal(applied, 1); assert.equal(closed, 0);
    assert.equal(button(h.render(), '取消').props.disabled, true); assert.equal(input(h.render(), 0, '纬度').props.disabled, true);
    pending.resolve(true); await first; assert.equal(closed, 1);
  }],
  ['library selection sends the real identifier and preserves stop identity', async () => {
    let saved; const h = editor({ routeStops: stops('zero') }, { attractions: [{ attractionId: 'owned-123', name: '真实库内选项', lat: 22.201, lng: 113.301 }], onApply: async value => { saved = value; return true; } });
    all(rows(h.render())[0], 'TextField').find(node => node.props.select).props.onChange({ target: { value: 'owned-123' } });
    await button(h.render(), '应用路线点').props.onClick();
    assert.equal(saved[0].stopId, 'fixture-o'); assert.equal(saved[0].attractionId, 'owned-123'); assert.equal(saved[0].source, 'LIBRARY'); assert.equal(saved[0].coord.lat, 22.201);
  }],
  ['explicit repeated intermediate stay is kept while unresolved and invalid coordinate drafts are blocked', async () => {
    const values = stops('one'); values[1].coord = { ...values[0].coord };
    assert.equal(harness('src/utils/tripSave.ts').exports.routeStopsBlockReason(values), null);
    let applied = 0; const h = editor({ routeStops: stops('zero') }, { onApply: async () => { applied++; return true; } });
    for (const value of [' ', 'Infinity', '91']) {
      input(h.render(), 0, '纬度').props.onChange({ target: { value } }); await button(h.render(), '应用路线点').props.onClick();
    }
    assert.equal(applied, 0);
  }],
  ['route stop apply uses the existing field transaction and invalidates the prior plan', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); let received;
    h.api.editDialogField = async (field, value) => { received = { field, value }; return { preference: { ...h.render().condition.preference, routeStops: value, status: 'DRAFT' }, missing: [], conflicts: [], messages: [] }; };
    assert.equal(await h.render().saveField('routeStops', stops('web-two')), true);
    assert.equal(received.field, 'routeStops'); assert.equal(h.render().itinerary, null); assert.equal(h.render().condition.preference.routeStops[2].stopId, 'fixture-w2');
  }],
  ['pending route stops participate in the existing explicit condition confirmation', () => {
    const app = conditionApp({ routeStops: stops('one'), fieldStates: { routeStops: 'PENDING', waypointMode: 'CONFIRMED' } });
    const tree = harness('src/features/condition/ConditionCard.tsx', app).render();
    assert.ok(button(tree, '接受暂定值并确认条件'));
    assert.ok(nodes(tree).some(node => node.type?.name === 'StatusBadge' && node.props.state === 'PENDING'));
  }],
);
for (const [label, mutate] of [
  ['coordinates', value => { value.routeStops[1].coord.lat += 0.001; }],
  ['order', value => { [value.routeStops[1], value.routeStops[2]] = [value.routeStops[2], value.routeStops[1]]; }],
  ['stay', value => { value.routeStops[1].stayMinutes += 1; }],
  ['note', value => { value.routeStops[1].note = '另一段用户说明'; }],
  ['source', value => { value.routeStops[1].source = 'MAP_PICK'; }],
]) cases.push([`refresh invalidates a signed plan when only ordered anchor ${label} changes`, async () => {
  const h = createHarness(); await h.login(); const pref = { ...h.render().condition.preference, routeStops: stops('web-two'), waypointMode: 'MANUAL' };
  h.api.getCondition = async () => ({ preference: pref, missing: [], conflicts: [] }); await h.render().refreshCondition(); await h.render().generate();
  const next = clone(pref); mutate(next); h.api.getCondition = async () => ({ preference: next, missing: [], conflicts: [] });
  await h.render().refreshCondition(); assert.equal(h.render().itinerary, null);
}]);
(async () => { let failed = 0; for (const [name, run] of cases) { try { await run(); process.stdout.write(`PASS ${name}\n`); } catch (error) { failed++; process.stdout.write(`FAIL ${name}: ${error.message}\n`); } } process.stdout.write(`${cases.length - failed}/${cases.length} passed; ${failed} failed; 0 skipped\n`); process.exitCode = failed ? 1 : 0; })();
