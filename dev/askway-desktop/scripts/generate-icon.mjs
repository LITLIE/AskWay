/** Render the selected vector with a workspace-only browser profile, then build PNG-backed Windows ICO. */
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const desktop=resolve(dirname(fileURLToPath(import.meta.url)),'..');const workspace=resolve(desktop,'../../..');
const source=resolve(workspace,'Askway-11-29-产品改造/设计审阅/图标方向A.svg');
const svg=readFileSync(source,'utf8');
const scratch=resolve(workspace,'.agent_tmp/askway-desktop/icon-render');
for(const name of ['temp','appdata','localappdata','home','profile','cache'])mkdirSync(resolve(scratch,name),{recursive:true});
const env={...process.env,TEMP:resolve(scratch,'temp'),TMP:resolve(scratch,'temp'),APPDATA:resolve(scratch,'appdata'),LOCALAPPDATA:resolve(scratch,'localappdata'),USERPROFILE:resolve(scratch,'home')};
const require=createRequire(import.meta.url);const {chromium}=require(process.env.ASKWAY_PLAYWRIGHT_MODULE||'C:/Users/wzc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const executablePath=process.env.ASKWAY_CHROMIUM_EXECUTABLE||'C:/Users/wzc/AppData/Local/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe';
const context=await chromium.launchPersistentContext(resolve(scratch,'profile'),{executablePath,headless:true,env,viewport:{width:512,height:512},deviceScaleFactor:1,args:['--disable-breakpad','--disable-crash-reporter','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disk-cache-dir='+resolve(scratch,'cache')]});
try{
 const page=context.pages()[0];await page.route('**/*',route=>route.abort());
 const images=[];for(const size of [16,24,32,48,64,128,256,512]){await page.setViewportSize({width:size,height:size});await page.setContent('<html><head><style>html,body{margin:0;background:transparent;}svg{display:block;width:100vw;height:100vh}</style></head><body>'+svg+'</body></html>');const bytes=await page.screenshot({omitBackground:true});writeFileSync(resolve(scratch,'icon-'+size+'.png'),bytes);if(size<512)images.push({size,bytes});else writeFileSync(resolve(desktop,'src/icon.png'),bytes);}
 const header=Buffer.alloc(6+16*images.length);header.writeUInt16LE(1,2);header.writeUInt16LE(images.length,4);let offset=header.length;
 images.forEach(({size,bytes},index)=>{const at=6+16*index;header[at]=size===256?0:size;header[at+1]=size===256?0:size;header.writeUInt16LE(1,at+4);header.writeUInt16LE(32,at+6);header.writeUInt32LE(bytes.length,at+8);header.writeUInt32LE(offset,at+12);offset+=bytes.length});
 writeFileSync(resolve(desktop,'resources/icon.ico'),Buffer.concat([header,...images.map(i=>i.bytes)]));writeFileSync(resolve(desktop,'src/brand.svg'),svg);
 console.log(JSON.stringify({source,sizes:images.map(i=>i.size),ico:resolve(desktop,'resources/icon.ico'),preview:resolve(desktop,'src/icon.png')}));
}finally{await context.close();}
