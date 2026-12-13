'use strict';
const http = require('node:http');
const https = require('node:https');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function normalizeServiceUrl(input) {
  if (typeof input !== 'string' || input.length > 512) throw new Error('请输入服务电脑提供的完整地址。');
  const raw = input.trim();
  let url;
  try { url = new URL(raw); } catch { throw new Error('地址格式不正确，请使用 http://192.168.1.10:3000。'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || !['', '/'].includes(url.pathname)) {
    throw new Error('服务地址只包含 http/https、主机和端口，不包含账号、路径或参数。');
  }
  if (!url.hostname || url.hostname === '0.0.0.0' || url.hostname === '[::]' || url.hostname.endsWith('.')) throw new Error('请使用服务电脑可访问的局域网地址。');
  return url.origin;
}
function servicePartition(input) { return 'persist:service-' + crypto.createHash('sha256').update(normalizeServiceUrl(input)).digest('hex').slice(0, 32); }
async function checkService(input) {
  let serviceUrl;
  try { serviceUrl = normalizeServiceUrl(input); } catch (error) { return { ok: false, message: error.message }; }
  try {
    const response = await fetch(serviceUrl + '/api/health', { signal: AbortSignal.timeout(7000), redirect: 'error', headers: { Accept: 'application/json' } });
    if (!response.ok) return { ok: false, serviceUrl, message: '服务返回 HTTP ' + response.status + '，请让维护者检查后端。' };
    const data = await response.json();
    if (data.code !== 0 || data.data?.service !== 'askway-server' || data.data?.status !== 'up') return { ok: false, serviceUrl, message: '此地址没有返回问途服务，请核对端口。' };
    return { ok: true, serviceUrl, version: String(data.data.version || ''), message: '已连接问途服务，可以登录和同步行程。' };
  } catch { return { ok: false, serviceUrl, message: '暂时连接不上。请确认电脑与手机在同一局域网、服务已启动，并核对地址和防火墙现有规则。' }; }
}
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.ico':'image/x-icon', '.woff2':'font/woff2', '.mp3':'audio/mpeg' };
const hopHeaders = new Set(['host','connection','transfer-encoding','upgrade','proxy-authorization','proxy-connection','cookie','origin','referer']);
function createLocalProxy({ webRoot, serviceUrl, onError = () => {} }) {
  let target = serviceUrl ? normalizeServiceUrl(serviceUrl) : null;
  let localOrigin = '';
  const secret = crypto.randomBytes(32).toString('hex');
  const server = http.createServer((req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.headers.host !== new URL(localOrigin).host) { res.writeHead(403); res.end(); return; }
    if ((req.headers.origin && req.headers.origin !== localOrigin) || req.headers['sec-fetch-site'] === 'cross-site') { res.writeHead(403); res.end(); return; }
    const url = new URL(req.url || '/', localOrigin);
    if (url.pathname.startsWith('/api/')) {
      if (!(req.headers.cookie || '').split(';').some(part => part.trim() === 'askway-desktop=' + secret)) { res.writeHead(403); res.end(); return; }
      if (!target) { sendFailure(res, '请先设置局域网服务地址。'); return; }
      if (!['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'].includes(req.method)) { res.writeHead(405); res.end(); return; }
      const headers = Object.fromEntries(Object.entries(req.headers).filter(([key]) => !hopHeaders.has(key)));
      const upstreamUrl = new URL(url.pathname + url.search, target);
      const transport = upstreamUrl.protocol === 'https:' ? https : http;
      const upstream = transport.request(upstreamUrl, { method: req.method, headers, timeout: 135000 }, response => {
        const safeHeaders = Object.fromEntries(Object.entries(response.headers).filter(([key]) => !['set-cookie','access-control-allow-origin','access-control-allow-credentials','connection','transfer-encoding','location'].includes(key)));
        if (response.statusCode >= 300 && response.statusCode < 400 && response.statusCode !== 304) { response.resume(); sendFailure(res, '服务返回了不支持的跳转，请核对地址。'); return; }
        res.writeHead(response.statusCode || 502, safeHeaders);
        response.pipe(res);
      });
      upstream.on('timeout', () => upstream.destroy(new Error('timeout')));
      upstream.on('error', () => { onError(); if (!res.headersSent) sendFailure(res, '局域网服务暂不可用，请检查服务电脑或重新设置连接。'); else res.destroy(); });
      req.on('aborted', () => upstream.destroy());
      res.on('close', () => { if (!res.writableEnded) upstream.destroy(); });
      req.pipe(upstream);
      return;
    }
    if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
    let decoded;
    try { decoded = decodeURIComponent(url.pathname); } catch { res.writeHead(400); res.end(); return; }
    const root = path.resolve(webRoot);
    let file = path.resolve(root, '.' + decoded);
    if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403); res.end(); return; }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(503); res.end('AskWay Web build missing.'); return; }
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');
    if (path.extname(file) === '.html') res.setHeader('Set-Cookie', 'askway-desktop=' + secret + '; HttpOnly; SameSite=Strict; Path=/');
    res.writeHead(200);
    if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).pipe(res);
  });
  return {
    server,
    setService(value) { const normalized = normalizeServiceUrl(value); if (normalized === localOrigin) throw new Error('服务地址不能指向客户端自身。'); target = normalized; },
    async start(port = 0) { await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); }); localOrigin = 'http://127.0.0.1:' + server.address().port; return { origin: localOrigin, port: server.address().port }; },
    close() { return new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }); }
  };
}
function sendFailure(res, message) { res.writeHead(503, { 'Content-Type':'application/json; charset=utf-8' }); res.end(JSON.stringify({code:5000,data:null,message})); }
module.exports = { normalizeServiceUrl, servicePartition, checkService, createLocalProxy };

