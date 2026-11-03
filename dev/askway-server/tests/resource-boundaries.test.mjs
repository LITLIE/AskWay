import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const workspace=fileURLToPath(new URL('../../../../',import.meta.url));
const scratch=resolve(workspace,'.agent_tmp/askway-upgrade/resources');mkdirSync(scratch,{recursive:true});
const dir=mkdtempSync(resolve(scratch,'run-'));
Object.assign(process.env,{DB_PATH:resolve(dir,'test.db'),NODE_ENV:'test',MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',AUTH_RATE_MAX:'3',JWT_SECRET:'test-resource-boundary-0123456789abcdef',TEMP:dir,TMP:dir});
const {createApp}=await import('../dist/app.js');
const {closeDatabase}=await import('../dist/db/index.js');
const {AmapMapProvider}=await import('../dist/modules/map/amap.js');
const {withOperationLimit}=await import('../dist/shared/resource-limits.js');
const fallback={kind:'local',isOnline:()=>false,routeTime:async(from,to,mode)=>({mode,seconds:999,meters:999,source:'estimate'}),geocode:async()=>null,poiSearch:async()=>[]};
const server=createApp().listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
after(async()=>{await new Promise(r=>server.close(r));closeDatabase();rmSync(dir,{recursive:true,force:true});});

test('authentication endpoints bound repeated attempts before password work',async()=>{
  const url=`http://127.0.0.1:${server.address().port}/api/auth/login`;
  for(let i=0;i<3;i++) assert.equal((await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,400);
  const limited=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  assert.equal(limited.status,429);
  assert.ok(Number(limited.headers.get('retry-after'))>0);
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
