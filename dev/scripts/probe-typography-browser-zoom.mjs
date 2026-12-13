/** Method probe: actual Chromium Settings zoom, all profile/cache output in the workspace. */
import {mkdirSync,existsSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {guardBrowserPath} from './verify-waypoint-reminders-browser.mjs';
const dev=resolve(dirname(fileURLToPath(import.meta.url)),'..'),workspace=resolve(dev,'../..');
const name=process.argv[2];if(!/^[a-z0-9-]+$/.test(name??''))throw Error('Unique probe name required');
const scratch=guardBrowserPath(resolve(workspace,'.agent_tmp/askway-g5/browser-zoom',name),workspace);
const evidence=guardBrowserPath(resolve(dev,'docs/typography-polish-2026-11-10/browser',name),dev);
for(const p of [scratch,evidence]){if(existsSync(p))throw Error('Never reuse output');mkdirSync(p,{recursive:true});}
for(const p of ['temp','home','appdata','localappdata','profile','cache'])mkdirSync(resolve(scratch,p));
Object.assign(process.env,{TEMP:resolve(scratch,'temp'),TMP:resolve(scratch,'temp'),USERPROFILE:resolve(scratch,'home'),APPDATA:resolve(scratch,'appdata'),LOCALAPPDATA:resolve(scratch,'localappdata'),NODE_DISABLE_COMPILE_CACHE:'1',DEBUG:'',PWDEBUG:''});
const executablePath='C:/Users/wzc/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';if(!existsSync(executablePath))throw Error('Existing full Chromium required; no download');
const {chromium}=createRequire(import.meta.url)('C:/Users/wzc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const server=createServer((_,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><p>Native browser zoom measurement</p>');});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
let context;
const result={scope:'Native Chromium zoom method probe only; not product UI or Android evidence',startedAt:new Date().toISOString(),passed:false};
try {
  context=await chromium.launchPersistentContext(resolve(scratch,'profile'),{executablePath,headless:true,viewport:null,locale:'en-US',env:{...process.env},args:['--window-size=1366,1000','--lang=en-US','--disable-gpu','--disable-breakpad','--disable-crash-reporter','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disk-cache-dir='+resolve(scratch,'cache/browser')]});
  await context.route('**/*',route=>{const u=new URL(route.request().url());return u.protocol==='chrome:'||u.protocol==='data:'||['127.0.0.1','localhost'].includes(u.hostname)?route.continue():route.abort();});
  const page=context.pages()[0]??await context.newPage();page.setDefaultTimeout(15000);
  await page.goto('http://127.0.0.1:'+server.address().port);
  const metrics=()=>page.evaluate(()=>({width:innerWidth,height:innerHeight,outerWidth,outerHeight,dpr:devicePixelRatio}));
  result.before=await metrics();
  const settings=await context.newPage();await settings.goto('chrome://settings/appearance');
  await settings.locator('select').first().waitFor();
  const menus=await settings.locator('select').evaluateAll(selects=>selects.map((s,index)=>({index,options:[...s.options].map(o=>({text:o.textContent.trim(),value:o.value}))})));
  writeFileSync(resolve(evidence,'native-zoom-controls.json'),JSON.stringify(menus,null,2)+'\n');
  const menu=menus.find(m=>m.options.some(o=>o.text==='200%'));if(!menu)throw Error('Native 200% zoom option not available');
  const option=menu.options.find(o=>o.text==='200%');await settings.locator('select').nth(menu.index).selectOption(option.value);
  result.selected=await settings.locator('select').nth(menu.index).evaluate(s=>s.selectedOptions[0].textContent.trim());
  await settings.screenshot({path:resolve(evidence,'native-settings-200.png')});
  await page.bringToFront();await page.waitForFunction(()=>devicePixelRatio>=1.99);
  result.after=await metrics();await page.screenshot({path:resolve(evidence,'probe-page-200.png')});
  result.passed=result.selected==='200%'&&Math.abs(result.after.dpr/result.before.dpr-2)<0.01&&Math.abs(result.after.width/result.before.width-0.5)<0.01&&result.after.outerWidth===result.before.outerWidth;
}catch {result.failure='NATIVE_ZOOM_PROBE_FAILED';}
finally {await context?.close();await new Promise(done=>server.close(done));result.endedAt=new Date().toISOString();writeFileSync(resolve(evidence,'result.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));if(!result.passed)process.exitCode=1;}
