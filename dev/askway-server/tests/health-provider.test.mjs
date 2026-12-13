/** Actual local HTTP health checks in isolated processes; no external provider calls or business database. */
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { mkdirSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const workspace=fileURLToPath(new URL('../../../../',import.meta.url));
const parent=resolve(workspace,'.agent_tmp/askway-product-experience/health-provider-tests');mkdirSync(parent,{recursive:true});
const scratch=mkdtempSync(resolve(parent,'run-'));
const appUrl=new URL('../dist/app.js',import.meta.url).href;
const configUrl=new URL('../dist/config.js',import.meta.url).href;
const childSource=`
  const nativeFetch=globalThis.fetch;
  globalThis.fetch=(url,options)=>{if(new URL(url).hostname!=='127.0.0.1')throw Error('External requests forbidden');return nativeFetch(url,options)};
  const {createApp}=await import(${JSON.stringify(appUrl)});
  const server=createApp().listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  try {
    const base='http://127.0.0.1:'+server.address().port;
    const health=await (await fetch(base+'/api/health')).json();
    const map=await (await fetch(base+'/api/map/status')).json();
    console.log('RESULT '+JSON.stringify({health:health.data,map:map.data}));
  } finally {server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
`;
function run(provider,key='',source=childSource){
  return spawnSync(process.execPath,['--input-type=module','-e',source],{
    cwd:scratch,encoding:'utf8',timeout:15000,windowsHide:true,
    env:{...process.env,TEMP:scratch,TMP:scratch,NODE_DISABLE_COMPILE_CACHE:'1',NODE_ENV:'test',MAP_PROVIDER:provider,
      AMAP_WEB_KEY:key,LLM_API_KEY:'',LLM_BASE_URL:'',LLM_MODEL:'',LLM_FALLBACK_MODELS:'',JWT_SECRET:'synthetic-health-0123456789abcdef',DB_PATH:resolve(scratch,'must-not-be-created.db')},
  });
}
function result(provider,key){const child=run(provider,key);assert.equal(child.status,0,child.stderr);const line=child.stdout.split(/\r?\n/).find(v=>v.startsWith('RESULT '));assert.ok(line);return JSON.parse(line.slice(7));}
after(()=>{assert.equal(existsSync(resolve(scratch,'must-not-be-created.db')),false,'health must not initialize the database');assert.ok(scratch.startsWith(workspace));rmSync(scratch,{recursive:true,force:true});});

test('health reports actual local provider when amap was configured without a key',()=>{
  const data=result('amap','');assert.equal(data.health.mapProvider,'local');assert.equal(data.map.provider,'local');assert.equal(data.map.configured,'amap');assert.equal(data.map.online,false);
});
test('health reports configured local provider even if an unused synthetic map key is present',()=>{
  const data=result('local','synthetic-key-not-sent');assert.equal(data.health.mapProvider,'local');assert.equal(data.map.provider,'local');
});
test('health reports actual amap adapter when configured with a key without probing the provider',()=>{
  const data=result('amap','synthetic-key-not-sent');assert.equal(data.health.mapProvider,'amap');assert.equal(data.map.provider,'amap');assert.equal(data.map.online,true);
});
test('an empty provider setting retains the documented local default',()=>{
  const data=result('','');assert.equal(data.health.mapProvider,'local');assert.equal(data.map.configured,'local');
});
test('unknown provider configurations fail at config import before starting services',()=>{
  for(const provider of ['invalid_audit_provider','AMAP','local ','undefined']){
    const child=run(provider,'',`await import(${JSON.stringify(configUrl)})`);assert.notEqual(child.status,0);assert.match(child.stderr,/MAP_PROVIDER/);
  }
});
