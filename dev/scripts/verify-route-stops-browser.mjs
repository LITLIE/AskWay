/** Actual Chromium interactions, with the same audited offline runtime/profile/DB isolation as verify-browser-workflow. */
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,rmSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {dirname,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {createServer as portProbe} from 'node:net';

const project=resolve(dirname(fileURLToPath(import.meta.url)),'..'),workspace=resolve(project,'../..');
const evidence=resolve(project,process.env.ASKWAY_EVIDENCE_DIR||`docs/route-stops-2026-11-05/browser/run-${Date.now()}`);
assert.ok(evidence.startsWith(project+sep),'Evidence must remain inside the project');
const parent=resolve(workspace,process.env.ASKWAY_BROWSER_TMP_ROOT||'.agent_tmp/askway-route-stops/browser');assert.ok(parent.startsWith(workspace+sep));mkdirSync(parent,{recursive:true});mkdirSync(evidence,{recursive:true});
const scratch=mkdtempSync(resolve(parent,'run-'));
for(const name of ['temp','appdata','localappdata','home','profile','cache'])mkdirSync(resolve(scratch,name),{recursive:true});
// Apply isolation BEFORE importing any application/database/configuration module.
Object.assign(process.env,{TEMP:resolve(scratch,'temp'),TMP:resolve(scratch,'temp'),APPDATA:resolve(scratch,'appdata'),LOCALAPPDATA:resolve(scratch,'localappdata'),USERPROFILE:resolve(scratch,'home'),
  NODE_DISABLE_COMPILE_CACHE:'1',DB_PATH:resolve(scratch,'isolated.db'),NODE_ENV:'test',MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LLM_BASE_URL:'',LLM_MODEL:'',LLM_FALLBACK_MODELS:'',
  VITE_AMAP_JS_KEY:'',VITE_AMAP_SECURITY_CODE:'',LOG_LEVEL:'silent',JWT_SECRET:'route-stops-browser-disposable-0123456789'});
const runtime=process.env.ASKWAY_PLAYWRIGHT_MODULE||'C:/Users/wzc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright';
const executablePath=process.env.ASKWAY_CHROMIUM_EXECUTABLE||'C:/Users/wzc/AppData/Local/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe';
assert.ok(existsSync(executablePath),'Existing Chromium required; no download attempted');
const require=createRequire(import.meta.url),{chromium}=require(runtime);
const {createServer}=await import(pathToFileURL(resolve(project,'askway-web/node_modules/vite/dist/node/index.js')).href);
const {createApp}=await import(pathToFileURL(resolve(project,'askway-server/dist/app.js')).href);
const {runSeed}=await import(pathToFileURL(resolve(project,'askway-server/dist/db/seed.js')).href);
const {getDb,resolveDbPath,closeDatabase}=await import(pathToFileURL(resolve(project,'askway-server/dist/db/index.js')).href);
assert.equal(resolveDbPath(),process.env.DB_PATH,'Database isolation must precede the first application import');
const fixture=JSON.parse(readFileSync(resolve(project,'fixtures/route-stops.json'),'utf8')).cases.find(c=>c.id==='web-two');
const startedAt=new Date(),started=performance.now();
const result={startedAt:startedAt.toISOString(),mode:'real Chromium UI / local rules and map estimates / synthetic user choices / isolated SQLite',checks:[],screenshots:[],pageErrors:[],externalRequestsPerformed:false};
let phase='setup';result.apiRequests=[];
const check=(name,details={})=>result.checks.push({name,...details});
let api,vite,context,page;
// Observe rejections immediately so a failed locator still reaches the cleanup/report finally block.
const waitResponse=predicate=>{const promise=page.waitForResponse(predicate);promise.catch(()=>{});return promise;};
const responseFor=(path,method='POST')=>waitResponse(r=>new URL(r.url()).pathname===path&&r.request().method()===method);
const payload=async(response)=>{const json=await response.json();assert.equal(json.code,0,json.message);return json.data;};
const screenshot=async name=>{await page.screenshot({path:resolve(evidence,name),fullPage:true});result.screenshots.push(name);};
try{
  runSeed();api=createApp().listen(0,'127.0.0.1');await new Promise(r=>api.once('listening',r));
  process.chdir(resolve(project,'askway-web'));
  const probe=portProbe();await new Promise((yes,no)=>{probe.once('error',no);probe.listen(0,'127.0.0.1',yes)});const port=probe.address().port;await new Promise((yes,no)=>probe.close(e=>e?no(e):yes()));
  vite=await createServer({configFile:false,root:resolve(project,'askway-web'),cacheDir:resolve(scratch,'cache'),esbuild:{jsx:'automatic'},server:{host:'127.0.0.1',port,strictPort:true,proxy:{'/api':{target:`http://127.0.0.1:${api.address().port}`,changeOrigin:true}}},logLevel:'error'});
  await vite.listen();const origin=`http://127.0.0.1:${port}`;
  context=await chromium.launchPersistentContext(resolve(scratch,'profile'),{executablePath,headless:true,env:{...process.env},viewport:{width:1366,height:900},locale:'zh-CN',
    args:['--disable-breakpad','--disable-crash-reporter','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync',`--disk-cache-dir=${resolve(scratch,'cache/browser')}`]});
  await context.route('**/*',r=>['127.0.0.1','localhost'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
  page=context.pages()[0]??await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>result.pageErrors.push(e.message));
  page.on('request',req=>{const path=new URL(req.url()).pathname;if(path.startsWith('/api/')&&result.apiRequests.length<200)result.apiRequests.push({phase,path,method:req.method()});});
  await page.goto(origin+'/plan');await page.getByRole('button',{name:'登录 / 注册',exact:true}).click();await page.getByRole('tab',{name:'注册',exact:true}).click();
  await page.getByRole('textbox',{name:'账号',exact:true}).fill('route_stops_browser');await page.getByLabel('密码（≥ 6 位）').fill('synthetic-password');await page.getByRole('textbox',{name:'昵称',exact:true}).fill('合成设点用户');
  await page.getByRole('button',{name:'注册并登录',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});check('registered through actual UI');
  await page.getByRole('textbox',{name:'出行想法',exact:true}).fill('2026-11-05上午8点从海滨泳场出发，最后到野狸岛，玩8小时，1个人，预算总共1000元，步行不超过100000米，只骑行');
  const dialogResponse=responseFor('/api/dialog/message');await page.getByRole('button',{name:'发送出行想法',exact:true}).click();await payload(await dialogResponse);
  await page.getByRole('button',{name:'设置路线点',exact:true}).click();const editor=page.getByRole('dialog',{name:'设置路线点（MANUAL）',exact:true});await editor.waitFor();
  const row=i=>editor.locator(`[data-route-stop-index="${i}"]`);
  const fill=async(i,s)=>{await row(i).getByLabel(/名称/).fill(s.name);await row(i).getByLabel(/纬度/).fill(String(s.coord.lat));await row(i).getByLabel(/经度/).fill(String(s.coord.lng));await row(i).getByLabel(/停留分钟/).fill(String(s.stayMinutes));};
  // Genuine library selection, followed by deliberate manual editing, must remove the library ID.
  await row(0).getByRole('combobox').selectOption({label:'珠海渔女'});assert.equal(await row(0).getByLabel(/名称/).inputValue(),'珠海渔女');
  await fill(0,fixture.routeStops[0]);await fill(1,fixture.routeStops.at(-1));
  await editor.getByRole('button',{name:'添加途经点',exact:true}).click();await fill(1,fixture.routeStops[1]);
  await editor.getByRole('button',{name:'添加途经点',exact:true}).click();await fill(2,fixture.routeStops[2]);
  await row(2).getByRole('button',{name:'上移',exact:true}).click();assert.equal(await row(1).getByLabel(/纬度/).inputValue(),String(fixture.routeStops[2].coord.lat));
  await row(1).getByRole('button',{name:'下移',exact:true}).click();assert.equal(await row(1).getByLabel(/停留分钟/).inputValue(),'15');
  await row(2).getByRole('button',{name:'删除途经点',exact:true}).click();assert.equal(await editor.locator('[data-route-stop-role="WAYPOINT"]').count(),1);
  await editor.getByRole('button',{name:'添加途经点',exact:true}).click();await fill(2,fixture.routeStops[2]);check('library choice, manual coordinates, add/delete/up/down and 15-minute stay through UI');
  // Invalid coordinate and unresolved text remain a draft; neither may reach the condition API.
  let editsSent=0;const countEdits=req=>{if(new URL(req.url()).pathname==='/api/dialog/field')editsSent++;};page.on('request',countEdits);
  await row(0).getByLabel(/纬度/).fill('91');await editor.getByRole('button',{name:'应用路线点',exact:true}).click();await editor.getByRole('alert').filter({hasText:/坐标|纬度/}).last().waitFor();assert.equal(editsSent,0);
  await row(0).getByLabel(/纬度/).fill('');await editor.getByRole('button',{name:'应用路线点',exact:true}).click();await editor.getByText(/请补全每个地点的经纬度坐标/).waitFor();assert.equal(editsSent,0);
  await row(0).getByLabel(/纬度/).fill(String(fixture.routeStops[0].coord.lat));check('invalid and missing coordinates blocked before API');
  await screenshot('editor-two-waypoints.png');
  const editedResponse=responseFor('/api/dialog/field');await editor.getByRole('button',{name:'应用路线点',exact:true}).click();const edited=await payload(await editedResponse);await editor.waitFor({state:'hidden'});page.off('request',countEdits);
  const expected=edited.preference.routeStops;assert.equal(expected.length,4);assert.equal(new Set(expected.map(s=>s.stopId)).size,4);
  expected.forEach((s,i)=>{const chosen=fixture.routeStops[i];assert.equal(s.name,chosen.name);assert.equal(s.role,chosen.role);assert.deepEqual(s.coord,chosen.coord);assert.equal(s.stayMinutes,chosen.stayMinutes);assert.equal(s.source,'USER_TEXT');assert.equal(s.attractionId,undefined);assert.equal(s.verified,false);});
  assert.equal(edited.preference.waypointMode,'MANUAL');check('submitted coordinates/source/roles/order match actual edits',{points:4,waypoints:2,userStayMinutes:15});
  const confirmedResponse=responseFor('/api/condition/confirm');await page.getByRole('button',{name:/^(接受暂定值并)?确认条件$/}).click();const confirmed=await payload(await confirmedResponse);assert.deepEqual(confirmed.preference.routeStops,expected);
  const generatedResponse=responseFor('/api/plan/generate');await page.getByRole('button',{name:'生成行程',exact:true}).click();const generated=await payload(await generatedResponse);assert.equal(generated.validation.passed,true);assert.deepEqual(generated.routeStops,expected);
  assert.deepEqual(generated.legs.filter(l=>l.toStopId).map(l=>l.toStopId),expected.slice(1).map(s=>s.stopId));assert.ok(generated.legs.every(l=>Number.isInteger(l.stageIndex)&&l.stageIndex>=0&&l.stageIndex<=2));
  assert.equal(generated.stayEvents.reduce((n,e)=>n+e.stayMinutes,0),15);check('generated ordered anchor intervals through UI',{activities:generated.activities.length,legs:generated.legs.length,stages:3});
  await page.getByText(/用户停留 15 分钟/).first().waitFor();await page.getByText(/仅经过/).first().waitFor();await page.getByText(/未核验/).first().waitFor();
  const save=page.getByRole('button',{name:/保存.*版本|保存.*手机/}).first();await save.waitFor();assert.equal(await save.isEnabled(),true);
  const detailResponse=waitResponse(r=>/^\/api\/trips\/V-[^/]+$/.test(new URL(r.url()).pathname)&&r.request().method()==='GET');
  const savedResponse=responseFor('/api/trips/save');await save.click();let saved=await payload(await savedResponse);
  if(saved.status==='REVIEW_REQUIRED'){assert.equal(saved.canSave,true);const accepted=responseFor('/api/trips/save');await page.getByRole('button',{name:'确认变化并保存',exact:true}).click();saved=await payload(await accepted);}
  assert.equal(saved.status,'SAVED');const downloaded=await payload(await detailResponse);assert.deepEqual(downloaded.routeStops,expected);assert.equal(downloaded.version.versionId,saved.versionId);
  await page.getByText(/已保存 V1.*在手机继续/).waitFor();check('save and same-account API read use actual UI',{versionNo:saved.versionNo});await screenshot('generated-saved.png');
  // Reopen from a fresh document, then deliberately choose the saved version.
  await page.getByRole('tab',{name:'我的行程',exact:true}).click();await page.getByText('行程版本（1）',{exact:true}).waitFor();await page.reload();await page.getByText('行程版本（1）',{exact:true}).waitFor();
  const reopenedResponse=responseFor(`/api/trips/${saved.versionId}`,'GET');await page.getByRole('button',{name:/^V1\s+CONFIRMED/}).click();let reopened=await payload(await reopenedResponse);assert.deepEqual(reopened.routeStops,expected);assert.deepEqual(reopened.stayEvents,downloaded.stayEvents);
  await page.getByText('版本 V1',{exact:true}).waitFor();await page.getByText(/用户停留 15 分钟/).first().waitFor();await page.getByText(/该地点由你选定，位置可能变化/).first().waitFor();check('fresh document and history selection restore every anchor and stay');await screenshot('history-reopened.png');
  // Exercise the empty-activity boundary through the real comparison/adoption and save controls.
  await page.getByRole('tab',{name:'规划',exact:true}).click();
  phase='pure-anchor-regeneration';
  const againResponse=responseFor('/api/plan/generate');await page.getByRole('button',{name:'生成行程',exact:true}).click();let current=await payload(await againResponse);
  await page.getByText(/正在补查路线几何/).first().waitFor({state:'hidden'});
  const toRemove=[...current.activities];
  for(const activity of toRemove){
    phase=`remove-library-visit-${activity.seq}`;
    const native=page.locator('[data-selected]').filter({has:page.getByRole('button',{name:activity.attractionName,exact:true})});
    const remove=native.getByRole('button',{name:/移出/});await remove.waitFor();await remove.focus();
    const previewResponse=responseFor('/api/plan/recompute');await remove.press('Enter');const preview=await payload(await previewResponse);
    assert.deepEqual(preview.after.routeStops,expected);await page.getByRole('dialog',{name:'核对调整',exact:true}).waitFor();
    const adoptedResponse=responseFor('/api/plan/adopt');await page.getByRole('button',{name:'采用调整',exact:true}).click();const adopted=await payload(await adoptedResponse);current=adopted.after;
    assert.deepEqual(current.routeStops,expected);await page.getByRole('dialog',{name:'核对调整',exact:true}).waitFor({state:'hidden'});
  }
  assert.equal(current.activities.length,0);assert.equal(current.validation.passed,true);assert.equal(current.legs.length,3);
  check('actual comparison/adoption removes only library visits and retains pure ordered anchors',{removedVisits:toRemove.length,activities:0,legs:3});
  const pureSave=page.getByRole('button',{name:/保存.*版本|保存.*手机/}).first();assert.equal(await pureSave.isEnabled(),true);
  const pureDetailResponse=waitResponse(r=>/^\/api\/trips\/V-[^/]+$/.test(new URL(r.url()).pathname)&&r.request().method()==='GET');
  const pureSavedResponse=responseFor('/api/trips/save');await pureSave.click();let pureSaved=await payload(await pureSavedResponse);
  if(pureSaved.status==='REVIEW_REQUIRED'){assert.equal(pureSaved.canSave,true);const accepted=responseFor('/api/trips/save');await page.getByRole('button',{name:'确认变化并保存',exact:true}).click();pureSaved=await payload(await accepted);}
  assert.equal(pureSaved.status,'SAVED');assert.equal(pureSaved.created,true);assert.equal(pureSaved.versionNo,2);const pureDownloaded=await payload(await pureDetailResponse);
  assert.equal(pureDownloaded.activities.length,0);assert.deepEqual(pureDownloaded.routeStops,expected);saved=pureSaved;check('empty-activity route saves through actual Web controls',{versionNo:2});await screenshot('pure-anchors-saved.png');
  await page.getByRole('tab',{name:'我的行程',exact:true}).click();await page.getByText('行程版本（2）',{exact:true}).waitFor();await page.reload();await page.getByText('行程版本（2）',{exact:true}).waitFor();
  const pureReopenedResponse=responseFor(`/api/trips/${saved.versionId}`,'GET');await page.getByRole('button',{name:/^V2\s+CONFIRMED/}).click();reopened=await payload(await pureReopenedResponse);
  assert.equal(reopened.activities.length,0);assert.deepEqual(reopened.routeStops,expected);await page.getByText('版本 V2',{exact:true}).waitFor();await page.getByText(/用户停留 15 分钟/).first().waitFor();
  check('fresh history read restores saved pure anchors without fake attraction IDs');await screenshot('pure-anchors-reopened.png');
  for(const width of [390,1366]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);check('saved route fits viewport',{width});if(width===390)await screenshot('history-narrow.png');}
  const rowData=getDb().prepare('SELECT summary,confirmed_pref_snapshot,journey_snapshot FROM TRIP_VERSION WHERE version_id=?').get(saved.versionId);
  const forbiddenKeys=new Set(['polyline','geometrySegments','gaps','steps','alternatives','roadSummary','routeId','poiId','rawResponse','planReceipt']);
  const scan=value=>{
    if(Array.isArray(value)){value.forEach(scan);return;}
    if(value&&typeof value==='object')for(const [key,child] of Object.entries(value)){assert.equal(forbiddenKeys.has(key),false,`Forbidden snapshot key: ${key}`);scan(child);}
  };
  Object.values(rowData).forEach(value=>scan(JSON.parse(value)));
  const raw=JSON.stringify(rowData);
  assert.equal(raw.includes('SYNTHETIC_PROVIDER_FIELD_MUST_NOT_PERSIST'),false);check('isolated SQLite JSON columns respect whitelist');
  // Only the selected synthetic user's owned trip projection is exported for the actual Android pipeline.
  const safe={version:reopened.version,activities:reopened.activities,origin:reopened.origin,destination:reopened.destination,legs:reopened.legs,routeComplete:reopened.routeComplete,timeZone:reopened.timeZone,routeStops:reopened.routeStops,waypointMode:reopened.waypointMode,stayEvents:reopened.stayEvents,warnings:reopened.warnings,validation:reopened.validation};
  writeFileSync(resolve(evidence,'cross-end.json'),JSON.stringify({synthetic:true,source:'actual Web UI -> isolated server save -> fresh version GET',data:safe,expectedRouteStops:expected},null,2)+'\n','utf8');
  result.crossEndExport='cross-end.json';assert.deepEqual(result.pageErrors,[]);result.passed=true;result.exitCode=0;
}catch(error){result.passed=false;result.exitCode=1;result.error=error.message;result.errorStack=error.stack;process.exitCode=1;if(page)await screenshot('failure.png').catch(()=>{});}
finally{
  if(context)await context.close();if(vite)await vite.close();if(api)await new Promise((yes,no)=>api.close(e=>e?no(e):yes()));closeDatabase();
  assert.ok(scratch.startsWith(parent+sep),'Cleanup target must remain inside this task workspace');rmSync(scratch,{recursive:true,force:true});result.temporaryProfileAndDatabaseRemoved=true;
  result.endedAt=new Date().toISOString();result.durationSeconds=(performance.now()-started)/1000;result.failed=result.passed?0:1;result.skipped=0;
  writeFileSync(resolve(evidence,'result.json'),JSON.stringify(result,null,2)+'\n','utf8');console.log(JSON.stringify(result,null,2));
}
