/** Focused regression: failed config persistence must not retarget the live window. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync,readFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const desktop=resolve(dirname(fileURLToPath(import.meta.url)),'..');const workspace=resolve(desktop,'../../..');
const scratch=resolve(workspace,'.agent_tmp/askway-desktop/atomic-switch-'+Date.now());
for(const name of ['runtime','temp','appdata','localappdata','home'])mkdirSync(resolve(scratch,name),{recursive:true});
const require=createRequire(import.meta.url);const {_electron}=require(process.env.ASKWAY_PLAYWRIGHT_MODULE||'C:/Users/wzc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const servers=['first','second'].map(name=>createServer((req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({code:0,data:req.url==='/api/health'?{service:'askway-server',status:'up',version:'test'}:{name}}));}));
const urls=await Promise.all(servers.map(server=>new Promise(r=>server.listen(0,'127.0.0.1',()=>r('http://127.0.0.1:'+server.address().port)))));
const config=resolve(scratch,'runtime/connection.json');writeFileSync(config,JSON.stringify({serviceUrl:urls[0],port:0}));
const env={...process.env,TEMP:resolve(scratch,'temp'),TMP:resolve(scratch,'temp'),APPDATA:resolve(scratch,'appdata'),LOCALAPPDATA:resolve(scratch,'localappdata'),USERPROFILE:resolve(scratch,'home'),ASKWAY_DESKTOP_DATA_DIR:resolve(scratch,'runtime'),ASKWAY_DESKTOP_VERIFY_HIDDEN:'1'};delete env.ELECTRON_RUN_AS_NODE;
let app;const report={checkedAt:new Date().toISOString(),passed:false,checks:[]};
try{app=await _electron.launch({executablePath:resolve(desktop,'node_modules/electron/dist/electron.exe'),args:[desktop],env});let page=await app.firstWindow();await page.waitForLoadState();await page.evaluate(()=>localStorage.setItem('atomic-test-token','original-service'));
  await page.evaluate(()=>window.askwayDesktop.openConnectionSettings());await page.waitForTimeout(200);let settings=app.windows().find(p=>p.url().startsWith('file:'));assert.ok(settings);
  await app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:1,checkboxChecked:false})});
  const saved=readFileSync(config);unlinkSync(config);mkdirSync(config);
  await settings.locator('#address').fill(urls[1]);await settings.getByRole('button',{name:'连接并进入问途',exact:true}).click();await settings.locator('#result.error').waitFor();
  assert.equal((await page.evaluate(()=>window.askwayDesktop.info())).serviceUrl,urls[0]);assert.equal(await page.evaluate(()=>localStorage.getItem('atomic-test-token')),'original-service');
  assert.equal((await page.evaluate(async()=>(await(await fetch('/api/identity')).json()).data)).name,'first');report.checks.push('failed config write preserves original proxy, window, and local session');
  rmdirSync(config);writeFileSync(config,saved);
  await Promise.all([page.waitForEvent('close'),settings.getByRole('button',{name:'连接并进入问途',exact:true}).click()]);await new Promise(r=>setTimeout(r,300));page=app.windows().find(p=>p.url().startsWith('http:'));assert.ok(page);await page.waitForLoadState();assert.equal((await page.evaluate(()=>window.askwayDesktop.info())).serviceUrl,urls[1]);assert.equal(await page.evaluate(()=>localStorage.getItem('atomic-test-token')),null);report.checks.push('successful retry opens isolated new-service partition');report.passed=true;
}catch(error){report.error=error.stack;process.exitCode=1;}finally{if(app)await app.close();await Promise.all(servers.map(server=>new Promise(r=>{server.closeAllConnections();server.close(r)})));writeFileSync(resolve(scratch,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({...report,evidence:scratch},null,2));}
