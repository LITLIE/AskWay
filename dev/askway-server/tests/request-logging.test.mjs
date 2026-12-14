import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// NFR12: request-id correlation + no stack leak on unexpected errors.
const workspace = fileURLToPath(new URL('../../../../', import.meta.url));
const scratch = resolve(workspace, '.agent_tmp/askway-acceptance/request-logging');
mkdirSync(scratch, { recursive: true });
const runDir = mkdtempSync(resolve(scratch, 'rid-'));
Object.assign(process.env, {
  DB_PATH: resolve(runDir, 'test.db'), MAP_PROVIDER: 'local', AMAP_WEB_KEY: '',
  LLM_API_KEY: '', LLM_BASE_URL: '', LLM_MODEL: '', LLM_FALLBACK_MODELS: '',
  JWT_SECRET: 'request-logging-test-secret-0123456789ab', NODE_ENV: 'test',
  TEMP: runDir, TMP: runDir, NODE_DISABLE_COMPILE_CACHE: '1',
});
const { getDb, closeDatabase } = await import('../dist/db/index.js');
const { register } = await import('../dist/modules/auth/service.js');
const { updatePreference, confirmPreference } = await import('../dist/modules/condition/service.js');
const { createApp } = await import('../dist/app.js');

const db = getDb();
const insert = db.prepare(`INSERT INTO ATTRACTION
  (attraction_id,name,lat,lng,stay_duration_min,open_info,fee_info,bus_reachable,bus_schedule,verify_status,source_refs)
  VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
for (const [id, lat] of [['A', 22.26], ['B', 22.32]]) {
  insert.run(id, id, lat, 113.57, 20,
    JSON.stringify({ state: 'KNOWN', text: '合成全天开放', windows: [{ start: '00:00', end: '24:00' }] }),
    JSON.stringify({ state: 'KNOWN', amount: 0, scope: 'PER_PERSON', text: '合成免费' }),
    1, JSON.stringify({ known: true, text: '合成巴士接驳' }), 'VERIFIED', '["synthetic-test"]');
}

const server = createApp().listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;

async function call(path, { token, method = 'GET', body, headers: extra = {} } = {}) {
  const headers = { 'Content-Type': 'application/json', ...extra };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    headers: response.headers,
    requestId: response.headers.get('x-request-id'),
    body: await response.json(),
  };
}

after(async () => {
  await new Promise(r => server.close(r));
  closeDatabase();
  rmSync(runDir, { recursive: true, force: true });
});

test('NFR12: every response carries X-Request-Id; a safe client id is echoed', async () => {
  const generated = await call('/api/health');
  assert.equal(generated.status, 200);
  assert.ok(generated.requestId, 'missing X-Request-Id');
  assert.match(generated.requestId, /^[\w.:-]{1,128}$/);

  const clientId = 'client-trace-abc.123:z';
  const echoed = await call('/api/health', { headers: { 'X-Request-Id': clientId } });
  assert.equal(echoed.requestId, clientId);
});

test('NFR12: unsafe X-Request-Id is replaced with a generated id', async () => {
  const unsafe = 'not a safe id'; // spaces → rejected by server-side SAFE pattern
  const r = await call('/api/health', { headers: { 'X-Request-Id': unsafe } });
  assert.ok(r.requestId);
  assert.notEqual(r.requestId, unsafe);
  assert.match(r.requestId, /^[0-9a-f-]{36}$/i);
});

test('NFR12: unexpected 500 keeps {code,message,data} and never returns stack', async () => {
  const session = await register('request-logging-user', 'test-password', '合成');
  updatePreference(session.user.userId, {
    tripDate: '2026-10-11', departTime: '09:00', durationLimit: 240,
    origin: 'A', destination: 'B', partySize: 1, budgetScope: 'PER_GROUP', budgetAmount: 200,
    walkLimit: 20000, mustVisit: ['A'], avoidVisit: ['B'], allowedModes: ['WALK', 'BIKE', 'BUS'],
  });
  confirmPreference(session.user.userId);

  const clientId = 'nfr12-write-fail-1';
  const generate = async () => {
    const response = await call('/api/plan/generate', { token: session.token, method: 'POST', body: {} });
    assert.equal(response.body.code, 0, response.body.message);
    return response.body.data;
  };
  const savePlan = async (plan, expectedVersionNo) => {
    const version = expectedVersionNo === undefined ? {} : { expectedVersionNo };
    let response = await call('/api/trips/save', {
      token: session.token, method: 'POST', body: { planReceipt: plan.planReceipt, ...version },
      headers: { 'X-Request-Id': clientId },
    });
    if (response.body.code === 0 && response.body.data.status === 'REVIEW_REQUIRED' && response.body.data.canSave) {
      response = await call('/api/trips/save', {
        token: session.token, method: 'POST', body: { reviewToken: response.body.data.reviewToken, ...version },
        headers: { 'X-Request-Id': clientId },
      });
    }
    return response;
  };

  const first = await savePlan(await generate());
  assert.equal(first.body.code, 0, first.body.message);
  assert.equal(first.requestId, clientId);

  updatePreference(session.user.userId, { allowedModes: ['BIKE'] });
  confirmPreference(session.user.userId);
  const secondPlan = await generate();

  // Same write-failure pattern as trip-acceptance: abort mid-transaction.
  db.exec("CREATE TEMP TRIGGER fail_activity_insert BEFORE INSERT ON TRIP_ACTIVITY BEGIN SELECT RAISE(ABORT, 'synthetic write failure'); END");
  let failed;
  try {
    failed = await savePlan(secondPlan, 1);
  } finally {
    db.exec('DROP TRIGGER fail_activity_insert');
  }

  assert.equal(failed.status, 500);
  assert.equal(failed.requestId, clientId);
  assert.equal(failed.body.code, 5000);
  assert.equal(failed.body.message, '服务器内部错误');
  assert.equal(failed.body.data, null);
  assert.deepEqual(Object.keys(failed.body).sort(), ['code', 'data', 'message']);
  assert.equal('stack' in failed.body, false);
  assert.equal(JSON.stringify(failed.body).includes('stack'), false);
  assert.equal(JSON.stringify(failed.body).includes('synthetic write failure'), false);
  assert.equal(JSON.stringify(failed.body).includes('at '), false);
});
