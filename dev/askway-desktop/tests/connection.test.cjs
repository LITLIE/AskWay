'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { normalizeServiceUrl, servicePartition, checkService, createLocalProxy } = require('../src/connection.cjs');
const workspace = path.resolve(__dirname,'../../../../');
const temporary = path.join(workspace,'.agent_tmp','askway-desktop','proxy-tests');
fs.mkdirSync(temporary,{recursive:true});
fs.writeFileSync(path.join(temporary,'index.html'),'<html><body>AskWay test</body></html>');
function listen(server) { return new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve('http://127.0.0.1:'+server.address().port))); }
function close(server) { return new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}); }
test('service address validation rejects credentials, paths and unsafe schemes',()=>{
  assert.equal(normalizeServiceUrl(' http://192.168.2.4:3000/ '),'http://192.168.2.4:3000');
  for(const value of ['file:///x','ftp://server','http://user:pass@server','http://server/path','http://server?x=1','http://server#x','http://0.0.0.0:3000','not a url'])assert.throws(()=>normalizeServiceUrl(value));
});
test('service sessions are stable and separate across hosts/ports',()=>{
  assert.equal(servicePartition('http://server:3000'),servicePartition('http://server:3000/'));
  assert.notEqual(servicePartition('http://server:3000'),servicePartition('http://server:3001'));
  assert.notEqual(servicePartition('http://server:3000'),servicePartition('http://other:3000'));
});
test('health check recognizes AskWay and does not accept redirects',async()=>{
  let state='ok';
  const backend=http.createServer((req,res)=>{if(state==='redirect'){res.writeHead(302,{Location:'/api/health'});res.end();return;}res.setHeader('Content-Type','application/json');res.end(JSON.stringify({code:0,data:{service:state==='bad'?'other':'askway-server',status:'up',version:'0.5.0'}}));});
  const service=await listen(backend);
  try{assert.equal((await checkService(service)).ok,true);state='bad';assert.equal((await checkService(service)).ok,false);state='redirect';assert.equal((await checkService(service)).ok,false);}finally{await close(backend);}
});
test('local proxy preserves JSON/auth, rejects other origins, and reports disconnect',async()=>{
  let last;
  const backend=http.createServer((req,res)=>{last={url:req.url,auth:req.headers.authorization,origin:req.headers.origin,cookie:req.headers.cookie};let body='';req.on('data',chunk=>body+=chunk);req.on('end',()=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({code:0,data:{body}}));});});
  const service=await listen(backend);
  const proxy=createLocalProxy({webRoot:temporary,serviceUrl:service});
  const {origin}=await proxy.start();
  try{
    const page=await fetch(origin+'/planning');assert.equal(page.status,200);
    const cookie=page.headers.get('set-cookie').split(';')[0];assert.match(await page.text(),/AskWay test/);
    assert.equal((await fetch(origin+'/api/private')).status,403);
    assert.equal((await fetch(origin+'/api/private',{headers:{Cookie:cookie,Origin:'https://hostile.example'}})).status,403);
    assert.equal((await fetch(origin+'/api/private',{headers:{Cookie:cookie,'Sec-Fetch-Site':'cross-site'}})).status,403);
    const response=await fetch(origin+'/api/example?x=1',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json',Authorization:'Bearer private-test-token'},body:'{"value":7}'});
    assert.equal(response.status,200);assert.equal((await response.json()).data.body,'{"value":7}');
    assert.equal(last.url,'/api/example?x=1');assert.equal(last.auth,'Bearer private-test-token');assert.equal(last.origin,undefined);assert.equal(last.cookie,undefined);
    assert.throws(()=>proxy.setService(origin));
    await close(backend);
    const disconnected=await fetch(origin+'/api/health',{headers:{Cookie:cookie}});assert.equal(disconnected.status,503);assert.match((await disconnected.json()).message,/局域网服务/);
  }finally{await proxy.close();if(backend.listening)await close(backend);}
});
test('switching the proxy targets only the explicitly selected server',async()=>{
  const servers=['one','two'].map(name=>http.createServer((req,res)=>res.end(name)));
  const urls=await Promise.all(servers.map(listen));
  const proxy=createLocalProxy({webRoot:temporary,serviceUrl:urls[0]});const {origin}=await proxy.start();
  try{const cookie=(await fetch(origin)).headers.get('set-cookie').split(';')[0];assert.equal(await(await fetch(origin+'/api/x',{headers:{Cookie:cookie}})).text(),'one');proxy.setService(urls[1]);assert.equal(await(await fetch(origin+'/api/x',{headers:{Cookie:cookie}})).text(),'two');}finally{await proxy.close();await Promise.all(servers.map(close));}
});
test('conditional API reads preserve 304 instead of treating cache validation as a redirect',async()=>{
  const backend=http.createServer((req,res)=>{res.setHeader('ETag','"test-version"');if(req.headers['if-none-match']==='"test-version"'){res.writeHead(304);res.end();return;}res.setHeader('Content-Type','application/json');res.end('{"code":0,"data":{"value":7}}');});
  const service=await listen(backend),proxy=createLocalProxy({webRoot:temporary,serviceUrl:service});const {origin}=await proxy.start();
  try{const cookie=(await fetch(origin)).headers.get('set-cookie').split(';')[0];assert.equal((await fetch(origin+'/api/condition',{headers:{Cookie:cookie}})).status,200);const cached=await fetch(origin+'/api/condition',{headers:{Cookie:cookie,'If-None-Match':'"test-version"'}});assert.equal(cached.status,304);assert.equal(cached.headers.get('etag'),'"test-version"');assert.equal(await cached.text(),'');}finally{await proxy.close();await close(backend);}
});
