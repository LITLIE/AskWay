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
  const draftPages = new Map();
  const condition = () => states.get(token) || { preference: { status: 'CONFIRMED', userId: token, mustVisit: [], avoidVisit: [] }, conflicts: [], missing: [] };
  const origin = { name: '合成起点', attractionId: 'spot-1', coord: { lat: 22.26, lng: 113.57 } };
  const destination = { name: '合成终点', attractionId: 'spot-2', coord: { lat: 22.27, lng: 113.57 } };
  const plan = { status: 'OK', planReceipt: 'signed-plan-1', activities: [{ seq: 1, attractionId: 'spot-1', legMode: 'WALK' }],
    origin, destination, routeComplete: true, timeZone: 'Asia/Shanghai',
    legs: [
      { seq: 1, from: origin, to: origin, mode: 'WALK', seconds: 0, meters: 0, source: 'estimate', plannedDepart: '2026-10-11T01:00:00Z', plannedArrive: '2026-10-11T01:00:00Z' },
      { seq: 2, from: origin, to: destination, mode: 'BIKE', seconds: 360, meters: 1500, source: 'estimate', plannedDepart: '2026-10-11T01:20:00Z', plannedArrive: '2026-10-11T01:26:00Z' },
    ], validation: { passed: true }, warnings: [], adjustments: [], estimated: false };
  class ApiError extends Error { constructor(code, message, data) { super(message); this.code = code; this.data = data; } }
  const ErrorCode = { UNAUTHORIZED: 1002, FORBIDDEN: 1003, CONDITION_MISSING: 2001, CONDITION_CONFLICT: 2002, VERSION_CONFLICT: 4001, INTERNAL_ERROR: 5000, NO_FEASIBLE_PLAN: 3001, SOLVE_TIMEOUT_WITH_CANDIDATE: 3003 };
  const client = { ApiError, ErrorCode, getToken: () => token, setToken: (v) => { token = v; }, isAuthError: (e) => e instanceof ApiError && [1002, 1003].includes(e.code), isPlanPayloadError: (e) => e instanceof ApiError && [3001, 3002, 3003].includes(e.code) && e.data != null };
  const api = {
    login: async (account) => ({ token: account }), register: async (account) => ({ token: account }),
    getMe: async () => ({ userId: token, nickname: token }), getCondition: async () => condition(),
    getPlanningDraft: async options => {
      const configured = draftPages.get(token);
      if (configured) return configured(options);
      return { journeyId: `J-${token}`, title: '新的旅行', condition: condition(), messages: [], messagesTotal: 0, messagesHasMore: false };
    },
    getLatestTrip: async () => { throw new ApiError(1004, 'no trips'); }, listTrips: async () => ({ items: [] }),
    generateItinerary: async () => plan,
    editDialogField: async () => { const view = { ...condition(), preference: { ...condition().preference, status: 'DRAFT' } }; states.set(token, view); return { ...view, messages: [] }; },
    sendDialogMessage: async () => { const view = { ...condition(), preference: { ...condition().preference, status: 'DRAFT' } }; states.set(token, view); return { ...view, messages: [] }; },
    confirmCondition: async () => condition(),
    checkHealth: async () => ({ mapProvider: 'local' }), listAttractions: async () => ({ items: [] }),
    recomputeItinerary: async () => ({ before: plan, after: { ...plan, activities: [{ attractionId: 'spot-2' }] }, changes: ['removed spot-1'], beforePreference: condition().preference, afterPreference: { ...condition().preference, avoidVisit: ['spot-1'] }, proposalToken: 'proposal-1' }),
    adoptAdjustment: async proposalToken => {
      const preview = render().adjustmentPreview;
      assert.equal(proposalToken, preview.proposalToken);
      states.set(token, { ...condition(), preference: preview.afterPreference });
      return { after: preview.after, afterPreference: preview.afterPreference, planReceipt: 'signed-adopted-1', undoToken: 'undo-1' };
    },
    getTripById: async () => ({ version: { versionNo: 1 }, activities: [] }),
    saveTrip: async () => ({ status: 'SAVED', versionId: 'v1', versionNo: 1, created: true }),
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
    if (name === '../features/plan/waypoint-suggestion-state') {
      const helper = { exports: {} };
      const helperSource = fs.readFileSync(path.join(webRoot, 'src/features/plan/waypoint-suggestion-state.ts'), 'utf8');
      const helperCode = ts.transpileModule(helperSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
      vm.runInNewContext(helperCode, { exports: helper.exports, module: helper, Date, Math, Map, Set, Error, Promise, AbortController, setTimeout, clearTimeout });
      return helper.exports;
    }
    if (name === '../utils/tripSave') {
      const helper = { exports: {} };
      const helperSource = fs.readFileSync(path.join(webRoot, 'src/utils/tripSave.ts'), 'utf8');
      const helperCode = ts.transpileModule(helperSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
      vm.runInNewContext(helperCode, { exports: helper.exports, module: helper });
      return helper.exports;
    }
    throw new Error(`Unexpected import ${name}`);
  }, Date, Math, Map, Set, Error, Promise, AbortController, setTimeout, clearTimeout, window: { addEventListener() {}, removeEventListener() {} } }, { filename: source });
  const render = () => { cursor = 0; module.exports.AppProvider({ children: null }); return context.value; };
  return { api, client, plan, render, draftPages, login: async (name = 'A') => { await render().doLogin(name, 'password'); return render(); } };
}

const cases = [
  ['login restores the server-owned draft and older messages prepend within the same journey', async () => {
    const h = createHarness();
    const latest = { id: 'm-latest', role: 'user', text: 'latest server message', createdAt: '2026-12-10T00:00:02Z' };
    const older = { id: 'm-older', role: 'assistant', text: 'older server message', createdAt: '2026-12-10T00:00:01Z' };
    const draftCondition = { preference: { prefId: 'P-A', userId: 'A', status: 'CONFIRMED', origin: 'server origin', mustVisit: [], avoidVisit: [] }, missing: [], conflicts: [] };
    h.draftPages.set('A', async options => options.before === undefined
      ? { journeyId: 'J-A', title: '旅行 A', condition: draftCondition, messages: [latest], messagesTotal: 2, messagesHasMore: true, messagesBefore: 22 }
      : { journeyId: 'J-A', title: '旅行 A', condition: draftCondition, messages: [older], messagesTotal: 2, messagesHasMore: false });
    await h.login('A');
    assert.equal(h.render().condition.preference.origin, 'server origin');
    assert.equal(JSON.stringify(h.render().messages.map(message => message.id)), '["m-latest"]');
    assert.equal(h.render().messagesHaveEarlier, true);
    assert.equal(await h.render().loadEarlierMessages(), true);
    assert.equal(JSON.stringify(h.render().messages.map(message => message.id)), '["m-older","m-latest"]');
    assert.equal(h.render().messagesHaveEarlier, false);
  }],
  ['late planning draft response from the previous account cannot replace the current account', async () => {
    const h = createHarness(), old = deferred(), started = deferred();
    h.draftPages.set('A', async () => { started.resolve(); return old.promise; });
    const oldLogin = h.render().doLogin('A', 'password');
    await started.promise;
    h.draftPages.delete('A');
    await h.render().doLogin('B', 'password');
    old.resolve({ journeyId: 'J-A', title: 'A', condition: { preference: { userId: 'A', status: 'CONFIRMED', mustVisit: [], avoidVisit: [] }, missing: [], conflicts: [] },
      messages: [{ id: 'a-message', role: 'user', text: 'private A', createdAt: '2026-12-10T00:00:00Z' }], messagesTotal: 1, messagesHasMore: false });
    await oldLogin;
    assert.equal(h.render().token, 'B');
    assert.equal(h.render().messages.some(message => message.text === 'private A'), false);
  }],
  ['a manual adoption keeps its undo token when other legs finish supplementation and undo stays restored',async()=>{
    const h=createHarness();await h.login();await h.render().generate();const originalPref=h.render().condition.preference;
    const manualPlan={...h.plan,legs:h.plan.legs.map(leg=>leg.seq===2?{...leg,routeId:'manual-scheme-2',userSelected:true,seconds:600}:leg)};
    h.api.recomputeItinerary=async()=>({before:h.plan,after:manualPlan,changes:['手动采用方案2'],beforePreference:originalPref,afterPreference:originalPref,proposalToken:'manual-proposal'});
    let adoptionCount=0;const adopt=h.api.adoptAdjustment;h.api.adoptAdjustment=async token=>({...await adopt(token),undoToken:++adoptionCount===1?'manual-undo':'auto-undo',planReceipt:adoptionCount===1?'manual-receipt':'auto-receipt'});
    await h.render().recompute({routeSelection:{legSeq:2,routeId:'manual-scheme-2'}});await h.render().adoptAdjustment();const displayed=h.render().itinerary;
    let comparisons=0;h.api.recomputeItinerary=async()=>{comparisons++;return{before:displayed,after:{...displayed,legs:displayed.legs.map(leg=>({...leg,seconds:leg.seconds+60}))},changes:['其他段补拉'],beforePreference:originalPref,afterPreference:originalPref,proposalToken:'auto-proposal'};};
    assert.equal(await h.render().applyRouteRepairs([{legSeq:1,routeId:'other-leg-quote'}]),false);assert.equal(comparisons,0);assert.equal(adoptionCount,1);assert.equal(h.render().itinerary,displayed);
    h.api.undoRecompute=async payload=>{assert.equal(payload.undoToken,'manual-undo');assert.equal(payload.basePlanReceipt,'manual-receipt');return{before:displayed,after:h.plan,beforePreference:originalPref,afterPreference:originalPref,changes:['撤销方案2'],planReceipt:'restored-before-manual'};};
    assert.equal(await h.render().undoRecompute(),true);assert.equal(h.render().itinerary.legs[1].seconds,360);assert.equal(h.render().itinerary.planReceipt,'restored-before-manual');
    assert.equal(await h.render().applyRouteRepairs([{legSeq:1,routeId:'other-leg-quote'}]),false);assert.equal(comparisons,0);assert.equal(adoptionCount,1);
  }],
  ['automatic batch filtering protects manual route identity and still adopts other legs',async()=>{
    const h=createHarness();await h.login();h.plan.legs[0]={...h.plan.legs[0],userSelected:true,routeId:'manual-scheme-2'};await h.render().generate();let submitted;
    const recompute=h.api.recomputeItinerary;h.api.recomputeItinerary=async payload=>{submitted=payload;return recompute(payload);};
    assert.equal(await h.render().applyRouteRepairs([{legSeq:1,routeId:'new-recommendation'},{legSeq:2,routeId:'unlocked-quote'}]),true);
    assert.equal(JSON.stringify(submitted.routeSelections),'[{"legSeq":2,"routeId":"unlocked-quote"}]');
    assert.equal(h.render().itinerary.legs[0].routeId,'manual-scheme-2');assert.equal(h.render().itinerary.legs[0].userSelected,true);
  }],
  ['late automatic comparison after logout cannot adopt or restore the old account plan',async()=>{
    const h=createHarness();await h.login();await h.render().generate();const response=deferred();let adopted=0;
    h.api.recomputeItinerary=()=>response.promise;h.api.adoptAdjustment=async()=>{adopted++;};
    const applying=h.render().applyRouteRepairs([{legSeq:2,routeId:'quote'}]);h.render().logout();
    response.resolve({before:h.plan,after:h.plan,afterPreference:{status:'CONFIRMED'},proposalToken:'old-proposal'});await applying;
    assert.equal(adopted,0);assert.equal(h.render().itinerary,null);assert.equal(h.render().routeRepairSessionKey,null);
  }],
  ['a manual request started during automatic comparison retains control of its preview',async()=>{
    const h=createHarness();await h.login();await h.render().generate();const auto=deferred(),manual=deferred();let count=0,adopted=0;
    h.api.recomputeItinerary=()=>++count===1?auto.promise:manual.promise;h.api.adoptAdjustment=async()=>{adopted++;};
    const applying=h.render().applyRouteRepairs([{legSeq:2,routeId:'quote'}]);const comparing=h.render().recompute({addAvoid:['spot-1']});
    const pref=h.render().condition.preference;auto.resolve({before:h.plan,after:h.plan,changes:[],beforePreference:pref,afterPreference:pref,proposalToken:'auto-proposal'});await applying;
    manual.resolve({before:h.plan,after:h.plan,changes:[],beforePreference:pref,afterPreference:pref,proposalToken:'manual-proposal'});await comparing;
    assert.equal(adopted,0);assert.equal(h.render().adjustmentPreview.proposalToken,'manual-proposal');
  }],
  ['successful geometry quotes are adopted as one server batch while retaining the repair session',async()=>{
    const h=createHarness();await h.login();await h.render().generate();const session=h.render().routeRepairSessionKey,original=h.render().itinerary;let submitted;
    h.api.recomputeItinerary=async payload=>{submitted=payload;return{before:original,after:{...original,legs:original.legs.map(leg=>({...leg,seconds:leg.seconds+60,geometryQuality:'FULL'})),summary:{totalMinutes:27},validation:{passed:true}},changes:['补拉路线已更新'],beforePreference:h.render().condition.preference,afterPreference:h.render().condition.preference,proposalToken:'repair-proposal'};};
    const success=await h.render().applyRouteRepairs([{legSeq:2,routeId:'actual-quote'}]);assert.equal(success,true);
    assert.equal(JSON.stringify(submitted),'{"routeSelections":[{"legSeq":2,"routeId":"actual-quote"}],"basePlanReceipt":"signed-plan-1"}');
    assert.equal(h.render().itinerary.legs[1].seconds,420);assert.equal(h.render().itinerary.summary.totalMinutes,27);assert.equal(h.render().routeRepairSessionKey,session);assert.equal(h.render().canUndo,true);
    assert.equal(await h.render().applyRouteRepairs([{legSeq:2,routeId:'actual-quote'}]),false);
  }],
  ['automatic repair does not displace a manual comparison preview',async()=>{
    const h=createHarness();await h.login();await h.render().generate();await h.render().recompute({addAvoid:['spot-1']});const preview=h.render().adjustmentPreview;let calls=0;
    h.api.recomputeItinerary=async()=>{calls++;};assert.equal(await h.render().applyRouteRepairs([{legSeq:2,routeId:'quote'}]),false);assert.equal(calls,0);assert.equal(h.render().adjustmentPreview,preview);
  }],
  ['failed independent validation preserves the original signed plan without adoption',async()=>{
    const h=createHarness();await h.login();await h.render().generate();let adopted=0;
    h.api.recomputeItinerary=async()=>{throw new h.client.ApiError(3001,'补拉路线超出确认时间');};h.api.adoptAdjustment=async()=>{adopted++;};
    assert.equal(await h.render().applyRouteRepairs([{legSeq:2,routeId:'quote'}]),false);assert.equal(adopted,0);assert.equal(h.render().itinerary,h.plan);assert.match(h.render().workflowError,/超出确认时间/);
  }],
  ['lost automatic adoption keeps the same proposal for the existing retry action',async()=>{
    const h=createHarness();await h.login();await h.render().generate();const session=h.render().routeRepairSessionKey,adopt=h.api.adoptAdjustment;let accepted;
    h.api.adoptAdjustment=async token=>{accepted=await adopt(token);throw new Error('response lost');};
    assert.equal(await h.render().applyRouteRepairs([{legSeq:2,routeId:'quote'}]),false);assert.equal(h.render().adoptionUncertain,true);const preview=h.render().adjustmentPreview;assert.ok(preview.proposalToken);
    h.api.adoptAdjustment=async token=>{assert.equal(token,preview.proposalToken);return accepted;};assert.equal(await h.render().adoptAdjustment(),true);assert.equal(h.render().routeRepairSessionKey,session);
  }],
  ['undoing automatic supplementation cannot immediately reapply it or spend another attempt',async()=>{
    const h=createHarness();await h.login();await h.render().generate();const originalPref=h.render().condition.preference;await h.render().applyRouteRepairs([{legSeq:2,routeId:'quote'}]);const session=h.render().routeRepairSessionKey;
    h.api.undoRecompute=async()=>({after:h.plan,afterPreference:originalPref,changes:['撤销补拉'],planReceipt:'restored-receipt'});await h.render().undoRecompute();assert.equal(h.render().routeRepairSessionKey,session);
    let calls=0;h.api.recomputeItinerary=async()=>{calls++;};assert.equal(await h.render().applyRouteRepairs([{legSeq:2,routeId:'quote'}]),false);assert.equal(calls,0);
  }],
  ['preview cancellation retains saved receipt, condition, and active plan', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); await h.render().persistTrip();
    const original = h.render().condition, receipt = h.render().savedReceipt;
    await h.render().recompute({ addAvoid: ['spot-1'] });
    assert.equal(h.render().itinerary, h.plan); assert.equal(h.render().condition, original); assert.equal(h.render().savedReceipt, receipt); assert.equal(h.render().planDirty, false);
    h.render().discardAdjustment(); assert.equal(h.render().adjustmentPreview, null); assert.equal(h.render().itinerary, h.plan); assert.equal(h.render().condition, original);
  }],
  ['lost adoption response keeps proposal token and forbids misleading cancellation until retry synchronizes', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); await h.render().recompute({ addAvoid: ['spot-1'] });
    const original = h.render().condition, preview = h.render().adjustmentPreview, adopt = h.api.adoptAdjustment;
    let accepted; h.api.adoptAdjustment = async token => { accepted = await adopt(token); throw new Error('response lost'); };
    assert.equal(await h.render().adoptAdjustment(), false); assert.equal(h.render().adoptionUncertain, true); assert.equal(h.render().itinerary, h.plan); assert.equal(h.render().condition, original);
    h.render().discardAdjustment(); assert.equal(h.render().adjustmentPreview, preview);
    h.api.adoptAdjustment = async token => { assert.equal(token, preview.proposalToken); return accepted; };
    assert.equal(await h.render().adoptAdjustment(), true); assert.equal(h.render().adoptionUncertain, false); assert.equal(h.render().itinerary.planReceipt, accepted.planReceipt);
  }],
  ['save review requires explicit acceptance of the same token and invalid review never commits', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    const review = { status: 'REVIEW_REQUIRED', refreshedPlan: { ...h.plan, planReceipt: 'fresh-plan' }, changes: ['travel time changed'], canSave: true, reviewToken: 'review-1' };
    h.api.saveTrip = async payload => { assert.equal(payload.planReceipt, h.plan.planReceipt); return review; };
    assert.equal(await h.render().persistTrip(3), null); assert.equal(h.render().itinerary, h.plan); assert.equal(h.render().savedReceipt, null);
    h.render().discardSaveReview(); assert.equal(h.render().saveReview, null); assert.equal(h.render().itinerary, h.plan);
    await h.render().persistTrip(3); h.api.saveTrip = async payload => { assert.equal(payload.reviewToken, review.reviewToken); assert.equal(payload.planReceipt, undefined); assert.equal(payload.expectedVersionNo, 3); return { status: 'SAVED', versionId: 'v4', versionNo: 4, created: true }; };
    await h.render().acceptSaveReview(); assert.equal(h.render().itinerary, review.refreshedPlan); assert.equal(h.render().savedReceipt.versionNo, 4);
    const invalid = { ...review, canSave: false, reviewToken: undefined, refreshedPlan: { ...review.refreshedPlan, validation: { passed: false } } };
    h.api.saveTrip = async () => invalid; await h.render().persistTrip(); let commits = 0; h.api.saveTrip = async () => { commits++; };
    assert.equal(await h.render().acceptSaveReview(), null); assert.equal(commits, 0); assert.equal(h.render().saveReview, invalid);
  }],
  ['lost reviewed save response blocks cancellation and retries the same review token', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    const review = { status: 'REVIEW_REQUIRED', refreshedPlan: { ...h.plan, planReceipt: 'fresh-plan' }, changes: [], canSave: true, reviewToken: 'review-lost' };
    h.api.saveTrip = async () => review; await h.render().persistTrip(1);
    h.api.saveTrip = async () => { throw new Error('response lost'); }; await h.render().acceptSaveReview();
    assert.equal(h.render().saveUncertain, true); h.render().discardSaveReview(); assert.equal(h.render().saveReview, review);
    h.api.saveTrip = async payload => { assert.equal(payload.reviewToken, review.reviewToken); assert.equal(payload.expectedVersionNo, 1); return { status: 'SAVED', versionId: 'v2', versionNo: 2, created: false }; };
    await h.render().acceptSaveReview(); assert.equal(h.render().saveUncertain, false); assert.equal(h.render().savedReceipt.versionNo, 2);
  }],
  ['lost direct save response retries the displayed plan receipt without inventing a new version', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); let first;
    h.api.saveTrip = async payload => { first = payload; throw new Error('response lost'); }; await h.render().persistTrip(1);
    assert.equal(h.render().saveUncertain, true); assert.equal(h.render().savedReceipt, null); assert.equal(h.render().itinerary, h.plan);
    h.api.saveTrip = async payload => { assert.equal(JSON.stringify(payload), JSON.stringify(first)); return { status: 'SAVED', versionId: 'v2', versionNo: 2, created: false }; };
    await h.render().persistTrip(1); assert.equal(h.render().saveUncertain, false); assert.equal(h.render().savedReceipt.versionNo, 2);
  }],
  ['stale receipt and optimistic version conflict produce distinct recovery states', async () => {
    for (const reason of ['PLAN_REGENERATION_REQUIRED', 'VERSION_CONFLICT']) {
      const h = createHarness(); await h.login(); await h.render().generate();
      h.api.saveTrip = async () => { throw new h.client.ApiError(4001, 'recover', { reason }); }; await h.render().persistTrip();
      assert.equal(h.render().planNeedsRegeneration, reason === 'PLAN_REGENERATION_REQUIRED'); assert.equal(h.render().versionConflict, reason === 'VERSION_CONFLICT'); assert.equal(h.render().itinerary, h.plan);
    }
  }],
  ['receipt-less legacy plan stays visible but cannot preview, undo, or save', async () => {
    const h = createHarness(); await h.login(); delete h.plan.planReceipt; await h.render().generate(); let writes = 0;
    h.api.recomputeItinerary = h.api.saveTrip = h.api.undoRecompute = async () => { writes++; };
    await h.render().recompute({}); await h.render().persistTrip(); await h.render().undoRecompute();
    assert.equal(writes, 0); assert.equal(h.render().itinerary, h.plan); assert.equal(h.render().planNeedsRegeneration, true);
  }],
  ['lost undo response marks uncertainty and retries the same undo and baseline tokens', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); const original = h.render().condition.preference;
    await h.render().recompute({ addAvoid: ['spot-1'] }); await h.render().adoptAdjustment(); await h.render().persistTrip(); const adopted = h.render().itinerary; let first;
    h.api.undoRecompute = async payload => { first = payload; throw new Error('response lost'); }; await h.render().undoRecompute();
    assert.equal(h.render().undoUncertain, true); assert.equal(h.render().itinerary, adopted); assert.equal(h.render().canUndo, true);
    let newWrites = 0; h.api.saveTrip = h.api.recomputeItinerary = async () => { newWrites++; };
    await h.render().persistTrip(); await h.render().recompute({}); assert.equal(newWrites, 0);
    h.api.undoRecompute = async payload => { assert.equal(JSON.stringify(payload), JSON.stringify(first)); return { before: adopted, after: h.plan, beforePreference: h.render().condition.preference, afterPreference: original, changes: ['restored'], planReceipt: 'restored-receipt' }; };
    assert.equal(await h.render().undoRecompute(), true); assert.equal(h.render().undoUncertain, false); assert.equal(h.render().itinerary.planReceipt, 'restored-receipt'); assert.equal(h.render().savedReceipt, null); assert.equal(h.render().planDirty, true);
  }],
  ['refresh after cancelled server edit clears the obsolete plan receipt and undo', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    h.api.recomputeItinerary = async () => ({ before: h.plan, after: h.plan, changes: [], proposalToken: 'same-proposal', beforePreference: h.render().condition.preference, afterPreference: h.render().condition.preference });
    await h.render().recompute({}); await h.render().adoptAdjustment(); await h.render().persistTrip();
    assert.equal(h.render().canUndo, true); assert.equal(h.render().savedReceipt.versionNo, 1);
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
    h.api.recomputeItinerary = async () => ({ before: h.plan, after: h.plan, changes: [], proposalToken: 'same-proposal', beforePreference: h.render().condition.preference, afterPreference: h.render().condition.preference });
    await h.render().recompute({}); await h.render().adoptAdjustment(); await h.render().persistTrip();
    const adopted = h.render().itinerary;
    const original = h.render().condition.preference;
    h.api.getCondition = async () => ({ preference: { ...original, updatedAt: '2026-10-09T02:00:00Z', fieldStates: {}, fieldNotes: {} }, missing: [], conflicts: [] });
    await h.render().refreshCondition(); assert.equal(h.render().itinerary, adopted);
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
  ['adopted proposal binds its plan receipt to adjusted conditions across refresh', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    await h.render().recompute({ addAvoid: ['spot-1'] }); await h.render().adoptAdjustment(); const changed = h.render().itinerary;
    assert.equal(changed.activities[0].attractionId, 'spot-2'); await h.render().refreshCondition();
    assert.equal(h.render().itinerary, changed);
    const matching = h.render().condition;
    h.api.getCondition = async () => ({ ...matching, preference: { ...matching.preference, partySize: 9 } });
    await h.render().refreshCondition(); assert.equal(h.render().itinerary, null);
  }],
  ['unrelated refreshed conditions invalidate the active plan and pending proposal', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); const original = h.render().condition;
    h.api.getCondition = async () => ({ ...original, preference: { ...original.preference, avoidVisit: ['spot-1'], partySize: 9 } });
    await h.render().recompute({ addAvoid: ['spot-1'] }); assert.equal(h.render().itinerary, h.plan);
    await h.render().refreshCondition(); assert.equal(h.render().itinerary, null); assert.equal(h.render().adjustmentPreview, null);
  }],
  ['undo uses the server token and restores server-confirmed selection as unsaved', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    const original = h.render().condition.preference;
    const changed = { ...h.plan, activities: [{ seq: 1, attractionId: 'spot-2', legMode: 'BIKE' }] };
    h.api.recomputeItinerary = async () => ({ before: h.plan, after: changed, changes: ['changed'], proposalToken: 'proposal-1', beforePreference: original, afterPreference: { ...original, mustVisit: ['spot-2'] } });
    await h.render().recompute({ addMust: ['spot-2'] }); await h.render().adoptAdjustment();
    assert.equal(h.render().canUndo, true); assert.equal(h.render().previousPlan, h.plan);
    let request;
    h.api.undoRecompute = async payload => { request = payload; return { before: changed, after: h.plan, changes: ['restored'], beforePreference: h.render().condition.preference, afterPreference: original, planReceipt: 'signed-restored-1' }; };
    assert.equal(await h.render().undoRecompute(), true);
    assert.equal(request.undoToken, 'undo-1'); assert.equal(request.basePlanReceipt, 'signed-adopted-1');
    assert.equal(h.render().itinerary.activities, h.plan.activities); assert.equal(h.render().itinerary.planReceipt, 'signed-restored-1'); assert.equal(h.render().condition.preference, original); assert.equal(h.render().planDirty, true); assert.equal(h.render().canUndo, false);
  }],
  ['failed undo retains displayed result and remains retryable', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    await h.render().recompute({ addMust: ['spot-1'] }); await h.render().adoptAdjustment(); const adopted = h.render().itinerary;
    h.api.undoRecompute = async () => { throw new Error('offline'); };
    assert.equal(await h.render().undoRecompute(), false); assert.equal(h.render().itinerary, adopted); assert.equal(h.render().canUndo, true);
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
  ['recompute sends the signed displayed baseline preserving order and terminal mode identity', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); let request;
    h.api.recomputeItinerary = async payload => { request = payload; return { before: h.plan, after: h.plan, changes: [] }; };
    await h.render().recompute({ addMust: ['spot-1'] });
    assert.equal(request.basePlanReceipt, h.plan.planReceipt);
    assert.deepEqual(Object.keys(request).sort(), ['addMust', 'basePlanReceipt']);
    assert.equal(h.render().itinerary.activities[0].legMode, 'WALK'); assert.equal(h.render().itinerary.legs.at(-1).mode, 'BIKE');
  }],
  ['late undo cannot restore a prior account plan', async () => {
    const h = createHarness(); await h.login(); await h.render().generate();
    await h.render().recompute({ addMust: ['spot-1'] }); await h.render().adoptAdjustment(); const d = deferred(); h.api.undoRecompute = () => d.promise;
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
    h.api.saveTrip = async () => ({ status: 'SAVED', versionId: 'v1', versionNo: 1, created: true, warnings: ['已保存为自有估算安排'] });
    await h.render().persistTrip(); assert.match(h.render().notice, /自有估算/);
  }],
  ['saving authorizes displayed ingress and terminal choices with receipt and optimistic version', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); let payload;
    h.api.saveTrip = async submitted => { payload = submitted; return { status: 'SAVED', versionId: 'v4', versionNo: 4, created: true }; };
    await h.render().persistTrip(3);
    assert.equal(payload.planReceipt, h.plan.planReceipt);
    assert.deepEqual(Object.keys(payload).sort(), ['expectedVersionNo', 'planReceipt']);
    assert.equal(h.render().itinerary.activities[0].legMode, 'WALK'); assert.equal(h.render().itinerary.legs.at(-1).mode, 'BIKE');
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
    const started = deferred(); h.api.generateItinerary = () => { started.resolve(); return d.promise; };
    const job = h.render().generate(); await started.promise; h.render().logout(); d.resolve(h.plan); await job;
    assert.equal(h.render().itinerary, null); assert.equal(h.render().busy, false);
  }],
  ['late old-session auth error cannot logout new account', async () => {
    const h = createHarness(); await h.login(); const d = deferred(); h.api.generateItinerary = () => d.promise;
    const started = deferred(); h.api.generateItinerary = () => { started.resolve(); return d.promise; };
    const job = h.render().generate(); await started.promise; h.render().logout(); await h.login('B'); d.reject(new h.client.ApiError(1002, 'expired A')); await job;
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
  ['history loading remains tracked independently after the blocking condition read finishes', async () => {
    const h = createHarness(); await h.login(); const a = deferred(), b = deferred(); const original = h.render().condition;
    h.api.getCondition = () => a.promise; h.api.listTrips = () => b.promise;
    const ja = h.render().refreshCondition(), jb = h.render().loadVersions(); a.resolve(original); await ja;
    assert.equal(h.render().busy, false); assert.equal(h.render().versionsLoading, true); b.resolve({ items: [] }); await jb; assert.equal(h.render().busy, false); assert.equal(h.render().versionsLoading, false);
  }],
  ['recompute leaves conditions and saved plan unchanged until explicit adoption', async () => {
    const h = createHarness(); await h.login(); await h.render().generate(); await h.render().recompute({ addAvoid: ['spot-1'] });
    assert.equal(h.render().itinerary, h.plan); assert.equal(h.render().condition.preference.avoidVisit.length, 0);
    assert.equal(h.render().adjustmentPreview.after.activities[0].attractionId, 'spot-2');
    await h.render().adoptAdjustment(); assert.equal(h.render().itinerary.activities[0].attractionId, 'spot-2'); assert.equal(h.render().condition.preference.avoidVisit[0], 'spot-1');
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

module.exports = { createHarness, deferred };
if (require.main === module) (async () => {
  let failed = 0;
  for (const [name, fn] of cases) {
    try { await fn(); process.stdout.write(`PASS ${name}\n`); }
    catch (e) { failed++; process.stdout.write(`FAIL ${name}: ${e.message}\n`); }
  }
  process.stdout.write(`${cases.length - failed}/${cases.length} passed\n`);
  process.exitCode = failed ? 1 : 0;
})();
