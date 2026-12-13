import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// PRS V1.2 AC07/AC08/AC11 backend acceptance checks over HTTP.
// Synthetic facts and a disposable database only; no user's data or remote providers.
const workspace = fileURLToPath(new URL('../../../../', import.meta.url));
const scratch = resolve(workspace, '.agent_tmp/askway-acceptance/trips');
mkdirSync(scratch, { recursive: true });
const runDir = mkdtempSync(resolve(scratch, 'ac-'));
Object.assign(process.env, {
  DB_PATH: resolve(runDir, 'test.db'), MAP_PROVIDER: 'local', AMAP_WEB_KEY: '',
  LLM_API_KEY: '', LLM_BASE_URL: '', LLM_MODEL: '', LLM_FALLBACK_MODELS: '',
  JWT_SECRET: 'acceptance-test-secret-only-0123456789abcdef', NODE_ENV: 'test',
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
let serial = 0;
async function user() {
  const session = await register(`acceptance-${++serial}`, 'test-password', '合成验收');
  updatePreference(session.user.userId, {
    tripDate: '2026-10-11', departTime: '09:00', durationLimit: 240,
    origin: 'A', destination: 'B', partySize: 1, budgetScope: 'PER_GROUP', budgetAmount: 200,
    walkLimit: 20000, mustVisit: ['A'], avoidVisit: ['B'], allowedModes: ['WALK'],
  });
  confirmPreference(session.user.userId);
  return session;
}
const selection = (destinationLegMode, extra = {}) => ({
  activities: [{ seq: 1, attractionId: 'A', stayDurationMin: 20, legMode: 'WALK' }],
  destinationLegMode, ...extra,
});
const server = createApp().listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
async function call(path, { token, method = 'GET', body, auth } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth !== undefined) headers.Authorization = auth;
  else if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
}
const save = (token, body) => call('/api/trips/save', { token, method: 'POST', body });
const generate = async token => {
  const response = await call('/api/plan/generate', { token, method: 'POST', body: {} });
  assert.equal(response.body.code, 0, response.body.message);
  return response.body.data;
};
const savePlan = async (token, plan, { expectedVersionNo } = {}) => {
  const version = expectedVersionNo === undefined ? {} : { expectedVersionNo };
  let response = await save(token, { planReceipt: plan.planReceipt, ...version });
  if (response.body.code === 0 && response.body.data.status === 'REVIEW_REQUIRED') {
    assert.equal(response.body.data.canSave, true);
    response = await save(token, { reviewToken: response.body.data.reviewToken, ...version });
  }
  return response;
};
const replan = async (token, allowedModes) => {
  const patched = await call('/api/condition', { token, method: 'PATCH', body: { allowedModes } });
  assert.equal(patched.body.code, 0, patched.body.message);
  const confirmed = await call('/api/condition/confirm', { token, method: 'POST', body: {} });
  assert.equal(confirmed.body.code, 0, confirmed.body.message);
  return generate(token);
};
const versionCount = id => db.prepare('SELECT COUNT(*) AS c FROM TRIP_VERSION WHERE user_id=?').get(id).c;
after(async () => {
  await new Promise(r => server.close(r));
  closeDatabase();
  rmSync(runDir, { recursive: true, force: true });
});

test('AC07 HTTP: repeating the same selection is idempotent and a terminal-mode change is a new version', async () => {
  const { token, user: { userId } } = await user();
  const walkPlan = await generate(token);
  const first = await savePlan(token, walkPlan);
  assert.equal(first.body.code, 0, first.body.message);
  assert.equal(first.body.message, '已保存为新版本');
  assert.deepEqual([first.body.data.versionNo, first.body.data.created], [1, true]);
  const again = await savePlan(token, walkPlan, { expectedVersionNo: 1 });
  assert.equal(again.body.message, '内容无变化，返回既有版本');
  assert.deepEqual([again.body.data.versionId, again.body.data.created], [first.body.data.versionId, false]);
  const bikePlan = await replan(token, ['WALK', 'BIKE']);
  const bike = await savePlan(token, bikePlan, { expectedVersionNo: 1 });
  assert.deepEqual([bike.body.data.versionNo, bike.body.data.created], [2, true]);
  const latest = await call('/api/trips/latest', { token });
  assert.equal(latest.body.data.version.versionId, bike.body.data.versionId);
  assert.equal(latest.body.data.legs.at(-1).mode, 'BIKE');
  assert.deepEqual(latest.body.data.activities.map(a => [a.seq, a.attractionId, a.legMode]), [[1, 'A', 'WALK']]);
  assert.equal(versionCount(userId), 2);
});

test('AC07 HTTP: a stale expectedVersionNo is a 409/4001 conflict and writes nothing', async () => {
  const { token, user: { userId } } = await user();
  await savePlan(token, await generate(token));
  const stale = await savePlan(token, await replan(token, ['WALK', 'BIKE']), { expectedVersionNo: 0 });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.code, 4001);
  assert.equal(stale.body.data.reason, 'VERSION_CONFLICT');
  assert.equal(versionCount(userId), 1);
});

test('AC07: a failed write rolls back completely and the previous version stays latest', async () => {
  const { token, user: { userId } } = await user();
  const first = await savePlan(token, await generate(token));
  const before = await call('/api/trips/latest', { token });
  const activityRows = () => db.prepare('SELECT COUNT(*) AS c FROM TRIP_ACTIVITY').get().c;
  const rowsBefore = activityRows();
  const bikePlan = await replan(token, ['WALK', 'BIKE']);
  // Fail the second statement of the save transaction, after TRIP_VERSION was inserted.
  db.exec("CREATE TEMP TRIGGER fail_activity_insert BEFORE INSERT ON TRIP_ACTIVITY BEGIN SELECT RAISE(ABORT, 'synthetic write failure'); END");
  let failed;
  try {
    failed = await savePlan(token, bikePlan, { expectedVersionNo: 1 });
  } finally {
    db.exec('DROP TRIGGER fail_activity_insert');
  }
  assert.equal(failed.status, 500);
  assert.equal(failed.body.code, 5000);
  assert.equal(failed.body.data, null);
  assert.equal(versionCount(userId), 1);
  assert.equal(activityRows(), rowsBefore);
  assert.deepEqual((await call('/api/trips/latest', { token })).body, before.body);
  // The retry after the failure produces the next version number without a gap.
  const retry = await savePlan(token, bikePlan, { expectedVersionNo: first.body.data.versionNo });
  assert.deepEqual([retry.body.data.versionNo, retry.body.data.created], [2, true]);
});

test('AC08/AC11: the same account reads identical saved content from latest, by id and in the list', async () => {
  const { token } = await user();
  const saved = (await savePlan(token, await replan(token, ['BUS']))).body.data;
  const latest = await call('/api/trips/latest', { token });
  const again = await call('/api/trips/latest', { token });
  const byId = await call(`/api/trips/${saved.versionId}`, { token });
  assert.equal(latest.status, 200);
  assert.equal(latest.body.code, 0);
  assert.deepEqual(again.body.data, latest.body.data);
  assert.deepEqual(byId.body.data, latest.body.data);
  const detail = latest.body.data;
  assert.equal(detail.version.versionId, saved.versionId);
  assert.equal(detail.version.versionNo, saved.versionNo);
  assert.equal(detail.routeComplete, true);
  assert.equal(detail.timeZone, 'Asia/Shanghai');
  assert.equal(detail.legs.length, detail.activities.length + 1);
  assert.equal(detail.legs.at(-1).mode, 'BUS');
  assert.equal(detail.destination.attractionId, 'B');
  assert.deepEqual(detail.warnings, saved.warnings);
  const list = await call('/api/trips', { token });
  assert.deepEqual(list.body.data, { total: 1, items: [detail.version] });
});

test('AC08/AC11: another account cannot read the trip by id, latest or list', async () => {
  const owner = await user(), other = await user();
  const saved = (await savePlan(owner.token, await generate(owner.token))).body.data;
  const byId = await call(`/api/trips/${saved.versionId}`, { token: other.token });
  assert.equal(byId.status, 403);
  assert.equal(byId.body.code, 1003);
  assert.equal(byId.body.data, null);
  const latest = await call('/api/trips/latest', { token: other.token });
  assert.equal(latest.body.code, 1004);
  assert.equal(latest.body.data, null);
  const list = await call('/api/trips', { token: other.token });
  assert.deepEqual(list.body.data, { total: 0, items: [] });
  // The other account's own save is a separate version line and never replaces the owner's.
  const own = (await savePlan(other.token, await generate(other.token))).body.data;
  assert.equal(own.versionNo, 1);
  assert.notEqual(own.versionId, saved.versionId);
  assert.equal((await call('/api/trips/latest', { token: owner.token })).body.data.version.versionId, saved.versionId);
});

test('AC11: no saved trip and an unknown version id return accurate not-found responses', async () => {
  const { token } = await user();
  const latest = await call('/api/trips/latest', { token });
  assert.equal(latest.status, 200);
  assert.deepEqual(latest.body, { code: 1004, message: '尚无已保存的行程', data: null });
  const missing = await call('/api/trips/V-does-not-exist', { token });
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 1004);
  assert.match(missing.body.message, /行程版本不存在/);
});

test('AC08/AC11: missing, malformed, forged or foreign-secret tokens get a clear 401/1002', async () => {
  const { token } = await user();
  await savePlan(token, await generate(token));
  const { default: jwt } = await import('jsonwebtoken');
  const foreign = jwt.sign({ userId: 'someone' }, 'another-backend-secret-0123456789abcdef', { algorithm: 'HS256' });
  for (const [auth, message] of [
    [undefined, /未登录/], ['Basic abc', /未登录/], ['Bearer not-a-jwt', /会话无效或已过期/],
    [`Bearer ${token}x`, /会话无效或已过期/], [`Bearer ${foreign}`, /会话无效或已过期/],
  ]) {
    for (const [path, method] of [['/api/trips/latest', 'GET'], ['/api/trips', 'GET'], ['/api/trips/save', 'POST']]) {
      const r = await call(path, { method, auth: auth ?? '', body: method === 'POST' ? selection('WALK') : undefined });
      assert.equal(r.status, 401, `${auth} ${path}`);
      assert.equal(r.body.code, 1002);
      assert.equal(r.body.data, null);
      assert.match(r.body.message, message);
    }
  }
});
