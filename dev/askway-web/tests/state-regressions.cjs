/**
 * AppContext 状态回归：内存转译真实生产源码，使用 Hook/API 替身。
 * useEffect由测试替身跳过；本组验证回调与异步状态隔离。浏览器交互另行验证。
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
  }, Date, Math, Map, Error, Promise, window: { addEventListener() {}, removeEventListener() {} } }, { filename: source });
  const render = () => { cursor = 0; module.exports.AppProvider({ children: null }); return context.value; };
  return { api, client, plan, render, login: async (name = 'A') => { await render().doLogin(name, 'password'); return render(); } };
}

const cases = [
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
