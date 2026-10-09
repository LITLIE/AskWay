/**
 * AppContext 状态回归：内存转译真实生产源码，使用 Hook/API 替身。
 * useEffect 不执行；验证回调和异步状态隔离，不是浏览器 E2E。
 * 不覆盖 React 调度、MUI 交互、真实 storage 事件或高德在线加载。
 * 运行：node tests/state-regressions.cjs [可选的 AppContext.tsx 路径]
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const webRoot = path.resolve(__dirname, '..');
const ts = require(path.join(webRoot, 'node_modules/typescript'));
const source = process.argv[2] || path.join(webRoot, 'src/state/AppContext.tsx');
const compiled = ts.transpileModule(fs.readFileSync(source, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

function deferred() {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

function createHarness() {
  let token = null, cursor = 0, context;
  const slots = [];
  const states = new Map();
  const condition = () => states.get(token) || { preference: { status: 'CONFIRMED', userId: token, mustVisit: [], avoidVisit: [] }, conflicts: [], missing: [] };
  const origin = { name: '合成起点', attractionId: 'spot-1', coord: { lat: 22.26, lng: 113.57 } };
  const destination = { name: '合成终点', attractionId: 'spot-2', coord: { lat: 22.27, lng: 113.57 } };
  const plan = { status: 'OK', activities: [{ seq: 1, attractionId: 'spot-1', legMode: 'WALK' }],
    origin, destination, routeComplete: true, timeZone: 'Asia/Shanghai',
    legs: [
      { seq: 1, from: origin, to: origin, mode: 'WALK', seconds: 0, meters: 0, source: 'estimate', plannedDepart: '2026-10-11T01:00:00Z', plannedArrive: '2026-10-11T01:00:00Z' },
      { seq: 2, from: origin, to: destination, mode: 'BIKE', seconds: 360, meters: 1500, source: 'estimate', plannedDepart: '2026-10-11T01:20:00Z', plannedArrive: '2026-10-11T01:26:00Z' },
    ], validation: { passed: true }, warnings: [], adjustments: [], estimated: false };
  class ApiError extends Error { constructor(code, message, data) { super(message); this.code = code; this.data = data; } }
  const ErrorCode = { UNAUTHORIZED: 1002, FORBIDDEN: 1003, VERSION_CONFLICT: 4001, NO_FEASIBLE_PLAN: 3001, SOLVE_TIMEOUT_WITH_CANDIDATE: 3003 };
  const client = { ApiError, ErrorCode, getToken: () => token, setToken: (v) => { token = v; }, isAuthError: (e) => e instanceof ApiError && [1002, 1003].includes(e.code), isPlanPayloadError: (e) => e instanceof ApiError && [3001, 3002, 3003].includes(e.code) && e.data != null };
  const api = {
    login: async (account) => ({ token: account }), register: async (account) => ({ token: account }),
    getMe: async () => ({ userId: token, nickname: token }), getCondition: async () => condition(),
    getLatestTrip: async () => { throw new ApiError(1004, 'no trips'); }, listTrips: async () => ({ items: [] }),
    generateItinerary: async () => plan,
    editDialogField: async () => { const view = { ...condition(), preference: { ...condition().preference, status: 'DRAFT' } }; states.set(token, view); return { ...view, messages: [] }; },
    sendDialogMessage: async () => { const view = { ...condition(), preference: { ...condition().preference, status: 'DRAFT' } }; states.set(token, view); return { ...view, messages: [] }; },
    confirmCondition: async () => condition(),
    checkHealth: async () => ({ mapProvider: 'local' }), listAttractions: async () => ({ items: [] }),
    recomputeItinerary: async () => { const view = { ...condition(), preference: { ...condition().preference, avoidVisit: ['spot-1'] } }; states.set(token, view); return { before: plan, after: { ...plan, activities: [{ attractionId: 'spot-2' }] }, changes: ['removed spot-1'] }; },
    getTripById: async () => ({ version: { versionNo: 1 }, activities: [] }),
    saveTrip: async () => ({ versionId: 'v1', versionNo: 1, created: true }),
  };
  const react = {
    createContext: () => { context = { Provider: {} }; context.Provider.context = context; return context; },
    useState: (initial) => { const id = cursor++; if (!(id in slots)) slots[id] = typeof initial === 'function' ? initial() : initial; return [slots[id], (v) => { slots[id] = typeof v === 'function' ? v(slots[id]) : v; }]; },
    useRef: (initial) => { const id = cursor++; if (!(id in slots)) slots[id] = { current: initial }; return slots[id]; },
    useCallback: (fn) => fn, useMemo: (fn) => fn(), useEffect: () => {}, useContext: () => context.value,
  };
  const jsx = (type, props) => { if (type.context) type.context.value = props.value; return { type, props }; };
  const module = { exports: {} };
  vm.runInNewContext(compiled, { exports: module.exports, module, require: (name) => {
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === '../api/endpoints') return api;
    if (name === '../api/client') return client;
    if (name === '../utils/tripSave') {
      const helper = { exports: {} };
      const helperSource = fs.readFileSync(path.join(webRoot, 'src/utils/tripSave.ts'), 'utf8');
      const helperCode = ts.transpileModule(helperSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
      vm.runInNewContext(helperCode, { exports: helper.exports, module: helper });
      return helper.exports;
    }
    throw new Error(`Unexpected import ${name}`);
  }, Date, Math, Map, Error, Promise, AbortController, window: { addEventListener() {}, removeEventListener() {} } }, { filename: source });
  const render = () => { cursor = 0; module.exports.AppProvider({ children: null }); return context.value; };
  return { api, client, plan, render, login: async (name = 'A') => { await render().doLogin(name, 'password'); return render(); } };
}

const cases = [
  ['refresh after cancelled server edit clears the obsolete plan receipt and undo', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    h.api.recomputeItinerary = async () => ({ before: h.plan, after: h.plan, changes: [], undoToken: 'old-undo', afterPreference: h.render().condition.preference });
    await h.render().recompute({}); await h.render().persistTrip();
    const old = h.render().condition, d = deferred(); h.api.sendDialogMessage = () => d.promise;
    const sending = h.render().sendMessage('change party'); h.render().cancelDialog();
    const changed = { ...old, preference: { ...old.preference, status: 'DRAFT', partySize: 4 } };
    h.api.getCondition = async () => changed; await h.render().refreshCondition();
    assert.equal(h.render().condition, changed); assert.equal(h.render().itinerary, null);
    assert.equal(h.render().savedReceipt, null); assert.equal(h.render().canUndo, false); assert.equal(h.render().previousPlan, null);
    d.resolve({ ...changed, messages: [] }); await sending;
  }],
  ['semantically unchanged refresh keeps saved plan and undo despite metadata changes', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    h.api.recomputeItinerary = async () => ({ before: h.plan, after: h.plan, changes: [], undoToken: 'same-undo', afterPreference: h.render().condition.preference });
    await h.render().recompute({}); await h.render().persistTrip();
    const original = h.render().condition.preference;
    h.api.getCondition = async () => ({ preference: { ...original, updatedAt: '2026-10-09T02:00:00Z', fieldStates: {}, fieldNotes: {} }, missing: [], conflicts: [] });
    await h.render().refreshCondition(); assert.equal(h.render().itinerary, h.plan);
    assert.equal(h.render().savedReceipt.versionNo, 1); assert.equal(h.render().canUndo, true); assert.equal(h.render().planDirty, false);
  }],
  ['late same-session condition read cannot overwrite a completed field edit', async () => {
    const h = createHarness(); await h.login(); const old = h.render().condition, d = deferred();
    h.api.getCondition = () => d.promise; const reading = h.render().refreshCondition();
    await h.render().saveField('partySize', 4); const edited = h.render().condition;
    d.resolve(old); await reading; assert.equal(h.render().condition, edited);
  }],
  ['condition read started before an edit cannot land while that edit is pending', async () => {
    const h = createHarness(); await h.login(); const original = h.render().condition, read = deferred(), write = deferred();
    h.api.getCondition = () => read.promise; const reading = h.render().refreshCondition();
    h.api.editDialogField = () => write.promise; const editing = h.render().saveField('partySize', 4);
    read.resolve({ ...original, preference: { ...original.preference, origin: 'stale' } }); await reading;
    assert.equal(h.render().condition, original);
    write.resolve({ ...original, preference: { ...original.preference, partySize: 4 }, messages: [] }); await editing;
  }],
  ['newer condition refresh wins when an older request finishes later', async () => {
    const h = createHarness(); await h.login(); const old = h.render().condition, a = deferred(), b = deferred();
    h.api.getCondition = () => a.promise; const first = h.render().refreshCondition();
    h.api.getCondition = () => b.promise; const second = h.render().refreshCondition();
    const newer = { ...old, preference: { ...old.preference, partySize: 5 } }; b.resolve(newer); await second;
    a.resolve(old); await first; assert.equal(h.render().condition, newer);
  }],
  ['compatibility recompute refresh binds the new plan to adjusted conditions', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    await h.render().recompute({ addAvoid: ['spot-1'] }); const changed = h.render().itinerary;
    assert.equal(changed.activities[0].attractionId, 'spot-2'); await h.render().refreshCondition();
    assert.equal(h.render().itinerary, changed);
    const matching = h.render().condition;
    h.api.getCondition = async () => ({ ...matching, preference: { ...matching.preference, partySize: 9 } });
    await h.render().refreshCondition(); assert.equal(h.render().itinerary, null);
  }],
  ['compatibility recompute does not bind unrelated refreshed conditions to its plan', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); const original = h.render().condition;
    h.api.getCondition = async () => ({ ...original, preference: { ...original.preference, avoidVisit: ['spot-1'], partySize: 9 } });
    await h.render().recompute({ addAvoid: ['spot-1'] }); assert.equal(h.render().itinerary, null);
  }],
  ['undo uses the server token and restores server-confirmed selection as unsaved', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    const original = h.render().condition.preference;
    const changed = { ...h.plan, activities: [{ seq: 1, attractionId: 'spot-2', legMode: 'BIKE' }] };
    h.api.recomputeItinerary = async () => ({ before: h.plan, after: changed, changes: ['changed'], undoToken: 'undo-1', afterPreference: { ...original, mustVisit: ['spot-2'] } });
    await h.render().recompute({ addMust: ['spot-2'] });
    assert.equal(h.render().canUndo, true); assert.equal(h.render().previousPlan, h.plan);
    let request;
    h.api.undoRecompute = async payload => { request = payload; return { before: changed, after: h.plan, changes: ['restored'], afterPreference: original }; };
    assert.equal(await h.render().undoRecompute(), true);
    assert.equal(request.undoToken, 'undo-1'); assert.equal(request.basePreference.mustVisit[0], 'spot-2');
    assert.equal(h.render().itinerary, h.plan); assert.equal(h.render().planDirty, true); assert.equal(h.render().canUndo, false);
  }],
  ['failed undo retains displayed result and remains retryable', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    h.api.recomputeItinerary = async () => ({ before: h.plan, after: h.plan, changes: [], undoToken: 'undo-2', afterPreference: { ...h.render().condition.preference, mustVisit: ['spot-1'] } });
    await h.render().recompute({ addMust: ['spot-1'] });
    h.api.undoRecompute = async () => { throw new Error('offline'); };
    assert.equal(await h.render().undoRecompute(), false); assert.equal(h.render().itinerary, h.plan); assert.equal(h.render().canUndo, true);
  }],
  ['cancelled dialog ignores its late response and releases only its own busy request', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); const original = h.render().condition;
    const d = deferred(); let signal;
    h.api.sendDialogMessage = (_text, options) => { signal = options.signal; return d.promise; };
    const job = h.render().sendMessage('cancel this'); h.render().cancelDialog();
    assert.equal(signal.aborted, true); assert.equal(h.render().sending, false); assert.equal(h.render().busy, false);
    d.resolve({ ...original, preference: { ...original.preference, origin: 'late' }, messages: ['late'] });
    assert.equal(await job, false); assert.equal(h.render().condition, original); assert.equal(h.render().itinerary, h.plan);
  }],
  ['saved badge describes only the unchanged current plan', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    assert.equal(h.render().planDirty, true);
    await h.render().persistTrip(); assert.equal(h.render().planDirty, false);
    assert.equal(h.render().savedReceipt.versionNo, 1);
    await h.render().generate(); assert.equal(h.render().planDirty, true);
    await h.render().persistTrip(); await h.render().saveField('partySize', 4);
    assert.equal(h.render().savedReceipt, null);
  }],
  ['warning and no-feasible generation never use success notification', async () => {
    const h = createHarness(); await h.login(); h.plan.warnings = ['路线为估算'];
    await h.render().generate(); assert.equal(h.render().noticeSeverity, 'warning');
    h.plan.status = 'NO_FEASIBLE'; await h.render().generate(); assert.equal(h.render().noticeSeverity, 'warning');
  }],
  ['condition loading failure exposes retry state and successful retry clears it', async () => {
    const h = createHarness(); await h.login(); const original = h.api.getCondition;
    h.api.getCondition = async () => { throw new Error('offline'); };
    await h.render().refreshCondition(); assert.match(h.render().conditionError, /加载/);
    h.api.getCondition = original; await h.render().refreshCondition(); assert.equal(h.render().conditionError, null);
  }],
  ['recompute sends displayed activity order as its base', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); let request;
    h.api.recomputeItinerary = async payload => { request = payload; return { before: h.plan, after: h.plan, changes: [] }; };
    await h.render().recompute({ addMust: ['spot-1'] });
    assert.equal(request.baseActivities, h.plan.activities);
    assert.equal(request.basePreference.status, 'CONFIRMED');
    assert.equal(request.destinationLegMode, 'BIKE');
  }],
  ['late undo cannot restore a prior account plan', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    h.api.recomputeItinerary = async () => ({ before: h.plan, after: h.plan, changes: [], undoToken: 'undo-late', afterPreference: { ...h.render().condition.preference, mustVisit: ['spot-1'] } });
    await h.render().recompute({ addMust: ['spot-1'] }); const d = deferred(); h.api.undoRecompute = () => d.promise;
    assert.equal(h.render().canUndo, true);
    const job = h.render().undoRecompute(); h.render().logout(); await h.login('B');
    d.resolve({ after: h.plan, changes: [] }); assert.equal(await job, false);
    assert.equal(h.render().itinerary, null); assert.equal(h.render().token, 'B');
  }],
  ['dialog cancellation does not release an overlapping read', async () => {
    const h = createHarness(); await h.login(); const read = deferred(), dialog = deferred();
    h.api.getCondition = () => read.promise; h.api.sendDialogMessage = () => dialog.promise;
    const reading = h.render().refreshCondition(), sending = h.render().sendMessage('cancel');
    h.render().cancelDialog(); assert.equal(h.render().busy, true);
    dialog.resolve({ ...h.render().condition, messages: [] }); await sending; assert.equal(h.render().busy, true);
    read.resolve(h.render().condition); await reading; assert.equal(h.render().busy, false);
  }],
  ['failed list load exposes retry state and retry clears it', async () => {
    const h = createHarness(); await h.login(); h.api.listTrips = async () => { throw new Error('offline'); };
    await h.render().loadVersions(); assert.match(h.render().versionsError, /重试/);
    h.api.listTrips = async () => ({ items: [{ versionId: 'v3' }] });
    await h.render().loadVersions(); assert.equal(h.render().versionsError, null); assert.equal(h.render().versions[0].versionId, 'v3');
  }],
  ['failed field save reports failure and preserves condition and plan', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); const original = h.render().condition;
    h.api.editDialogField = async () => { throw new Error('offline'); };
    assert.equal(await h.render().saveField('partySize', 4), false);
    assert.equal(h.render().condition, original); assert.equal(h.render().itinerary, h.plan);
  }],
  ['successful field save reports success to close the editor', async () => {
    const h = createHarness(); await h.login(); assert.equal(await h.render().saveField('partySize', 4), true);
  }],
  ['failed dialog send reports failure so the input can be retained', async () => {
    const h = createHarness(); await h.login(); h.api.sendDialogMessage = async () => { throw new Error('offline'); };
    assert.equal(await h.render().sendMessage('预算改为80元'), false); assert.equal(h.render().sending, false);
  }],
  ['saving shows server warning about persisted estimated arrangements', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    h.api.saveTrip = async () => ({ versionId: 'v1', versionNo: 1, created: true, warnings: ['已保存为自有估算安排'] });
    await h.render().persistTrip(); assert.match(h.render().notice, /自有估算/);
  }],
  ['saving sends the terminal mode separately from the activity ingress modes', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); let payload;
    h.api.saveTrip = async submitted => { payload = submitted; return { versionId: 'v4', versionNo: 4, created: true }; };
    await h.render().persistTrip(3);
    assert.equal(payload.activities[0].legMode, 'WALK');
    assert.equal(payload.destinationLegMode, 'BIKE');
    assert.equal(payload.expectedVersionNo, 3);
  }],
  ['catalog-external endpoints keep the preview but cannot bypass the save guard', async () => {
    for (const [field, label] of [['origin', '起点'], ['destination', '终点']]) {
      const h = createHarness(); await h.login();
      h.plan[field] = { name: '合成测试酒店', coord: { lat: 22.3, lng: 113.6 } };
      await h.render().generate(); let saves = 0;
      h.api.saveTrip = async () => { saves++; return { versionId: 'v1', versionNo: 1, created: true }; };
      assert.equal(await h.render().persistTrip(), null);
      assert.equal(saves, 0);
      assert.equal(h.render().itinerary, h.plan);
      assert.match(h.render().error, new RegExp(label + '.*合成测试酒店'));
      assert.match(h.render().error, /景点库.*重新生成/);
      assert.equal(h.render().busy, false);
    }
  }],
  ['legacy plans without endpoint details require regeneration before saving', async () => {
    const h = createHarness(); await h.login(); delete h.plan.origin; delete h.plan.destination;
    await h.render().generate(); let saves = 0;
    h.api.saveTrip = async () => { saves++; return { versionId: 'v1', versionNo: 1, created: true }; };
    assert.equal(await h.render().persistTrip(), null);
    assert.equal(saves, 0);
    assert.match(h.render().error, /起终点.*重新生成/);
    assert.equal(h.render().itinerary, h.plan);
  }],
  ['late generation cannot repopulate after logout', async () => {
    const h = createHarness(); await h.login(); const d = deferred(); h.api.generateItinerary = () => d.promise;
    const job = h.render().generate(); h.render().logout(); d.resolve(h.plan); await job;
    assert.equal(h.render().itinerary, null); assert.equal(h.render().busy, false);
  }],
  ['late old-session auth error cannot logout new account', async () => {
    const h = createHarness(); await h.login(); const d = deferred(); h.api.generateItinerary = () => d.promise;
    const job = h.render().generate(); h.render().logout(); await h.login('B'); d.reject(new h.client.ApiError(1002, 'expired A')); await job;
    assert.equal(h.render().token, 'B'); assert.equal(h.render().error, null);
  }],
  ['auth failure clears every business snapshot', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); await h.render().persistTrip();
    h.api.editDialogField = async () => { throw new h.client.ApiError(1002, 'expired'); }; await h.render().saveField('partySize', 3);
    const s = h.render(); assert.equal(s.token, null); assert.equal(s.condition, null); assert.equal(s.itinerary, null); assert.equal(s.savedTrip, null); assert.equal(s.latestTrip, null); assert.equal(s.versions.length, 0);
  }],
  ['condition edits invalidate prior plan', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); await h.render().saveField('partySize', 3);
    assert.equal(h.render().itinerary, null); assert.equal(h.render().condition.preference.status, 'DRAFT');
  }],
  ['dialog changes invalidate prior plan', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); await h.render().sendMessage('change budget');
    assert.equal(h.render().itinerary, null);
  }],
  ['overlapping reads keep busy until both finish', async () => {
    const h = createHarness(); await h.login(); const a = deferred(), b = deferred(); const original = h.render().condition;
    h.api.getCondition = () => a.promise; h.api.listTrips = () => b.promise;
    const ja = h.render().refreshCondition(), jb = h.render().loadVersions(); a.resolve(original); await ja;
    assert.equal(h.render().busy, true); b.resolve({ items: [] }); await jb; assert.equal(h.render().busy, false);
  }],
  ['recompute refreshes conditions without clearing new plan', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); await h.render().recompute({ addAvoid: ['spot-1'] });
    assert.equal(h.render().itinerary.activities[0].attractionId, 'spot-2'); assert.equal(h.render().condition.preference.avoidVisit[0], 'spot-1');
  }],
  ['draft and missing plan cannot generate or save', async () => {
    const h = createHarness(); await h.login(); await h.render().saveField('partySize', 3); let generates = 0, saves = 0;
    h.api.generateItinerary = async () => { generates++; return h.plan; }; h.api.saveTrip = async () => { saves++; return {}; };
    await h.render().generate(); await h.render().persistTrip(); assert.equal(generates, 0); assert.equal(saves, 0);
  }],
  ['late dialog completion cannot clear new session sending state', async () => {
    const h = createHarness(); await h.login(); const a = deferred(), b = deferred(); h.api.sendDialogMessage = () => a.promise;
    const ja = h.render().sendMessage('old'); h.render().logout(); await h.login('B'); h.api.sendDialogMessage = () => b.promise;
    const jb = h.render().sendMessage('new'); a.resolve({ ...h.render().condition, messages: [] }); await ja;
    assert.equal(h.render().sending, true); assert.equal(h.render().messages.length, 1);
    b.resolve({ ...h.render().condition, messages: [] }); await jb;
  }],
];

(async () => {
  let failed = 0;
  for (const [name, fn] of cases) {
    try { await fn(); process.stdout.write(`PASS ${name}\n`); }
    catch (e) { failed++; process.stdout.write(`FAIL ${name}: ${e.message}\n`); }
  }
  process.stdout.write(`${cases.length - failed}/${cases.length} passed\n`);
  process.exitCode = failed ? 1 : 0;
})();
