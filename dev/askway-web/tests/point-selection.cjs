/** Production editing/search state with synthetic boundaries; no DOM, provider traffic or persistence. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { harness, all, nodes, texts } = require('./ui-regressions.cjs');
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../../fixtures/point-selection-location.json'), 'utf8'));
const clone = value => JSON.parse(JSON.stringify(value));
const cases = [];
function production() {
  assert.equal(fs.existsSync(path.join(__dirname, '../src/features/condition/route-stop-selection.ts')), true, 'shared production edit session is required');
  return harness('src/features/condition/route-stop-selection.ts').exports;
}
function session() { return new (production().RouteStopEditSession)({ prefId: 'pref-a', routeStops: clone(fixture.stops) }, 'server/account-a'); }
const candidate = (id, source = 'MAP_PICK') => ({ targetStopId: id, name: '新合成地点', coord: { lat: 22.28, lng: 113.56 }, source });
for (const role of fixture.selectionRoles) for (const source of fixture.selectionSources) cases.push([`${source} candidate explicitly confirms the ${role} target without writing conditions`, () => {
  const s = session(), before = JSON.stringify(s.draft), target = s.draft.find(p => p.role === role).stopId;
  s.selectTarget(target); const ticket = s.startRequest(); assert.equal(s.offer(candidate(target, source), ticket), true);
  assert.equal(JSON.stringify(s.draft), before); assert.equal(s.confirmCandidate(), true);
  const value = s.toStops([]); assert.equal(value.find(p => p.stopId === target).source, source);
  const untouched = fixture.stops.filter(p => p.stopId !== target);
  assert.equal(JSON.stringify(value.filter(p => p.stopId !== target)), JSON.stringify(untouched));
  assert.equal(value.find(p => p.stopId === target).role, role);
}]);
cases.push(
  ['failed authoritative refresh returns false and cannot claim a reconciliation', async () => {
    const {createHarness}=require('./state-regressions.cjs');const h=createHarness();await h.login();
    h.api.getCondition=async()=>{throw Error('synthetic offline');};assert.equal(await h.render().refreshCondition(),false);
  }],
  ['failed editor reconciliation keeps draft and displays failure instead of success', async () => {
    const preference={prefId:'p',routeStops:clone(fixture.stops)},props={preference,attractions:[],busy:false,onApply:async()=>false,onClose(){},onReconcile:async()=>false};
    const h=harness('src/features/condition/RouteStopEditor.tsx');await all(h.render(props),'Button').find(node=>texts(node)==='应用路线点').props.onClick();
    const error=all(h.render(props),'Alert').find(node=>texts(node).includes('路线点未保存'));
    await error.props.action.props.onClick();const tree=h.render(props);assert.match(texts(tree),/重新读取条件失败/);assert.equal(texts(tree).includes('已重新读取条件'),false);
    assert.equal(nodes(tree).filter(node=>node.props?.['data-route-stop-index']!=null).length,4);
  }],
  ['planning route location is suspended while a route editor is visible', () => {
    const app={condition:{preference:{prefId:'p',fieldStates:{}}},itinerary:null};const h=harness('src/features/plan/PlanPage.tsx',app);
    const card=nodes(h.render()).find(node=>node.type?.name==='ConditionCard');assert.equal(typeof card.props.onRouteEditorVisibility,'function');
    card.props.onRouteEditorVisibility(true);assert.equal(nodes(h.render()).find(node=>node.type?.name==='ItineraryPanel').props.locationSuspended,true);
    card.props.onRouteEditorVisibility(false);assert.equal(nodes(h.render()).find(node=>node.type?.name==='ItineraryPanel').props.locationSuspended,false);
  }],
  ['remount can resume the local editor while requests from the closed lifecycle stay invalid', () => {
    const s = session(), old = s.startRequest(); s.close(); s.activate();
    assert.equal(s.offer(candidate('g2-o'), old), false); assert.equal(s.offer(candidate('g2-o'), s.startRequest()), true);
  }],
  ['late apply cannot claim success after a close and lifecycle reactivation', async () => {
    const s = session(); let release; const pending = s.apply([], () => new Promise(yes => { release = yes; }));
    s.close(); s.activate(); release(true); assert.equal(await pending, false);
  }],
  ['replacing a selected waypoint preserves stable identity, stay and user note', () => {
    const s = session(); s.selectTarget('g2-w1'); s.offer(candidate('g2-w1'), s.startRequest()); s.confirmCandidate();
    const value = s.toStops([])[1]; assert.equal(value.stopId, 'g2-w1'); assert.equal(value.stayMinutes, 15); assert.equal(value.note, fixture.stops[1].note);
  }],
  ['waypoint move changes only order, keeps target identity and rejects old query ticket', () => {
    const s = session(); s.selectTarget('g2-w2'); const old = s.startRequest();
    assert.equal(s.move('g2-w2', 'g2-w1'), true); assert.equal(s.targetStopId, 'g2-w2');
    assert.equal(s.draft.map(p => p.stopId).join(','), 'g2-o,g2-w2,g2-w1,g2-d');
    assert.equal(s.offer(candidate('g2-w2'), old), false);
    assert.equal(JSON.stringify(s.toStops([])[2]), JSON.stringify(fixture.stops[1]));
  }],
  ['fixed endpoints cannot be moved or deleted and sixth waypoint is refused', () => {
    const s = session(); assert.equal(s.move('g2-o', 'g2-w1'), false); assert.equal(s.remove('g2-d'), false);
    for (let n = 0; n < 3; n++) assert.ok(s.addWaypoint());
    assert.equal(s.draft.length, 7); assert.equal(s.addWaypoint(), null);
    assert.equal(s.draft[0].role, 'ORIGIN'); assert.equal(s.draft.at(-1).role, 'DESTINATION');
  }],
  ['delete of current target makes late search candidate impossible to apply', () => {
    const s = session(); s.selectTarget('g2-w1'); const old = s.startRequest(); s.remove('g2-w1');
    assert.equal(s.offer(candidate('g2-w1'), old), false); assert.equal(s.confirmCandidate(), false);
    assert.equal(s.draft.some(p => p.stopId === 'g2-w1'), false);
  }],
  ['switching target and close invalidate even same-keyword responses', () => {
    const s = session(); const first = s.startRequest(); s.selectTarget('g2-d'); const next = s.startRequest();
    assert.equal(s.matches(first), false); assert.equal(s.matches(next), true); s.close(); assert.equal(s.matches(next), false);
  }],
  ['another account or preference ticket cannot update an identical target id', () => {
    const a = session(), b = new (production().RouteStopEditSession)({ prefId: 'pref-b', routeStops: clone(fixture.stops) }, 'server/account-b');
    assert.equal(b.offer(candidate('g2-o'), a.startRequest()), false);
  }],
  ['supplier id never becomes stable stop or catalog id and all supplier fields are stripped', () => {
    const { candidateFromPoi } = production();
    const poi = { id: 'library-1', attractionId: 'library-1', name: '供应商同名', source: 'amap', coord: { lat: 22.28, lng: 113.56 }, address: fixture.supplierSentinel, rating: fixture.supplierSentinel };
    const selected = candidateFromPoi(poi, [{ attractionId: 'library-1', name: poi.name, lat: 22.28, lng: 113.56 }], 'g2-w1');
    assert.equal(selected.source, 'POI_SEARCH'); assert.equal(selected.attractionId, undefined);
    const s = session(); s.selectTarget('g2-w1'); s.offer(selected, s.startRequest()); s.confirmCandidate();
    const serialized = JSON.stringify(s.toStops([])); assert.equal(serialized.includes(fixture.supplierSentinel), false);
    assert.equal(s.toStops([])[1].stopId, 'g2-w1');
  }],
  ['local fallback requires explicit owned identity, name and coordinate equality', () => {
    const { candidateFromPoi } = production(), catalog = [{ attractionId: 'owned', name: '自有地点', lat: 22.28, lng: 113.56 }];
    const poi = { id: 'owned', attractionId: 'owned', name: '自有地点', coord: { lat: 22.28, lng: 113.56 }, source: 'estimate' };
    assert.equal(candidateFromPoi(poi, catalog, 'g2-o').source, 'LIBRARY');
    assert.equal(candidateFromPoi({ ...poi, attractionId: undefined }, catalog, 'g2-o'), null);
    assert.equal(candidateFromPoi({ ...poi, coord: { lat: 22.29, lng: 113.56 } }, catalog, 'g2-o'), null);
  }],
  ['editing name retains noncatalog origin but manual coordinates explicitly become USER_TEXT', () => {
    const s = session(); s.update('g2-w1', 'name', '新名字'); assert.equal(s.draft[1].source, 'POI_SEARCH');
    s.update('g2-w1', 'lng', '113.55'); assert.equal(s.draft[1].source, 'USER_TEXT');
  }],
  ['unresolved coordinates stay empty while explicit numeric zero is a valid selected fact', () => {
    const s = new (production().RouteStopEditSession)({ prefId: 'empty', origin: '待解析', destination: '终点' }, 'scope');
    assert.equal(s.draft[0].lat, ''); assert.equal(s.toStops([]), null);
    s.update(s.draft[0].stopId, 'lat', '0'); s.update(s.draft[0].stopId, 'lng', '0');
    s.update(s.draft[1].stopId, 'lat', '1'); s.update(s.draft[1].stopId, 'lng', '1');
    assert.equal(s.toStops([])[0].coord.lat, 0);
  }],
  ['cancelled local edit performs zero submits and original condition is independent', () => {
    const preference = { prefId: 'a', routeStops: clone(fixture.stops) }, before = JSON.stringify(preference);
    const s = new (production().RouteStopEditSession)(preference, 'scope'); s.move('g2-w2', 'g2-w1'); s.close();
    assert.equal(JSON.stringify(preference), before);
  }],
  ['apply failure leaves whole draft for retry and concurrent double apply sends once', async () => {
    const s = session(); let release, calls = 0, submitted;
    const first = s.apply([], async value => { calls++; submitted = value; return new Promise(yes => { release = yes; }); });
    assert.equal(await s.apply([], async () => { calls++; return true; }), false); release(false); assert.equal(await first, false);
    assert.equal(calls, 1); assert.equal(submitted.length, 4); assert.equal(s.draft.length, 4); assert.match(s.error, /保留/);
    assert.equal(await s.apply([], async value => { assert.equal(JSON.stringify(value), JSON.stringify(fixture.stops)); return true; }), true);
  }],
  ['closed apply session ignores success and cannot claim a new scope saved', async () => {
    const s = session(); let release;
    const pending = s.apply([], () => new Promise(yes => { release = yes; })); s.close(); release(true);
    assert.equal(await pending, false);
  }],
  ['editing existing route endpoints opens stable route editor instead of scalar field dialog', () => {
    const app = { token: 'A', condition: { preference: { prefId: 'p', routeStops: clone(fixture.stops), fieldStates: {} }, missing: [], conflicts: [] }, attractions: [], attractionName: id => id, busy: false };
    const h = harness('src/features/condition/ConditionCard.tsx', app);
    const origin = all(h.render(), 'IconButton').find(n => n.props['aria-label'] === '编辑起点');
    assert.ok(origin, 'actual origin edit control'); origin.props.onClick(); const tree = h.render();
    assert.ok(nodes(tree).some(n => n.type?.name === 'RouteStopEditor'));
    assert.equal(nodes(tree).some(n => n.type?.name === 'FieldEditor'), false);
  }]
);
(async () => { let failed = 0; for (const [name, run] of cases) { try { await run(); process.stdout.write(`PASS ${name}\n`); } catch (error) { failed++; process.stdout.write(`FAIL ${name}: ${error.message}\n`); } } process.stdout.write(`${cases.length - failed}/${cases.length} passed; ${failed} failed; 0 skipped\n`); process.exitCode = failed ? 1 : 0; })();
