/** Exercise the documented launch commands and the saved journey over local HTTP. No browser or external API. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = resolve(project, '../..');
const scratchRoot = resolve(workspace, '.agent_tmp/askway-resume/local-workflow');
const evidence = resolve(project, process.env.ASKWAY_EVIDENCE_DIR || 'docs/upgrade-2026-10-09');
if (!evidence.startsWith(project + sep)) throw new Error('Evidence must remain inside the project');
const powershell = process.env.ASKWAY_PWSH ?? 'C:/Users/wzc/.cache/codex-runtimes/codex-primary-runtime/dependencies/native/powershell/pwsh.exe';
if (process.versions.node.split('.')[0] !== '22') throw new Error('Run this check with the installed Node 22 runtime.');
mkdirSync(scratchRoot, { recursive: true });
mkdirSync(evidence, { recursive: true });
const scratch = mkdtempSync(resolve(scratchRoot, 'run-'));
const env = {
  ...process.env, TEMP: scratch, TMP: scratch, NODE_DISABLE_COMPILE_CACHE: '1',
  PSModuleAnalysisCachePath: resolve(scratch, 'powershell-module-cache'),
  DOTNET_CLI_HOME: scratch,
  DB_PATH: resolve(scratch, 'test.db'), PORT: '3000', NODE_ENV: 'test',
  MAP_PROVIDER: 'local', AMAP_WEB_KEY: '', LLM_API_KEY: '', LLM_BASE_URL: '', LLM_MODEL: '', LLM_FALLBACK_MODELS: '',
  JWT_SECRET: 'workspace-only-disposable-workflow-check-2026', LOG_LEVEL: 'warn',
};
Object.assign(process.env, env);
const children = [];
const sleep = ms => new Promise(resolveWait => setTimeout(resolveWait, ms));
let token;
const record = { checkedAt: new Date().toISOString(), transport: 'local HTTP, no browser', mapProvider: 'local', checks: [] };
function passed(name, detail) { record.checks.push({ name, passed: true, ...detail }); }

async function requireFreePort(port) {
  const probe = createServer();
  await new Promise((yes, no) => {
    probe.once('error', no);
    probe.listen({ port, host: '127.0.0.1', exclusive: true }, yes);
  });
  await new Promise(yes => probe.close(yes));
}
function launch(service) {
  const child = spawn(powershell, ['-NoProfile', '-File', resolve(project, 'scripts/start-local.ps1'), service, '-NodePath', process.execPath], {
    cwd: project, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const entry = { service, child, output: '', error: null };
  child.stdout.on('data', data => { entry.output += data.toString(); });
  child.stderr.on('data', data => { entry.output += data.toString(); });
  child.on('error', error => { entry.error = error.message; });
  children.push(entry);
}
async function waitUntilReady(url, expectedStartupOutput) {
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    for (const entry of children) {
      if (entry.error || entry.child.exitCode !== null) throw new Error(`${entry.service} exited during startup: ${entry.error ?? entry.child.exitCode}`);
    }
    // An already-running server at this URL must not be mistaken for the process we launched.
    if(expectedStartupOutput&&!children.some(entry=>entry.output.includes(expectedStartupOutput))){await sleep(200);continue;}
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
      if (response.ok) { await response.arrayBuffer(); return; }
    } catch { /* Wait for these newly started local processes only. */ }
    await sleep(200);
  }
  throw new Error(`Local startup timed out: ${url}`);
}
async function request(path, { method = 'GET', body, base = 'http://127.0.0.1:5173' } = {}) {
  const response = await fetch(base + path, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  assert.ok(response.ok && result.code === 0, `${method} ${path}: HTTP ${response.status}, code ${result.code}, ${result.message}`);
  return result.data;
}
async function stopChildren() {
  const failures = [];
  for (const entry of children.reverse()) {
    const pid = entry.child.pid;
    if (Number.isSafeInteger(pid) && entry.child.exitCode === null) {
      // Kill only the process trees started by this check, including their Node children.
      try {
        const stopped = spawnSync(powershell, ['-NoProfile', '-Command',
          `try { [System.Diagnostics.Process]::GetProcessById(${pid}).Kill($true) } catch [System.ArgumentException] { }`],
        { cwd: project, env, windowsHide: true, encoding: 'utf8', timeout: 10000 });
        if (stopped.status !== 0) failures.push(`Could not stop this check's ${entry.service} process tree (${pid}).`);
      } catch (error) { failures.push(`${entry.service} cleanup failed: ${error.message}`); }
    }
  }
  const running = () => children.filter(entry => Number.isSafeInteger(entry.child.pid) &&
    entry.child.exitCode === null && entry.child.signalCode === null && !entry.error);
  const deadline = Date.now() + 2000;
  while (running().length && Date.now() < deadline) await sleep(50);
  for (const entry of running()) failures.push(`${entry.service} process exit was not confirmed.`);
  if (failures.length) throw new Error(failures.join(' '));
}

try {
  await requireFreePort(3000);
  await requireFreePort(5173);
  const database = await import(pathToFileURL(resolve(project, 'askway-server/dist/db/index.js')).href);
  const seed = await import(pathToFileURL(resolve(project, 'askway-server/dist/db/seed.js')).href);
  try { seed.runSeed(); } finally { database.closeDatabase(); }
  launch('server');
  launch('web');
  await waitUntilReady('http://127.0.0.1:3000/api/health');
  await waitUntilReady('http://127.0.0.1:5173/', 'http://127.0.0.1:5173/');
  const directHealth = await request('/api/health', { base: 'http://127.0.0.1:3000' });
  assert.equal(directHealth.version, '0.4.0');
  assert.equal(directHealth.mapProvider, 'local');
  assert.equal((await request('/api/health')).version, directHealth.version);
  const html = await (await fetch('http://127.0.0.1:5173/')).text();
  assert.match(html, /id="root"/);
  passed('documented server/web launch, HTML and API proxy');

  const credentials = { account: 'workspace-flow-check', password: 'local-test-password', nickname: '工作区验收' };
  const session = await request('/api/auth/register', { method: 'POST', body: credentials });
  token = session.token;
  assert.equal(typeof token, 'string');
  const attractions = await request('/api/attractions');
  assert.equal(attractions.total, 20);
  passed('register and read the 20 seeded attractions');

  const dialog = await request('/api/dialog/message', { method: 'POST', body: { text: '2026-10-11 上午9点从海滨泳场出发，最后到野狸岛，玩6小时，2个人' } });
  assert.equal(dialog.preference.origin, '海滨泳场');
  assert.equal(dialog.preference.destination, '野狸岛');
  await request('/api/condition', { method: 'PATCH', body: {
    tripDate: '2026-10-11', departTime: '09:00', durationLimit: 360, origin: '海滨泳场', destination: '野狸岛',
    partySize: 2, budgetScope: 'PER_GROUP', budgetAmount: 200, walkLimit: 12000,
    mustVisit: ['ZS-001'], avoidVisit: [], petNeed: false, allowedModes: ['WALK', 'BIKE'],
  } });
  const confirmed = await request('/api/condition/confirm', { method: 'POST', body: {} });
  assert.equal(confirmed.preference.status, 'CONFIRMED');
  passed('guide example, condition edit and confirmation');

  const itinerary = await request('/api/plan/generate', { method: 'POST', body: {} });
  assert.equal(itinerary.validation.passed, true);
  assert.equal(itinerary.routeComplete, true);
  assert.equal(itinerary.legs.length, itinerary.activities.length + 1);
  assert.equal(itinerary.destination.attractionId, 'ZS-005');
  assert.equal(typeof itinerary.planReceipt, 'string');
  const payload = { planReceipt: itinerary.planReceipt };
  const initialSave = await request('/api/trips/save', { method: 'POST', body: payload });
  const acceptedPayload = initialSave.status === 'REVIEW_REQUIRED' ? { reviewToken: initialSave.reviewToken } : payload;
  if (initialSave.status === 'REVIEW_REQUIRED') {
    assert.equal(initialSave.canSave, true);
    assert.equal(typeof initialSave.reviewToken, 'string');
    assert.equal((await request('/api/trips')).total, 0, 'No version may be created before quote acceptance');
  }
  const saved = initialSave.status === 'SAVED' ? initialSave : await request('/api/trips/save', { method: 'POST', body: acceptedPayload });
  assert.equal(saved.status, 'SAVED');
  assert.equal(saved.created, true);
  const detail = await request(`/api/trips/${encodeURIComponent(saved.versionId)}`, { base: 'http://127.0.0.1:3000' });
  assert.equal(detail.version.userId, session.user.userId);
  assert.equal(detail.legs.length, detail.activities.length + 1);
  assert.equal(detail.legs.at(-1).mode, itinerary.legs.at(-1).mode);
  assert.equal(detail.destination.attractionId, 'ZS-005');
  assert.equal(detail.validation.passed, true);
  assert.equal((await request('/api/trips/latest')).version.versionId, saved.versionId);
  const repeated = await request('/api/trips/save', { method: 'POST', body: acceptedPayload });
  assert.equal(repeated.created, false);
  assert.equal(repeated.versionId, saved.versionId);
  passed('generate, save, direct phone-API read and repeat-save idempotency', {
    spotCount: detail.activities.length, legCount: detail.legs.length,
    destination: detail.destination.name, destinationLegMode: detail.legs.at(-1).mode,
    totalMinutes: detail.version.summary.totalMinutes, verdict: detail.validation.verdict,
  });
  record.passed = true;
} catch (error) {
  record.passed = false;
  record.error = error.message;
  process.exitCode = 1;
} finally {
  try { await stopChildren(); }
  catch (error) { record.passed = false; record.cleanupError = error.message; process.exitCode = 1; }
  for (const entry of children) writeFileSync(resolve(evidence, `local-workflow-${entry.service}.log`), entry.output, 'utf8');
  if (!record.cleanupError) {
    assert.ok(scratch.startsWith(scratchRoot + sep), 'Scratch deletion must stay inside the workspace.');
    rmSync(scratch, { recursive: true, force: true });
  }
  writeFileSync(resolve(evidence, 'local-workflow.json'), JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(record, null, 2));
}
