import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Synthetic facts and a disposable database only; no user's data or remote providers.
const workspace = fileURLToPath(new URL('../../../../', import.meta.url));
const scratch = resolve(workspace, '.agent_tmp/askway-resume/save-route-fix');
mkdirSync(scratch, { recursive: true });
const runDir = mkdtempSync(resolve(scratch, 'save-'));
Object.assign(process.env, {
  DB_PATH: resolve(runDir, 'test.db'), MAP_PROVIDER: 'local', AMAP_WEB_KEY: '',
  LLM_API_KEY: '', LLM_BASE_URL: '', LLM_MODEL: '', LLM_FALLBACK_MODELS: '',
  JWT_SECRET: 'save-route-test-secret-only-0123456789abcdef', NODE_ENV: 'test',
  TEMP: runDir, TMP: runDir, NODE_DISABLE_COMPILE_CACHE: '1',
});
const { getDb, closeDatabase } = await import('../dist/db/index.js');
const { register } = await import('../dist/modules/auth/service.js');
const { updatePreference, confirmPreference, getConfirmedPreference } = await import('../dist/modules/condition/service.js');
const { generateFromPreference } = await import('../dist/modules/planner/service.js');
const { resolveRoutePoint } = await import('../dist/modules/planner/order.js');
const { saveTrip: rawSaveTrip, getTripById } = await import('../dist/modules/tripplan/service.js');
const { tripSaveSchema } = await import('../dist/shared/validation.js');
const { createApp } = await import('../dist/app.js');
const {saveSelection:saveTrip,displayedSelection}=await import('./helpers/receipt-flow.mjs');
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
async function user(patch = {}) {
  const session = await register(`save-route-${++serial}`, 'test-password', '合成回归');
  updatePreference(session.user.userId, {
    tripDate: '2026-10-11', departTime: '09:00', durationLimit: 240,
    origin: 'A', destination: 'B', partySize: 1, budgetScope: 'PER_GROUP', budgetAmount: 200,
    walkLimit: 20000, mustVisit: ['A'], avoidVisit: ['B'], allowedModes: ['WALK', 'BIKE', 'BUS'], ...patch,
  });
  confirmPreference(session.user.userId);
  return session;
}
function selectedActivity() {
  return { seq: 1, attractionId: 'A', attractionName: 'forged client name',
    plannedArrive: null, plannedLeave: null, stayDurationMin: 0, estFee: 0,
    legRouteTime: 0, legMode: 'WALK', legMeters: 0, legSource: 'amap', reason: 'synthetic submission' };
}
const server = createApp().listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
async function postSave(session, payload) {
  const response = await fetch(`${base}/api/trips/save`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
    body: JSON.stringify(payload),
  });
  return { status: response.status, body: await response.json() };
}
after(async () => {
  await new Promise(resolve => server.close(resolve));
  closeDatabase();
  rmSync(runDir, { recursive: true, force: true });
});

test('HTTP save preserves the cheap terminal walk at a zero budget and rebuilds its facts', async () => {
  const session = await user({ budgetAmount: 0 }), id = session.user.userId;
  const generated = await generateFromPreference(getConfirmedPreference(id));
  assert.equal(generated.validation.passed, true);
  assert.equal(generated.legs.at(-1).mode, 'WALK');
  const result = await postSave(session, {
    activities: [selectedActivity()], destinationLegMode: 'WALK',planReceipt:generated.planReceipt,
    legs: [{ mode: 'WALK', seconds: 0, meters: 0, source: 'amap', polyline: 'untrusted' }],
  });
  assert.equal(result.body.code, 0, result.body.message);
  const detail = getTripById(id, result.body.data.versionId), terminal = detail.legs.at(-1);
  assert.equal(terminal.mode, 'WALK');
  assert.equal(terminal.to.attractionId, 'B');
  assert.equal(terminal.source, 'estimate');
  assert.ok(terminal.meters > 8000);
  assert.ok(terminal.seconds > 6000);
  assert.equal(terminal.polyline, undefined);
  assert.equal(detail.activities[0].stayDurationMin, 20);
  assert.equal(detail.version.summary.totalFee, 0);
});

test('saving with a receipt and no duplicate activities preserves the generated terminal mode', async () => {
  const { user: { userId: id } } = await user({ budgetAmount: 0 });
  const saved = await saveTrip(id);
  assert.equal(getTripById(id, saved.versionId).legs.at(-1).mode, 'WALK');
});

test('a thirty-minute walking and cycling plan retains the feasible terminal bike', async () => {
  db.prepare('UPDATE ATTRACTION SET lat=? WHERE attraction_id=?').run(22.27, 'B');
  try {
    const { user: { userId: id } } = await user({ durationLimit: 30, allowedModes: ['WALK', 'BIKE'] });
    const generated = await generateFromPreference(getConfirmedPreference(id));
    assert.equal(generated.validation.passed, true);
    assert.equal(generated.legs.at(-1).mode, 'BIKE');
    const saved = await saveTrip(id, { activities: generated.activities, destinationLegMode: 'BIKE' });
    const detail = getTripById(id, saved.versionId);
    assert.equal(detail.legs.at(-1).mode, 'BIKE');
    assert.ok(detail.version.summary.totalMinutes <= 30);
  } finally {
    db.prepare('UPDATE ATTRACTION SET lat=? WHERE attraction_id=?').run(22.32, 'B');
  }
});

test('changing only the terminal mode creates a version and repeating it is idempotent', async () => {
  const { user: { userId: id } } = await user();
  const options = { activities: [selectedActivity()], destinationLegMode: 'WALK' };
  const first = await saveTrip(id, options);
  const repeatWalk = await saveTrip(id, { ...options, expectedVersionNo: 1 });
  assert.equal(repeatWalk.created, false);
  assert.equal(repeatWalk.versionId, first.versionId);
  const bike = await saveTrip(id, { ...options, destinationLegMode: 'BIKE', expectedVersionNo: 1 });
  assert.equal(bike.created, true);
  assert.equal(bike.versionNo, 2);
  assert.equal(getTripById(id, bike.versionId).legs.at(-1).mode, 'BIKE');
  const repeatBike = await saveTrip(id, { ...options, destinationLegMode: 'BIKE', expectedVersionNo: 2 });
  assert.equal(repeatBike.created, false);
  assert.equal(repeatBike.versionId, bike.versionId);
});

test('receipts preserve the selected default terminal mode when the duplicate field is omitted', async () => {
  const { user: { userId: id } } = await user();
  const first = await saveTrip(id, { activities: [selectedActivity()] });
  assert.equal(getTripById(id, first.versionId).legs.at(-1).mode, 'BUS');
  const same = await saveTrip(id, { activities: [selectedActivity()], expectedVersionNo: first.versionNo });
  assert.equal(same.created, false);
  assert.equal(same.versionId, first.versionId);
});

for (const [name, change] of [
  ['no journey snapshot', () => ({})],
  ['only activity legs', journey => ({ ...journey, legs: journey.legs.slice(0, -1) })],
  ['no terminal mode', journey => ({ ...journey, legs: journey.legs.map((leg, index) => index === journey.legs.length - 1 ? { ...leg, mode: undefined } : leg) })],
]) {
  test(`a historical version with ${name} cannot claim terminal-mode equivalence`, async () => {
    const { user: { userId: id } } = await user();
    const first = await saveTrip(id, { activities: [selectedActivity()] });
    const snapshot = JSON.parse(db.prepare('SELECT journey_snapshot FROM TRIP_VERSION WHERE version_id=?').get(first.versionId).journey_snapshot);
    db.prepare('UPDATE TRIP_VERSION SET journey_snapshot=? WHERE version_id=?').run(JSON.stringify(change(snapshot)), first.versionId);
    const next = await saveTrip(id, { activities: [selectedActivity()], expectedVersionNo: first.versionNo });
    assert.equal(next.created, true);
    assert.equal(next.versionNo, 2);
    assert.equal(getTripById(id, next.versionId).legs.at(-1).mode, 'BUS');
  });
}

test('the save schema rejects unsupported terminal modes instead of silently stripping them', () => {
  for (const destinationLegMode of ['CAR', 'walk', '', null, 0, {}]) {
    assert.equal(tripSaveSchema.safeParse({ destinationLegMode }).success, false, JSON.stringify(destinationLegMode));
  }
  assert.equal(tripSaveSchema.safeParse({}).success, true);
});

test('the service also rejects invalid terminal modes before generating or writing a version', async () => {
  const { user: { userId: id } } = await user();
  for (const destinationLegMode of ['CAR', null, 0]) {
    await assert.rejects(() => rawSaveTrip(id, { destinationLegMode }), error => error.code === 4001);
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM TRIP_VERSION WHERE user_id=?').get(id).count, 0);
});

test('HTTP save rejects a valid terminal mode excluded by confirmed allowedModes', async () => {
  const session = await user({ allowedModes: ['WALK'] });
  const displayed=await displayedSelection(session.user.userId);
  const result = await postSave(session, {planReceipt:displayed.planReceipt, activities: [selectedActivity()], destinationLegMode: 'BUS' });
  assert.equal(result.body.code,4001);
  assert.equal(result.body.data.reason,'PLAN_REGENERATION_REQUIRED');
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM TRIP_VERSION WHERE user_id=?').get(session.user.userId).count, 0);
});

test('omitting activities cannot bypass the confirmed terminal-mode restriction', async () => {
  const { user: { userId: id } } = await user({ allowedModes: ['WALK'] });
  await assert.rejects(() => rawSaveTrip(id, { destinationLegMode: 'BIKE' }), error => error.code === 4001);
});

test('existing exact catalog aliases retain owned identity before online geocoding', async () => {
  const attractions = ['ZS-004', 'ZS-014', 'ZS-019'].map((attractionId, index) => ({
    attractionId, name: `合成名称${index}`, lat: 22.26 + index / 100, lng: 113.57,
  }));
  let calls = 0;
  const online = { async geocode() { calls++; return { coord: { lat: 22.9, lng: 113.9 }, source: 'amap' }; } };
  for (const [alias, id] of [['日月贝', 'ZS-004'], ['珠海大剧院', 'ZS-004'], ['爱情邮局', 'ZS-014'], ['城市客厅', 'ZS-014'], ['唐家湾', 'ZS-019']]) {
    const point = await resolveRoutePoint(alias, attractions, online);
    assert.equal(point.attractionId, id, alias);
  }
  assert.equal(calls, 0);
});

test('a hotel outside the catalog remains an online preview without invented owned identity', async () => {
  let requested;
  const online = { async geocode(text) { requested = text; return { coord: { lat: 22.3, lng: 113.6 }, source: 'amap' }; } };
  const point = await resolveRoutePoint('合成测试酒店', [{ attractionId: 'A', name: '合成景点', lat: 22.26, lng: 113.57 }], online);
  assert.equal(requested, '合成测试酒店');
  assert.equal(point.name, '合成测试酒店');
  assert.equal(point.attractionId, undefined);
  assert.deepEqual(point.coord, { lat: 22.3, lng: 113.6 });
});
