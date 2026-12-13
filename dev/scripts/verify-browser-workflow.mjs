/** Real Chromium UI checks using a disposable workspace profile and database. No downloads or external API. */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { createServer as createPortProbe } from 'node:net';
const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = resolve(project, '../..');
const runName = process.argv.includes('--baseline') ? 'baseline' : 'current';
const evidence = resolve(project, process.env.ASKWAY_EVIDENCE_DIR || 'docs/upgrade-2026-10-09/browser', runName);
if (!evidence.startsWith(project + sep)) throw Error('Evidence must remain inside the project');
const scratchRoot = resolve(workspace, process.env.ASKWAY_BROWSER_TMP_ROOT || '.agent_tmp/askway-browser');
if (!scratchRoot.startsWith(workspace + sep)) throw Error('Temporary profile must remain inside workspace');
mkdirSync(scratchRoot, { recursive: true });mkdirSync(evidence, { recursive: true });
const scratch = mkdtempSync(resolve(scratchRoot, 'run-'));
for (const child of ['temp','appdata','localappdata','home','profile','cache'])mkdirSync(resolve(scratch,child),{recursive:true});
Object.assign(process.env, { TEMP:resolve(scratch,'temp'),TMP:resolve(scratch,'temp'),APPDATA:resolve(scratch,'appdata'),LOCALAPPDATA:resolve(scratch,'localappdata'),USERPROFILE:resolve(scratch,'home'),
  NODE_DISABLE_COMPILE_CACHE:'1',DB_PATH:resolve(scratch,'ui.db'),NODE_ENV:'test',MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LLM_BASE_URL:'',LLM_MODEL:'',LLM_FALLBACK_MODELS:'',
  VITE_AMAP_JS_KEY:'',VITE_AMAP_SECURITY_CODE:'',LOG_LEVEL:'silent',JWT_SECRET:'disposable-browser-workspace-verification-only' });
const runtime = process.env.ASKWAY_PLAYWRIGHT_MODULE || 'C:/Users/wzc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright';
const executablePath = process.env.ASKWAY_CHROMIUM_EXECUTABLE || 'C:/Users/wzc/AppData/Local/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe';
if(!existsSync(executablePath))throw Error('Existing headless Chromium missing; no download attempted');
const require=createRequire(import.meta.url);const {chromium}=require(runtime);
const {createServer}=await import(pathToFileURL(resolve(project,'askway-web/node_modules/vite/dist/node/index.js')).href);
const {createApp}=await import(pathToFileURL(resolve(project,'askway-server/dist/app.js')).href);
const {runSeed}=await import(pathToFileURL(resolve(project,'askway-server/dist/db/seed.js')).href);
const {closeDatabase}=await import(pathToFileURL(resolve(project,'askway-server/dist/db/index.js')).href);
let api,vite,context,page;
const result={checkedAt:new Date().toISOString(),mode:'real headless Chromium, local rules/maps, disposable account',checks:[],screenshots:[],pageErrors:[]};
const check=(name,detail={})=>result.checks.push({name,...detail});
try{
  runSeed();api=createApp().listen(0,'127.0.0.1');await new Promise(r=>api.once('listening',r));
  process.chdir(resolve(project,'askway-web'));
  // Vite 5 treats port=0 as its default 5173; choose an actual free port before starting it.
  const probe=createPortProbe();
  await new Promise((yes,no)=>{probe.once('error',no);probe.listen(0,'127.0.0.1',yes)});
  const browserPort=probe.address().port;
  await new Promise((yes,no)=>probe.close(error=>error?no(error):yes()));
  vite=await createServer({configFile:false,root:resolve(project,'askway-web'),cacheDir:resolve(scratch,'cache'),esbuild:{jsx:'automatic'},server:{host:'127.0.0.1',port:browserPort,strictPort:true,proxy:{'/api':{target:`http://127.0.0.1:${api.address().port}`,changeOrigin:true}}},logLevel:'error'});
  await vite.listen();const address=vite.httpServer.address();const origin=`http://127.0.0.1:${address.port}`;
  assert.equal(address.port,browserPort);check('isolated browser server ports',{webPort:address.port,apiPort:api.address().port});
  context=await chromium.launchPersistentContext(resolve(scratch,'profile'),{executablePath,headless:true,env:{...process.env},viewport:{width:1366,height:900},locale:'zh-CN',
    args:['--disable-breakpad','--disable-crash-reporter','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync',`--disk-cache-dir=${resolve(scratch,'cache/browser')}`]});
  await context.route('**/*',route=>{const url=new URL(route.request().url());return ['127.0.0.1','localhost'].includes(url.hostname)?route.continue():route.abort()});
  page=context.pages()[0]??await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',error=>result.pageErrors.push(error.message));
  await page.goto(origin+'/plan');await page.getByRole('button',{name:'登录 / 注册',exact:true}).click();
  await page.getByRole('tab',{name:'注册',exact:true}).click();
  await page.getByRole('textbox',{name:'账号',exact:true}).fill('browser_test');
  await page.getByLabel('密码（≥ 6 位）').fill('browser-password');
  await page.getByRole('textbox',{name:'昵称',exact:true}).fill('试用者');
  await page.getByRole('button',{name:'注册并登录',exact:true}).click();
  await page.getByRole('dialog').waitFor({state:'hidden'});check('register through real UI');
  const input=page.getByRole('textbox',{name:'出行想法',exact:true});
  await input.fill('2026-10-11上午9点从海滨泳场出发，最后到野狸岛，玩6小时，2个人，预算总共200元，步行不超过12000米，必须去：珠海渔女');
  const dialogResponse=page.waitForResponse(response=>response.url().endsWith('/api/dialog/message')&&response.request().method()==='POST');
  const [dialogHttp]=await Promise.all([dialogResponse,page.getByRole('button',{name:'发送出行想法',exact:true}).click()]);
  const dialogPayload=await dialogHttp.json();
  assert.equal(dialogPayload.code,0,dialogPayload.message);
  assert.deepEqual(dialogPayload.data.preference.mustVisit,['ZS-001'],'The labelled must-visit request must resolve to the exact named attraction');
  check('labelled must-visit intent reaches the confirmed planning flow');
  await page.getByRole('button',{name:/^(接受暂定值并)?确认条件$|^接受暂定值并确认条件$/}).click();
  const generatedResponse=page.waitForResponse(response=>response.url().endsWith('/api/plan/generate')&&response.request().method()==='POST');
  const [generatedHttp]=await Promise.all([generatedResponse,page.getByRole('button',{name:'生成行程',exact:true}).click()]);
  const generated=(await generatedHttp.json()).data;
  if(runName!=='baseline')assert.equal(typeof generated.planReceipt,'string');
  assert.ok(generated.activities.length>1,'The fixture must offer a stop to remove');
  await page.getByRole('button',{name:/保存.*版本|保存.*手机/}).first().waitFor({state:'visible'});
  if(runName!=='baseline')await input.waitFor({state:'hidden'});
  const dismissNotice=page.getByRole('button',{name:'Close',exact:true});
  if(await dismissNotice.count()){
    await dismissNotice.first().click();
    await dismissNotice.first().waitFor({state:'hidden'});
  }
  await page.screenshot({path:resolve(evidence,'desktop-plan.png'),fullPage:true});result.screenshots.push('desktop-plan.png');check('dialog, confirm and generate through UI');
  for(const width of [360,390,768,1366]){
    await page.setViewportSize({width,height:900});
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
    check('viewport horizontal fit',{width,overflow});
    if(runName!=='baseline')assert.equal(overflow,false,`Horizontal overflow at ${width}px`);
    if(width<=390&&runName!=='baseline'){
      const historyTab=page.getByRole('tab',{name:'我的行程',exact:true});
      await historyTab.click({trial:true});
      const bounds=await historyTab.boundingBox();
      assert.ok(bounds&&bounds.x>=0&&bounds.x+bounds.width<=width,'The history tab must remain fully visible on a narrow screen');
      check('narrow-screen history navigation is visible and reachable',{width});
    }
    if(width===390){
      await page.screenshot({path:resolve(evidence,'narrow-plan.png'),fullPage:true});await page.screenshot({path:resolve(evidence,'narrow-first-screen.png')});result.screenshots.push('narrow-plan.png','narrow-first-screen.png')
    }
  }
  if(runName!=='baseline'){
    const original=generated.activities.map(a=>a.attractionId);
    const originalNames=generated.activities.map(a=>a.attractionName);
    const stop=generated.activities[1];
    await page.getByRole('button',{name:stop.attractionName,exact:true}).click();
    assert.equal(await page.getByRole('button',{name:stop.attractionName,exact:true}).getAttribute('aria-pressed'),'true');
    assert.ok(await page.locator('button[aria-pressed="true"]').count()>=2,'Timeline and map must share selection');
    check('timeline selection reflected by the map control');
    const row=page.locator('[data-selected]').filter({has:page.getByRole('button',{name:stop.attractionName,exact:true})});
    const removedResponse=page.waitForResponse(response=>response.url().endsWith('/api/plan/recompute')&&response.request().method()==='POST');
    const [removedHttp]=await Promise.all([removedResponse,row.getByRole('button',{name:/移出/}).click()]);
    const removedPayload=await removedHttp.json();
    assert.equal(removedPayload.code,0,removedPayload.message);
    const removed=removedPayload.data;
    const afterPlan=removed.after;
    assert.deepEqual(afterPlan.activities.map(a=>a.attractionId),original.filter(id=>id!==stop.attractionId));
    await page.getByRole('button',{name:'保留原方案',exact:true}).waitFor({state:'visible'});
    assert.deepEqual(await page.locator('[data-selected]:not([role="dialog"] [data-selected]) button[aria-pressed]').allTextContents(),originalNames);
    await page.getByRole('button',{name:'保留原方案',exact:true}).click();
    await page.getByRole('button',{name:'保留原方案',exact:true}).waitFor({state:'hidden'});
    assert.deepEqual(await page.locator('[data-selected] button[aria-pressed]').allTextContents(),originalNames);
    check('adjustment preview and cancellation keep the displayed plan unchanged');
    await row.getByRole('button',{name:/移出/}).click();
    const adoptedResponse=page.waitForResponse(response=>response.url().endsWith('/api/plan/adopt')&&response.request().method()==='POST');
    const [adoptedHttp]=await Promise.all([adoptedResponse,page.getByRole('button',{name:'采用调整',exact:true}).click()]);
    const adoptedPayload=await adoptedHttp.json();
    assert.equal(adoptedPayload.code,0,adoptedPayload.message);
    assert.deepEqual(adoptedPayload.data.after.activities.map(a=>a.attractionId),afterPlan.activities.map(a=>a.attractionId));
    await page.getByRole('button',{name:'采用调整',exact:true}).waitFor({state:'hidden'});
    await page.getByRole('button',{name:stop.attractionName,exact:true}).waitFor({state:'hidden'});
    assert.deepEqual(await page.locator('[data-selected] button[aria-pressed]').allTextContents(),originalNames.filter(name=>name!==stop.attractionName));
    check('remove exactly one stop and preserve displayed order',{before:original.length,after:afterPlan.activities.length});
    const undoResponse=page.waitForResponse(response=>response.url().endsWith('/api/plan/undo')&&response.request().method()==='POST');
    const [undoHttp]=await Promise.all([undoResponse,page.getByRole('button',{name:/撤销.*调整|撤销.*修改/}).click()]);
    const undoPayload=await undoHttp.json();
    assert.equal(undoPayload.code,0,undoPayload.message);
    const restored=undoPayload.data.after;
    assert.deepEqual(restored.activities.map(a=>a.attractionId),original);
    await page.getByRole('button',{name:stop.attractionName,exact:true}).waitFor({state:'visible'});
    assert.deepEqual(await page.locator('[data-selected] button[aria-pressed]').allTextContents(),originalNames);
    check('undo restores the original displayed selection');
  }
  const save=page.getByRole('button',{name:/保存.*版本|保存.*手机/}).first();
  const savedResponse=page.waitForResponse(response=>response.url().endsWith('/api/trips/save')&&response.request().method()==='POST');
  const [savedHttp]=await Promise.all([savedResponse,save.click()]);
  const savedPayload=await savedHttp.json();assert.equal(savedPayload.code,0,savedPayload.message);
  if(savedPayload.data.status==='REVIEW_REQUIRED'){
    assert.equal(savedPayload.data.canSave,true);
    await page.getByRole('button',{name:'确认变化并保存',exact:true}).click();
    check('save waits for explicit changed-quote acceptance');
  }
  await page.waitForFunction(()=>/已保存.*V1|保存成功.*V1|V1.*已保存/.test(document.body.innerText));
  check('save version through real UI');
  if(runName!=='baseline'){
    await page.getByText(/已保存 V1.*在手机继续/).waitFor({state:'visible'});
    check('saved receipt gives a same-account phone handoff');
    const regeneratedResponse=page.waitForResponse(response=>response.url().endsWith('/api/plan/generate')&&response.request().method()==='POST');
    const [regeneratedHttp]=await Promise.all([regeneratedResponse,page.getByRole('button',{name:'重新生成',exact:true}).click()]);
    assert.equal((await regeneratedHttp.json()).code,0);
    await page.getByText('当前方案未保存',{exact:true}).waitFor({state:'visible'});
    assert.equal(await page.getByText(/当前方案已保存/).count(),0);
    check('regeneration clears the saved status of the current draft');
    await page.getByRole('tab',{name:'我的行程',exact:true}).click();
    await page.getByText('行程版本（1）',{exact:true}).waitFor({state:'visible'});
    assert.equal(await page.getByRole('button',{name:/保存.*版本|保存.*手机/}).count(),0);
    check('history does not save a hidden planning draft');
    await page.getByRole('button',{name:/^V1\s+CONFIRMED/}).click();
    await page.getByText('版本 V1',{exact:true}).waitFor({state:'visible'});
    assert.equal(await page.getByRole('tab',{name:'已保存执行基准',exact:true}).getAttribute('aria-selected'),'true');
    await page.getByText('当前在线交通不可用，仍保留已保存的执行基准。',{exact:true}).waitFor({state:'visible'});
    check('saved version reopens with its baseline when online traffic is unavailable');
    await page.screenshot({path:resolve(evidence,'history.png'),fullPage:true});result.screenshots.push('history.png');
  }
  assert.deepEqual(result.pageErrors,[]);result.passed=true;
}catch(error){result.passed=false;result.error=error.message;process.exitCode=1;if(page){await page.screenshot({path:resolve(evidence,'failure.png'),fullPage:true}).catch(()=>{});const body=await page.locator('body').innerText().catch(()=>'');writeFileSync(resolve(evidence,'failure-text.txt'),body,'utf8')}}
finally{
  if(context)await context.close();if(vite)await vite.close();if(api)await new Promise((yes,no)=>api.close(e=>e?no(e):yes()));closeDatabase();
  assert.ok(scratch.startsWith(scratchRoot+sep));rmSync(scratch,{recursive:true,force:true});result.temporaryProfileRemoved=true;
  writeFileSync(resolve(evidence,'result.json'),JSON.stringify(result,null,2)+'\n','utf8');console.log(JSON.stringify(result,null,2));
}
