/** In-memory production TSX tests. No browser, disk cache, network or real map SDK. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const ts = require(path.join(root, 'node_modules/typescript'));

function harness(entry, app = {}) {
  let cursor = 0;
  const slots = [], modules = new Map(), effects=[];
  const react = {
    useState(initial) { const id = cursor++; if (!(id in slots)) slots[id] = typeof initial === 'function' ? initial() : initial; return [slots[id], value => { slots[id] = typeof value === 'function' ? value(slots[id]) : value; }]; },
    useRef(initial) { const id = cursor++; if (!(id in slots)) slots[id] = { current: initial }; return slots[id]; },
    useEffect(effect) {effects.push(effect);}, useMemo: fn => fn(), useCallback: fn => fn,
  };
  const jsx = (type, props) => ({ type, props });
  function load(file) {
    if (!path.extname(file)) file += fs.existsSync(file + '.tsx') ? '.tsx' : '.ts';
    if (modules.has(file)) return modules.get(file);
    const module = { exports: {} }; modules.set(file, module.exports);
    const source = fs.readFileSync(file, 'utf8').replace(/import\.meta\.env/g, '({})');
    const compiled = ts.transpileModule(source, { fileName:file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
    vm.runInNewContext(compiled, { exports: module.exports, module, require(name) {
      if (name === 'react') return react;
      if (name === 'react-router-dom') return { useNavigate: () => () => {} };
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'Fragment' };
      if (name === '@mui/material') return new Proxy({}, { get: (_o, key) => key });
      if (name.startsWith('@mui/icons-material/')) return { default: name.split('/').pop() };
      if (name.endsWith('state/AppContext')) return { useAppContext: () => app };
      if (name.endsWith('map/useRouteGeometry') && app.routeGeometryForTest) return {useRouteGeometry:()=>app.routeGeometryForTest};
      if (name.endsWith('api/client')) return { ApiError: Error };
      if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name));
      throw new Error('Unexpected dependency ' + name);
    }, Date, Math, Map, Set, Error, Promise, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, performance }, { filename: file });
    return module.exports;
  }
  const exports = load(path.join(root, entry));
  return { exports, render(props = {}) { cursor = 0;effects.length=0; return exports.default(props); }, flushEffects(){effects.forEach(effect=>effect());},mountChild(component, props) { slots.length = 0; return { render() { cursor = 0; return component(props); } }; } };
}
function all(tree, type) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(item => all(item, type));
  return [...(tree.type === type ? [tree] : []), ...all(tree.props?.children, type)];
}
function texts(tree) {
  if (tree == null || typeof tree === 'boolean') return '';
  if (Array.isArray(tree)) return tree.map(texts).join(' ');
  if (typeof tree !== 'object') return String(tree);
  return texts(tree.props?.children) + (tree.props?.label ? ' ' + tree.props.label : '');
}
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}
const origin = { name: '出发地', coord: { lat: 22.2, lng: 113.5 } };
const destination = { name: '目的地', coord: { lat: 22.3, lng: 113.6 } };
const attraction = { attractionId: 's1', name: '景点', lat: 22.25, lng: 113.55 };
const activity = { seq: 1, attractionId: 's1', attractionName: '景点', legMode: 'WALK', legSource: 'estimate', legMeters: 800, legRouteTime: 600, plannedArrive: '2026-10-11T01:10:00Z', plannedLeave: '2026-10-11T01:40:00Z', stayDurationMin: 30, estFee: 0, feeState: 'UNKNOWN', notices: ['开放时间待核实'], reason: '适合步行' };
const spotPoint = { name: '景点', coord: { lat: 22.25, lng: 113.55 }, attractionId: 's1' };
const legs = [
  { seq: 1, from: origin, to: spotPoint, mode: 'WALK', seconds: 600, meters: 800, source: 'amap', plannedDepart: '2026-10-11T01:00:00Z', plannedArrive: '2026-10-11T01:10:00Z', geometryQuality:'FULL',geometrySegments:[{points:[{lng:113.5,lat:22.2},{lng:113.52,lat:22.22},{lng:113.55,lat:22.25}],stepIndexes:[0]}],gaps:[],polyline: '113.5,22.2;113.52,22.22;113.55,22.25' },
  { seq: 2, from: spotPoint, to: destination, mode: 'BIKE', seconds: 1200, meters: 1800, source: 'estimate', plannedDepart: '2026-10-11T01:40:00Z', plannedArrive: '2026-10-11T02:00:00Z' },
];
const cases = [
  ['manual undo ownership leaves later quotes for explicit comparison without automatic adoption',()=>{
    let automatic=0,manual;
    const plan={status:'OK',planReceipt:'manual-receipt',activities:[activity],summary:{},validation:{passed:true},warnings:[],adjustments:[],origin:{...origin,attractionId:'start'},destination:{...destination,attractionId:'end'},legs};
    const app={token:'A',condition:{preference:{status:'CONFIRMED'}},attractions:[attraction],itinerary:plan,canUndo:true,routeRepairSessionKey:'repair-session',routeRepairRequiresReview:true,busy:false,routeGeometryForTest:{legs,running:false,changedLegSeqs:[1],protectedLegSeqs:[],routeSelections:[{legSeq:1,routeId:'other-quote'}],manualRouteSelections:[{legSeq:1,routeId:'other-quote'}]},applyRouteRepairs:()=>{automatic++;},recompute:request=>{manual=request;}};
    const h=harness('src/features/itinerary/ItineraryPanel.tsx',app),tree=h.render();h.flushEffects();assert.equal(automatic,0);assert.match(texts(tree),/保留当前安排.*手动比较/);
    const notice=all(tree,'Alert').find(node=>texts(node).includes('保留当前安排'));notice.props.action.props.onClick();assert.equal(JSON.stringify(manual),'{"routeSelection":{"legSeq":1,"routeId":"other-quote"}}');
    assert.ok(all(tree,'Button').find(node=>texts(node)==='撤销上次调整'));
  }],
  ['a protected missing alternative offers a singular manual comparison instead of automatic batch selection',()=>{
    let request;
    const selectedLegs=legs.map(leg=>({...leg,routeId:'manual-scheme-2',userSelected:true}));
    const plan={status:'OK',planReceipt:'signed-plan',activities:[activity],summary:{},validation:{passed:true},warnings:[],adjustments:[],origin:{...origin,attractionId:'start'},destination:{...destination,attractionId:'end'},legs:selectedLegs};
    const app={token:'A',condition:{preference:{status:'CONFIRMED'}},attractions:[attraction],itinerary:plan,routeRepairSessionKey:'repair-session',busy:false,routeGeometryForTest:{legs:selectedLegs,running:false,changedLegSeqs:[2],protectedLegSeqs:[2],routeSelections:[],manualRouteSelections:[{legSeq:2,routeId:'new-recommendation'}]},recompute:payload=>{request=payload;}};
    const tree=harness('src/features/itinerary/ItineraryPanel.tsx',app).render();
    assert.match(texts(tree),/保留已选方案/);const notice=all(tree,'Alert').find(node=>texts(node).includes('保留已选方案'));const button=notice.props.action;assert.equal(button.type,'Button');assert.equal(texts(button),'比较新路线');button.props.onClick();
    assert.equal(JSON.stringify(request),'{"routeSelection":{"legSeq":2,"routeId":"new-recommendation"}}');
  }],
  ['explicit online history failures keep query-gap lines and are not mislabeled as offline snapshots',()=>{
    const onlineLegs=legs.map(leg=>({...leg,geometryQuality:'NONE',geometrySegments:[],gaps:[],degradationReason:undefined}));
    const detail={version:{versionId:'v1',versionNo:1,summary:{},confirmedPrefSnapshot:{},createdAt:'2026-10-08T00:00:00Z'},activities:[activity],origin,destination,legs,routeComplete:true,onlineStatus:'available',onlineJourney:{activities:[activity],origin,destination,legs:onlineLegs,routeComplete:true,queriedAt:'2026-10-09T02:00:00Z',validation:{passed:true},warnings:[],summary:{}}};
    const h=harness('src/features/trips/TripsPage.tsx',{token:'A',versions:[],latestTrip:detail,busy:false});
    const baseline=nodes(h.render()).find(node=>node.type?.name==='MapView').props.points;assert.equal(baseline.slice(1).every(point=>point.degradationReason==='OFFLINE_GEOMETRY'),true);
    all(h.render(),'Tabs').find(node=>node.props['aria-label']==='行程路线视图').props.onChange(null,'online');
    const p=nodes(h.render()).find(node=>node.type?.name==='MapView').props.points;
    assert.equal(p.slice(1).some(point=>point.degradationReason==='OFFLINE_GEOMETRY'),false);
    const {routeLines}=harness('src/features/map/types.ts').exports;assert.equal(routeLines(p[0],p[1])[0].dashed,true);
  }],
  ['completed supplementation automatically submits its quotes once the manual workflow is idle',()=>{
    let batch;
    const plan={status:'OK',planReceipt:'signed-plan',activities:[activity],summary:{},validation:{passed:true},warnings:[],adjustments:[],origin:{...origin,attractionId:'start'},destination:{...destination,attractionId:'end'},legs};
    const app={token:'A',condition:{preference:{status:'CONFIRMED'}},attractions:[attraction],itinerary:plan,routeRepairSessionKey:'repair-session',busy:true,routeGeometryForTest:{legs,running:false,changedLegSeqs:[2],routeSelections:[{legSeq:2,routeId:'real-quote'}]},applyRouteRepairs:selections=>{batch=selections;}};
    const h=harness('src/features/itinerary/ItineraryPanel.tsx',app);h.render();h.flushEffects();assert.equal(batch,undefined);
    app.busy=false;h.render();h.flushEffects();assert.equal(JSON.stringify(batch),'[{"legSeq":2,"routeId":"real-quote"}]');
  }],
  ['new transport modes are independently selectable with parking and per-car guidance', () => {
    const preference={status:'DRAFT',fieldStates:{},allowedModes:['WALK'],mustVisit:[],avoidVisit:[]};
    const h=harness('src/features/condition/ConditionCard.tsx',{token:'A',condition:{preference,missing:[],conflicts:[]},attractions:[],attractionName:id=>id,busy:false});
    all(h.render(),'IconButton').find(item=>item.props['aria-label']==='编辑允许交通').props.onClick();
    const editor=nodes(h.render()).find(item=>item.type?.name==='FieldEditor');let selected;
    const child=h.mountChild(editor.type,{...editor.props,onCommit:value=>selected=value});
    const tree=child.render(),controls=all(tree,'FormControlLabel');assert.equal(controls.length,5);
    assert.match(texts(tree),/驾车.*停车.*油费/);assert.match(texts(tree),/打车.*按车/);
    controls.find(control=>control.props.label==='驾车').props.control.props.onChange(null,true);
    all(child.render(),'FormControlLabel').find(control=>control.props.label==='打车').props.control.props.onChange(null,true);
    all(child.render(),'IconButton').find(item=>item.props['aria-label']==='保存条件').props.onClick();
    assert.equal(JSON.stringify(selected),'["WALK","DRIVE","TAXI"]');
  }],
  ['current timeline routes alternative selection through the existing plan comparison workflow', async () => {
    let request;
    const plan={status:'OK',planReceipt:'signed-plan',activities:[activity],summary:{},validation:{passed:true},warnings:[],adjustments:[],origin:{...origin,attractionId:'start'},destination:{...destination,attractionId:'end'},legs};
    const panel=harness('src/features/itinerary/ItineraryPanel.tsx',{token:'A',condition:{preference:{status:'CONFIRMED'}},attractions:[attraction],itinerary:plan,busy:false,recompute:async payload=>{request=payload;}}).render();
    const timeline=nodes(panel).find(node=>node.type?.name==='Timeline');timeline.props.onRouteSelection({legSeq:2,routeId:'provider-route-2'});
    await Promise.resolve();assert.equal(JSON.stringify(request),'{"routeSelection":{"legSeq":2,"routeId":"provider-route-2"}}');
  }],
  ['history summaries and validation explanation mark unknown transit walking as known subtotal', () => {
    for (const walkComplete of [false, undefined, true]) {
      const summary = { totalMinutes: 60, totalFee: 0, walkMeters: 0, travelModes: ['BUS'], walkComplete };
      const tree = harness('src/features/trips/TripsPage.tsx', { token: 'A', versions: [{ versionId: 'v1', versionNo: 1, status: 'CONFIRMED', createdAt: '2026-10-08T00:00:00Z', summary }] }).render();
      const secondary = all(tree, 'ListItemText')[0].props.secondary;
      if (walkComplete !== true) assert.match(secondary, /已知步行 0 米.*待查询/); else assert.doesNotMatch(secondary, /已知步行|待查询/);
    }
    const drawer = harness('src/features/itinerary/WhyDrawer.tsx').render({ open: true, onClose() {}, explanations: [], warnings: [], adjustments: [], validation: { passed: true, metrics: { totalMinutes: 60, walkMeters: 0 }, violations: [], uncertainties: [{ code: 'TRANSIT_WALK_UNKNOWN', message: '接驳步行待查询' }] } });
    assert.match(texts(drawer), /已知步行 0 米/);
  }],
  ['unknown transit walking is a subtotal in summary and comparison while verified zero remains total', () => {
    const base = { totalMinutes: 60, totalFee: 0, walkMeters: 0, spotCount: 1, travelModes: ['BUS'] };
    for (const walkComplete of [false, undefined, true]) {
      const summary = { ...base, walkComplete };
      const tree = harness('src/features/itinerary/SummaryBar.tsx').render({ summary, estimated: true });
      const labels = nodes(tree).filter(node => node.type?.name === 'Metric').map(node => node.props.label);
      assert.equal(labels.includes('总步行'), walkComplete === true); assert.equal(labels.includes('已知步行'), walkComplete !== true);
      if (walkComplete !== true) assert.match(texts(tree), /接驳步行待查询.*合计尚不完整/);
      else assert.doesNotMatch(texts(tree), /合计尚不完整/);
      const before = { summary, activities: [activity], validation: { passed: true }, warnings: [], legs };
      const after = { ...before, summary: { ...base, travelModes: ['WALK'], walkMeters: 100 } };
      const comparison = harness('src/features/itinerary/PlanComparison.tsx').render({ before, after, changes: [], afterLabel: '调整后', attractions: [attraction] });
      if (walkComplete !== true) { assert.match(texts(comparison), /已知步行/); assert.match(texts(comparison), /接驳步行待查询.*合计尚不完整/); }
      else assert.doesNotMatch(texts(comparison), /合计尚不完整/);
    }
    const ordinary = harness('src/features/itinerary/SummaryBar.tsx').render({ summary: { ...base, travelModes: ['WALK', 'BIKE'] }, estimated: true });
    assert.ok(nodes(ordinary).some(node => node.type?.name === 'Metric' && node.props.label === '总步行'));
  }],
  ['uncertain undo exposes truthful retry and disables save until synchronization', () => {
    const plan = { status: 'OK', planReceipt: 'signed-plan', activities: [activity], summary: {}, validation: { passed: true }, warnings: [], adjustments: [], origin: { ...origin, attractionId: 'start' }, destination: { ...destination, attractionId: 'end' }, legs };
    let retries = 0;
    const app = { token: 'A', condition: { preference: { status: 'CONFIRMED' } }, attractions: [attraction], itinerary: plan, undoUncertain: true, canUndo: true, savedReceipt: { versionNo: 1 }, planDirty: false, busy: false, undoRecompute: () => { retries++; } };
    const panel = harness('src/features/itinerary/ItineraryPanel.tsx', app).render();
    assert.match(texts(panel), /撤销结果尚未确认.*服务端可能已经撤销/);
    assert.equal(all(panel, 'Button').find(item => texts(item) === '保存为新版本').props.disabled, true);
    all(panel, 'Button').find(item => texts(item) === '重试撤销并同步').props.onClick(); assert.equal(retries, 1);
    const page = harness('src/features/plan/PlanPage.tsx', app).render(); assert.match(texts(page), /撤销结果待确认/); assert.doesNotMatch(texts(page), /当前方案已保存 V1/);
  }],
  ['constraint violations stay visible and distinct from uncertainty warnings', () => {
    const tree = harness('src/features/itinerary/ValidationNotice.tsx').render({ validation: {
      passed: false, violations: [{ code: 'TIME_LIMIT', message: '超出确认的 240 分钟上限' }, { code: 'BUDGET_LIMIT', message: '超出每人 100 元预算' }],
      uncertainties: [{ message: '开放时间待核实' }],
    }, warnings: ['在线交通不满足原定约束'] });
    const failure = all(tree, 'Alert').find(node => node.props.severity === 'error'); assert.ok(failure);
    assert.match(texts(failure), /240 分钟/); assert.match(texts(failure), /100 元预算/);
    assert.equal(all(failure, 'Box').some(node => node.props.component === 'details' && !node.props.open), false);
    const uncertainty = all(tree, 'Alert').find(node => node.props.severity === 'warning');
    assert.match(texts(uncertainty), /开放时间待核实/); assert.doesNotMatch(texts(uncertainty), /100 元预算/);
  }],
  ['online history passes exact constraint failures through to the visible notice', () => {
    const validation = { passed: false, violations: [{ code: 'TIME_LIMIT', message: '本次在线路线 270 分钟，超出 240 分钟上限' }], uncertainties: [] };
    const detail = { version: { versionId: 'v1', versionNo: 1, summary: {}, confirmedPrefSnapshot: {}, createdAt: '2026-10-08T00:00:00Z' }, activities: [activity], origin, destination, legs, routeComplete: true,
      onlineStatus: 'available', onlineJourney: { activities: [activity], origin, destination, legs, routeComplete: true, queriedAt: '2026-10-09T02:00:00Z', validation, warnings: [], summary: {} } };
    const h = harness('src/features/trips/TripsPage.tsx', { token: 'A', versions: [], latestTrip: detail, busy: false });
    all(h.render(), 'Tabs').find(node => node.props['aria-label'] === '行程路线视图').props.onChange(null, 'online');
    const notice = nodes(h.render()).find(node => node.type?.name === 'ValidationNotice');
    assert.equal(notice.props.validation, validation);
    assert.match(texts(h.mountChild(notice.type, notice.props).render()), /270 分钟.*240 分钟/);
  }],
  ['combined warnings retain every unique message within one disclosure', () => {
    const tree = harness('src/features/itinerary/ValidationNotice.tsx').render({ validation: { uncertainties: [{ message: '开放待核实' }, { message: '费用待核实' }] }, warnings: ['开放待核实', '交通为估算'] });
    const details = all(tree, 'Box').filter(node => node.props.component === 'details');
    assert.equal(details.length, 1); assert.equal(all(tree, 'Alert').length, 1);
    assert.match(texts(details[0]), /费用待核实/); assert.match(texts(details[0]), /交通为估算/);
    assert.equal(texts(tree).split('开放待核实').length - 1, 1);
  }],
  ['history online traffic is explicitly selectable and does not replace baseline', () => {
    const detail = { version: { versionId: 'v1', versionNo: 1, summary: {}, confirmedPrefSnapshot: {}, createdAt: '2026-10-08T00:00:00Z' }, activities: [activity], origin, destination, legs, routeComplete: true,
      onlineStatus: 'available', onlineJourney: { activities: [{ ...activity, plannedArrive: '2026-10-11T02:00:00Z' }], origin, destination, legs, routeComplete: true, queriedAt: '2026-10-09T02:00:00Z', validation: { passed: true }, warnings: [], summary: {} } };
    const h = harness('src/features/trips/TripsPage.tsx', { token: 'A', versions: [], latestTrip: detail, busy: false });
    assert.equal(nodes(h.render()).find(node => node.type?.name === 'Timeline').props.activities, detail.activities);
    const tabs = all(h.render(), 'Tabs').find(node => node.props['aria-label'] === '行程路线视图'); assert.ok(tabs);
    tabs.props.onChange(null, 'online');
    assert.equal(nodes(h.render()).find(node => node.type?.name === 'Timeline').props.activities, detail.onlineJourney.activities);
    assert.match(texts(h.render()), /执行基准/); assert.match(texts(h.render()), /不会.*替换/);
    tabs.props.onChange(null, 'baseline');
    assert.equal(nodes(h.render()).find(node => node.type?.name === 'Timeline').props.activities, detail.activities);
  }],
  ['failed condition load offers a working retry action', () => {
    let retried = false;
    const tree = harness('src/features/condition/ConditionCard.tsx', { token: 'A', condition: null, conditionError: '加载失败', refreshCondition: () => { retried = true; } }).render();
    const retry = all(tree, 'Button').find(item => /重试/.test(texts(item)));
    assert.ok(retry); retry.props.onClick(); assert.equal(retried, true);
  }],
  ['route markers keep attraction identities for timeline selection', () => {
    const { buildPointsFromPlan } = harness('src/features/map/types.ts').exports;
    const points = buildPointsFromPlan([activity], [attraction], { origin, destination, legs, routeComplete: true });
    assert.equal(points[1].id, 's1');
  }],
  ['history never saves a hidden planning draft', () => {
    const tree = harness('src/features/trips/TripsPage.tsx', { token: 'A', versions: [], busy: false }).render();
    assert.equal(all(tree, 'Button').some(item => /保存.*方案/.test(texts(item))), false);
  }],
  ['selection-only timeline does not invent travel duration or departure times', () => {
    const tree = harness('src/features/itinerary/Timeline.tsx').render({ activities: [activity], origin, destination, legs, selectionOnly: true });
    assert.doesNotMatch(texts(tree), /09:10|10:00|末段已计入/);
    assert.match(texts(tree), /交通.*待查询/);
  }],
  ['IME Enter does not submit or clear draft', async () => {
    let sent = 0; const h = harness('src/features/dialog/DialogPanel.tsx', { token: 'A', messages: [], sendMessage: async () => { sent++; return true; }, busy: false });
    all(h.render(), 'TextField')[0].props.onChange({ target: { value: '珠海渔女' } });
    all(h.render(), 'TextField')[0].props.onKeyDown({ key: 'Enter', shiftKey: false, nativeEvent: { isComposing: true }, preventDefault() {} });
    await Promise.resolve(); assert.equal(sent, 0); assert.equal(all(h.render(), 'TextField')[0].props.value, '珠海渔女');
  }],
  ['failed dialog submission keeps typed draft', async () => {
    const h = harness('src/features/dialog/DialogPanel.tsx', { token: 'A', messages: [], sendMessage: async () => false, busy: false });
    all(h.render(), 'TextField')[0].props.onChange({ target: { value: '预算80元' } });
    all(h.render(), 'TextField')[0].props.onKeyDown({ key: 'Enter', nativeEvent: {}, preventDefault() {} });
    await Promise.resolve(); await Promise.resolve(); assert.equal(all(h.render(), 'TextField')[0].props.value, '预算80元');
  }],
  ['new time zone timestamps render Shanghai time while legacy remains unchanged', () => {
    const { formatClock } = harness('src/utils/format.ts').exports;
    assert.equal(formatClock('2026-10-11T01:10:00Z', 'Asia/Shanghai'), '09:10');
    assert.equal(formatClock('2026-10-11T09:10:00Z'), '09:10');
  }],
  ['map includes departure and terminal points even with one attraction', () => {
    const { buildPointsFromPlan } = harness('src/features/map/types.ts').exports;
    const points = buildPointsFromPlan([activity], [attraction], { origin, destination, legs: [{ seq: 2, from: { name: '景点', coord: { lat: 22.25, lng: 113.55 } }, to: destination, mode: 'WALK', seconds: 600, meters: 800, source: 'estimate' }] });
    assert.equal(points.length, 3); assert.equal(points[0].name, '出发地'); assert.equal(points[2].name, '目的地');
  }],
  ['complete journey geometry works even when attraction dictionary is unavailable', () => {
    const { buildPointsFromPlan } = harness('src/features/map/types.ts').exports;
    const points = buildPointsFromPlan([activity], [], { origin, destination, legs, routeComplete: true });
    assert.equal(points.length, 3); assert.equal(points[1].path.length, 3); assert.equal(points[2].role, 'destination');
  }],
  ['navigation uses GCJ02 coordinates, selected mode and encoded names', () => {
    const { navigationUrl } = harness('src/features/map/types.ts').exports;
    const url = new URL(navigationUrl({ ...legs[1], to: { ...destination, name: '目的地 & 海边' } }));
    assert.equal(url.protocol, 'https:'); assert.equal(url.hostname, 'uri.amap.com'); assert.equal(url.searchParams.get('mode'), 'ride');
    assert.equal(url.searchParams.get('to'), '113.6,22.3,目的地 & 海边'); assert.equal(url.searchParams.get('coordinate'), 'gaode');
    assert.equal(navigationUrl({ ...legs[1], to: { name: '坏坐标', coord: { lat: 900, lng: 113 } } }), null);
  }],
  ['invalid or estimated geometry cannot be drawn as a road', () => {
    const { parsePolyline, buildPointsFromPlan } = harness('src/features/map/types.ts').exports;
    assert.equal(parsePolyline('113.5,22.2;broken').length, 0);
    const points = buildPointsFromPlan([activity], [attraction], { origin, destination, legs: legs.map(leg => ({ ...leg, source: 'estimate', polyline: legs[0].polyline })), routeComplete: true });
    assert.equal(points[1].path.length, 0);
  }],
  ['terminal arrival and zero-length terminal leg remain visible', () => {
    const h = harness('src/features/itinerary/Timeline.tsx');
    const tree = h.render({ activities: [activity], origin, destination, legs, routeComplete: true, timeZone: 'Asia/Shanghai' });
    assert.match(texts(tree), /终点.*目的地/); assert.match(texts(tree), /10:00 到达/);
    assert.equal(harness('src/utils/format.ts').exports.formatSeconds(0), '0 分钟');
  }],
  ['failed field commit leaves the real editor open', async () => {
    const preference = { status: 'DRAFT', fieldStates: { origin: 'CONFIRMED' }, origin: '原起点', mustVisit: [], avoidVisit: [], allowedModes: ['WALK'] };
    const h = harness('src/features/condition/ConditionCard.tsx', { token: 'A', condition: { preference, missing: [], conflicts: [] }, attractions: [], attractionName: id => id, saveField: async () => false, busy: false });
    all(h.render(), 'IconButton').find(item => item.props['aria-label'] === '编辑起点').props.onClick();
    nodes(h.render()).find(item => item.type?.name === 'FieldEditor').props.onCommit('新起点');
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(nodes(h.render()).find(item => item.type?.name === 'FieldEditor')); assert.match(texts(h.render()), /保留本次编辑/);
  }],
  ['transport selection cannot save an empty set and commits the selected modes', () => {
    const preference = { status: 'DRAFT', fieldStates: {}, allowedModes: ['WALK'], mustVisit: [], avoidVisit: [] };
    const h = harness('src/features/condition/ConditionCard.tsx', { token: 'A', condition: { preference, missing: [], conflicts: [] }, attractions: [], attractionName: id => id, busy: false });
    all(h.render(), 'IconButton').find(item => item.props['aria-label'] === '编辑允许交通').props.onClick();
    const editor = nodes(h.render()).find(item => item.type?.name === 'FieldEditor');
    let committed;
    const child = h.mountChild(editor.type, { ...editor.props, onCommit: value => { committed = value; } });
    all(child.render(), 'FormControlLabel')[0].props.control.props.onChange(null, false);
    assert.equal(all(child.render(), 'IconButton').find(item => item.props['aria-label'] === '保存条件').props.disabled, true);
    all(child.render(), 'FormControlLabel')[1].props.control.props.onChange(null, true);
    const save = all(child.render(), 'IconButton').find(item => item.props['aria-label'] === '保存条件');
    assert.equal(save.props.disabled, false); save.props.onClick(); assert.equal(JSON.stringify(committed), '["BIKE"]');
  }],
  ['endpoint editors offer catalog place names and explain the cross-device save scope', () => {
    for (const label of ['起点', '终点']) {
      const preference = { status: 'DRAFT', fieldStates: {}, origin: '旧起点', destination: '旧终点', mustVisit: [], avoidVisit: [] };
      const h = harness('src/features/condition/ConditionCard.tsx', { token: 'A', condition: { preference, missing: [], conflicts: [] }, attractions: [attraction], attractionName: id => id, busy: false });
      all(h.render(), 'IconButton').find(item => item.props['aria-label'] === `编辑${label}`).props.onClick();
      const editor = nodes(h.render()).find(item => item.type?.name === 'FieldEditor');
      const child = h.mountChild(editor.type, editor.props), tree = child.render();
      const input = all(tree, 'TextField')[0];
      assert.equal(typeof input.props.helperText, 'string', 'endpoint input must explain its save scope');
      assert.match(input.props.helperText, /跨端保存.*景点库/);
      assert.match(input.props.helperText, /酒店.*在线预览/);
      const list = all(tree, 'datalist')[0];
      assert.equal(input.props.inputProps.list, list.props.id);
      assert.equal(all(list, 'option')[0].props.value, '景点');
    }
  }],
  ['catalog-external endpoints disable plan saving and history never saves the hidden draft', () => {
    for (const field of ['origin', 'destination']) {
      const plan = { status: 'OK', planReceipt: 'signed-plan', activities: [activity], summary: { totalMinutes: 60, totalFee: 0, walkMeters: 800, spotCount: 1, travelModes: ['WALK'] }, validation: { passed: true }, warnings: [], adjustments: [], explanations: [], estimated: true,
        origin: { ...origin, attractionId: 'start' }, destination: { ...destination, attractionId: 'end' }, legs, routeComplete: true, timeZone: 'Asia/Shanghai' };
      plan[field] = { name: '合成测试酒店', coord: { lat: 22.3, lng: 113.6 } };
      const app = { token: 'A', condition: { preference: { status: 'CONFIRMED' } }, attractions: [attraction], itinerary: plan, versions: [], busy: false };
      const panel = harness('src/features/itinerary/ItineraryPanel.tsx', app).render();
      assert.equal(all(panel, 'Button').find(item => texts(item) === '保存为新版本').props.disabled, true);
      assert.match(texts(panel), /合成测试酒店.*跨端保存/);
      assert.match(texts(panel), /景点库.*重新生成/);
      assert.ok(nodes(panel).some(item => item.type?.name === 'MapView'));
      assert.ok(nodes(panel).some(item => item.type?.name === 'Timeline'));
      const trips = harness('src/features/trips/TripsPage.tsx', app).render();
      assert.equal(all(trips, 'Button').some(item => texts(item) === '保存当前方案为新版本'), false);
    }
  }],
  ['catalog-owned endpoints enable saving only in the current-plan workspace', () => {
    const plan = { status: 'OK', planReceipt: 'signed-plan', activities: [activity], summary: { totalMinutes: 60, totalFee: 0, walkMeters: 800, spotCount: 1, travelModes: ['WALK'] }, validation: { passed: true }, warnings: [], adjustments: [], explanations: [],
      origin: { ...origin, attractionId: 'start' }, destination: { ...destination, attractionId: 'end' }, legs, routeComplete: true };
    const app = { token: 'A', condition: { preference: { status: 'CONFIRMED' } }, attractions: [attraction], itinerary: plan, versions: [], busy: false };
    const panel = harness('src/features/itinerary/ItineraryPanel.tsx', app).render();
    assert.equal(all(panel, 'Button').find(item => texts(item) === '保存为新版本').props.disabled, false);
    const trips = harness('src/features/trips/TripsPage.tsx', app).render();
    assert.equal(all(trips, 'Button').some(item => texts(item) === '保存当前方案为新版本'), false);
  }],
  ['the version-conflict save action enforces the same endpoint restriction', () => {
    const app = { versionConflict: true, busy: false, itinerary: { origin, destination }, clearVersionConflict() {} };
    const tree = harness('src/components/VersionConflictDialog.tsx', app).render();
    assert.equal(all(tree, 'Button').find(item => texts(item) === '仍以新版本保存').props.disabled, true);
    assert.match(texts(tree), /跨端保存/);
  }],
  ['replacement is one atomic request and failed request leaves selection open', async () => {
    const requests = [];
    const plan = { status: 'OK', activities: [activity], summary: { totalMinutes: 60, totalFee: 0, walkMeters: 800, spotCount: 1, travelModes: ['WALK'] }, validation: { passed: true }, warnings: [], adjustments: [], explanations: [], estimated: true, origin, destination, legs, routeComplete: true, timeZone: 'Asia/Shanghai' };
    const newSpot = { attractionId: 's2', name: '新景点', lat: 22.2, lng: 113.5 };
    const h = harness('src/features/itinerary/ItineraryPanel.tsx', { token: 'A', condition: { preference: { status: 'CONFIRMED' } }, attractions: [attraction, newSpot], itinerary: plan, recompute: async payload => { requests.push(payload); return false; }, busy: false });
    nodes(h.render()).find(item => item.type?.name === 'Timeline').props.onReplace('s1', '景点');
    all(h.render(), 'Autocomplete')[0].props.onChange(null, newSpot);
    all(h.render(), 'Button').find(item => texts(item) === '预览替换').props.onClick();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests.length, 1); assert.equal(JSON.stringify(requests[0]), '{"replace":{"fromAttractionId":"s1","toAttractionId":"s2"}}');
    assert.equal(all(h.render(), 'Dialog').find(item => texts(item).includes('预览替换')).props.open, true); assert.equal(all(h.render(), 'Autocomplete')[0].props.value.attractionId, 's2');
  }],
  ['saved trip retains uncertainty details alongside its activities', () => {
    const detail = { version: { versionId: 'v1', versionNo: 1, createdAt: '2026-10-08T00:00:00Z', status: 'CONFIRMED', summary: { timeZone: 'Asia/Shanghai' } }, activities: [activity], origin, destination, legs, routeComplete: true, timeZone: 'Asia/Shanghai', validation: { passed: true, verdict: 'ESTIMATED', uncertainties: [{ code: 'PET_UNKNOWN', field: 'petNeed', message: '景点携宠规则未知' }] } };
    const h = harness('src/features/trips/TripsPage.tsx', { token: 'A', versions: [], latestTrip: detail, busy: false });
    const notice = nodes(h.render()).find(item => item.type?.name === 'ValidationNotice');
    assert.ok(notice, 'saved uncertainty notice is missing');
    assert.equal(notice.props.validation.uncertainties[0].message, '景点携宠规则未知');
  }],
  ['unknown ticket fee is never presented as verified zero price', () => {
    const h = harness('src/features/itinerary/Timeline.tsx'); const tree = h.render({ activities: [activity], timeZone: 'Asia/Shanghai' });
    assert.match(texts(tree), /待核实|未知/); assert.doesNotMatch(texts(tree), /门票 ¥0/);
  }],
  ['incomplete fee summary identifies known subtotal', () => {
    const h = harness('src/features/itinerary/SummaryBar.tsx');
    const tree = h.render({ summary: { totalMinutes: 60, totalFee: 0, walkMeters: 800, spotCount: 1, travelModes: ['WALK'], feeComplete: false }, estimated: true });
    const raw = JSON.stringify(tree); assert.match(raw, /估计费用/); assert.doesNotMatch(raw, /已知费用至少/);
  }],
  ['registration applies server-compatible input rules and preserves a clear submit state', async () => {
    let registered;
    const app = { authOpen: true, busy: false, error: null, closeAuth() {}, clearError() {}, doLogin: async () => {}, doRegister: async (...args) => { registered = args; } };
    const h = harness('src/components/AuthDialog.tsx', app);
    let tree = h.render(); all(tree, 'Tabs')[0].props.onChange(null, 'register'); tree = h.render();
    const fields = all(tree, 'TextField'); fields[0].props.onChange({ target: { value: ' user-one ' } });
    fields[1].props.onChange({ target: { value: 'strong-passphrase-17' } }); fields[2].props.onChange({ target: { value: '  旅行者  ' } });
    tree = h.render(); const submit = all(tree, 'Button').find(item => texts(item) === '注册并登录');
    assert.equal(submit.props.disabled, false); submit.props.onClick(); await Promise.resolve();
    assert.deepEqual(registered, ['user-one', 'strong-passphrase-17', '旅行者']);
    all(tree, 'TextField')[1].props.onChange({ target: { value: 'pppppppp' } }); tree = h.render();
    assert.equal(all(tree, 'Button').find(item => texts(item) === '注册并登录').props.disabled, false);
    all(tree, 'Button').find(item => texts(item) === '注册并登录').props.onClick();
    tree = h.render();
    assert.match(String(all(tree, 'TextField')[1].props.helperText), /不易猜测且非重复字符/);
  }],
];
module.exports = { harness, all, texts, nodes };
if (require.main === module) (async () => { let failed = 0; for (const [name, test] of cases) { try { await test(); process.stdout.write('PASS ' + name + '\n'); } catch (err) { failed++; process.stdout.write('FAIL ' + name + ': ' + err.stack + '\n'); } } process.stdout.write(`${cases.length - failed}/${cases.length} passed\n`); process.exitCode = failed ? 1 : 0; })();
