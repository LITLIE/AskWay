import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const workspace=fileURLToPath(new URL('../../../../',import.meta.url));
const scratch=resolve(workspace,'.agent_tmp/askway-upgrade/resources');mkdirSync(scratch,{recursive:true});
const dir=mkdtempSync(resolve(scratch,'run-'));
Object.assign(process.env,{DB_PATH:resolve(dir,'test.db'),NODE_ENV:'test',MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',AUTH_RATE_MAX:'3',TRUSTED_PROXY_IPS:'',JWT_SECRET:'test-resource-boundary-0123456789abcdef',TEMP:dir,TMP:dir});
const {createApp}=await import('../dist/app.js');
const {closeDatabase}=await import('../dist/db/index.js');
const {AmapMapProvider}=await import('../dist/modules/map/amap.js');
const {withOperationLimit}=await import('../dist/shared/resource-limits.js');
const {registerSchema,loginSchema}=await import('../dist/shared/validation.js');
const fallback={kind:'local',isOnline:()=>false,routeTime:async(from,to,mode)=>({mode,seconds:999,meters:999,source:'estimate'}),geocode:async()=>null,poiSearch:async()=>[]};
const app=createApp();const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
after(async()=>{await new Promise(r=>server.close(r));closeDatabase();rmSync(dir,{recursive:true,force:true});});

test('authentication endpoints bound repeated attempts before password work',async()=>{
  const url=`http://127.0.0.1:${server.address().port}/api/auth/login`;
  for(let i=0;i<3;i++) assert.equal((await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,400);
  const limited=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  assert.equal(limited.status,429);
  assert.ok(Number(limited.headers.get('retry-after'))>0);
});

test('registration trims account and nickname, rejects weak passwords, and preserves legacy login length',()=>{
  const registered=registerSchema.parse({account:'  user-one  ',password:'strong-passphrase-47',nickname:'  旅行者  '});
  assert.equal(registered.account,'user-one');assert.equal(registered.nickname,'旅行者');
  for(const patch of [
    {account:'   '},{nickname:'   '},{account:'x'.repeat(65)},{nickname:'n'.repeat(33)},
    {password:'short7'},{password:'password'},{password:'12345678'},{password:'12345678'},
    {password:'xxxxxxxx'},{password:'        '},{password:'x'.repeat(129)},
    {password:'        '},{password:'p'.repeat(129)},
  ]) assert.equal(registerSchema.safeParse({account:'valid-user',password:'strong-passphrase-47',nickname:'旅行者',...patch}).success,false,JSON.stringify(patch));
  assert.equal(loginSchema.parse({account:'  old-account ',password:'123456'}).password,'123456');
  assert.equal(loginSchema.parse({account:' old-account ',password:'oldpwd'}).account,'old-account');
});

test('auth rate limits ignore forged forwarding headers unless the direct proxy peer is trusted',async()=>{
  const url=`http://127.0.0.1:${server.address().port}/api/auth/register`;
  for(let i=0;i<3;i++){
    const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-forwarded-for':`198.51.100.${10+i}`},body:'{}'});
    assert.equal(response.status,400);
  }
  assert.equal((await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-forwarded-for':'203.0.113.8'},body:'{}'})).status,429);

  // The test socket is loopback; trust it explicitly to model a directly connected local proxy.
  app.set('trust proxy',['127.0.0.1']);
  const post=(ip)=>fetch(url,{method:'POST',headers:{'content-type':'application/json','x-forwarded-for':ip},body:'{}'});
  for(const ip of ['198.51.100.10','198.51.100.11','198.51.100.12']) assert.equal((await post(ip)).status,400);
  for(let i=0;i<2;i++) assert.equal((await post('198.51.100.10')).status,400);
  assert.equal((await post('198.51.100.10')).status,429);
  for(let i=0;i<2;i++) assert.equal((await post('198.51.100.11')).status,400);
  assert.equal((await post('198.51.100.11')).status,429);
});

test('AMap riding uses documented v4 response shape instead of always degrading',async()=>{
  const realFetch=global.fetch;
  global.fetch=async url=>{
    assert.equal(new URL(url).pathname,'/v4/direction/bicycling');
    return new Response(JSON.stringify({errcode:0,errmsg:'OK',data:{paths:[{distance:1250,duration:350,steps:[]}]}}),{status:200});
  };
  try{
    const provider=new AmapMapProvider(fallback,{apiKey:'test-only',baseUrl:'https://provider.invalid'});
    const route=await provider.routeTime({lat:22.2,lng:113.2},{lat:22.3,lng:113.3},'BIKE');
    assert.equal(route.source,'amap');assert.equal(route.seconds,350);assert.equal(route.meters,1250);
  }finally{global.fetch=realFetch;}
});

test('provider success is not cached across requests by default',async()=>{
  const realFetch=global.fetch;let calls=0;
  global.fetch=async()=>{calls++;return new Response(JSON.stringify({status:'1',route:{paths:[{distance:'500',duration:'400'}]}}),{status:200});};
  try{
    const provider=new AmapMapProvider(fallback,{apiKey:'test-only',baseUrl:'https://provider.invalid'});
    await provider.routeTime({lat:22.2,lng:113.2},{lat:22.3,lng:113.3},'WALK');
    await provider.routeTime({lat:22.2,lng:113.2},{lat:22.3,lng:113.3},'WALK');
    assert.equal(calls,2);assert.equal(provider.cacheStats().route,0);
  }finally{global.fetch=realFetch;}
});

test('an aborted map request does not resume through a local fallback',async()=>{
  const provider=new AmapMapProvider(fallback,{apiKey:'test-only',baseUrl:'https://provider.invalid'});
  const abort=new AbortController();abort.abort(new Error('cancelled'));
  await assert.rejects(()=>provider.routeTime({lat:22.2,lng:113.2},{lat:22.3,lng:113.3},'WALK',{signal:abort.signal}),/cancelled/);
});

test('missing map duration never becomes a verified zero-duration route',async()=>{
  const realFetch=global.fetch;
  try{
    for(const duration of [null,'',[],undefined]){
      global.fetch=async()=>new Response(JSON.stringify({errcode:0,data:{paths:[{duration,distance:'1000'}]}}),{status:200});
      const provider=new AmapMapProvider(fallback,{apiKey:'test-only',baseUrl:'https://provider.invalid'});
      assert.equal((await provider.routeTime({lat:22.2,lng:113.2},{lat:22.3,lng:113.3},'BIKE')).source,'estimate');
    }
  }finally{global.fetch=realFetch;}
});

test('expensive operations reject overlaps and release their slot after success or failure',async()=>{
  let release;
  const first=withOperationLimit('user-test',()=>new Promise(resolve=>{release=resolve;}));
  await assert.rejects(()=>withOperationLimit('user-test',async()=>2),e=>e.code===1005);
  release(1);assert.equal(await first,1);
  await assert.rejects(()=>withOperationLimit('user-test',async()=>{throw new Error('expected');}),/expected/);
  assert.equal(await withOperationLimit('user-test',async()=>3),3);
});
test('geometry and signed itinerary endpoints forbid HTTP persistence even on auth errors',async()=>{
  for(const [path,method] of [['/api/map/route','POST'],['/api/plan/generate','POST'],['/api/trips/latest','GET']]){
    const response=await fetch(`http://127.0.0.1:${server.address().port}${path}`,{method,
      ...(method==='POST' ? {headers:{'content-type':'application/json'},body:'{}'} : {})});
    assert.equal(response.status,401);
    assert.equal(response.headers.get('cache-control'),'no-store');
  }
});
