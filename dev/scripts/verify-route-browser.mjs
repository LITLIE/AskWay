/**
 * Real Chromium route acceptance, with workspace-owned disposable DB/profile.
 * node scripts/verify-route-browser.mjs
 * Existing Playwright/Chromium are read only; nothing is installed/downloaded.
 * Provider bodies, coordinates, instructions, keys and receipts stay in memory.
 * Screenshots are genuine UI evidence. Synthetic risk fixtures are labelled.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { createServer as createPortProbe } from 'node:net';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = realpathSync(resolve(project, '../..'));
const evidence = resolve(project, 'docs/route-upgrade-2026-10-31/browser-live');
const tempRoot = resolve(workspace, '.agent_tmp/route-browser');
function inside(path) {
  const r = relative(workspace, resolve(path));
  assert.ok(r && !r.startsWith('..') && !isAbsolute(r), 'WORKSPACE_CONTAINMENT_FAILED');
  let ancestor = resolve(path);
  while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  const real = relative(workspace, realpathSync(ancestor));
  assert.ok(!real.startsWith('..') && !isAbsolute(real), 'WORKSPACE_REALPATH_FAILED');
}
inside(evidence); inside(tempRoot);
mkdirSync(tempRoot, { recursive: true }); mkdirSync(evidence, { recursive: true });
const scratch = mkdtempSync(resolve(tempRoot, 'run-'));
for (const name of ['temp', 'appdata', 'localappdata', 'home', 'profile', 'cache']) mkdirSync(resolve(scratch, name), { recursive: true });
const dbPath = resolve(scratch, 'owned-catalog.sqlite');
// This precedes every import that could initialize appConfig or a database.
Object.assign(process.env, {
  TEMP: resolve(scratch, 'temp'), TMP: resolve(scratch, 'temp'), APPDATA: resolve(scratch, 'appdata'),
  LOCALAPPDATA: resolve(scratch, 'localappdata'), USERPROFILE: resolve(scratch, 'home'),
  NODE_DISABLE_COMPILE_CACHE: '1', NODE_COMPILE_CACHE: resolve(scratch, 'cache/node'),
  XDG_CACHE_HOME: resolve(scratch, 'cache'), npm_config_cache: resolve(scratch, 'cache/npm'),
  DB_PATH: dbPath, NODE_ENV: 'test', LOG_LEVEL: 'silent', MAP_PROVIDER: 'amap',
  LLM_API_KEY: '', LLM_BASE_URL: '', LLM_MODEL: '', LLM_FALLBACK_MODELS: '',
  JWT_SECRET: 'workspace-disposable-browser-route-acceptance-only',
});
const require = createRequire(resolve(project, 'askway-server/package.json'));
const serverEnv = require('dotenv').parse(readFileSync(resolve(project, 'askway-server/.env'), 'utf8'));
const webEnv = require('dotenv').parse(readFileSync(resolve(project, 'askway-web/.env.local'), 'utf8'));
process.env.AMAP_WEB_KEY = serverEnv.AMAP_WEB_KEY ?? '';
process.env.AMAP_WEB_BASE = serverEnv.AMAP_WEB_BASE ?? 'https://restapi.amap.com';
process.env.VITE_AMAP_JS_KEY = webEnv.VITE_AMAP_JS_KEY ?? '';
process.env.VITE_AMAP_SECURITY_CODE = webEnv.VITE_AMAP_SECURITY_CODE ?? '';
const runtime = process.env.ASKWAY_PLAYWRIGHT_MODULE || 'C:/Users/wzc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright';
const executablePath = process.env.ASKWAY_CHROMIUM_EXECUTABLE || 'C:/Users/wzc/AppData/Local/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe';
const report = {
  startedAt: new Date().toISOString(), browser: 'real headless Chromium', providerConfigured: !!process.env.AMAP_WEB_KEY,
  webSdkConfigured: !!process.env.VITE_AMAP_JS_KEY, securityCodeConfigured: !!process.env.VITE_AMAP_SECURITY_CODE,
  businessDatabaseWritten: false, businessAccountCreated: false, providerPayloadsPersisted: false,
  rawInstructionsPersisted: false, geometryPersisted: false, credentialsPersisted: false, receiptsPersisted: false,
  realDeviceVerified: false, a4GuiVerified: false, a4Status: 'GUI_EVIDENCE_NOT_COLLECTED', a2: [], degradation: [], actions: [], screenshots: [], http: [], pageErrorCount: 0,
};
// Resume only safe previously verified metadata, not provider payloads or app state.
// This avoids repeating live modes after a harness-only navigation correction.
if(process.argv.includes('--resume')&&existsSync(resolve(evidence,'result.json'))){
  const previous=JSON.parse(readFileSync(resolve(evidence,'result.json'),'utf8'));
  report.a2=previous.a2.filter(row=>row.passed===true).map(row=>({...row,runStartedAt:row.runStartedAt??(previous.priorAcceptedModeCount>0&&row.mode==='WALK'?previous.priorRunStartedAt:previous.startedAt)}));
  report.priorRunStartedAt=previous.startedAt;
  report.priorAcceptedModeCount=report.a2.length;
  report.degradation=(previous.degradation??[]).filter(row=>row.passed===true).map(row=>({...row,runStartedAt:row.runStartedAt??previous.startedAt}));
  report.priorDegradationPassCount=report.degradation.length;
  if(previous.a4?.passed===true){report.a4=previous.a4;report.a4GuiVerified=true;report.a4Status='PASS';}
  report.screenshots=previous.screenshots.filter(name=>/^a2-[a-z]+-steps\.png$|^synthetic-[a-z_]+\.png$|^a4-controlled-network-failure\.png$/.test(name));
}
const originalFetch = globalThis.fetch;
let active = 0, maximum = 0, phase = 'SETUP';
const pending = [], rawResponses = [];
const mapResponseMetadata=[];
const safeError = error => ({ name: ['Error','TypeError','SyntaxError','AbortError','TimeoutError','AssertionError','AppError','SqliteError'].includes(error?.name) ? error.name : 'Error', ...(Number.isInteger(error?.code) ? { code: error.code } : {}), ...(/^[A-Z_]+$/.test(error?.message ?? '') ? {check:error.message} : {}) });
globalThis.fetch = async (input, options) => {
  const url = new URL(typeof input === 'string' ? input : input.url ?? input);
  if (url.hostname !== 'restapi.amap.com') return originalFetch(input, options);
  if (active >= 3) await new Promise(done => pending.push(done));
  active++; maximum = Math.max(maximum, active);
  const record = { phase, pathname: url.pathname };
  report.http.push(record);
  try {
    if(phase==='A4_CONTROLLED_NETWORK_FAILURE'){
      // The real temporary API/provider stack handles this TypeError. It is
      // isolated to this process; no OS network settings or key file changes.
      record.controlledNetworkFailure=true;
      throw new TypeError('CONTROLLED_NETWORK_FAILURE');
    }
    const response = await originalFetch(input, options);
    record.status = response.status;
    const json = await response.clone().json();
    // No URL/query/body is logged or saved. Bounds and raw provider JSON are memory only.
    const location = name => { const [lng,lat] = (url.searchParams.get(name) ?? '').split(',').map(Number); return {lat,lng}; };
    rawResponses.push({ json, pathname: url.pathname, from: location('origin'), to: location('destination'), phase });
    return response;
  } catch (error) { record.error = safeError(error); throw error; }
  finally { active--; pending.shift()?.(); }
};
let database, api, vite, context, page;
let syntheticPlan, latestUiPlan;
const livePlans = [];
const action = name => report.actions.push(name);
async function shot(name) {
  const path = resolve(evidence, name); inside(path);
  await page.screenshot({ path, fullPage: true }); report.screenshots.push(name);
}
async function freePort() {
  const probe = createPortProbe();
  await new Promise((yes,no) => { probe.once('error',no); probe.listen(0,'127.0.0.1',yes); });
  const port = probe.address().port;
  await new Promise((yes,no) => probe.close(e => e ? no(e) : yes()));
  assert.ok(![3000,5173].includes(port)); return port;
}
async function httpClick(pathname, click, requestMatches = ()=>true) {
  const response = page.waitForResponse(r => new URL(r.url()).pathname === pathname && r.request().method() === 'POST' && requestMatches(r.request().postDataJSON()));
  const [r] = await Promise.all([response,click()]);
  const value = await r.json();
  assert.ok(value.data, 'API_RESPONSE_DATA_MISSING');
  return value;
}
async function mapAudit() {
  await page.waitForFunction(() => document.querySelector('.amap-container') || document.querySelector('canvas[aria-label^="行程顺序示意"]'), { timeout: 14000 });
  // This returns only metadata, never SDK options/path geometry.
  return page.evaluate(() => {
    const a = window.__routeAudit;
    const fallbackCanvas = !!document.querySelector('canvas[aria-label^="行程顺序示意"]');
    const sdkLoaded = !!window.AMap?.Map;
    const sdkRendered = !!document.querySelector('.amap-container') && !fallbackCanvas && a.sdkMapCount > 0;
    const lines = sdkRendered ? a.sdkLines : a.canvasLines;
    return { sdkLoaded, sdkRendered, fallbackCanvas, solidCount: lines.filter(x=>x==='solid').length,
      dashedCount: lines.filter(x=>x==='dashed').length, canvasPendingLabelCount:a.canvasPendingLabels,
      fallbackTimeout: /已自动降级.*超时/.test(document.body.innerText),
      fallbackAuthentication: /已自动降级.*认证/.test(document.body.innerText),
      pendingLabelPresent: document.body.innerText.includes('路线待查询'),
    };
  });
}
function instructionRawFor(leg, parseRoadRoute) {
  for (const capture of rawResponses) {
    const mode = capture.pathname.includes('bicycling') ? 'BIKE' : capture.pathname.includes('walking') ? 'WALK' : 'DRIVE';
    if (mode !== leg.mode) continue;
    const paths = (mode === 'BIKE' ? capture.json?.data : capture.json?.route)?.paths;
    for (const value of paths ?? []) {
      const parsed = parseRoadRoute(value, mode, capture.json?.route?.taxi_cost, {from:capture.from,to:capture.to}, 'normal');
      if (parsed?.routeId === leg.routeId) return { rawSteps:value.steps ?? [], parsedSteps:parsed.steps ?? [], parsedRoute:parsed };
    }
  }
  return undefined;
}
function stepDetails(index) { return page.getByRole('region', { name:'当前行程',exact:true }).locator('details').filter({ has:page.locator('summary').filter({hasText:'查看本段走法'}) }).nth(index); }
async function checkSteps(mode, plan, parseRoadRoute) {
  const legsWithSteps = plan.legs.filter(leg=>leg.steps?.length);
  const leg = legsWithSteps.find(leg=>!leg.noMovement && leg.source==='amap');
  assert.ok(leg, 'NO_REAL_MOVING_LEG_WITH_STEPS');
  const actualRaw = instructionRawFor(leg, parseRoadRoute);
  assert.ok(actualRaw, 'SAME_RESPONSE_ROUTE_ID_NOT_FOUND');
  const details = stepDetails(legsWithSteps.indexOf(leg));
  await details.locator('summary').click();
  assert.equal(await details.getAttribute('open'), '');
  const texts = await details.locator('[data-step-index] .MuiTypography-body2').allTextContents();
  const uiInstructions = texts.map((text,index)=>text.replace(new RegExp(`^${index+1}\\. `),''));
  const apiInstructions = leg.steps.map(step=>step.instruction);
  const parsedInstructions = actualRaw.parsedSteps.map(step=>step.instruction);
  const rawInstructions = actualRaw.rawSteps.map(step=>step.instruction);
  const rawFieldsExist = actualRaw.rawSteps.every(step=>typeof step?.instruction==='string' && step.instruction.length>0);
  const rawToParsedEqual = rawFieldsExist && JSON.stringify(rawInstructions)===JSON.stringify(parsedInstructions);
  const rawToApiEqual = rawFieldsExist && JSON.stringify(rawInstructions)===JSON.stringify(apiInstructions);
  const apiToUiEqual = apiInstructions.length>0 && JSON.stringify(apiInstructions)===JSON.stringify(uiInstructions);
  const row = {mode,runStartedAt:report.startedAt,legSeq:leg.seq,source:'actual same-run AMap WS response',rawStepCount:rawInstructions.length,
    parsedStepCount:parsedInstructions.length,apiStepCount:apiInstructions.length,uiStepCount:uiInstructions.length,
    routeIdMatchedInMemory:true,rawFieldsExist,rawToParsedEqual,rawToApiEqual,apiToUiEqual,
    passed:rawToParsedEqual&&rawToApiEqual&&apiToUiEqual};
  report.a2.push(row); action(`${mode}_OPEN_REAL_STEPS`);
  await shot(`a2-${mode.toLowerCase()}-steps.png`);
  assert.ok(row.passed, 'STEP_INSTRUCTION_CHAIN_FAILED');
  return leg;
}
function scheduleEqual(a,b) {
  return JSON.stringify(a.legs.map(x=>[x.seq,x.routeId,x.seconds,x.plannedDepart,x.plannedArrive])) === JSON.stringify(b.legs.map(x=>[x.seq,x.routeId,x.seconds,x.plannedDepart,x.plannedArrive]));
}
async function schemeFlow(plan, parseRoadRoute) {
  const leg = plan.legs.find(x=>!x.noMovement&&x.source==='amap'&&x.alternatives?.length>=2);
  if (!leg) { report.schemeFlow={attempted:false,reason:'NO_REAL_SECOND_ALTERNATIVE',displayedCandidateButtonCount:await page.locator('[data-route-id]').count()}; return; }
  const buttons = page.getByRole('region',{name:'当前行程',exact:true}).locator(`[aria-label="第${leg.seq}段候选路线"]`);
  if(await buttons.locator('button').count()<2){report.schemeFlow={attempted:false,reason:'LIVE_PLAN_CANDIDATES_NOT_PRESENT_IN_DOM',apiAlternativeCount:leg.alternatives.length,displayedCandidateButtonCount:await page.locator('[data-route-id]').count()};return;}
  const clickedRouteId=await buttons.locator('button').nth(1).getAttribute('data-route-id');
  const clickedLiveRoute=instructionRawFor({routeId:clickedRouteId,mode:'DRIVE'},parseRoadRoute);
  assert.ok(clickedLiveRoute,'CLICKED_SCHEME_SAME_RAW_ROUTE_NOT_FOUND');
  const previewReply = await httpClick('/api/plan/recompute',()=>buttons.locator('button').nth(1).click(),
    body=>body?.routeSelection?.legSeq===leg.seq&&body?.routeSelection?.routeId===clickedRouteId);
  const preview=previewReply.data;
  action('DRIVE_CLICK_SCHEME_2');
  await page.getByRole('table',{name:'方案变化比较',exact:true}).waitFor({state:'visible'});
  action('DRIVE_COMPARE');
  const afterLeg = preview.after.legs.find(x=>x.seq===leg.seq);
  const routeSelectionEqual = afterLeg.routeId===clickedRouteId;
  const secondsEqual = afterLeg.seconds===clickedLiveRoute.parsedRoute.seconds;
  report.schemeFlow={attempted:true,legSeq:leg.seq,source:'actual live AMap alternative',alternativeCount:leg.alternatives.length,
    previewResponseCode:previewReply.code,clickedRouteMatchedSameRawResponse:true,routeSelectionEqual,secondsEqual,
    previewUserSelected:afterLeg.userSelected===true,passed:false,checkpoint:'VERIFY_PREVIEW_CHOSEN_ROUTE'};
  assert.ok(previewReply.code===0&&routeSelectionEqual&&secondsEqual,'API_PREVIEW_IGNORED_ROUTE_SELECTION');
  const adopt = (await httpClick('/api/plan/adopt',()=>page.getByRole('button',{name:'采用调整',exact:true}).click(),
    body=>body?.proposalToken===preview.proposalToken)).data;
  action('DRIVE_ADOPT');
  // Keep each proven checkpoint even if later UI synchronization fails.
  report.schemeFlow={...report.schemeFlow,attempted:true,source:'actual live AMap alternative',alternativeCount:leg.alternatives.length,
    clickedRouteMatchedSameRawResponse:true,routeSelectionEqual,secondsEqual,
    adoptedApiRouteEqual:adopt.after.legs.find(x=>x.seq===leg.seq)?.routeId===clickedRouteId,
    passed:false,checkpoint:'WAIT_FOR_ADOPTED_SCHEME_SELECTION'};
  await page.getByRole('button',{name:'采用调整',exact:true}).waitFor({state:'hidden'});
  await page.waitForFunction(routeId=>Array.from(document.querySelectorAll('[data-route-id]')).some(button=>button.getAttribute('data-route-id')===routeId&&button.getAttribute('aria-pressed')==='true'),clickedRouteId);
  // Screenshot waits for actual paint, allowing the post-adoption repair effect to start.
  await shot('drive-adoption-repair-start.png');
  await page.waitForFunction(()=>!document.body.innerText.includes('正在补查路线几何')&&Array.from(document.querySelectorAll('button')).some(button=>button.textContent.trim()==='重新生成'&&!button.disabled));
  const adoptedSelected = await buttons.locator(`button[data-route-id="${clickedRouteId}"]`).getAttribute('aria-pressed')==='true';
  const currentAfterRepair=latestUiPlan??adopt.after;
  const currentLeg=currentAfterRepair.legs.find(x=>x.seq===leg.seq);
  const userSelectedProtected=afterLeg.userSelected===true&&adopt.after.legs.find(x=>x.seq===leg.seq)?.userSelected===true&&currentLeg?.userSelected===true;
  const selectionPreservedAfterRepair=currentLeg?.routeId===clickedRouteId&&adoptedSelected;
  const scheduleFieldsEqual = scheduleEqual(preview.after,adopt.after);
  const validationEqual = preview.after.validation.passed===adopt.after.validation.passed &&
    preview.after.validation.verdict===adopt.after.validation.verdict &&
    JSON.stringify(preview.after.validation.violations)===JSON.stringify(adopt.after.validation.violations);
  const timesVisible = await page.getByRole('region',{name:'当前行程',exact:true}).evaluate((node, times)=>times.every(time=>node.textContent.includes(time)),
    [currentLeg.plannedDepart,currentLeg.plannedArrive].map(iso=>new Date(Date.parse(iso)+8*3600000).toISOString().slice(11,16)));
  action('DRIVE_CONFIRM_TIME_AND_VALIDATION');
  await shot('drive-scheme-2-adopted.png');
  const withAdoptedSteps=currentAfterRepair.legs.filter(x=>x.steps?.length);
  const adoptedDetails=stepDetails(withAdoptedSteps.findIndex(x=>x.seq===leg.seq));
  if(await adoptedDetails.getAttribute('open')===null)await adoptedDetails.locator('summary').click();
  action('DRIVE_OPEN_ADOPTED_STEPS');
  const adoptedTexts=await adoptedDetails.locator('[data-step-index] .MuiTypography-body2').allTextContents();
  const adoptedUiInstructions=adoptedTexts.map((text,index)=>text.replace(new RegExp(`^${index+1}\\. `),''));
  const adoptedStepInstructionsEqual=JSON.stringify(adoptedUiInstructions)===JSON.stringify(clickedLiveRoute.parsedSteps.map(x=>x.instruction));
  await shot('drive-scheme-2-steps.png');
  await adoptedDetails.locator('summary').click();action('DRIVE_RETURN_FROM_STEPS');
  const stepsClosed=await adoptedDetails.getAttribute('open')===null;
  const undo = (await httpClick('/api/plan/undo',()=>page.getByRole('button',{name:'撤销上次调整',exact:true}).click())).data;
  action('DRIVE_UNDO');
  await page.getByRole('button',{name:'撤销上次调整',exact:true}).waitFor({state:'hidden'});
  // Undo restores this actual preview's before snapshot, not an older generation
  // or an assumed first candidate. Background repairs may have changed either.
  const restored = scheduleEqual(preview.before,undo.after);
  const beforeSelectedRoute=preview.before.legs.find(x=>x.seq===leg.seq)?.routeId;
  const restoredRoute=undo.after.legs.find(x=>x.seq===leg.seq)?.routeId===beforeSelectedRoute;
  await shot('drive-scheme-2-undone.png');
  report.schemeFlow={attempted:true,source:'actual live AMap alternative',alternativeCount:leg.alternatives.length,
    clickedRouteMatchedSameRawResponse:true,routeSelectionEqual,secondsEqual,adoptedSelected,userSelectedProtected,selectionPreservedAfterRepair,
    scheduleFieldsEqual,validationEqual,timesVisible,adoptedStepCount:adoptedUiInstructions.length,adoptedStepInstructionsEqual,restored,restoredRoute,stepsClosed};
  report.schemeFlow.passed=Object.entries(report.schemeFlow).filter(([key,value])=>typeof value==='boolean'&&key!=='attempted').every(([,value])=>value);
}
async function controlledNetworkFailureScene() {
  if(report.a4?.passed===true)return;
  phase='A4_CONTROLLED_NETWORK_FAILURE';
  const beforeRevision=await page.evaluate(()=>window.__routeAudit.sdkMapCount);
  const generated=await httpClick('/api/plan/generate',()=>page.getByRole('button',{name:'重新生成',exact:true}).click());
  action('A4_CONTROLLED_BACKEND_NETWORK_FAILURE_GENERATE_REAL_UI');
  const moving=(generated.data.legs??[]).filter(leg=>!leg.noMovement);
  assert.ok(moving.length>0,'A4_NO_MOVING_LEGS');
  await page.waitForFunction(previous=>window.__routeAudit.sdkMapCount>previous||!!document.querySelector('canvas[aria-label^="行程顺序示意"]'),beforeRevision);
  await shot('a4-controlled-network-failure.png');
  await page.waitForFunction(()=>!document.body.innerText.includes('正在补查路线几何')&&Array.from(document.querySelectorAll('button')).some(button=>button.textContent.trim()==='重新生成'&&!button.disabled));
  const audit=await mapAudit();
  const uiNetworkFailureReasonPresent=await page.getByRole('region',{name:'当前行程',exact:true}).evaluate(node=>node.textContent.includes('网络连接失败'));
  const currentMapResponses=mapResponseMetadata.filter(row=>row.phase==='A4_CONTROLLED_NETWORK_FAILURE');
  const providerFailures=report.http.filter(row=>row.phase==='A4_CONTROLLED_NETWORK_FAILURE');
  const allApiMovingGeometryNone=moving.every(leg=>leg.geometryQuality==='NONE'&&(leg.geometrySegments?.length??0)===0);
  const apiNetworkReasonCount=moving.filter(leg=>leg.degradationReason==='NETWORK_ERROR').length;
  const mapNetworkReasonCount=currentMapResponses.filter(row=>row.networkError).length;
  report.a4={scenario:'CONTROLLED_NETWORK_FAILURE',source:'controlled network failure injected only into temporary backend WS fetch; actual API and browser UI',
    runStartedAt:report.startedAt,apiMovingLegCount:moving.length,allApiMovingGeometryNone,apiNetworkReasonCount,mapNetworkReasonCount,
    controlledProviderFailureCount:providerFailures.filter(row=>row.controlledNetworkFailure===true).length,
    actualProviderHttpRequestCount:providerFailures.filter(row=>Number.isInteger(row.status)).length,
    uiNetworkFailureReasonPresent,...audit};
  report.a4.passed=allApiMovingGeometryNone&&report.a4.controlledProviderFailureCount>0&&report.a4.actualProviderHttpRequestCount===0&&
    (apiNetworkReasonCount+mapNetworkReasonCount)>0&&uiNetworkFailureReasonPresent&&audit.pendingLabelPresent&&
    audit.sdkRendered&&audit.solidCount===0&&audit.dashedCount>0;
  report.a4GuiVerified=report.a4.passed;report.a4Status=report.a4.passed?'PASS':'FAIL';
  // Replace the first paint with the settled actual page for final evidence.
  const path=resolve(evidence,'a4-controlled-network-failure.png');inside(path);await page.screenshot({path,fullPage:true});
}
function makeSynthetic(base, scenario) {
  const plan = structuredClone(base);
  plan.planReceipt = `synthetic-browser-risk-${scenario}`;
  plan.legs = plan.legs.map(leg=>({...leg,source:'estimate',geometryQuality:'NONE',geometrySegments:[],gaps:[],steps:[],alternatives:[],polyline:undefined,degradationReason:'NO_RESULT'}));
  const target = plan.legs.find(leg=>!leg.noMovement);
  if (scenario==='PARTIAL') {
    const a=target.from.coord,b=target.to.coord;
    const mid=t=>({lat:a.lat+(b.lat-a.lat)*t,lng:a.lng+(b.lng-a.lng)*t});
    Object.assign(target,{source:'amap',geometryQuality:'PARTIAL',degradationReason:'GEOMETRY_GAP',
      geometrySegments:[{points:[a,mid(.35)],stepIndexes:[]},{points:[mid(.65),b],stepIndexes:[]}],
      gaps:[{from:mid(.35),to:mid(.65),reason:'MISSING_POLYLINE'}]});
  } else if (scenario==='INVALID_FULL') {
    Object.assign(target,{source:'amap',geometryQuality:'FULL',degradationReason:undefined,
      geometrySegments:[{points:[target.from.coord,{lat:999,lng:999}],stepIndexes:[]}]});
  } else {
    // Legacy line is intentional fixture input: NONE must never turn it into a solid road.
    Object.assign(target,{source:'amap',geometryQuality:'NONE',degradationReason:'NO_RESULT',polyline:`${target.from.coord.lng},${target.from.coord.lat};${target.to.coord.lng},${target.to.coord.lat}`});
  }
  return plan;
}
try {
  assert.ok(report.providerConfigured,'WS_KEY_UNCONFIGURED');
  assert.ok(existsSync(executablePath),'EXISTING_CHROMIUM_MISSING');
  const { chromium } = require(runtime);
  const built = path=>import(pathToFileURL(resolve(project,'askway-server/dist',path)).href);
  database = await built('db/index.js');
  assert.equal(database.resolveDbPath(),dbPath,'DATABASE_ISOLATION_FAILED');
  database.getDb(); report.databaseIsolationAsserted=true;
  const {runSeed}=await built('db/seed.js'); runSeed();
  // Match the original live probe's explicit seven-core attraction catalog.
  // This disposable database contains no business users/trips or provider fields.
  assert.equal(database.resolveDbPath(),dbPath,'DATABASE_ISOLATION_FAILED');
  const ownedIds=['ZS-001','ZS-002','ZS-003','ZS-004','ZS-005','ZS-006','ZS-007'];
  database.getDb().prepare(`DELETE FROM ATTRACTION WHERE attraction_id NOT IN (${ownedIds.map(()=>'?').join(',')})`).run(...ownedIds);
  assert.equal(database.getDb().prepare('SELECT COUNT(*) AS n FROM ATTRACTION').get().n,7,'OWNED_CATALOG_FILTER_FAILED');
  report.ownedCatalogAttractionCount=7;
  const {createApp}=await built('app.js');
  const {parseRoadRoute}=await built('modules/map/route-parser.js');
  const {createServer}=await import(pathToFileURL(resolve(project,'askway-web/node_modules/vite/dist/node/index.js')).href);
  api=createApp().listen(0,'127.0.0.1'); await new Promise(done=>api.once('listening',done));
  assert.ok(api.address().port!==3000);
  const port=await freePort();
  vite=await createServer({configFile:false,root:resolve(project,'askway-web'),cacheDir:resolve(scratch,'cache/vite'),
    envDir:resolve(project,'askway-web'),esbuild:{jsx:'automatic'},server:{host:'127.0.0.1',port,strictPort:true,
      proxy:{'/api':{target:`http://127.0.0.1:${api.address().port}`,changeOrigin:true}}},logLevel:'silent'});
  await vite.listen(); const origin=`http://127.0.0.1:${port}`;
  context=await chromium.launchPersistentContext(resolve(scratch,'profile'),{executablePath,headless:true,env:{...process.env},
    viewport:{width:1366,height:980},locale:'zh-CN',args:['--disable-breakpad','--disable-crash-reporter','--no-first-run',
      '--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync',
      `--disk-cache-dir=${resolve(scratch,'cache/browser')}`]});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    const allowed=['127.0.0.1','localhost'].includes(url.hostname)||url.hostname==='amap.com'||url.hostname.endsWith('.amap.com');
    return allowed?route.continue():route.abort();
  });
  await context.addInitScript(()=>{
    const audit=window.__routeAudit={sdkMapCount:0,sdkLines:[],canvasLines:[],canvasPendingLabels:0};
    let amap;
    const wrapped=new WeakSet();
    function instrument(value) {
      if(!value||wrapped.has(value)||!value.Map||!value.Polyline)return value;
      wrapped.add(value);
      value.Map=new Proxy(value.Map,{construct(target,args,newTarget){audit.sdkMapCount++;audit.sdkLines=[];return Reflect.construct(target,args,newTarget);}});
      value.Polyline=new Proxy(value.Polyline,{construct(target,args,newTarget){audit.sdkLines.push(args[0]?.strokeStyle==='dashed'?'dashed':'solid');return Reflect.construct(target,args,newTarget);}});
      return value;
    }
    Object.defineProperty(window,'AMap',{configurable:true,enumerable:true,get(){return amap;},set(value){amap=instrument(value);}});
    const fillRect=CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect=function(...args){if(this.fillStyle==='#eef3f7'){audit.canvasLines=[];audit.canvasPendingLabels=0;}return fillRect.apply(this,args);};
    const stroke=CanvasRenderingContext2D.prototype.stroke;
    CanvasRenderingContext2D.prototype.stroke=function(...args){if(this.lineWidth>=3&&!String(this.strokeStyle).startsWith('rgba'))audit.canvasLines.push(this.getLineDash().length?'dashed':'solid');return stroke.apply(this,args);};
    const fillText=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){if(text==='路线待查询')audit.canvasPendingLabels++;return fillText.call(this,text,...args);};
  });
  page=context.pages()[0]??await context.newPage(); page.setDefaultTimeout(18000);
  page.on('pageerror',()=>report.pageErrorCount++);
  page.on('response',async response=>{
    const path=new URL(response.url()).pathname;
    if(path==='/api/map/route'){
      const responsePhase=phase;
      try{const value=await response.json();mapResponseMetadata.push({phase:responsePhase,networkError:value.data?.degradationReason==='NETWORK_ERROR',geometryNone:value.data?.geometryQuality==='NONE'});}catch{}
    }
    if(['/api/plan/generate','/api/plan/adopt','/api/plan/undo'].includes(path)){
      try{const value=await response.json();const plan=path==='/api/plan/generate'?value.data:value.data?.after;if(plan?.legs)latestUiPlan=plan;}catch{}
    }
  });
  await page.goto(origin+'/plan');
  await page.getByRole('button',{name:'登录 / 注册',exact:true}).click();
  await page.getByRole('tab',{name:'注册',exact:true}).click();
  await page.getByRole('textbox',{name:'账号',exact:true}).fill('route_browser_test');
  await page.getByLabel('密码（≥ 6 位）').fill('disposable-route-browser-password');
  await page.getByRole('textbox',{name:'昵称',exact:true}).fill('路线验收临时用户');
  await page.getByRole('button',{name:'注册并登录',exact:true}).click();
  await page.getByRole('dialog').waitFor({state:'hidden'}); action('REGISTER_REAL_UI_DISPOSABLE_ACCOUNT');
  const token=await page.evaluate(()=>localStorage.getItem('askway.token')); assert.ok(token);
  const patch={tripDate:'2026-11-01',departTime:'08:00',durationLimit:900,origin:'海滨泳场',destination:'日月贝',
    budgetScope:'PER_GROUP',budgetAmount:10000,partySize:2,walkLimit:200000,
    mustVisit:['ZS-001','ZS-002','ZS-003','ZS-004','ZS-005','ZS-006','ZS-007'],avoidVisit:[],petNeed:false,allowedModes:['WALK']};
  // Real API initializes the full shared conditions; actual UI reads and confirms them.
  const patchReply=await originalFetch(origin+'/api/condition',{method:'PATCH',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(patch)});
  assert.equal((await patchReply.json()).code,0,'CONDITION_API_FAILED');
  action('SET_SEVEN_OWNED_CATALOG_CONDITIONS_REAL_API');
  await page.reload(); await page.getByRole('button',{name:'编辑允许交通',exact:true}).waitFor({state:'visible'});
  const labels={WALK:'步行',BIKE:'骑行',BUS:'公共交通',DRIVE:'驾车',TAXI:'打车'};
  for(const mode of ['WALK','BIKE','DRIVE']) {
    const priorStepPass=report.a2.some(row=>row.mode===mode&&row.passed);
    if(priorStepPass&&mode!=='DRIVE')continue;
    phase=mode;
    if(!await page.getByRole('button',{name:'编辑允许交通',exact:true}).isVisible())
      await page.getByRole('button',{name:/调整出行条件与对话/}).click();
    await page.getByRole('button',{name:'编辑允许交通',exact:true}).click();
    for(const [key,label] of Object.entries(labels))await page.getByRole('checkbox',{name:label,exact:true}).setChecked(key===mode);
    await page.getByRole('button',{name:'保存条件',exact:true}).click();
    await page.getByRole('button',{name:/^(接受暂定值并)?确认条件$/}).click(); action(`${mode}_SELECT_SINGLE_MODE_AND_CONFIRM_UI`);
    const value=await httpClick('/api/plan/generate',()=>page.getByRole('button',{name:/^(重新)?生成行程$|^重新生成$/}).click());
    const plan=value.data;
    assert.ok(plan.legs?.length&&plan.activities?.length===7,'SEVEN_CORE_PLAN_MISSING');
    assert.ok(plan.legs.every(leg=>leg.mode===mode),'SINGLE_MODE_PLAN_MISMATCH');
    await page.getByRole('region',{name:'当前行程',exact:true}).waitFor({state:'visible'});
    if(!priorStepPass){await checkSteps(mode,plan,parseRoadRoute);const audit=await mapAudit();report.a2.at(-1).map=audit;}
    livePlans.push(plan);
    if(mode==='DRIVE'){
      await page.waitForFunction(()=>!document.body.innerText.includes('正在补查路线几何')&&Array.from(document.querySelectorAll('button')).some(button=>button.textContent.trim()==='重新生成'&&!button.disabled));
      await page.getByRole('button',{name:'重新生成',exact:true}).click({trial:true});
      try{await schemeFlow(latestUiPlan??plan,parseRoadRoute);}catch(error){report.schemeFlow={...report.schemeFlow,attempted:true,passed:false,error:safeError(error)};await shot('scheme-failure.png');}
    }
  }
  report.sdkLoaded=report.a2.some(row=>row.map?.sdkLoaded); report.sdkRendered=report.a2.some(row=>row.map?.sdkRendered);
  // These response injections test presentation risk controls only, never real provider provenance.
  const needsSyntheticScenes=['NONE','PARTIAL','INVALID_FULL'].some(scenario=>!report.degradation.some(row=>row.scenario===scenario&&row.passed));
  if(needsSyntheticScenes){
  await page.route('**/api/plan/generate',route=>route.fulfill({status:200,contentType:'application/json',headers:{'Cache-Control':'no-store'},
    body:JSON.stringify({code:0,message:'synthetic browser risk fixture',data:syntheticPlan})}));
  await page.route('**/api/map/route',route=>route.fulfill({status:200,contentType:'application/json',headers:{'Cache-Control':'no-store'},
    body:JSON.stringify({code:0,data:{source:'estimate',mode:'DRIVE',seconds:1,meters:1,geometryQuality:'NONE',geometrySegments:[],gaps:[],steps:[],alternatives:[],degradationReason:'NO_RESULT'}})}));
  for(const scenario of ['NONE','PARTIAL','INVALID_FULL']) {
    if(report.degradation.some(row=>row.scenario===scenario&&row.passed))continue;
    phase=`SYNTHETIC_${scenario}`;syntheticPlan=makeSynthetic(livePlans.at(-1),scenario);
    const beforeRevision=await page.evaluate(()=>window.__routeAudit.sdkMapCount);
    await httpClick('/api/plan/generate',()=>page.getByRole('button',{name:'重新生成',exact:true}).click());
    action(`SYNTHETIC_${scenario}_GENERATE_UI`);
    await page.waitForFunction(previous=>window.__routeAudit.sdkMapCount>previous||!!document.querySelector('canvas[aria-label^="行程顺序示意"]'),beforeRevision);
    await shot(`synthetic-${scenario.toLowerCase()}.png`);
    const audit=await mapAudit();
    const row={scenario,runStartedAt:report.startedAt,source:'synthetic fixture injected in real browser, not AMap provider data',...audit,
      passed:scenario==='PARTIAL'?audit.solidCount===2&&audit.dashedCount>0&&audit.pendingLabelPresent:audit.solidCount===0&&audit.dashedCount>0&&audit.pendingLabelPresent};
    report.degradation.push(row);
  }
  await page.unroute('**/api/plan/generate');await page.unroute('**/api/map/route');
  }
  await controlledNetworkFailureScene();
  report.uiRenderingVerified=true;
} catch(error) {
  report.error=safeError(error); report.failedPhase=phase;
  if(page)await shot('failure.png').catch(()=>{});
} finally {
  globalThis.fetch=originalFetch;
  if(context)await context.close().catch(error=>report.cleanupError=safeError(error));
  if(vite)await vite.close().catch(error=>report.cleanupError=safeError(error));
  if(api)await new Promise((yes,no)=>api.close(error=>error?no(error):yes())).catch(error=>report.cleanupError=safeError(error));
  try{database?.closeDatabase();}catch(error){report.cleanupError=safeError(error);}
  rawResponses.length=0;mapResponseMetadata.length=0;livePlans.length=0;syntheticPlan=undefined;
  try{inside(scratch);assert.equal(realpathSync(scratch),scratch);rmSync(scratch,{recursive:true,force:true});report.temporaryProfileAndDatabaseRemoved=!existsSync(scratch);}catch(error){report.cleanupError=safeError(error);}
  report.maximumObservedWsConcurrency=maximum;
  report.finishedAt=new Date().toISOString();
  report.passed=report.a2.length===3&&report.a2.every(row=>row.passed)&&report.degradation.length===3&&report.degradation.every(row=>row.passed)&&
    report.schemeFlow?.passed===true&&report.a4?.passed===true&&report.temporaryProfileAndDatabaseRemoved===true&&maximum<=3&&!report.error;
  report.exitCode=report.passed?0:1;
  writeFileSync(resolve(evidence,'result.json'),JSON.stringify(report,null,2)+'\n','utf8');
  console.log(JSON.stringify(report,null,2)); process.exitCode=report.exitCode;
}
