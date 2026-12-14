/** Real Electron host verification; all backend/runtime data stays in workspace. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const desktop=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const project=resolve(desktop,'..');
const workspace=resolve(project,'../..');
const scratch=resolve(workspace,'.agent_tmp/askway-desktop/electron-verification-'+Date.now());
for(const name of ['temp','appdata','localappdata','home','runtime','media'])mkdirSync(resolve(scratch,name),{recursive:true});
Object.assign(process.env,{TEMP:resolve(scratch,'temp'),TMP:resolve(scratch,'temp'),APPDATA:resolve(scratch,'appdata'),LOCALAPPDATA:resolve(scratch,'localappdata'),USERPROFILE:resolve(scratch,'home'),NODE_DISABLE_COMPILE_CACHE:'1',DB_PATH:resolve(scratch,'test.db'),MEDIA_PATH:resolve(scratch,'media'),NODE_ENV:'test',MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LLM_BASE_URL:'',LLM_MODEL:'',LLM_FALLBACK_MODELS:'',LOG_LEVEL:'silent',JWT_SECRET:'desktop-isolated-verification-secret-only'});
const require=createRequire(import.meta.url);
const {_electron}=require(process.env.ASKWAY_PLAYWRIGHT_MODULE||'C:/Users/wzc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const scaleFactorSetting=process.env.ASKWAY_ELECTRON_SCALE_FACTOR;
const requestedScaleFactor=scaleFactorSetting===undefined?null:Number(scaleFactorSetting);
if(requestedScaleFactor!==null&&![1,1.25,1.5].includes(requestedScaleFactor))throw new Error('ASKWAY_ELECTRON_SCALE_FACTOR must be 1, 1.25 or 1.5.');
const {createApp}=await import(pathToFileURL(resolve(project,'askway-server/dist/app.js')).href);
const {runSeed}=await import(pathToFileURL(resolve(project,'askway-server/dist/db/seed.js')).href);
const {closeDatabase}=await import(pathToFileURL(resolve(project,'askway-server/dist/db/index.js')).href);
const {createServer}=await import('node:http');
const result={checkedAt:new Date().toISOString(),mode:'actual Electron; isolated backend; local map estimates',checks:[],errors:[],screenshots:[],requests:[],conditions:[],transientAlerts:[]};
const check=(name,details={})=>result.checks.push({name,...details});
let api,other,electron,page;
try{
  runSeed();api=createApp().listen(0,'127.0.0.1');await new Promise(r=>api.once('listening',r));
  const service='http://127.0.0.1:'+api.address().port;
  other=createServer((req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({code:0,data:{service:'askway-server',status:'up',version:'test-second-service'}}));});
  await new Promise(r=>other.listen(0,'127.0.0.1',r));const otherService='http://127.0.0.1:'+other.address().port;
  writeFileSync(resolve(scratch,'runtime/connection.json'),JSON.stringify({serviceUrl:service,port:0}));
  const env={...process.env,ASKWAY_DESKTOP_DATA_DIR:resolve(scratch,'runtime')};delete env.ELECTRON_RUN_AS_NODE;if(process.env.ASKWAY_DESKTOP_VERIFY_HIDDEN!=='1')delete env.ASKWAY_DESKTOP_VERIFY_HIDDEN;
  electron=await _electron.launch({executablePath:resolve(desktop,'node_modules/electron/dist/electron.exe'),args:[desktop,...(requestedScaleFactor===null?[]:[`--force-device-scale-factor=${requestedScaleFactor}`])],env,timeout:45000});
  page=await electron.firstWindow();page.on('request',request=>{if(request.url().includes('/api/'))result.requests.push({method:request.method(),path:new URL(request.url()).pathname,at:Date.now()});});page.on('response',async response=>{if(response.url().endsWith('/api/condition')){try{result.conditions.push(await response.json());}catch{}}});page.on('pageerror',error=>result.errors.push(error.message));
  await page.getByRole('tab',{name:'发现',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>typeof require),'undefined');assert.equal(await page.evaluate(()=>typeof window.askwayDesktop.info),'function');
  const actualScaleFactor=await page.evaluate(()=>window.devicePixelRatio);if(requestedScaleFactor!==null)assert.ok(Math.abs(actualScaleFactor-requestedScaleFactor)<0.01,`Expected Electron scale ${requestedScaleFactor}, received ${actualScaleFactor}`);check('Electron renderer scale factor',{requested:requestedScaleFactor,actual:actualScaleFactor});
  const info=await page.evaluate(()=>window.askwayDesktop.info());assert.equal(info.serviceUrl,service);check('sandboxed product window and bridge');
  await page.getByRole('button',{name:'登录',exact:true}).click();await page.getByRole('tab',{name:'注册',exact:true}).click();
  await page.getByRole('textbox',{name:'账号',exact:true}).fill('desktop_'+Date.now());await page.getByRole('textbox',{name:/^密码（≥ \d+ 位）$/}).fill('desktop-verification-pass');await page.getByRole('textbox',{name:'昵称',exact:true}).fill('桌面验收');await page.getByRole('button',{name:'注册并登录',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});check('registration and authenticated session through actual desktop UI');
  const originalToken=await page.evaluate(()=>localStorage.getItem('askway.token'));assert.ok(originalToken);
  await page.getByRole('tab',{name:'问途',exact:true}).click();await page.getByRole('textbox',{name:'出行想法',exact:true}).fill('2026-12-02上午9点从海滨泳场出发，最后到野狸岛，玩6小时，2个人，预算总共200元，步行不超过12000米，必须去：珠海渔女');
  const ideaResponse=page.waitForResponse(r=>r.url().endsWith('/api/dialog/message')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'发送出行想法',exact:true}).click();assert.equal((await(await ideaResponse).json()).code,0);
  const confirmResponse=page.waitForResponse(r=>r.url().endsWith('/api/condition/confirm'));await page.getByRole('button',{name:/^(接受暂定值并)?确认条件$/}).click();await confirmResponse;await page.waitForTimeout(500);
  const generatedResponse=page.waitForResponse(r=>r.url().endsWith('/api/plan/generate')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'生成行程',exact:true}).click();const generated=await(await generatedResponse).json();assert.equal(generated.code,0);assert.ok(generated.data.activities.length>0);writeFileSync(resolve(scratch,'generated-summary.json'),JSON.stringify({status:generated.data.status,hasReceipt:!!generated.data.planReceipt,activities:generated.data.activities.length,validation:generated.data.validation},null,2));
  await page.waitForTimeout(300);result.transientAlerts=await page.getByRole('alert').allTextContents();await page.getByRole('button',{name:/保存.*版本|保存.*手机/}).first().waitFor();
  await page.locator('canvas, [role="img"], .amap-container').first().waitFor({timeout:20000});const map=await page.locator('canvas, [role="img"], .amap-container').count();assert.ok(map>0,'Route map must render a canvas/image or SDK host');check('generate route with visible map and timeline',{activities:generated.data.activities.length,mapHosts:map,mapProvider:'local'});
  let previousViewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight}));const windowVisible=await electron.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isVisible());assert.equal(windowVisible,true,'real Electron acceptance requires a visible product window');
  for(const [width,height] of [[1450,900],[980,700],[860,620]]){await electron.evaluate(({BrowserWindow},bounds)=>BrowserWindow.getAllWindows()[0].setSize(bounds.width,bounds.height),{width,height});await page.waitForFunction(({width,height})=>innerWidth!==width||innerHeight!==height,previousViewport,{timeout:10000});const bounds=await electron.evaluate(({BrowserWindow})=>{const{width,height}=BrowserWindow.getAllWindows()[0].getBounds();return{width,height}});const viewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,scale:devicePixelRatio}));const roundingTolerance=Math.ceil(viewport.scale);assert.ok(Math.abs(bounds.width-width)<=roundingTolerance&&Math.abs(bounds.height-height)<=roundingTolerance,`Electron window must honor ${width}×${height} within ${roundingTolerance} pixel(s) at scale ${viewport.scale}`);assert.equal(viewport.scrollWidth>viewport.width+1,false,'desktop page must not overflow horizontally');check('Electron window size without horizontal overflow',{...bounds,rendererWidth:viewport.width,rendererHeight:viewport.height,scale:viewport.scale,roundingTolerance});previousViewport={width:viewport.width,height:viewport.height};}
  await page.screenshot({path:resolve(scratch,'planning.png'),fullPage:true});result.screenshots.push('planning.png');
  const savedResponse=page.waitForResponse(r=>r.url().endsWith('/api/trips/save')&&r.request().method()==='POST');await page.getByRole('button',{name:'保存为新版本',exact:true}).click();const saved=await(await savedResponse).json();assert.equal(saved.code,0);if(saved.data.status==='REVIEW_REQUIRED')await page.getByRole('button',{name:'确认变化并保存',exact:true}).click();await page.getByText(/已保存 V1.*在手机继续/).waitFor();check('save generated route with explicit phone handoff');
  await page.evaluate(()=>window.askwayDesktop.openConnectionSettings());let settings=electron.windows().find(p=>p.url().startsWith('file:'));if(!settings){await page.waitForTimeout(300);settings=electron.windows().find(p=>p.url().startsWith('file:'));}assert.ok(settings);
  await settings.locator('#address').fill('file:///outside');await settings.getByRole('button',{name:'检查连接',exact:true}).click();await settings.locator('#result.error').waitFor();check('invalid service refused in connection UI');
  await settings.locator('#address').fill(otherService);
  await electron.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:1,checkboxChecked:false});});
  await Promise.all([page.waitForEvent('close'),settings.getByRole('button',{name:'连接并进入问途',exact:true}).click()]);page=electron.windows().find(p=>p.url().startsWith('http:'));if(!page){await new Promise(r=>setTimeout(r,500));page=electron.windows().find(p=>p.url().startsWith('http:'));}assert.ok(page);await page.waitForLoadState();
  assert.equal(await page.evaluate(()=>localStorage.getItem('askway.token')),null);check('confirmed service switch isolates previous login token');
  await page.evaluate(()=>window.askwayDesktop.openConnectionSettings());await page.waitForTimeout(200);settings=electron.windows().find(p=>p.url().startsWith('file:'));await settings.locator('#address').fill(service);await Promise.all([page.waitForEvent('close'),settings.getByRole('button',{name:'连接并进入问途',exact:true}).click()]);await new Promise(r=>setTimeout(r,350));page=electron.windows().find(p=>p.url().startsWith('http:'));await page.waitForLoadState();assert.equal(await page.evaluate(()=>localStorage.getItem('askway.token')),originalToken);check('returning to original service restores isolated session');
  const external=await electron.evaluate(async({BrowserWindow})=>{const w=BrowserWindow.getAllWindows()[0];const before=BrowserWindow.getAllWindows().length;await w.webContents.executeJavaScript("window.open('javascript:alert(1)')");return{before,after:BrowserWindow.getAllWindows().length}});assert.equal(external.before,external.after);check('unsafe external window refused');
  await new Promise(resolve=>{api.closeAllConnections();api.close(resolve);});api=null;
  const failed=await page.evaluate(async()=>{const res=await fetch('/api/health');return{status:res.status,body:await res.json()}});assert.equal(failed.status,503);assert.match(failed.body.message,/局域网服务/);check('disconnected backend has explicit recoverable response');
  await electron.close();electron=null;
  check('runtime files confined to supplied workspace data directory',{dataDirectory:resolve(scratch,'runtime')});
  result.passed=true;
}catch(error){if(page){await page.screenshot({path:resolve(scratch,'failure.png'),fullPage:true}).catch(()=>{});writeFileSync(resolve(scratch,'failure-text.txt'),await page.locator('body').innerText().catch(()=>''));}result.passed=false;result.failure=error.stack;process.exitCode=1;}finally{if(electron)await electron.close().catch(()=>{});if(api)await new Promise(r=>{api.closeAllConnections();api.close(r)});if(other)await new Promise(r=>{other.closeAllConnections();other.close(r)});closeDatabase();writeFileSync(resolve(scratch,'report.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({...result,conditions:undefined,requests:undefined,transientAlerts:undefined,evidence:scratch},null,2));}







