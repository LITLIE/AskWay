/** Exercise the deployment Caddyfile with real TCP clients and an isolated production API. */
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import http from 'node:http';
import { createServer } from 'node:net';
import { networkInterfaces } from 'node:os';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = resolve(project, '../..');
const caddy = process.env.ASKWAY_CADDY_EXECUTABLE;
assert.ok(caddy && existsSync(caddy), 'Set ASKWAY_CADDY_EXECUTABLE to an existing Caddy binary; this script does not install it.');
const scratchRoot = resolve(workspace, '.agent_tmp/caddy-proxy-verification');
const evidence = resolve(project, process.env.ASKWAY_CADDY_EVIDENCE_DIR || 'docs/release-hardening-2026-12-10/caddy');
assert.ok(evidence.startsWith(project + sep), 'Evidence must remain inside the project');
mkdirSync(scratchRoot, { recursive: true });
mkdirSync(evidence, { recursive: true });
const scratch = mkdtempSync(resolve(scratchRoot, 'run-'));
for (const child of ['config', 'data', 'temp', 'appdata', 'localappdata', 'profile', 'static']) {
  mkdirSync(resolve(scratch, child), { recursive: true });
}
const env = {
  ...process.env,
  XDG_CONFIG_HOME: resolve(scratch, 'config'), XDG_DATA_HOME: resolve(scratch, 'data'),
  TEMP: resolve(scratch, 'temp'), TMP: resolve(scratch, 'temp'),
  APPDATA: resolve(scratch, 'appdata'), LOCALAPPDATA: resolve(scratch, 'localappdata'),
  USERPROFILE: resolve(scratch, 'profile'), NODE_DISABLE_COMPILE_CACHE: '1',
  NODE_ENV: 'production', HOST: '', DB_PATH: resolve(scratch, 'api.db'), MEDIA_PATH: resolve(scratch, 'media'),
  MAP_PROVIDER: 'local', AMAP_WEB_KEY: '', LLM_API_KEY: '', LLM_BASE_URL: '', LLM_MODEL: '', LLM_FALLBACK_MODELS: '',
  JWT_SECRET: randomBytes(32).toString('hex'), TRUSTED_PROXY_IPS: '127.0.0.1',
  AUTH_RATE_MAX: '3', AUTH_ME_RATE_MAX: '2', LOG_LEVEL: 'warn',
};
const result = {
  checkedAt: new Date().toISOString(),
  mode: 'Real Caddy HTTP reverse proxy; loopback TCP clients use distinct source IP addresses',
  scope: 'Local single-process topology; public DNS, TLS, firewall and external-host deployment are not covered',
  checks: [], passed: false,
};
const children = [];
const check = (name, details = {}) => result.checks.push({ name, ...details });

async function freePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  await new Promise((yes, no) => server.close(error => error ? no(error) : yes()));
  return port;
}

function request(port, path, { source = '127.0.0.2', method = 'GET', headers = {}, body } = {}) {
  return new Promise((yes, no) => {
    const data = body === undefined ? undefined : JSON.stringify(body);
    const req = http.request({
      hostname: '127.0.0.1', port, path, method, localAddress: source, agent: false,
      headers: { ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}), ...headers },
    }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => yes({ status: response.statusCode, headers: response.headers, text: Buffer.concat(chunks).toString('utf8') }));
      response.on('error', no);
    });
    req.setTimeout(3000, () => req.destroy(new Error('Local HTTP request timed out')));
    req.on('error', no);
    if (data) req.write(data);
    req.end();
  });
}

function start(executable, args, label, cwd, extraEnv = {}) {
  const child = spawn(executable, args, { cwd, env: { ...env, ...extraEnv }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', chunk => { log += chunk; });
  child.stderr.on('data', chunk => { log += chunk; });
  const closed = new Promise(resolveClosed => {
    child.once('error', error => { log += `\n${error.stack}\n`; resolveClosed(); });
    child.once('close', resolveClosed);
  });
  children.push({ child, label, closed, output: () => log });
  return child;
}

async function waitForHealth(port, process) {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (process.exitCode !== null || process.signalCode !== null) throw new Error('Local service exited before readiness');
    try {
      if ((await request(port, '/api/health')).status === 200) return;
    } catch { /* Listener may not exist yet. */ }
    await new Promise(resolveWait => setTimeout(resolveWait, 100));
  }
  throw new Error('Local service readiness timed out');
}

try {
  result.caddyVersion = execFileSync(caddy, ['version'], { env, encoding: 'utf8', windowsHide: true }).trim();
  const apiPort = await freePort();
  const proxyPort = await freePort();
  const redirectPort = await freePort();
  assert.equal(new Set([apiPort, proxyPort, redirectPort]).size, 3);
  result.ports = { api: apiPort, proxy: proxyPort, redirect: redirectPort };
  result.scratch = scratch;
  const templatePath = resolve(workspace, 'askway-deploy/Caddyfile');
  let template = readFileSync(templatePath, 'utf8');
  for (const literal of ['reverse_proxy 127.0.0.1:3000', 'root * /opt/askway/web', 'output file /var/log/caddy/askway-access.log']) {
    assert.ok(template.includes(literal), `Unexpected deployment template: ${literal}`);
  }
  const caddyPath = path => path.replaceAll('\\', '/');
  template = template
    .replace(/^askway\.example\.com \{/m, `http://127.0.0.1:${proxyPort} {`)
    .replace(/^www\.askway\.example\.com \{/m, `http://127.0.0.1:${redirectPort} {`)
    .replace('https://askway.example.com{uri}', `http://127.0.0.1:${proxyPort}{uri}`)
    .replace('reverse_proxy 127.0.0.1:3000', `reverse_proxy 127.0.0.1:${apiPort}`)
    .replace('root * /opt/askway/web', `root * "${caddyPath(resolve(scratch, 'static'))}"`)
    .replace('output file /var/log/caddy/askway-access.log', `output file "${caddyPath(resolve(evidence, 'access.log'))}"`);
  const config = `{\n admin off\n auto_https off\n persist_config off\n default_bind 127.0.0.1\n}\n${template}`;
  const configPath = resolve(scratch, 'Caddyfile');
  writeFileSync(configPath, config);
  writeFileSync(resolve(evidence, 'Caddyfile.local'), config);
  writeFileSync(resolve(scratch, 'static/index.html'), '<!doctype html><title>AskWay proxy verification</title><main>workspace-only static fixture</main>');
  const effectiveConfig = execFileSync(caddy, ['adapt', '--config', configPath, '--pretty'], { env, encoding: 'utf8', windowsHide: true });
  writeFileSync(resolve(evidence, 'effective-config.json'), effectiveConfig);
  execFileSync(caddy, ['validate', '--config', configPath], { env, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  check('deployment Caddyfile adapted and validated', { source: templatePath, alterations: 'HTTP/loopback test ports and workspace file paths; proxy header behavior is unchanged' });

  const api = start(process.execPath, ['dist/app.js'], 'api', resolve(project, 'askway-server'), { PORT: String(apiPort) });
  await waitForHealth(apiPort, api);
  check('production bootstrap starts with default loopback host');
  const localAddresses = [...new Set(Object.values(networkInterfaces()).flat().filter(item => item && item.family === 'IPv4' && !item.internal).map(item => item.address))];
  assert.ok(localAddresses.length, 'A non-loopback local interface is needed to verify listener isolation');
  for (const address of localAddresses) {
    await assert.rejects(new Promise((yes, no) => {
      const req = http.get({ host: address, port: apiPort, path: '/api/health', agent: false }, response => { response.resume(); yes(); });
      req.setTimeout(1000, () => req.destroy(new Error('Non-loopback connection timed out')));
      req.on('error', no);
    }));
  }
  check('production API refuses connections on each non-loopback local address', { addresses: localAddresses });

  const proxy = start(caddy, ['run', '--config', configPath], 'caddy', scratch);
  await waitForHealth(proxyPort, proxy);
  assert.equal(JSON.parse((await request(proxyPort, '/api/health')).text).data.service, 'askway-server');
  assert.match((await request(proxyPort, '/a/client/route')).text, /workspace-only static fixture/);
  const redirect = await request(redirectPort, '/a/client/route?test=1');
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.location, `http://127.0.0.1:${proxyPort}/a/client/route?test=1`);
  check('real Caddy serves the API, SPA fallback and canonical redirect');

  const invalidAuth = (path, source, headers = {}, port = proxyPort) => request(port, '/api/auth/' + path, { source, method: 'POST', headers, body: {} });
  const sequence = async (count, call) => {
    const statuses = [];
    for (let index = 0; index < count; index++) statuses.push((await call(index)).status);
    return statuses;
  };
  const a = '127.0.0.2', b = '127.0.0.3';
  assert.deepEqual(await sequence(3, () => invalidAuth('register', a)), [400, 400, 400]);
  const limitedA = await invalidAuth('register', a);
  assert.equal(limitedA.status, 429);
  assert.ok(Number(limitedA.headers['retry-after']) > 0);
  assert.equal((await invalidAuth('register', b, { 'x-forwarded-for': a })).status, 400);
  assert.deepEqual(await sequence(2, () => invalidAuth('register', b)), [400, 400]);
  assert.equal((await invalidAuth('register', b)).status, 429);
  check('distinct TCP source IPs have independent registration windows through Caddy', { clientA: a, clientB: b, limit: 3, statusAfterLimit: 429, retryAfter: limitedA.headers['retry-after'] });

  const forged = [
    { 'x-forwarded-for': '198.51.100.1' },
    { 'x-forwarded-for': '203.0.113.8, 127.0.0.1', 'x-real-ip': '203.0.113.9' },
    { forwarded: 'for=203.0.113.10', 'x-forwarded-for': '127.0.0.3' },
  ];
  assert.deepEqual(await sequence(forged.length, index => invalidAuth('register', a, forged[index])), [429, 429, 429]);
  check('forged forwarding headers cannot evade an exhausted Caddy client window', { statuses: [429, 429, 429] });

  assert.deepEqual(await sequence(3, () => invalidAuth('login', a)), [400, 400, 400]);
  assert.equal((await invalidAuth('login', a)).status, 429);
  for (const source of [a, b]) {
    const me = () => request(proxyPort, '/api/auth/me', { source, headers: { authorization: 'Bearer invalid-test-token' } });
    assert.deepEqual(await sequence(2, me), [401, 401]);
    assert.equal((await me()).status, 429);
  }
  check('login and me use independent budgets, and invalid-token me requests are limited per client', { loginLimit: 3, meLimit: 2 });

  const directSource = '127.0.0.8';
  assert.deepEqual(await sequence(3, index => invalidAuth('register', directSource, { 'x-forwarded-for': `198.51.100.${index + 20}` }, apiPort)), [400, 400, 400]);
  assert.equal((await invalidAuth('register', directSource, { 'x-forwarded-for': '203.0.113.1' }, apiPort)).status, 429);
  check('direct callers outside the trusted proxy IP cannot rotate their limiter identity with X-Forwarded-For', { source: directSource });
  result.passed = true;
} catch (error) {
  result.error = error.stack;
  process.exitCode = 1;
} finally {
  for (const entry of children.reverse()) {
    if (entry.child.exitCode === null && entry.child.signalCode === null) entry.child.kill();
    await entry.closed;
    writeFileSync(resolve(evidence, `${entry.label}.log`), entry.output());
  }
  result.processesStopped = children.every(({ child }) => child.exitCode !== null || child.signalCode !== null);
  writeFileSync(resolve(evidence, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ passed: result.passed, checks: result.checks.length, processesStopped: result.processesStopped, evidence, error: result.error }));
}
