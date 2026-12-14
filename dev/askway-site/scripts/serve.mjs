import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { resolve, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteConfig } from '../site.config.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../dist');
const port=Number(process.env.PORT||4173);
const base=(process.env.SITE_BASE||siteConfig.base).replace(/\/$/,'');
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.ttf':'font/ttf','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8','.xml':'application/xml; charset=utf-8','.vtt':'text/vtt; charset=utf-8'};

// Browsers may probe a few bytes, then request a different range after a seek.
async function serveMovie(target, request, response) {
  const { size } = await stat(target);
  const range = request.headers.range;
  let start = 0, end = size - 1;
  response.setHeader('Content-Type', 'video/mp4');
  response.setHeader('Accept-Ranges', 'bytes');
  response.setHeader('Cache-Control', 'no-cache');
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
    if (match?.[1]) {
      start = Number(match[1]);
      if (match[2]) end = Math.min(end,Number(match[2]));
    } else if (match?.[2]) {
      start = Math.max(0,size-Number(match[2]));
    } else start = size;
    if (start > end) {
      response.writeHead(416, { 'Content-Range': `bytes */${size}` });
      response.end();
      return;
    }
    response.statusCode = 206;
    response.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
  }
  response.setHeader('Content-Length', end-start+1);
  if (request.method === 'HEAD') return response.end();
  const stream = createReadStream(target,{ start, end });
  response.on('close', () => stream.destroy());
  stream.on('error', error => response.destroy(error));
  stream.pipe(response);
}

createServer(async(request,response)=>{
  try{
    const requested=decodeURIComponent(new URL(request.url,'http://localhost').pathname);
    if(base&&requested==='/'){response.writeHead(302,{Location:base+'/'});response.end();return;}
    const pathname=base&&requested.startsWith(base+'/')?requested.slice(base.length):requested;
    let target=resolve(root,'.'+pathname);
    if(!target.startsWith(root+sep)&&target!==root){response.writeHead(403);response.end();return;}
    try{if((await stat(target)).isDirectory())target=resolve(target,'index.html');}
    catch{target=resolve(root,'404.html');response.statusCode=404;}
    if (extname(target) === '.mp4') return await serveMovie(target,request,response);
    const body=await readFile(target);
    response.setHeader('Content-Type',types[extname(target)]||'application/octet-stream');
    response.setHeader('Cache-Control','no-cache');response.end(body);
  }catch{response.writeHead(500);response.end('Preview unavailable');}
}).listen(port,'127.0.0.1',()=>console.log('AskWay preview: http://127.0.0.1:'+port+base+'/'));
