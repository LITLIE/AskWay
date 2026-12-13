/** G2 actual Chromium UI verifier. SDK, POI and positions are explicitly controlled synthetic inputs. */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { createServer as portProbe } from 'node:net';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '..'), workspace = resolve(project, '../..');
const evidence = resolve(project, process.env.ASKWAY_EVIDENCE_DIR || `docs/free-points-location-2026-11-06/browser/g2-run-${Date.now()}`);
assert.ok(['docs/free-points-location-2026-11-06/browser','docs/along-route-poi-2026-11-06/browser'].some(base => evidence.startsWith(resolve(project, base) + sep)));
assert.ok(!existsSync(resolve(evidence, 'result.json')), 'Never overwrite a completed attempt');
// R1 never deletes or writes the earlier browser-g2 directory whose cleanup was denied.
const parent = resolve(workspace, process.env.ASKWAY_BROWSER_TMP_ROOT || '.agent_tmp/askway-g2/browser-g2-r1');
assert.ok(parent.startsWith(workspace + sep)); mkdirSync(parent, { recursive: true }); mkdirSync(evidence, { recursive: true });
const scratch = mkdtempSync(resolve(parent, 'run-'));
for (const name of ['temp', 'appdata', 'localappdata', 'home', 'profile', 'cache']) mkdirSync(resolve(scratch, name), { recursive: true });
// Isolation precedes application/config/DB imports. Vite envDir:false avoids reading .env files.
Object.assign(process.env, { TEMP: resolve(scratch, 'temp'), TMP: resolve(scratch, 'temp'), APPDATA: resolve(scratch, 'appdata'), LOCALAPPDATA: resolve(scratch, 'localappdata'), USERPROFILE: resolve(scratch, 'home'),
  PSModuleAnalysisCachePath: resolve(scratch, 'cache/ps-modules'), NODE_DISABLE_COMPILE_CACHE: '1', DB_PATH: resolve(scratch, 'isolated.db'), NODE_ENV: 'test', MAP_PROVIDER: 'local', AMAP_WEB_KEY: '', LLM_API_KEY: '', LLM_BASE_URL: '', LLM_MODEL: '', LLM_FALLBACK_MODELS: '',
  VITE_AMAP_JS_KEY: 'SYNTHETIC_G2_TEST_ONLY', VITE_AMAP_SECURITY_CODE: '', LOG_LEVEL: 'silent', JWT_SECRET: 'g2-browser-disposable-0123456789' });
// Server config calls dotenv with its cwd default; point that read at our empty owned folder.
process.chdir(scratch);
const executablePath = 'C:/Users/wzc/AppData/Local/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe';
assert.ok(existsSync(executablePath));
const require = createRequire(import.meta.url), { chromium } = require('C:/Users/wzc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { createServer } = await import(pathToFileURL(resolve(project, 'askway-web/node_modules/vite/dist/node/index.js')).href);
const { createApp } = await import(pathToFileURL(resolve(project, 'askway-server/dist/app.js')).href);
const { runSeed } = await import(pathToFileURL(resolve(project, 'askway-server/dist/db/seed.js')).href);
const { getDb, resolveDbPath, closeDatabase } = await import(pathToFileURL(resolve(project, 'askway-server/dist/db/index.js')).href);
assert.equal(resolveDbPath(), process.env.DB_PATH);
process.chdir(project);
const fixture = JSON.parse(readFileSync(resolve(project, 'fixtures/point-selection-location.json'), 'utf8'));
const started = performance.now();
const result = { startedAt: new Date().toISOString(), source: 'actual Chromium UI; isolated SQLite/local route estimates; test-only controlled SDK and POI; native Chromium geolocation with controlled positions',
  probes: [], screenshots: [], pageErrors: [], apiRequests: [], counts: { sdkLoads: 0, controlledPoiRequests: 0, nativeLocationChecks: 0, controlledLocationBranches: 0, externalRequestsBlocked: 0, externalRequestsPerformed: 0 }, limitations: [] };
let api, vite, context, page, editor, origin, currentProbe = 'setup', expected, savedV1, savedV2, savedDetail;
let poiSpecs = new Map(), poiCalls = [], fieldMode = 'normal', fieldWrites = 0, conditionReadMode = 'normal', failedConditionReads = 0;
const delay = ms => new Promise(r => setTimeout(r, ms));
const safeError = error => String(error?.message || error).replace(/Bearer\s+\S+/g, 'Bearer [redacted]').slice(0, 1600);
const probe = async (name, source, work) => {
  currentProbe = name; const start = performance.now(), entry = { name, source, startedAt: new Date().toISOString(), passed: false }; result.probes.push(entry);
  console.log('START ' + name);
  try { const detail = await work(); entry.passed = true; if (detail) entry.details = detail; }
  catch (error) { entry.error = safeError(error); throw error; }
  finally { entry.endedAt = new Date().toISOString(); entry.durationSeconds = (performance.now() - start) / 1000; entry.exitCode = entry.passed ? 0 : 1; console.log((entry.passed ? 'PASS ' : 'FAIL ') + name); }
};
const responseFor = (path, method = 'POST') => { const pending = page.waitForResponse(r => new URL(r.url()).pathname === path && r.request().method() === method); pending.catch(() => {}); return pending; };
const payload = async response => { const json = await response.json(); assert.equal(json.code, 0, json.message); return json.data; };
const screenshot = async name => { await page.screenshot({ path: resolve(evidence, name), fullPage: true }); result.screenshots.push({ path: name, scenario: currentProbe, label: 'controlled SDK / synthetic choices; no real roads or physical GPS' }); };
const row = index => editor.locator(`[data-route-stop-index="${index}"]`);
const rows = async () => editor.locator('[data-route-stop-index]').evaluateAll(elements => elements.map(element => ({ stopId: element.dataset.routeStopId, role: element.dataset.routeStopRole,
  name: element.querySelector('input[aria-label$="名称"]').value, lat: element.querySelector('input[aria-label$="纬度"]').value, lng: element.querySelector('input[aria-label$="经度"]').value,
  stay: element.querySelector('input[aria-label$="停留分钟"]').value, note: element.querySelector('input[aria-label$="备注"]').value, sourceText: element.textContent.match(/(地图选点|地点搜索|我的位置|手工填写) · 未核验/)?.[1] })));
const prefFacts = () => getDb().prepare('SELECT pref_id,route_stops,origin,destination,status,field_states FROM PREFERENCE ORDER BY rowid').all();
const open = async () => { const entry = page.getByRole('button', { name: '设置路线点', exact: true }), accordion = page.getByRole('button', { name: /调整出行条件与对话/ }); if (await accordion.count() && await accordion.getAttribute('aria-expanded') === 'false') await accordion.click(); await entry.click(); editor = page.getByRole('dialog', { name: '设置路线点（MANUAL）', exact: true }); await editor.waitFor(); await editor.getByRole('button', { name: '地图选点', exact: true }).waitFor(); };
const cancel = async () => { await editor.getByRole('button', { name: '取消', exact: true }).click(); await editor.waitFor({ state: 'hidden' }); };
const select = async index => { await row(index).getByRole('button', { name: /^选择(起点|途经点\d+|终点)$/ }).click(); };
const search = async keyword => { const input = editor.getByRole('textbox', { name: '搜索珠海地点', exact: true }); await input.fill(keyword); await editor.getByRole('button', { name: '搜索', exact: true }).click(); };
const poi = (name, coord = fixture.stops[1].coord) => ({ id: 'provider-' + name, name, coord, source: 'amap', address: fixture.supplierSentinel, tel: fixture.supplierSentinel, rating: fixture.supplierSentinel, rawResponse: fixture.supplierSentinel });
const online = (name, coord) => ({ total: 1, items: [poi(name, coord)], searchStatus: 'ONLINE' });
const waitText = async text => editor.getByText(text, { exact: false }).first().waitFor();
const sdkCounts = () => page.evaluate(() => { const s = window.__g2sdk; return { maps: s.maps.length, alive: s.maps.filter(m => !m.dead).length, destroy: s.counters.destroy, polyline: s.counters.polyline, fit: s.counters.fit, center: s.counters.center, circle: s.counters.circle, click: s.counters.click, longpressProjection: s.counters.projection, radius: s.lastRadius }; });
const mapCounts = index => page.evaluate(index => { const map = window.__g2sdk.maps[index]; return { ...map.metrics, dead: !!map.dead }; }, index);
const geoCounts = () => page.evaluate(() => { const g = window.__g2geo; return { active: g.active.size, maxActive: g.maxActive, started: g.started, cleared: g.cleared }; });
const noMapRebuild = (before, after) => { for (const key of ['maps', 'destroy', 'polyline', 'fit']) assert.equal(after[key], before[key], 'Unrelated update changed SDK ' + key); };
const mapBox = () => editor.locator('[data-g2-controlled-map]');
const mapCandidate = async (coord, touch = false) => {
  await page.evaluate(c => { window.__g2sdk.nextPick = c; }, coord);
  await editor.getByRole('button', { name: '地图选点', exact: true }).click(); await mapBox().scrollIntoViewIfNeeded();
  if (touch) {
    const box = await mapBox().boundingBox(), cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + 120, id: 1 }] });
    await delay(680); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await cdp.detach();
  } else await mapBox().click({ position: { x: 70, y: 110 } });
  await editor.locator('[data-selection-candidate]').waitFor();
};
const confirm = async () => editor.getByRole('button', { name: '确认候选填入草稿', exact: true }).click();
const sdkModule = `
const s=window.__g2sdk ||= {maps:[],nextPick:{lat:22.26,lng:113.54},counters:{destroy:0,polyline:0,fit:0,center:0,circle:0,click:0,projection:0},lastRadius:null};
class Emitter { constructor(){this.handlers={};} on(t,h){(this.handlers[t] ||= []).push(h);} off(t,h){this.handlers[t]=(this.handlers[t]||[]).filter(x=>x!==h);} emit(t,e={}){for(const h of this.handlers[t]||[])h(e);} }
class Map extends Emitter { constructor(el){super();this.el=el;this.overlays=[];this.metrics={centers:0,fits:0,markerMoves:0};s.maps.push(this);el.dataset.g2ControlledMap='true';el.style.background='repeating-linear-gradient(0deg,#eaf1f8,#eaf1f8 39px,#bfcddd 40px)';
 const label=document.createElement('div');label.textContent='G2 受控 SDK · 合成坐标画布 · 非真实道路';label.style.cssText='position:absolute;top:8px;left:8px;right:8px;background:#fff;color:#163a57;padding:8px;font:14px sans-serif;z-index:3';el.append(label);
 this.click=e=>{s.counters.click++;this.emit('click',{lnglat:{...s.nextPick},originEvent:e});};el.addEventListener('click',this.click);}
 add(xs){for(const x of Array.isArray(xs)?xs:[xs]){this.overlays.push(x);x.map=this;if(x.node)this.el.append(x.node);}}
 remove(xs){for(const x of Array.isArray(xs)?xs:[xs]){this.overlays=this.overlays.filter(v=>v!==x);x.node?.remove();}}
 setFitView(){s.counters.fit++;this.metrics.fits++;this.emit('zoomstart',{});} setCenter(){s.counters.center++;this.metrics.centers++;this.emit('zoomstart',{});setTimeout(()=>this.emit('zoomstart',{}),0);} setDefaultCursor(c){this.el.style.cursor=c;} resize(){}
 containerToLngLat(){s.counters.projection++;return {...s.nextPick};} destroy(){if(this.dead)return;this.dead=true;s.counters.destroy++;this.el.removeEventListener('click',this.click);this.el.replaceChildren();} }
class Marker extends Emitter {constructor(o){super();this.o=o;this.node=document.createElement('div');this.node.style.cssText='position:absolute;left:'+ (60+(s.maps.length*41+Math.random()*130))+'px;top:180px;pointer-events:none';if(o.content)this.node.append(o.content);this.node.title=o.title||'';}setPosition(p){this.position=p;if(this.map)this.map.metrics.markerMoves++;}setTitle(t){this.node.title=t;}setMap(m){if(!m)this.node.remove();}}
class Circle extends Emitter {constructor(o){super();s.counters.circle++;s.lastRadius=o.radius;this.node=document.createElement('div');this.node.style.cssText='position:absolute;left:180px;top:160px;width:80px;height:80px;border:2px solid #1677ff;border-radius:50%;background:#1677ff22;pointer-events:none';this.node.setAttribute('aria-label','合成定位精度圈');}setCenter(){}setRadius(r){s.lastRadius=r;}setMap(m){if(!m)this.node.remove();}}
class Polyline extends Emitter {constructor(o){super();s.counters.polyline++;this.o=o;}setOptions(){}setMap(){}}
class Pixel {constructor(x,y){this.x=x;this.y=y;}}
export default {load:async()=>{if(window.__g2failSdk)throw new Error('controlled SDK unavailable');return {Map,Marker,Circle,Polyline,Pixel};}};
`;

try {
  runSeed(); api = createApp().listen(0, '127.0.0.1'); await new Promise(r => api.once('listening', r));
  const port = portProbe(); await new Promise((yes, no) => { port.once('error', no); port.listen(0, '127.0.0.1', yes); }); const webPort = port.address().port; await new Promise((yes, no) => port.close(e => e ? no(e) : yes()));
  vite = await createServer({ configFile: false, envDir: false, root: resolve(project, 'askway-web'), cacheDir: resolve(scratch, 'cache'), esbuild: { jsx: 'automatic' },
    plugins: [{ name: 'g2-test-only-controlled-sdk', enforce: 'pre', resolveId(id) { if (id === '@amap/amap-jsapi-loader') return '\0g2-controlled-sdk'; }, load(id) { if (id === '\0g2-controlled-sdk') { result.counts.sdkLoads++; return sdkModule; } } }],
    define: { 'import.meta.env.VITE_AMAP_JS_KEY': JSON.stringify('SYNTHETIC_G2_TEST_ONLY'), 'import.meta.env.VITE_AMAP_SECURITY_CODE': JSON.stringify('') },
    server: { host: '127.0.0.1', port: webPort, strictPort: true, proxy: { '/api': { target: `http://127.0.0.1:${api.address().port}`, changeOrigin: true } } }, logLevel: 'error' });
  await vite.listen(); origin = `http://127.0.0.1:${webPort}`;
  context = await chromium.launchPersistentContext(resolve(scratch, 'profile'), { executablePath, headless: true, env: { ...process.env }, viewport: { width: 1366, height: 1000 }, locale: 'zh-CN',
    args: ['--disable-breakpad', '--disable-crash-reporter', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', `--disk-cache-dir=${resolve(scratch, 'cache/browser')}`] });
  await context.addInitScript(() => {
    const geo = navigator.geolocation, watch = geo.watchPosition.bind(geo), clear = geo.clearWatch.bind(geo);
    window.__g2geo = { started: 0, cleared: 0, delivered: 0, errors: [], active: new Set(), callbacks: [], entries: new Map(), maxActive: 0 };
    geo.watchPosition = (success, failure, options) => { const s = window.__g2geo; s.started++; s.callbacks.push(success); const entry = { success, last: null };
      const id = watch(p => { s.delivered++; entry.last = { timestamp: p.timestamp, coords: { latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy } }; success(p); }, error => { s.errors.push({ code: error.code, message: error.message }); failure(error); }, options);
      s.entries.set(id, entry); s.active.add(id); s.maxActive = Math.max(s.maxActive, s.active.size); return id; };
    geo.clearWatch = id => { window.__g2geo.cleared++; window.__g2geo.active.delete(id); clear(id); };
  });
  await context.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (!['127.0.0.1', 'localhost'].includes(u.hostname)) { result.counts.externalRequestsBlocked++; await route.abort(); return; }
    if (u.pathname === '/api/condition' && route.request().method() === 'GET' && conditionReadMode === 'fail-once') {
      conditionReadMode = 'normal'; failedConditionReads++; await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 5000, message: '合成读取条件故障：尚未确认服务器结果' }) }); return;
    }
    if (u.pathname === '/api/map/poi') {
      const keyword = route.request().postDataJSON().keyword, n = poiCalls.filter(x => x.keyword === keyword).length, spec = poiSpecs.get(keyword);
      if (spec) {
        const response = typeof spec === 'function' ? spec(n) : spec;
        const call = { keyword, index: n, started: performance.now(), cancelled: false }; poiCalls.push(call); result.counts.controlledPoiRequests++;
        if (response.delay) await delay(response.delay);
        try { if (response.abort) await route.abort('failed'); else await route.fulfill({ status: response.status || 200, contentType: 'application/json', body: JSON.stringify(response.body || { code: 0, data: response.data || response }) }); }
        catch { call.cancelled = true; } call.ended = performance.now(); return;
      }
    }
    if (u.pathname === '/api/dialog/field') {
      fieldWrites++;
      if (fieldMode === 'fail-once') { fieldMode = 'normal'; await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 5000, message: '合成保存故障：用于验证失败留稿' }) }); return; }
      if (fieldMode === 'slow') await delay(400);
    }
    await route.continue();
  });
  page = context.pages()[0] || await context.newPage(); page.setDefaultTimeout(16000);
  page.on('pageerror', error => result.pageErrors.push({ probe: currentProbe, message: safeError(error) }));
  page.on('request', request => { const pathname = new URL(request.url()).pathname; if (pathname.startsWith('/api/')) result.apiRequests.push({ probe: currentProbe, path: pathname, method: request.method() }); });
  await probe('01 register via actual UI and pre-generation editor', 'native Chromium DOM / real local API', async () => {
    await page.goto(origin + '/plan'); await page.getByRole('button', { name: '登录 / 注册', exact: true }).click(); await page.getByRole('tab', { name: '注册', exact: true }).click();
    await page.getByRole('textbox', { name: '账号', exact: true }).fill('g2_browser'); await page.getByLabel('密码（≥ 6 位）').fill('synthetic-password'); await page.getByRole('textbox', { name: '昵称', exact: true }).fill('G2合成选点用户');
    await page.getByRole('button', { name: '注册并登录', exact: true }).click(); await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await open(); await page.waitForFunction(() => !!window.__g2sdk?.maps.some(m => !m.dead));
    assert.equal(await editor.getByRole('button', { name: '地图选点', exact: true }).isEnabled(), true);
    assert.equal(await editor.getByRole('textbox', { name: '搜索珠海地点', exact: true }).isEnabled(), true);
    assert.equal(await row(0).getByLabel(/纬度/).isEnabled(), true); assert.equal(result.apiRequests.some(r => r.path === '/api/plan/generate'), false);
    await editor.getByRole('button', { name: '添加途经点', exact: true }).click();
    await row(1).getByLabel(/停留分钟/).fill('15'); await row(1).getByLabel(/备注/).fill('跨来源保留备注');
    return { initialRoles: ['ORIGIN', 'DESTINATION'], generationRequests: 0 };
  });
  await context.grantPermissions(['geolocation'], { origin }); await context.setGeolocation({ latitude: 22.27, longitude: 113.57, accuracy: 20 });
  await probe('02 source by role 3x3 explicit candidate confirmation', 'native DOM clicks + controlled SDK/POI + native geolocation API with synthetic position', async () => {
    const before = prefFacts(), writes = fieldWrites;
    await editor.getByRole('button', { name: '当前位置', exact: true }).click(); await waitText('精度约20米');
    for (const index of [0, 1, 2]) for (const source of ['MAP_PICK', 'POI_SEARCH', 'MY_LOCATION']) {
      await select(index); const prev = (await rows())[index];
      if (source === 'MAP_PICK') await mapCandidate(fixture.stops[0].coord);
      if (source === 'POI_SEARCH') { const name = `角色${index}搜索候选`; poiSpecs.set(name, online(name)); await search(name); await editor.getByRole('button', { name: new RegExp('^' + name) }).click(); }
      if (source === 'MY_LOCATION') await editor.getByRole('button', { name: '以我的位置设点', exact: true }).click();
      assert.deepEqual((await rows())[index], prev, 'Candidate must not change draft before confirm');
      await confirm(); const next = (await rows())[index]; assert.equal(next.stopId, prev.stopId); assert.equal(next.role, prev.role); assert.equal(next.stay, prev.stay); assert.equal(next.note, prev.note);
      assert.equal(next.sourceText, { MAP_PICK: '地图选点', POI_SEARCH: '地点搜索', MY_LOCATION: '我的位置' }[source]);
      const coord = source === 'MY_LOCATION' ? fixture.coordinates[0].expected : source === 'MAP_PICK' ? fixture.stops[0].coord : fixture.stops[1].coord;
      assert.equal(Number(next.lat), coord.lat); assert.equal(Number(next.lng), coord.lng);
      assert.equal(fieldWrites, writes); assert.deepEqual(prefFacts(), before);
    }
    result.counts.nativeLocationChecks++; await screenshot('source-role-matrix-desktop.png'); await cancel(); assert.deepEqual(prefFacts(), before);
    return { combinations: 9, writesBeforeApply: 0, roles: ['ORIGIN', 'WAYPOINT', 'DESTINATION'], conversion: 'WGS84 to GCJ02 exactly once', cancelPreservesPreference: true };
  });
  await open(); await editor.getByRole('button', { name: '添加途经点', exact: true }).click(); await editor.getByRole('button', { name: '添加途经点', exact: true }).click();
  await probe('03 Chinese composition and 300 ms debounce', 'native DOM composition/input events / controlled API boundary', async () => {
    const input = editor.getByRole('textbox', { name: '搜索珠海地点', exact: true }); poiSpecs.set('中文合成', online('中文合成结果'));
    await input.dispatchEvent('compositionstart', { data: '' }); await input.fill('中文合成'); await delay(380); assert.equal(poiCalls.filter(c => c.keyword === '中文合成').length, 0);
    await input.dispatchEvent('compositionend', { data: '中文合成' }); const start = performance.now(); await delay(180); assert.equal(poiCalls.filter(c => c.keyword === '中文合成').length, 0);
    await editor.getByRole('button', { name: /^中文合成结果/ }).waitFor(); const elapsed = poiCalls.find(c => c.keyword === '中文合成').started - start;
    assert.ok(elapsed >= 270 && elapsed < 1800, `debounce ${elapsed}`); return { compositionRequests: 0, measuredDebounceMilliseconds: elapsed };
  });
  await probe('04 out-of-order and repeated-keyword sequence', 'native UI / controlled delayed HTTP responses and browser abort', async () => {
    poiSpecs.set('旧词', { delay: 800, data: online('旧响应不可见') }); poiSpecs.set('新词', online('新响应可见'));
    await search('旧词'); await delay(80); await search('新词'); await editor.getByRole('button', { name: /^新响应可见/ }).waitFor(); await delay(900); assert.equal(await editor.getByRole('button', { name: /^旧响应不可见/ }).count(), 0);
    poiSpecs.set('同词', n => ({ delay: n === 0 ? 700 : 10, data: online(n === 0 ? '同词旧响应不可见' : '同词新响应可见') }));
    await search('同词'); await delay(60); await editor.getByRole('button', { name: '搜索', exact: true }).click(); await editor.getByRole('button', { name: /^同词新响应可见/ }).waitFor(); await delay(760); assert.equal(await editor.getByRole('button', { name: /^同词旧响应不可见/ }).count(), 0);
    return { sameKeywordRequests: poiCalls.filter(c => c.keyword === '同词').length, oldResultsVisible: 0 };
  });
  await probe('05 target reorder delete close invalidate pending search', 'native UI / controlled delayed API boundary', async () => {
    const triggers = ['target', 'reorder', 'delete', 'close'];
    for (const trigger of triggers) {
      if ((await rows()).length < 4) await editor.getByRole('button', { name: '添加途经点', exact: true }).click(); await select(1);
      const keyword = '迟到-' + trigger; poiSpecs.set(keyword, { delay: 650, data: online('迟到结果-' + trigger) }); await search(keyword); await delay(60);
      if (trigger === 'target') await select(0);
      if (trigger === 'reorder') await row(1).getByRole('button', { name: '下移', exact: true }).click();
      if (trigger === 'delete') await row(1).getByRole('button', { name: '删除途经点', exact: true }).click();
      if (trigger === 'close') { await cancel(); await open(); }
      await delay(700); assert.equal(await editor.getByRole('button', { name: new RegExp('^迟到结果-' + trigger) }).count(), 0); assert.equal(await editor.locator('[data-selection-candidate]').count(), 0);
    }
    return { triggers, lateSelections: 0 };
  });
  await probe('06 search states and exact catalog identity', 'native UI / controlled online failure replies + actual local provider', async () => {
    const cases = [ ['正常空', { total: 0, items: [], searchStatus: 'ONLINE' }, '没有找到匹配地点'], ['未配置', { total: 0, items: [], searchStatus: 'DEGRADED', reasonCode: 'UNCONFIGURED' }, '线上地点搜索未配置'],
      ['受限', { total: 0, items: [], searchStatus: 'DEGRADED', reasonCode: 'RATE_LIMITED' }, '地点搜索限流'], ['网络故障', { abort: true }, '网络连接失败'] ];
    for (const [keyword, data, text] of cases) { poiSpecs.set(keyword, data); await search(keyword); await waitText(text); }
    await search('珠海渔女'); await waitText('当前搜索自有地点库'); await editor.getByRole('button', { name: /^珠海渔女/ }).click(); await confirm(); assert.equal(await row(0).getByRole('combobox').inputValue(), 'ZS-001');
    poiSpecs.set('伪库内', { total: 1, items: [{ id: 'ZS-001', name: '珠海渔女', coord: fixture.stops[0].coord, source: 'estimate' }], searchStatus: 'LOCAL' });
    await search('伪库内'); await editor.getByRole('button', { name: /^珠海渔女/ }).click(); await waitText('无法核对真实库内身份'); assert.equal(await editor.locator('[data-selection-candidate]').count(), 0);
    await cancel(); return { statuses: ['ONLINE empty', 'DEGRADED UNCONFIGURED', 'DEGRADED RATE_LIMITED', 'transport NETWORK_ERROR', 'real local provider'], providerIdRejectedAsCatalogId: true };
  });
  const verifyNativeLocationAndCamera = async () => {
  await page.getByRole('tab', { name: '规划', exact: true }).click(); await open();
  await probe('07 native coarse and precise positions plus independent layers', 'native Chromium permissions/watchPosition/setGeolocation; controlled SDK counters', async () => {
    const before = prefFacts(); await context.setGeolocation({ latitude: 22.27, longitude: 113.57, accuracy: 300 }); await editor.getByRole('button', { name: '当前位置', exact: true }).click(); await waitText('精度约300米');
    assert.equal(await editor.getByRole('button', { name: '以我的位置设点', exact: true }).isEnabled(), false); assert.equal((await sdkCounts()).radius, 300);
    await context.setGeolocation({ latitude: 22.27, longitude: 113.57, accuracy: 20 }); await waitText('精度约20米'); assert.equal(await editor.getByRole('button', { name: '以我的位置设点', exact: true }).isEnabled(), true);
    const initialRows = await rows(), counters = await sdkCounts(); await context.setGeolocation({ latitude: 22.271, longitude: 113.571, accuracy: 19 }); await waitText('精度约19米');
    noMapRebuild(counters, await sdkCounts()); assert.deepEqual(await rows(), initialRows); assert.deepEqual(prefFacts(), before);
    result.counts.nativeLocationChecks += 3; return { coarseRadiusMeters: 300, coarseSelectionEnabled: false, fineSelectionEnabled: true, draftAndPreferenceUnchangedByMovement: true, sdkBeforeMovement: counters, sdkAfterMovement: await sdkCounts() };
  });
  await probe('08 recenter follow user drag wheel and program camera', 'native DOM pointer/wheel UI / controlled SDK camera events', async () => {
    assert.equal(await editor.getByRole('button', { name: '开启跟随', exact: true }).getAttribute('aria-pressed'), 'false'); const before = await sdkCounts();
    await editor.getByRole('button', { name: '回中', exact: true }).click(); await delay(50); assert.equal((await sdkCounts()).center, before.center + 1);
    await context.setGeolocation({ latitude: 22.272, longitude: 113.572, accuracy: 18 }); await waitText('精度约18米'); assert.equal((await sdkCounts()).center, before.center + 1);
    await editor.getByRole('button', { name: '开启跟随', exact: true }).click(); await delay(80); assert.equal(await editor.getByRole('button', { name: '关闭跟随', exact: true }).getAttribute('aria-pressed'), 'true');
    await context.setGeolocation({ latitude: 22.273, longitude: 113.573, accuracy: 17 }); await waitText('精度约17米'); assert.equal((await sdkCounts()).center, before.center + 3);
    await mapBox().scrollIntoViewIfNeeded(); const box = await mapBox().boundingBox(); await page.mouse.move(box.x + 80, box.y + 100); await page.mouse.down(); await page.mouse.move(box.x + 110, box.y + 120, { steps: 6 }); await page.mouse.up();
    await editor.getByRole('button', { name: '开启跟随', exact: true }).waitFor(); await editor.getByRole('button', { name: '开启跟随', exact: true }).click(); await mapBox().hover(); await page.mouse.wheel(0, 50); await editor.getByRole('button', { name: '开启跟随', exact: true }).waitFor();
    await editor.getByRole('button', { name: '开启跟随', exact: true }).click(); await editor.getByRole('button', { name: '看全程', exact: true }).click(); await editor.getByRole('button', { name: '开启跟随', exact: true }).waitFor();
    await editor.getByRole('button', { name: '开启跟随', exact: true }).click(); await editor.getByRole('button', { name: '地图选点', exact: true }).click(); assert.equal(await editor.getByRole('button', { name: '开启跟随', exact: true }).getAttribute('aria-pressed'), 'false'); await editor.getByRole('button', { name: '取消地图选点', exact: true }).click();
    return { defaultFollow: false, recenterMoves: 1, programCameraPreservesFollow: true, exits: ['pointer drag', 'wheel', 'overview', 'pick mode'] };
  });
  await probe('23 repeated and backwards native timestamps do not update fix or camera', 'native watch established by Chromium; controlled callback replay with explicit wall-clock drift', async () => {
    await context.setGeolocation({ latitude: 22.27, longitude: 113.57, accuracy: 20 }); await waitText('精度约20米');
    await editor.getByRole('button', { name: '开启跟随', exact: true }).click(); await delay(50);
    const index = await mapBox().evaluate(element => window.__g2sdk.maps.findIndex(map => map.el === element));
    const before = await mapCounts(index), draft = await rows(), preference = prefFacts();
    await page.evaluate(() => { window.__g2ReplayClock = { wall: Date.now(), elapsed: performance.now() }; });
    const replayEvidence = [];
    for (const [timestampDelta, wallLag] of [[0, 40], [-1, 80]]) {
      await delay(140);
      const observed = await page.evaluate(({ timestampDelta, wallLag }) => {
        const g = window.__g2geo, entry = g.entries.get([...g.active].at(-1));
        if (!entry?.last) throw new Error('An actual native sample is required before controlled replay');
        const originalNow = Date.now, realWall = originalNow(), elapsed = performance.now();
        // Both clocks advance; small controlled wall/performance drift makes the old derived-only gate testable.
        Date.now = () => realWall - wallLag;
        try { entry.success({ timestamp: entry.last.timestamp + timestampDelta, coords: { latitude: 22.289, longitude: 113.589, accuracy: 11 } }); }
        finally { Date.now = originalNow; }
        return { rawTimestampDeltaMilliseconds: timestampDelta, wallAdvancedMilliseconds: realWall - wallLag - window.__g2ReplayClock.wall, performanceAdvancedMilliseconds: elapsed - window.__g2ReplayClock.elapsed, controlledWallLagMilliseconds: wallLag };
      }, { timestampDelta, wallLag });
      assert.ok(observed.wallAdvancedMilliseconds > 0 && observed.performanceAdvancedMilliseconds > 0); replayEvidence.push(observed);
      await waitText('重复或倒序定位'); await waitText('精度约20米'); assert.deepEqual(await mapCounts(index), before); assert.deepEqual(await rows(), draft); assert.deepEqual(prefFacts(), preference);
    }
    await context.setGeolocation({ latitude: 22.278, longitude: 113.578, accuracy: 18 }); await waitText('精度约18米'); assert.equal((await mapCounts(index)).centers, before.centers + 1);
    await editor.getByRole('button', { name: '关闭跟随', exact: true }).click(); await context.setGeolocation({ latitude: 22.273, longitude: 113.573, accuracy: 17 }); await waitText('精度约17米');
    return { replayEvidence, acceptedReplays: 0, unchangedDraftAndPreference: true, sdkBefore: before, freshNativeFixMovesCameraOnce: true };
  });
  await probe('09 actual touch longpress and movement cancellation', 'CDP native touch input / production DOM handlers / controlled SDK projection', async () => {
    const before = await rows(), counters = await sdkCounts(), writes = fieldWrites; await mapCandidate(fixture.stops[0].coord, true); assert.deepEqual(await rows(), before); await confirm();
    assert.equal((await rows())[0].sourceText, '地图选点'); noMapRebuild(counters, await sdkCounts()); assert.ok((await sdkCounts()).longpressProjection > counters.longpressProjection);
    await editor.getByRole('button', { name: '地图选点', exact: true }).click(); await mapBox().scrollIntoViewIfNeeded(); const box = await mapBox().boundingBox(), cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 80, y: box.y + 100, id: 2 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + 130, y: box.y + 100, id: 2 }] }); await delay(700); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await cdp.detach(); assert.equal(await editor.locator('[data-selection-candidate]').count(), 0); assert.equal(fieldWrites, writes);
    await editor.getByRole('button', { name: '取消地图选点', exact: true }).click(); return { longpressMilliseconds: 680, dragCancelsCandidate: true, conditionWrites: 0 };
  });
  await probe('10 visibility unmount and stale callbacks', 'controlled document visibility + native geolocation wrapper; real editor unmount', async () => {
    const before = prefFacts(); const native = await page.evaluate(() => ({ started: window.__g2geo.started, cleared: window.__g2geo.cleared, active: window.__g2geo.active.size })); assert.equal(native.active, 1);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); }); await waitText('页面隐藏，定位已停止');
    assert.equal(await page.evaluate(() => window.__g2geo.active.size), 0);
    await page.evaluate(() => window.__g2geo.callbacks.forEach(callback => callback({ timestamp: Date.now(), coords: { latitude: 22.29, longitude: 113.59, accuracy: 10 } }))); await waitText('页面隐藏，定位已停止');
    assert.equal(await editor.getByRole('button', { name: '以我的位置设点', exact: true }).isEnabled(), false);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')); }); await waitText('精度约17米'); assert.equal(await editor.getByRole('button', { name: '开启跟随', exact: true }).getAttribute('aria-pressed'), 'false');
    await cancel(); assert.equal(await page.evaluate(() => window.__g2geo.active.size), 0); await page.evaluate(() => window.__g2geo.callbacks.forEach(callback => callback({ timestamp: Date.now(), coords: { latitude: 22.29, longitude: 113.59, accuracy: 10 } })));
    assert.deepEqual(prefFacts(), before); await open(); assert.equal(await editor.getByRole('button', { name: '以我的位置设点', exact: true }).isEnabled(), false); result.counts.controlledLocationBranches++; await cancel();
    return { controlledVisibility: true, realUnmount: true, lateCallbacksIgnored: true, nativeWatchActiveAfterClose: 0 };
  });
  };
  await probe('11 actual UI source fixture and native HTML reorder', 'native UI and HTML drag/drop; controlled SDK/POI; native synthetic geolocation', async () => {
    await page.getByRole('textbox', { name: '出行想法', exact: true }).fill('2026-11-06上午8点从海滨泳场出发，最后到野狸岛，玩8小时，1个人，预算总共1000元，步行不超过100000米，只骑行');
    const dialogResponse = responseFor('/api/dialog/message'); await page.getByRole('button', { name: '发送出行想法', exact: true }).click(); await payload(await dialogResponse);
    await open(); await select(0); await mapCandidate(fixture.stops[0].coord); await confirm(); await row(0).getByLabel(/名称/).fill(fixture.stops[0].name);
    await editor.getByRole('button', { name: '添加途经点', exact: true }).click(); poiSpecs.set('最终停留点', online(fixture.stops[1].name, fixture.stops[1].coord)); await search('最终停留点'); await editor.getByRole('button', { name: /^合成停留点/ }).click(); await confirm(); await row(1).getByLabel(/停留分钟/).fill('15'); await row(1).getByLabel(/备注/).fill(fixture.stops[1].note);
    await editor.getByRole('button', { name: '添加途经点', exact: true }).click(); await context.setGeolocation({ latitude: 22.27, longitude: 113.57, accuracy: 20 }); await editor.getByRole('button', { name: '当前位置', exact: true }).click(); await waitText('精度约20米'); await editor.getByRole('button', { name: '以我的位置设点', exact: true }).click(); await confirm(); await row(2).getByLabel(/名称/).fill(fixture.stops[2].name); await row(2).getByLabel(/备注/).fill(fixture.stops[2].note);
    await row(3).getByLabel(/名称/).fill(fixture.stops[3].name); await row(3).getByLabel(/纬度/).fill(String(fixture.stops[3].coord.lat)); await row(3).getByLabel(/经度/).fill(String(fixture.stops[3].coord.lng));
    const before = await rows(); assert.equal(await row(0).getAttribute('draggable'), 'false'); assert.equal(await row(3).getAttribute('draggable'), 'false');
    // Keep both headers visible before mouse movement; dragTo's scrolling can move the source.
    await row(1).evaluate(element => element.scrollIntoView({ block: 'start' }));
    await page.evaluate(() => { window.__g2Drag = []; for (const type of ['dragstart', 'dragover', 'drop', 'dragend']) document.addEventListener(type, event => { const row = event.target.closest?.('[data-route-stop-index]'); window.__g2Drag.push({ type, index: row?.dataset.routeStopIndex, role: row?.dataset.routeStopRole, transfer: !!event.dataTransfer?.getData('text/plain') }); }, true); });
    const sourceBox = await row(2).boundingBox(), targetBox = await row(1).boundingBox();
    await page.mouse.move(sourceBox.x + 30, sourceBox.y + 25); await page.mouse.down(); await page.mouse.move(sourceBox.x + 35, sourceBox.y + 35, { steps: 4 }); await page.mouse.move(targetBox.x + 30, targetBox.y + 25, { steps: 18 }); await page.mouse.up();
    const dragged = await rows(); assert.deepEqual(dragged.map(r => r.stopId), [before[0].stopId, before[2].stopId, before[1].stopId, before[3].stopId]);
    await row(1).getByRole('button', { name: '下移', exact: true }).click(); assert.deepEqual(await rows(), before);
    await row(2).getByRole('button', { name: '上移', exact: true }).click(); await row(1).getByRole('button', { name: '下移', exact: true }).click(); assert.deepEqual(await rows(), before);
    for (let i = 0; i < 3; i++) await editor.getByRole('button', { name: '添加途经点', exact: true }).click(); assert.equal(await editor.locator('[data-route-stop-role="WAYPOINT"]').count(), 5); assert.equal(await editor.getByRole('button', { name: '添加途经点', exact: true }).isEnabled(), false);
    for (let i = 0; i < 3; i++) await row(5 - i).getByRole('button', { name: '删除途经点', exact: true }).click(); assert.deepEqual(await rows(), before);
    return { waypoints: 2, maxWaypoints: 5, endpointsFixed: true, nativeDrag: true, stableIdsAndStayAndNotePreserved: true };
  });
  await probe('12 desktop mobile 48px controls and no horizontal overflow', 'native layout metrics + screenshots', async () => {
    for (const width of [1366, 390]) {
      await page.setViewportSize({ width, height: 1000 }); await delay(80);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
      assert.equal(await editor.evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
      const undersized = await editor.getByRole('button').evaluateAll(es => es.filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 47.5 || r.width < 47.5); }).map(e => e.textContent)); assert.deepEqual(undersized, []);
      await screenshot(width === 390 ? 'editor-mobile-390.png' : 'editor-desktop-1366.png');
    }
    await page.setViewportSize({ width: 1366, height: 1000 }); return { viewportWidths: [1366, 390], minimumNewButtonSize: 48, horizontalOverflow: false };
  });
  await probe('22 failed apply and failed authoritative refresh never claim success', 'actual editor buttons; controlled 503 responses only at HTTP boundary', async () => {
    const draft = await rows(), preference = prefFacts(), writes = fieldWrites, reads = failedConditionReads;
    fieldMode = 'fail-once'; const applyResponse = responseFor('/api/dialog/field'); await editor.getByRole('button', { name: '应用路线点', exact: true }).click(); assert.equal((await applyResponse).status(), 503); await waitText('已保留本次编辑');
    conditionReadMode = 'fail-once'; const refreshResponse = responseFor('/api/condition', 'GET'); await editor.getByRole('button', { name: '重新读取条件', exact: true }).click(); assert.equal((await refreshResponse).status(), 503);
    await waitText('重新读取条件失败'); assert.equal(await editor.getByText('已重新读取条件', { exact: false }).count(), 0); assert.deepEqual(await rows(), draft); assert.deepEqual(prefFacts(), preference);
    assert.equal(fieldWrites, writes + 1); assert.equal(failedConditionReads, reads + 1); assert.equal(await editor.getByRole('button', { name: '应用路线点', exact: true }).isEnabled(), true);
    await screenshot('failed-authoritative-refresh-keeps-draft.png'); return { failedApplyRequests: 1, failedAuthoritativeReads: 1, falseSuccessNotice: false, draftAndPreferencePreserved: true };
  });
  await probe('13 apply failure retains draft retry submits once', 'native UI / controlled 503 at I/O then real API', async () => {
    const before = await rows(), preferences = prefFacts(), writes = fieldWrites; fieldMode = 'fail-once'; const failedResponse = responseFor('/api/dialog/field'); await editor.getByRole('button', { name: '应用路线点', exact: true }).click(); assert.equal((await failedResponse).status(), 503); await waitText('已保留本次编辑');
    assert.deepEqual(await rows(), before); assert.deepEqual(prefFacts(), preferences); assert.equal(fieldWrites, writes + 1);
    fieldMode = 'slow'; const response = responseFor('/api/dialog/field'); await editor.getByRole('button', { name: '应用路线点', exact: true }).click(); assert.equal(await editor.getByRole('button', { name: '应用路线点', exact: true }).isEnabled(), false);
    const edited = await payload(await response); await editor.waitFor({ state: 'hidden' }); fieldMode = 'normal'; assert.equal(fieldWrites, writes + 2); expected = edited.preference.routeStops;
    expected.forEach((stop, i) => { const f = fixture.stops[i]; for (const key of ['name', 'role', 'source', 'system', 'stayMinutes', 'note']) assert.equal(stop[key], f[key], 'Selected fact ' + key); assert.deepEqual(stop.coord, f.coord); assert.equal(stop.stopId, before[i].stopId); assert.equal(stop.verified, false); assert.equal(stop.attractionId, undefined); assert.ok(!stop.stopId.startsWith('provider-')); });
    assert.equal(edited.preference.waypointMode, 'MANUAL'); return { failedAttemptRequests: 1, retryRequests: 1, totalSelectedPoints: 4, preservedSources: expected.map(s => s.source) };
  });
  await probe('14 confirm generate and save selected sources through UI', 'native UI / real isolated server / local route estimates', async () => {
    const confirmed = responseFor('/api/condition/confirm'); await page.getByRole('button', { name: /^(接受暂定值并)?确认条件$/ }).click(); assert.deepEqual((await payload(await confirmed)).preference.routeStops, expected);
    const generated = responseFor('/api/plan/generate'); await page.getByRole('button', { name: '生成行程', exact: true }).click(); const plan = await payload(await generated); assert.equal(plan.validation.passed, true); assert.deepEqual(plan.routeStops, expected); assert.equal(plan.stayEvents.reduce((a, s) => a + s.stayMinutes, 0), 15);
    const response = responseFor('/api/trips/save'); await page.getByRole('button', { name: /保存.*版本|保存.*手机/ }).first().click(); let saved = await payload(await response);
    if (saved.status === 'REVIEW_REQUIRED') { assert.equal(saved.canSave, true); const accepted = responseFor('/api/trips/save'); await page.getByRole('button', { name: '确认变化并保存', exact: true }).click(); saved = await payload(await accepted); }
    assert.equal(saved.status, 'SAVED'); assert.equal(saved.versionNo, 1); savedV1 = saved; await page.getByText(/已保存 V1.*在手机继续/).waitFor(); await screenshot('generated-saved-v1.png'); return { version: 1, points: 4, waypoints: 2, userStayMinutes: 15 };
  });
  await probe('21 generated map and editor share at most one foreground watch', 'native UI + native Chromium watch/clearWatch; per-map controlled SDK counters', async () => {
    await page.getByRole('button', { name: '当前位置', exact: true }).first().click(); await page.getByText('精度约20米', { exact: false }).first().waitFor();
    const mainIndex = await page.getByRole('button', { name: '当前位置', exact: true }).first().evaluate(button => {
      let container = button.parentElement; while (container && !container.querySelector('[data-g2-controlled-map]')) container = container.parentElement;
      const element = container?.querySelector('[data-g2-controlled-map]'); return window.__g2sdk.maps.findIndex(map => map.el === element);
    }); assert.ok(mainIndex >= 0); await page.getByRole('button', { name: '开启跟随', exact: true }).first().click(); await delay(60);
    const mainBefore = await mapCounts(mainIndex); assert.equal((await geoCounts()).active, 1);
    await open(); await page.waitForFunction(() => window.__g2geo.active.size === 0); assert.equal((await geoCounts()).active, 0);
    await editor.getByRole('button', { name: '当前位置', exact: true }).click(); await waitText('精度约20米'); assert.equal((await geoCounts()).active, 1);
    await context.setGeolocation({ latitude: 22.271, longitude: 113.571, accuracy: 19 }); await waitText('精度约19米'); assert.deepEqual(await mapCounts(mainIndex), mainBefore);
    const whileEditor = await geoCounts(); assert.equal(whileEditor.maxActive, 1);
    await cancel(); await page.waitForFunction(() => window.__g2geo.active.size === 0); await delay(100);
    assert.equal((await geoCounts()).active, 0); assert.equal(await page.getByRole('button', { name: '开启跟随', exact: true }).first().getAttribute('aria-pressed'), 'false'); assert.deepEqual(await mapCounts(mainIndex), mainBefore);
    await page.getByRole('button', { name: '当前位置', exact: true }).first().click(); await page.getByText('精度约19米', { exact: false }).first().waitFor(); assert.equal((await geoCounts()).active, 1);
    await page.getByRole('tab', { name: '我的行程', exact: true }).click(); await page.waitForFunction(() => window.__g2geo.active.size === 0); await page.getByRole('tab', { name: '规划', exact: true }).click(); await page.getByRole('button', { name: /调整出行条件与对话/, expanded: false }).waitFor(); assert.equal((await geoCounts()).active, 0);
    await context.setGeolocation({ latitude: 22.27, longitude: 113.57, accuracy: 20 });
    return { activeBeforeEditor: 1, activeOnEditorOpenBeforeRequest: 0, activeWhileEditorLocating: 1, maxActive: whileEditor.maxActive, activeAfterClose: 0, explicitManualRestartActive: 1, activeAfterPageUnmount: 0, originalMapCounters: mainBefore, originalMapCameraQuiet: true };
  });
  await probe('15 cancel preserves prior plan then applied edit invalidates it', 'native UI / real local API', async () => {
    const preferences = prefFacts(), writes = fieldWrites; await open(); await mapBox().waitFor(); const layerBefore = await sdkCounts(); assert.ok(layerBefore.polyline > 0, 'Existing route overlays required');
    const unmovedDraft = await rows(); await editor.getByRole('button', { name: '当前位置', exact: true }).click(); await waitText('精度约20米'); await context.setGeolocation({ latitude: 22.271, longitude: 113.571, accuracy: 19 }); await waitText('精度约19米'); assert.deepEqual(await rows(), unmovedDraft); noMapRebuild(layerBefore, await sdkCounts());
    await mapCandidate(fixture.stops[0].coord); await confirm(); await row(1).getByLabel(/停留分钟/).fill('21'); noMapRebuild(layerBefore, await sdkCounts()); const layerAfter = await sdkCounts(); await cancel(); assert.deepEqual(prefFacts(), preferences); assert.equal(fieldWrites, writes); assert.equal(await page.getByRole('button', { name: /保存.*版本|保存.*手机/ }).first().isEnabled(), true);
    await open(); await row(1).getByLabel(/停留分钟/).fill('16'); await row(2).getByRole('button', { name: '上移', exact: true }).click(); const changed = responseFor('/api/dialog/field'); await editor.getByRole('button', { name: '应用路线点', exact: true }).click(); const edited = await payload(await changed); await editor.waitFor({ state: 'hidden' });
    assert.notEqual(edited.preference.status, 'CONFIRMED'); const saves = page.getByRole('button', { name: /保存.*版本|保存.*手机/ }); if (await saves.count()) assert.equal(await saves.first().isEnabled(), false);
    const expectedV2 = [expected[0], expected[2], { ...expected[1], stayMinutes: 16 }, expected[3]]; assert.deepEqual(edited.preference.routeStops, expectedV2);
    const confirmed = responseFor('/api/condition/confirm'); await page.getByRole('button', { name: /^(接受暂定值并)?确认条件$/ }).click(); await payload(await confirmed);
    const generated = responseFor('/api/plan/generate'); await page.getByRole('button', { name: /^(生成行程|重新生成)$/ }).click(); assert.deepEqual((await payload(await generated)).routeStops, expectedV2);
    const response = responseFor('/api/trips/save'); await page.getByRole('button', { name: /保存.*版本|保存.*手机/ }).first().click(); let saved = await payload(await response); if (saved.status === 'REVIEW_REQUIRED') { const accepted = responseFor('/api/trips/save'); await page.getByRole('button', { name: '确认变化并保存', exact: true }).click(); saved = await payload(await accepted); } assert.equal(saved.status, 'SAVED'); assert.equal(saved.versionNo, 2); savedV2 = saved;
    return { cancelPreservesPlan: true, applyInvalidatesSave: true, newVersion: 2, oldVersionRetained: true, positionCandidateAndDraftDoNotRebuildExistingRoute: true, sdkBefore: layerBefore, sdkAfter: layerAfter };
  });
  await probe('16 reload history old and new versions preserve owned facts', 'fresh native document / actual history GET', async () => {
    await page.getByRole('tab', { name: '我的行程', exact: true }).click(); await page.getByText('行程版本（2）', { exact: true }).waitFor(); await page.reload(); await page.getByText('行程版本（2）', { exact: true }).waitFor();
    const old = responseFor(`/api/trips/${savedV1.versionId}`, 'GET'); await page.getByRole('button', { name: /^V1\s+CONFIRMED/ }).click(); savedDetail = await payload(await old); assert.deepEqual(savedDetail.routeStops, expected); assert.equal(savedDetail.stayEvents.reduce((a, s) => a + s.stayMinutes, 0), 15); await page.getByText('版本 V1', { exact: true }).waitFor(); await screenshot('history-v1-reopened.png');
    const newer = responseFor(`/api/trips/${savedV2.versionId}`, 'GET'); await page.getByRole('button', { name: /^V2\s+CONFIRMED/ }).click(); const detail = await payload(await newer); assert.deepEqual(detail.routeStops, [expected[0], expected[2], { ...expected[1], stayMinutes: 16 }, expected[3]]); assert.equal(detail.stayEvents.reduce((a, s) => a + s.stayMinutes, 0), 16);
    await page.setViewportSize({ width: 390, height: 1000 }); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false); await screenshot('history-v2-mobile-390.png'); await page.setViewportSize({ width: 1366, height: 1000 });
    return { oldVersionStay: 15, newVersionStay: 16, versionCount: 2, reloadPreservesSourcesIdsAndNotes: true };
  });
  await probe('17 isolated SQLite whitelist and safe cross-end export', 'real isolated SQLite selected JSON columns / actual UI-saved version GET', async () => {
    const forbidden = new Set(['polyline', 'geometry', 'geometrySegments', 'gaps', 'steps', 'alternatives', 'roadSummary', 'routeId', 'poiId', 'rawResponse', 'planReceipt', 'address', 'tel', 'rating', 'openTime', 'providerId']); let objects = 0;
    const scan = value => { if (Array.isArray(value)) { value.forEach(scan); return; } if (value && typeof value === 'object') { objects++; for (const [key, child] of Object.entries(value)) { assert.equal(forbidden.has(key), false, 'Forbidden persisted key ' + key); scan(child); } } if (typeof value === 'string') assert.equal(value.includes(fixture.supplierSentinel), false); };
    const snapshots = getDb().prepare('SELECT summary,confirmed_pref_snapshot,journey_snapshot FROM TRIP_VERSION').all(); for (const snapshot of snapshots) Object.values(snapshot).forEach(value => scan(JSON.parse(value)));
    for (const pref of getDb().prepare('SELECT route_stops FROM PREFERENCE WHERE route_stops IS NOT NULL').all()) scan(JSON.parse(pref.route_stops));
    const safe = Object.fromEntries(['version', 'activities', 'origin', 'destination', 'legs', 'routeComplete', 'timeZone', 'routeStops', 'waypointMode', 'stayEvents', 'warnings', 'validation'].filter(key => savedDetail[key] !== undefined).map(key => [key, savedDetail[key]])); scan(safe);
    writeFileSync(resolve(evidence, 'cross-end.json'), JSON.stringify({ synthetic: true, source: 'Actual G2 Web UI choices (controlled SDK/POI, native browser API with synthetic WGS84 fix) -> isolated server save V1 -> fresh history version GET; no physical GPS or real vendor SDK', data: safe, expectedRouteStops: expected }, null, 2) + '\n', 'utf8'); result.crossEndExport = 'cross-end.json'; return { versions: snapshots.length, parsedObjectsScanned: objects, supplierSentinelPersisted: false, exports: ['selected synthetic V1 TripLatestDto-compatible data', 'expectedRouteStops'] };
  });
  await verifyNativeLocationAndCamera();
  await probe('18 native denied geolocation keeps manual selection', 'native Chromium permission setting / actual UI', async () => {
    await page.getByRole('tab', { name: '规划', exact: true }).click(); await open(); const cdp = await context.newCDPSession(page); await cdp.send('Browser.setPermission', { permission: { name: 'geolocation' }, setting: 'denied', origin }); await cdp.detach();
    await editor.getByRole('button', { name: '当前位置', exact: true }).click(); await waitText('拒绝定位'); assert.equal(await editor.getByRole('button', { name: '以我的位置设点', exact: true }).isEnabled(), false); assert.equal(await row(0).getByLabel(/纬度/).isEnabled(), true); result.counts.nativeLocationChecks++; await cancel(); return { manualEnabled: true, locationDisabled: true };
  });
  await probe('19 controlled unsupported insecure and SDK failure retain manual', 'controlled environment capability branches through real UI', async () => {
    for (const branch of ['unsupported', 'insecure', 'sdk-failure']) {
      await page.evaluate(branch => { if (branch === 'unsupported') Object.defineProperty(navigator, 'geolocation', { configurable: true, value: undefined }); if (branch === 'insecure') Object.defineProperty(window, 'isSecureContext', { configurable: true, value: false }); if (branch === 'sdk-failure') window.__g2failSdk = true; }, branch);
      await open();
      if (branch === 'sdk-failure') { await waitText('已自动降级为自绘地图'); assert.equal(await editor.getByRole('button', { name: '地图选点', exact: true }).isEnabled(), false); }
      else { await editor.getByRole('button', { name: '当前位置', exact: true }).click(); await waitText(branch === 'unsupported' ? '浏览器不支持定位' : '需要安全上下文'); assert.equal(await editor.getByRole('button', { name: '以我的位置设点', exact: true }).isEnabled(), false); }
      assert.equal(await row(0).getByLabel(/纬度/).isEnabled(), true); assert.equal(await editor.getByRole('textbox', { name: '搜索珠海地点', exact: true }).isEnabled(), true); await cancel(); await page.reload(); await page.getByRole('button', { name: '设置路线点', exact: true }).waitFor(); result.counts.controlledLocationBranches++;
    }
    return { branches: ['unsupported geolocation', 'insecure context', 'SDK load failure'], schematicPickDisabled: true };
  });
  await probe('20 logout scope clears pending search and location', 'actual UI logout/login / controlled delayed POI / native geolocation API', async () => {
    await context.grantPermissions(['geolocation'], { origin }); await context.setGeolocation({ latitude: 22.27, longitude: 113.57, accuracy: 20 });
    const generatedForLogout = responseFor('/api/plan/generate'); await page.getByRole('button', { name: /^(生成行程|重新生成)$/ }).click(); await payload(await generatedForLogout);
    await page.getByRole('button', { name: '重新生成', exact: true }).waitFor(); await page.getByRole('button', { name: /调整出行条件与对话/, expanded: false }).waitFor();
    await open(); await editor.getByRole('button', { name: '当前位置', exact: true }).click(); await waitText('精度约20米');
    poiSpecs.set('退出迟到', { delay: 1300, data: online('旧账号迟到结果') }); await search('退出迟到'); await delay(60); await cancel();
    await page.getByRole('button', { name: '当前位置', exact: true }).first().click(); await page.getByText('精度约20米', { exact: false }).first().waitFor(); assert.equal((await geoCounts()).active, 1);
    await page.getByRole('button', { name: '账号菜单', exact: true }).click(); await page.getByRole('menuitem', { name: '退出登录', exact: true }).click(); assert.equal(await page.evaluate(() => window.__g2geo.active.size), 0);
    await page.getByRole('button', { name: '登录 / 注册', exact: true }).click(); await page.getByRole('tab', { name: '注册', exact: true }).click(); await page.getByRole('textbox', { name: '账号', exact: true }).fill('g2_other_scope'); await page.getByLabel('密码（≥ 6 位）').fill('synthetic-password'); await page.getByRole('textbox', { name: '昵称', exact: true }).fill('G2另一合成账号'); await page.getByRole('button', { name: '注册并登录', exact: true }).click(); await page.getByRole('dialog').waitFor({ state: 'hidden' }); await open(); await delay(1400); assert.equal(await editor.getByRole('button', { name: /^旧账号迟到结果/ }).count(), 0); assert.equal(await editor.locator('[data-selection-candidate]').count(), 0); assert.equal(await page.evaluate(() => window.__g2geo.active.size), 0); assert.ok((await rows()).every(stop => stop.name === '' && stop.lat === '' && stop.lng === '')); await cancel();
    return { scopeRestart: 'actual logout and registration/login of another synthetic account', oldResponseVisible: false, oldPreferenceNotLeaked: true, nativeWatchActiveBeforeLogout: 1, nativeWatchStopped: true };
  });
  result.limitations.push('No real vendor SDK, road tiles, external POI service or physical GPS were exercised. SDK event source and all location positions are synthetic and labelled.', 'Document hidden/insecure/unsupported branches use controlled environment flags; permission denied and geolocation watch use Chromium native APIs.', 'No new-trip UI control exists in the inspected Web UI; prefId change/new-trip is not claimed by this browser run. Root must retain automated coordinator coverage and record the UI limitation.');
  assert.deepEqual(result.pageErrors, []); result.passed = true;
} catch (error) {
  result.passed = false; result.error = safeError(error); result.failedProbe = currentProbe; result.errorStack = String(error.stack || '').split('\n').slice(0, 8).join('\n'); process.exitCode = 1;
  if (page) result.nativeLocationDiagnostic = await page.evaluate(() => { const s = window.__g2geo; return s ? { started: s.started, cleared: s.cleared, delivered: s.delivered, errors: s.errors, active: s.active.size } : null; }).catch(() => null);
  if (page) result.nativeDragDiagnostic = await page.evaluate(() => window.__g2Drag || []).catch(() => []);
  if (page) await screenshot('failure.png').catch(() => {});
} finally {
  if (context) await context.close(); if (vite) await vite.close(); if (api) await new Promise((yes, no) => api.close(error => error ? no(error) : yes())); closeDatabase();
  assert.ok(scratch.startsWith(parent + sep) && parent.startsWith(workspace + sep)); process.chdir(project);
  result.temporaryProfileAndDatabaseRemoved = false; result.cleanupNotAttempted = 'R1 scratch deliberately retained; no retry or deletion of previously denied browser-g2 path or children'; result.cleanupRemainingDirectory = scratch;
  result.endedAt = new Date().toISOString(); result.durationSeconds = (performance.now() - started) / 1000; result.exitCode = result.passed ? 0 : 1; result.tests = result.probes.length; result.passedCount = result.probes.filter(p => p.passed).length; result.failed = result.probes.filter(p => !p.passed).length; result.skipped = 23 - result.tests;
  result.poiTiming = poiCalls.map(({ keyword, index, started, ended, cancelled }) => ({ query: keyword, sequence: index, durationMilliseconds: ended ? ended - started : null, cancelled }));
  writeFileSync(resolve(evidence, 'result.json'), JSON.stringify(result, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({ tests: result.tests, passed: result.passedCount, failed: result.failed, skipped: result.skipped, pageErrors: result.pageErrors.length, exitCode: result.exitCode, crossEndExport: result.crossEndExport || null }));
  if (!result.passed) console.log('FAILURE ' + result.failedProbe + ': ' + result.error);
}
