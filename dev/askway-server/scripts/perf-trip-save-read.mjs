#!/usr/bin/env node
/**
 * NFR04 trip save/read load script (PRS V1.2).
 *
 * Under 10 concurrent sessions:
 *   - 100 POST /api/trips/save
 *   - 100 GET  /api/trips/latest
 * Report p50/p95/p99/max. Target: p95 ≤ 3000ms (excluding intentional network cuts).
 *
 * Usage (from dev/askway-server, after npm run build):
 *   node scripts/perf-trip-save-read.mjs
 *   node scripts/perf-trip-save-read.mjs --strict-p95
 *   npm run perf:trip
 *   npm run perf:trip -- --strict-p95
 *
 * Exit codes:
 *   0  all requests succeeded; with --strict-p95 also both p95 ≤ 3000ms
 *   1  one or more requests failed, or (--strict-p95) a p95 exceeded 3000ms
 *   2  setup / unexpected script error
 *
 * Self-contained: spawns the real Express app on an ephemeral port with a temp
 * SQLite DB and a test JWT secret (same pattern as tests/trip-acceptance.test.mjs).
 * Requires Node built-ins + existing package deps only; loads dist/ (run build first).
 *
 * Node engines field says >=22; this script also runs on Node 20 if dist/ builds.
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

const CONCURRENCY = 10;
const REQUESTS_PER_PHASE = 100;
const P95_TARGET_MS = 3000;
const MODES = ['WALK', 'BIKE', 'BUS'];

const args = new Set(process.argv.slice(2));
const strictP95 = args.has('--strict-p95');
if (args.has('--help') || args.has('-h')) {
  console.log(`Usage: node scripts/perf-trip-save-read.mjs [--strict-p95]

NFR04: 10 concurrent sessions; 100 save + 100 read; report latency percentiles.
Default exit fails only on request errors. Pass --strict-p95 to also fail when
either phase p95 > ${P95_TARGET_MS}ms.`);
  process.exit(0);
}

const workspace = fileURLToPath(new URL('../../../../', import.meta.url));
const scratch = resolve(workspace, '.agent_tmp/askway-perf/trips');
mkdirSync(scratch, { recursive: true });
const runDir = mkdtempSync(resolve(scratch, 'perf-'));

Object.assign(process.env, {
  DB_PATH: resolve(runDir, 'perf.db'),
  MAP_PROVIDER: 'local',
  AMAP_WEB_KEY: '',
  LLM_API_KEY: '',
  LLM_BASE_URL: '',
  LLM_MODEL: '',
  LLM_FALLBACK_MODELS: '',
  JWT_SECRET: 'perf-trip-secret-only-0123456789abcdef',
  NODE_ENV: 'test',
  AUTH_RATE_MAX: '1000',
  TEMP: runDir,
  TMP: runDir,
  NODE_DISABLE_COMPILE_CACHE: '1',
});

let server;
let closeDatabase;
let exitCode = 0;

try {
  const dbMod = await import('../dist/db/index.js');
  closeDatabase = dbMod.closeDatabase;
  const { getDb } = dbMod;
  const { register } = await import('../dist/modules/auth/service.js');
  const { updatePreference, confirmPreference } = await import('../dist/modules/condition/service.js');
  const { createApp } = await import('../dist/app.js');

  const db = getDb();
  const insert = db.prepare(`INSERT INTO ATTRACTION
    (attraction_id,name,lat,lng,stay_duration_min,open_info,fee_info,bus_reachable,bus_schedule,verify_status,source_refs)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  for (const [id, lat] of [['A', 22.26], ['B', 22.32]]) {
    insert.run(
      id, id, lat, 113.57, 20,
      JSON.stringify({ state: 'KNOWN', text: '合成全天开放', windows: [{ start: '00:00', end: '24:00' }] }),
      JSON.stringify({ state: 'KNOWN', amount: 0, scope: 'PER_PERSON', text: '合成免费' }),
      1, JSON.stringify({ known: true, text: '合成巴士接驳' }), 'VERIFIED', '["synthetic-perf"]',
    );
  }

  const sessions = [];
  for (let i = 0; i < CONCURRENCY; i++) {
    const session = await register(`perf-user-${i}-${Date.now()}`, 'test-password', `压测${i}`);
    updatePreference(session.user.userId, {
      tripDate: '2026-10-11',
      departTime: '09:00',
      durationLimit: 240,
      origin: 'A',
      destination: 'B',
      partySize: 1,
      budgetScope: 'PER_GROUP',
      budgetAmount: 200,
      walkLimit: 20000,
      mustVisit: ['A'],
      avoidVisit: ['B'],
      allowedModes: ['WALK', 'BIKE', 'BUS'],
    });
    confirmPreference(session.user.userId);
    sessions.push({
      token: session.token,
      userId: session.user.userId,
      versionNo: 0,
      saveIndex: 0,
    });
  }

  server = createApp().listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  async function call(path, { token, method = 'GET', body } = {}) {
    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
    const started = performance.now();
    let status = 0;
    let ok = false;
    let message = '';
    try {
      const response = await fetch(base + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      status = response.status;
      const json = await response.json();
      ok = response.ok && json.code === 0;
      message = json.message ?? '';
      return { ms: performance.now() - started, ok, status, code: json.code, message, data: json.data };
    } catch (err) {
      return {
        ms: performance.now() - started,
        ok: false,
        status,
        code: -1,
        message: err instanceof Error ? err.message : String(err),
        data: null,
      };
    }
  }

  function selection(destinationLegMode, expectedVersionNo) {
    const body = {
      activities: [{ seq: 1, attractionId: 'A', stayDurationMin: 20, legMode: 'WALK' }],
      destinationLegMode,
    };
    if (expectedVersionNo !== undefined) body.expectedVersionNo = expectedVersionNo;
    return body;
  }

  function percentile(sorted, p) {
    if (sorted.length === 0) return NaN;
    const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
    return sorted[Math.max(0, idx)];
  }

  function summarize(label, samples) {
    const latencies = samples.map((s) => s.ms).sort((a, b) => a - b);
    const failures = samples.filter((s) => !s.ok);
    const p50 = percentile(latencies, 50);
    const p95 = percentile(latencies, 95);
    const p99 = percentile(latencies, 99);
    const max = latencies.length ? latencies[latencies.length - 1] : NaN;
    const min = latencies.length ? latencies[0] : NaN;
    const mean = latencies.length
      ? latencies.reduce((a, b) => a + b, 0) / latencies.length
      : NaN;
    const passP95 = p95 <= P95_TARGET_MS;
    console.log(`\n=== ${label} ===`);
    console.log(`count=${samples.length} failures=${failures.length}`);
    console.log(
      `min=${fmt(min)} p50=${fmt(p50)} p95=${fmt(p95)} p99=${fmt(p99)} max=${fmt(max)} mean=${fmt(mean)}`,
    );
    console.log(`p95≤${P95_TARGET_MS}ms: ${passP95 ? 'PASS' : 'MISS'}`);
    if (failures.length) {
      const sample = failures.slice(0, 5).map((f) => `${f.status}/${f.code} ${f.message}`);
      console.log(`failure samples: ${sample.join(' | ')}`);
    }
    return { failures: failures.length, p95, passP95 };
  }

  function fmt(ms) {
    return Number.isFinite(ms) ? `${ms.toFixed(1)}ms` : 'n/a';
  }

  /** Run total tasks with a fixed worker pool; each worker owns one session. */
  async function runPhase(label, total, workerFn) {
    const samples = new Array(total);
    let next = 0;
    async function worker(session) {
      for (;;) {
        const i = next++;
        if (i >= total) return;
        samples[i] = await workerFn(session, i);
      }
    }
    await Promise.all(sessions.map((s) => worker(s)));
    return summarize(label, samples);
  }

  // Small warm-up: one save + one read per session (not counted).
  for (const session of sessions) {
    const warm = await call('/api/trips/save', {
      token: session.token,
      method: 'POST',
      body: selection('WALK'),
    });
    if (!warm.ok) {
      throw new Error(`warm-up save failed: ${warm.status}/${warm.code} ${warm.message}`);
    }
    session.versionNo = warm.data.versionNo;
    const read = await call('/api/trips/latest', { token: session.token });
    if (!read.ok) {
      throw new Error(`warm-up read failed: ${read.status}/${read.code} ${read.message}`);
    }
  }
  console.log(`warm-up: ${CONCURRENCY} sessions saved+read OK @ ${base}`);
  console.log(`Node ${process.version}; concurrency=${CONCURRENCY}; requests/phase=${REQUESTS_PER_PHASE}`);
  console.log(`strict-p95=${strictP95}; p95 target=${P95_TARGET_MS}ms`);

  // SAVE phase: alternate terminal mode so each request exercises a real write
  // (idempotent repeats would under-stress the write path). One in-flight save
  // per session to respect withOperationLimit(userId, limit=1).
  const saveSummary = await runPhase('SAVE POST /api/trips/save', REQUESTS_PER_PHASE, async (session) => {
    const mode = MODES[session.saveIndex % MODES.length];
    session.saveIndex += 1;
    const result = await call('/api/trips/save', {
      token: session.token,
      method: 'POST',
      body: selection(mode, session.versionNo),
    });
    if (result.ok && result.data?.versionNo != null) {
      session.versionNo = result.data.versionNo;
    }
    return result;
  });

  // READ phase: GET /api/trips/latest across the same 10 sessions.
  const readSummary = await runPhase('READ GET /api/trips/latest', REQUESTS_PER_PHASE, async (session) => {
    return call('/api/trips/latest', { token: session.token });
  });

  console.log('\n=== SUMMARY (NFR04) ===');
  console.log(`SAVE failures=${saveSummary.failures} p95=${fmt(saveSummary.p95)} (${saveSummary.passP95 ? 'PASS' : 'MISS'})`);
  console.log(`READ failures=${readSummary.failures} p95=${fmt(readSummary.p95)} (${readSummary.passP95 ? 'PASS' : 'MISS'})`);

  if (saveSummary.failures || readSummary.failures) {
    exitCode = 1;
    console.log('RESULT: FAIL (request failures)');
  } else if (strictP95 && (!saveSummary.passP95 || !readSummary.passP95)) {
    exitCode = 1;
    console.log('RESULT: FAIL (--strict-p95 and p95 above target)');
  } else {
    console.log(
      strictP95
        ? 'RESULT: PASS (no failures; both p95 within target)'
        : 'RESULT: PASS (no failures; p95 reported, not gated — use --strict-p95 to gate)',
    );
  }
} catch (err) {
  exitCode = 2;
  console.error('perf script error:', err);
} finally {
  if (server) {
    await new Promise((r) => server.close(r));
  }
  if (typeof closeDatabase === 'function') {
    try { closeDatabase(); } catch { /* ignore */ }
  }
  rmSync(runDir, { recursive: true, force: true });
}

process.exit(exitCode);
