/** Runs only after explicit Windows installation authorization; uses the installed app. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const desktop=resolve(dirname(fileURLToPath(import.meta.url)),'..'),project=resolve(desktop,'..'),workspace=resolve(project,'../..');
const root=resolve(workspace,'.agent_tmp/askway-install-validation');
const exe=resolve(root,'AskWay/问途 AskWay.exe'),installer=resolve(desktop,'dist/AskWay-0.5.0-Windows-x64-Setup.exe');
for(const name of ['temp','runtime','test-server','test-server/media','evidence','appdata','localappdata','home'])mkdirSync(resolve(root,name),{recursive:true});
Object.assign(process.env,{TEMP:resolve(root,'temp'),TMP:resolve(root,'temp'),DB_PATH:resolve(root,'test-server/isolated.db'),MEDIA_PATH:resolve(root,'test-server/media'),NODE_ENV:'test',MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LLM_BASE_URL:'',LLM_MODEL:'',LLM_FALLBACK_MODELS:'',LOG_LEVEL:'silent',JWT_SECRET:'windows-installed-app-isolated-test-secret'});
const require=createRequire(import.meta.url),{_electron}=require(process.env.ASKWAY_PLAYWRIGHT_MODULE||'C:/Users/wzc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {runSeed}=await import(pathToFileURL(resolve(project,'askway-server/dist/db/seed.js')).href),{closeDatabase}=await import(pathToFileURL(resolve(project,'askway-server/dist/db/index.js')).href),{createApp}=await import(pathToFileURL(resolve(project,'askway-server/dist/app.js')).href);
const appEnv={...process.env,APPDATA:resolve(root,'appdata'),LOCALAPPDATA:resolve(root,'localappdata'),USERPROFILE:resolve(root,'home'),ASKWAY_DESKTOP_DATA_DIR:resolve(root,'runtime-ui-'+Date.now()),ASKWAY_DESKTOP_VERIFY_HIDDEN:'1'};delete appEnv.ELECTRON_RUN_AS_NODE;
const runtime=appEnv.ASKWAY_DESKTOP_DATA_DIR;mkdirSync(runtime,{recursive:true});let app,server,page;const result={checkedAt:new Date().toISOString(),checks:[],passed:false};const add=name=>result.checks.push(name);
async function launch(){return _electron.launch({executablePath:exe,args:[],env:appEnv,timeout:30000});}
try{
 runSeed();server=createApp().listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const service='http://127.0.0.1:'+server.address().port;
 app=await launch();page=await app.firstWindow();await page.locator('#address').fill(service);await page.getByRole('button',{name:'检查连接',exact:true}).click();await page.locator('#result.success').waitFor();
 await Promise.all([page.waitForEvent('close'),page.getByRole('button',{name:'连接并进入问途',exact:true}).click()]);page=app.windows().find(p=>p.url().startsWith('http:'));assert.ok(page);await page.getByRole('tab',{name:'发现',exact:true}).waitFor();add('installed executable opens connection setup and stores validated service');
 await page.getByRole('button',{name:'登录',exact:true}).click();await page.getByRole('tab',{name:'注册',exact:true}).click();await page.getByRole('textbox',{name:'账号',exact:true}).fill('installed_'+Date.now());await page.getByLabel('密码（≥ 6 位）').fill('installed-check-password');await page.getByRole('textbox',{name:'昵称',exact:true}).fill('Windows安装验收');await page.getByRole('button',{name:'注册并登录',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});add('register and login through installed product UI');
 await page.getByRole('tab',{name:'我的',exact:true}).click();await page.getByRole('heading',{name:'我的旅行空间',exact:true}).waitFor();await page.getByLabel('主题').click();await page.getByRole('option',{name:'深色',exact:true}).click();await page.getByLabel('字号').click();await page.getByRole('option',{name:'大字',exact:true}).click();
 const before=await page.evaluate(()=>({token:localStorage.getItem('askway.token'),appearance:localStorage.getItem('askway.appearance'),font:localStorage.getItem('askway.font-size')}));assert.ok(before.token);assert.equal(before.appearance,'dark');assert.equal(before.font,'large');
 await page.screenshot({path:resolve(root,'evidence/installed-preferences.png'),fullPage:true});const configBefore=readFileSync(resolve(runtime,'connection.json'),'utf8');add('theme and large text saved through installed UI');await app.close();app=null;
 const upgradeExit=await new Promise((resolveExit,reject)=>{const child=spawn(installer,['/S','/currentuser','/D='+resolve(root,'AskWay')],{windowsHide:true,env:{...process.env},stdio:'ignore'});child.on('error',reject);child.on('close',resolveExit)});assert.equal(upgradeExit,0);assert.equal(readFileSync(resolve(runtime,'connection.json'),'utf8'),configBefore);add('same-version installer upgrade exits zero and preserves connection file');
 app=await launch();page=await app.firstWindow();await page.getByText(/WINDOWS安装验收/i,{exact:true}).waitFor();await page.getByRole('tab',{name:'我的',exact:true}).click();
 const after=await page.evaluate(()=>({token:localStorage.getItem('askway.token'),appearance:localStorage.getItem('askway.appearance'),font:localStorage.getItem('askway.font-size')}));assert.deepEqual(after,before);assert.equal((await page.evaluate(()=>window.askwayDesktop.info())).serviceUrl,service);add('upgraded installed app restores login, same service, dark theme, and large text');
 await page.screenshot({path:resolve(root,'evidence/upgraded-preferences.png'),fullPage:true});
 const resource=await app.evaluate(({nativeImage})=>{const image=nativeImage.createFromPath(process.resourcesPath+'/app.asar/src/icon.png');return{empty:image.isEmpty(),size:image.getSize()}});assert.equal(resource.empty,false);assert.equal(resource.size.width,512);add('installed app has approved A icon asset');
 await app.close();app=null;result.passed=true;result.runtimeDirectory=runtime;result.upgradeExitCode=upgradeExit;result.savedPreferences={appearance:before.appearance,font:before.font};
}catch(error){if(page){await page.screenshot({path:resolve(root,'evidence/installed-failure.png'),fullPage:true}).catch(()=>{});writeFileSync(resolve(root,'evidence/installed-failure.txt'),await page.locator('body').innerText().catch(()=>''));}result.error=error.stack;process.exitCode=1;}finally{if(app)await app.close().catch(()=>{});if(server)await new Promise(r=>{server.closeAllConnections();server.close(r)});closeDatabase();writeFileSync(resolve(root,'evidence/installed-upgrade-ui.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));}



