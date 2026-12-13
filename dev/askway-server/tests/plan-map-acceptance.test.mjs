import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// PRS V1.2 AC01–AC06 / AC09–AC10 backend acceptance checks over HTTP.
// Synthetic facts and a disposable database only; MAP_PROVIDER=local (no remote providers).
const workspace = fileURLToPath(new URL('../../../../', import.meta.url));
const scratch = resolve(workspace, '.agent_tmp/askway-acceptance/plan-map');
mkdirSync(scratch, { recursive: true });
const runDir = mkdtempSync(resolve(scratch, 'ac-'));
Object.assign(process.env, {
  DB_PATH: resolve(runDir, 'test.db'), MAP_PROVIDER: 'local', AMAP_WEB_KEY: '',
  LLM_API_KEY: '', LLM_BASE_URL: '', LLM_MODEL: '', LLM_FALLBACK_MODELS: '',
  JWT_SECRET: 'plan-map-acceptance-secret-0123456789abcdef', NODE_ENV: 'test',
  TEMP: runDir, TMP: runDir, NODE_DISABLE_COMPILE_CACHE: '1',
});
const { getDb, closeDatabase } = await import('../dist/db/index.js');
const { register } = await import('../dist/modules/auth/service.js');
const { createApp } = await import('../dist/app.js');

const db = getDb();
const openAll = JSON.stringify({ state: 'KNOWN', text: '合成全天开放', windows: [{ start: '00:00', end: '24:00' }] });
const feeFree = JSON.stringify({ state: 'KNOWN', amount: 0, scope: 'PER_PERSON', text: '合成免费' });
const busOk = JSON.stringify({ known: true, text: '合成巴士接驳' });
const insert = db.prepare(`INSERT INTO ATTRACTION
  (attraction_id,name,lat,lng,stay_duration_min,open_info,fee_info,bus_reachable,bus_schedule,verify_status,pet_policy,source_refs)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
// Three owned Zhuhai-scoped spots; two share the substring 「海滨」 for clarifying POI hits.
insert.run('A', '合成海滨A', 22.26, 113.57, 20, openAll, feeFree, 1, busOk, 'VERIFIED', 'ALLOWED', '["synthetic-test"]');
insert.run('B', '合成海滨B', 22.28, 113.58, 25, openAll, feeFree, 1, busOk, 'VERIFIED', 'ALLOWED', '["synthetic-test"]');
insert.run('C', '合成终点C', 22.30, 113.59, 15, openAll, feeFree, 1, busOk, 'VERIFIED', 'ALLOWED', '["synthetic-test"]');
// Incomplete catalog card: unverified free placeholder → fee UNKNOWN; no guide row.
insert.run('D', '合成待核验点', 22.27, 113.575, 20,
  JSON.stringify({ state: 'UNKNOWN', text: '开放时间待核实' }),
  JSON.stringify({ state: 'KNOWN', amount: 0, text: '免费（以现场为准）' }),
  1, busOk, 'UNVERIFIED', 'UNKNOWN', '["公开资料整理/待实地核验"]');
db.prepare('INSERT INTO GUIDE_CONTENT (content_id,attraction_id,text,audio_url,trigger_radius,source_refs) VALUES (?,?,?,?,?,?)')
  .run('GC-A', 'A', '合成讲解：海滨A简介。', '', 80, '["synthetic-guide"]');

let serial = 0;
async function session(patch = {}) {
  const auth = await register(`plan-map-${++serial}`, 'test-password', '合成规划');
  return { token: auth.token, userId: auth.user.userId, ...patch };
}
const server = createApp().listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
async function call(path, { token, method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, body: await response.json() };
}
async function savePlan(token, plan, selection) {
  let response = await call('/api/trips/save', {
    token, method: 'POST', body: { planReceipt: plan.planReceipt, ...selection },
  });
  if (response.body.code === 0 && response.body.data.status === 'REVIEW_REQUIRED' && response.body.data.canSave) {
    response = await call('/api/trips/save', {
      token, method: 'POST', body: { reviewToken: response.body.data.reviewToken },
    });
  }
  return response;
}
const fullPrefs = (extra = {}) => ({
  tripDate: '2026-10-11', departTime: '09:00', durationLimit: 240,
  origin: 'A', destination: 'C', partySize: 2, budgetScope: 'PER_GROUP', budgetAmount: 200,
  walkLimit: 20000, mustVisit: ['A'], avoidVisit: [], allowedModes: ['WALK', 'BIKE', 'BUS'],
  ...extra,
});
async function readyUser(extra = {}) {
  const s = await session();
  const patched = await call('/api/condition', { token: s.token, method: 'PATCH', body: fullPrefs(extra) });
  assert.equal(patched.body.code, 0, patched.body.message);
  const confirmed = await call('/api/condition/confirm', { token: s.token, method: 'POST', body: {} });
  assert.equal(confirmed.body.code, 0, confirmed.body.message);
  assert.equal(confirmed.body.data.preference.status, 'CONFIRMED');
  return s;
}
after(async () => {
  await new Promise(r => server.close(r));
  closeDatabase();
  rmSync(runDir, { recursive: true, force: true });
});

test('AC01 HTTP: missing required fields and known conflicts block confirm; edit forces reconfirm while unrelated fields stay', async () => {
  const { token } = await session();
  // Missing required fields → 2001.
  const incomplete = await call('/api/condition', {
    token, method: 'PATCH',
    body: { tripDate: '2026-11-02', departTime: '10:00', partySize: 1 },
  });
  assert.equal(incomplete.body.code, 0);
  assert.ok(incomplete.body.data.missing.includes('origin'));
  assert.ok(incomplete.body.data.missing.includes('destination'));
  assert.ok(incomplete.body.data.missing.includes('durationLimit'));
  const blocked = await call('/api/condition/confirm', { token, method: 'POST', body: {} });
  assert.equal(blocked.status, 200);
  assert.equal(blocked.body.code, 2001);
  assert.match(blocked.body.message, /条件不完整|仍需补充/);

  // Fill required fields, then introduce must∩avoid conflict → 2002.
  await call('/api/condition', {
    token, method: 'PATCH',
    body: fullPrefs({ mustVisit: ['A'], avoidVisit: ['A'], tripDate: '2026-11-02' }),
  });
  const conflicted = await call('/api/condition/confirm', { token, method: 'POST', body: {} });
  assert.equal(conflicted.body.code, 2002);
  assert.match(conflicted.body.message, /冲突/);

  // Clear conflict, confirm, then edit only partySize → DRAFT; date/origin/destination retained.
  await call('/api/condition', { token, method: 'PATCH', body: { avoidVisit: [], partySize: 2 } });
  const ok = await call('/api/condition/confirm', { token, method: 'POST', body: {} });
  assert.equal(ok.body.code, 0);
  assert.equal(ok.body.data.preference.tripDate, '2026-11-02');
  const edited = await call('/api/condition', { token, method: 'PATCH', body: { partySize: 3 } });
  assert.equal(edited.body.data.preference.status, 'DRAFT');
  assert.equal(edited.body.data.preference.tripDate, '2026-11-02');
  assert.equal(edited.body.data.preference.origin, 'A');
  assert.equal(edited.body.data.preference.destination, 'C');
  assert.equal(edited.body.data.preference.partySize, 3);
  const genWhileDraft = await call('/api/plan/generate', { token, method: 'POST', body: {} });
  assert.equal(genWhileDraft.body.code, 2001);
  const reconfirmed = await call('/api/condition/confirm', { token, method: 'POST', body: {} });
  assert.equal(reconfirmed.body.code, 0);
  const plan = await call('/api/plan/generate', { token, method: 'POST', body: {} });
  assert.equal(plan.body.code, 0, plan.body.message);
  assert.equal(plan.body.data.status, 'OK');
});

test('AC02 HTTP: generate returns a complete estimated route; known hard conflict is refused; failure keeps a saved version', async () => {
  const { token } = await readyUser({ mustVisit: ['A'], durationLimit: 240 });
  const plan = await call('/api/plan/generate', { token, method: 'POST', body: {} });
  assert.equal(plan.body.code, 0, plan.body.message);
  const data = plan.body.data;
  assert.equal(data.status, 'OK');
  assert.equal(data.validation.passed, true);
  assert.equal(data.routeComplete, true);
  assert.equal(data.origin.attractionId, 'A');
  assert.equal(data.destination.attractionId, 'C');
  assert.equal(data.legs.length, data.activities.length + 1);
  assert.equal(data.legs[0].from.attractionId, 'A');
  assert.equal(data.legs.at(-1).to.attractionId, 'C');
  assert.equal(data.estimated, true);
  assert.ok(data.legs.every(leg => leg.source === 'estimate'));
  assert.ok(data.activities.every(a => a.legSource === 'estimate'));

  const saved = await savePlan(token, data, {
      activities: data.activities.map(a => ({
        seq: a.seq, attractionId: a.attractionId, stayDurationMin: a.stayDurationMin, legMode: a.legMode,
      })),
      destinationLegMode: data.legs.at(-1).mode,
  });
  assert.equal(saved.body.code, 0, saved.body.message);
  const before = await call('/api/trips/latest', { token });

  // Known infeasible: must-visit two distant stays under an impossible duration.
  await call('/api/condition', {
    token, method: 'PATCH',
    body: { durationLimit: 1, mustVisit: ['A', 'B'], allowedModes: ['WALK'] },
  });
  await call('/api/condition/confirm', { token, method: 'POST', body: {} });
  const refused = await call('/api/plan/generate', { token, method: 'POST', body: {} });
  assert.equal(refused.status, 200);
  assert.equal(refused.body.code, 3001);
  assert.equal(refused.body.data.status, 'NO_FEASIBLE');
  assert.ok(Array.isArray(refused.body.data.adjustments));

  const after = await call('/api/trips/latest', { token });
  assert.deepEqual(after.body.data, before.body.data);
  assert.equal(after.body.data.version.versionId, saved.body.data.versionId);
});

test('AC03 HTTP: three dialog/field rounds keep unrelated confirmed values; failed recompute leaves the saved trip', async () => {
  const { token } = await readyUser({
    tripDate: '2026-10-15', departTime: '09:30', partySize: 2, walkLimit: 8000, budgetAmount: 150, mustVisit: ['A'],
  });
  // Round 1 — field edit party size.
  const r1 = await call('/api/dialog/field', { token, method: 'POST', body: { field: 'partySize', value: 3 } });
  assert.equal(r1.body.code, 0);
  assert.equal(r1.body.data.preference.partySize, 3);
  assert.equal(r1.body.data.preference.tripDate, '2026-10-15');
  assert.equal(r1.body.data.preference.origin, 'A');
  // Round 2 — natural-language walk-only preference.
  const r2 = await call('/api/dialog/message', { token, method: 'POST', body: { text: '全程步行' } });
  assert.equal(r2.body.code, 0);
  assert.deepEqual(r2.body.data.preference.allowedModes, ['WALK']);
  assert.equal(r2.body.data.preference.partySize, 3);
  assert.equal(r2.body.data.preference.departTime, '09:30');
  // Round 3 — budget field edit.
  const r3 = await call('/api/dialog/field', { token, method: 'POST', body: { field: 'budgetAmount', value: 180 } });
  assert.equal(r3.body.code, 0);
  assert.equal(r3.body.data.preference.budgetAmount, 180);
  assert.equal(r3.body.data.preference.tripDate, '2026-10-15');
  assert.equal(r3.body.data.preference.origin, 'A');
  assert.equal(r3.body.data.preference.destination, 'C');
  assert.deepEqual(r3.body.data.preference.allowedModes, ['WALK']);
  assert.equal(r3.body.data.preference.partySize, 3);

  await call('/api/condition/confirm', { token, method: 'POST', body: {} });
  const plan = await call('/api/plan/generate', { token, method: 'POST', body: {} });
  assert.equal(plan.body.code, 0, plan.body.message);
  const saved = await savePlan(token, plan.body.data, {
      activities: plan.body.data.activities.map(a => ({
        seq: a.seq, attractionId: a.attractionId, stayDurationMin: a.stayDurationMin, legMode: a.legMode,
      })),
      destinationLegMode: plan.body.data.legs.at(-1).mode,
  });
  assert.equal(saved.body.code, 0);
  const before = await call('/api/trips/latest', { token });

  // Failed adjustment: replace with a spot that has no opening windows → 3001, conditions and save intact.
  db.prepare('UPDATE ATTRACTION SET open_info=? WHERE attraction_id=?')
    .run(JSON.stringify({ state: 'KNOWN', text: '合成闭馆', windows: [] }), 'B');
  try {
    const failed = await call('/api/plan/recompute', {
      token, method: 'POST',
      body: { basePlanReceipt: plan.body.data.planReceipt, replace: { fromAttractionId: 'A', toAttractionId: 'B' } },
    });
    assert.equal(failed.body.code, 3001);
    const pref = await call('/api/condition', { token });
    assert.deepEqual(pref.body.data.preference.mustVisit, ['A']);
    assert.equal(pref.body.data.preference.avoidVisit.includes('A'), false);
    const after = await call('/api/trips/latest', { token });
    assert.deepEqual(after.body.data, before.body.data);
  } finally {
    db.prepare('UPDATE ATTRACTION SET open_info=? WHERE attraction_id=?').run(openAll, 'B');
  }
});

test('AC04 HTTP: replacing one attraction recomputes affected legs; an infeasible replace keeps the prior conditions', async () => {
  const { token } = await readyUser({ mustVisit: ['A'], avoidVisit: ['B'], durationLimit: 300 });
  const beforePlan = await call('/api/plan/generate', { token, method: 'POST', body: {} });
  assert.equal(beforePlan.body.code, 0);
  assert.ok(beforePlan.body.data.activities.some(a => a.attractionId === 'A'));

  const replaced = await call('/api/plan/recompute', {
    token, method: 'POST',
    body: { basePlanReceipt: beforePlan.body.data.planReceipt, replace: { fromAttractionId: 'A', toAttractionId: 'B' } },
  });
  assert.equal(replaced.body.code, 0, replaced.body.message);
  assert.equal(replaced.body.data.after.activities.some(a => a.attractionId === 'A'), false);
  assert.ok(replaced.body.data.after.activities.some(a => a.attractionId === 'B'));
  assert.equal(replaced.body.data.after.routeComplete, true);
  assert.equal(replaced.body.data.after.legs.length, replaced.body.data.after.activities.length + 1);
  assert.equal(replaced.body.data.after.legs.at(-1).to.attractionId, 'C');
  assert.ok(replaced.body.data.changes.length > 0);
  const adopted = await call('/api/plan/adopt', {
    token, method: 'POST', body: { proposalToken: replaced.body.data.proposalToken },
  });
  assert.equal(adopted.body.code, 0, adopted.body.message);
  const pref = await call('/api/condition', { token });
  assert.deepEqual(pref.body.data.preference.mustVisit, ['B']);
  assert.ok(pref.body.data.preference.avoidVisit.includes('A'));
  assert.equal(pref.body.data.preference.status, 'CONFIRMED');
  assert.equal(pref.body.data.preference.origin, 'A');
  assert.equal(pref.body.data.preference.destination, 'C');

  // Infeasible follow-up replace leaves the successful B-based conditions intact.
  db.prepare('UPDATE ATTRACTION SET open_info=? WHERE attraction_id=?')
    .run(JSON.stringify({ state: 'KNOWN', text: '合成闭馆', windows: [] }), 'A');
  try {
    const failed = await call('/api/plan/recompute', {
      token, method: 'POST',
      body: { basePlanReceipt: adopted.body.data.planReceipt, replace: { fromAttractionId: 'B', toAttractionId: 'A' } },
    });
    assert.equal(failed.body.code, 3001);
    const still = await call('/api/condition', { token });
    assert.deepEqual(still.body.data.preference.mustVisit, ['B']);
    assert.ok(still.body.data.preference.avoidVisit.includes('A'));
  } finally {
    db.prepare('UPDATE ATTRACTION SET open_info=? WHERE attraction_id=?').run(openAll, 'A');
  }
});

test('AC05 HTTP: attraction detail exposes location, intro and sources; missing facts stay UNKNOWN; reads do not mutate a trip', async () => {
  const { token } = await readyUser({ mustVisit: ['A'] });
  const plan = await call('/api/plan/generate', { token, method: 'POST', body: {} });
  assert.equal(plan.body.code, 0);
  const saved = await savePlan(token, plan.body.data, {
      activities: plan.body.data.activities.map(a => ({
        seq: a.seq, attractionId: a.attractionId, stayDurationMin: a.stayDurationMin, legMode: a.legMode,
      })),
      destinationLegMode: plan.body.data.legs.at(-1).mode,
  });
  assert.equal(saved.body.code, 0);
  const before = await call('/api/trips/latest', { token });

  const detail = await call('/api/attractions/A');
  assert.equal(detail.body.code, 0);
  assert.equal(detail.body.data.attractionId, 'A');
  assert.equal(detail.body.data.name, '合成海滨A');
  assert.equal(detail.body.data.lat, 22.26);
  assert.equal(detail.body.data.lng, 113.57);
  assert.deepEqual(detail.body.data.sourceRefs, ['synthetic-test']);
  assert.equal(detail.body.data.openInfo.state, 'KNOWN');
  const guide = await call('/api/guides/A');
  assert.equal(guide.body.code, 0);
  assert.match(guide.body.data.text, /海滨A/);
  assert.deepEqual(guide.body.data.sourceRefs, ['synthetic-guide']);

  const incomplete = await call('/api/attractions/D');
  assert.equal(incomplete.body.code, 0);
  assert.equal(incomplete.body.data.feeInfo.state, 'UNKNOWN');
  assert.equal(incomplete.body.data.openInfo.state, 'UNKNOWN');
  assert.equal(incomplete.body.data.petPolicy, 'UNKNOWN');
  const noGuide = await call('/api/guides/D');
  assert.equal(noGuide.status, 404);
  assert.equal(noGuide.body.code, 1004);

  const after = await call('/api/trips/latest', { token });
  assert.deepEqual(after.body.data, before.body.data);
  assert.deepEqual(
    after.body.data.activities.map(a => [a.seq, a.attractionId]),
    before.body.data.activities.map(a => [a.seq, a.attractionId]),
  );
});

test('AC06/AC10 HTTP: ordered markers stay complete offline; walk-only never widens; estimate sources and terminal mode are explicit', async () => {
  const { token } = await readyUser({ mustVisit: ['A'], allowedModes: ['WALK'], durationLimit: 300 });
  const status = await call('/api/map/status');
  assert.equal(status.body.code, 0);
  assert.equal(status.body.data.provider, 'local');
  assert.equal(status.body.data.online, false);

  const plan = await call('/api/plan/generate', { token, method: 'POST', body: {} });
  assert.equal(plan.body.code, 0, plan.body.message);
  const data = plan.body.data;
  assert.equal(data.routeComplete, true);
  assert.equal(data.timeZone, 'Asia/Shanghai');
  assert.equal(data.origin.attractionId, 'A');
  assert.equal(data.destination.attractionId, 'C');
  assert.equal(data.legs.length, data.activities.length + 1);
  assert.ok(data.legs.every(leg => leg.mode === 'WALK'));
  assert.ok(data.activities.every(a => a.legMode === 'WALK'));
  assert.equal(data.legs.at(-1).mode, 'WALK');
  assert.ok(data.legs.every(leg => leg.source === 'estimate'));
  assert.equal(data.estimated, true);

  const preview = await call('/api/map/route', {
    token, method: 'POST',
    body: { from: { lat: 22.26, lng: 113.57 }, to: { lat: 22.30, lng: 113.59 }, mode: 'WALK' },
  });
  assert.equal(preview.body.code, 0);
  assert.equal(preview.body.data.source, 'estimate');
  assert.equal(preview.body.data.mode, 'WALK');
  assert.ok(preview.body.data.fallbackReason);

  // Saving preserves the walk-only terminal leg.
  const saved = await savePlan(token, data, {
      activities: data.activities.map(a => ({
        seq: a.seq, attractionId: a.attractionId, stayDurationMin: a.stayDurationMin, legMode: 'WALK',
      })),
      destinationLegMode: 'WALK',
  });
  assert.equal(saved.body.code, 0, saved.body.message);
  const latest = await call('/api/trips/latest', { token });
  assert.ok(latest.body.data.legs.every(leg => leg.mode === 'WALK'));
  assert.ok(latest.body.data.legs.every(leg => leg.source === 'estimate'));
  assert.equal(latest.body.data.legs.at(-1).mode, 'WALK');
});

test('AC09 HTTP: ambiguous owned POIs need clarification; outside-catalog places stay unowned and unsavable', async () => {
  const { token } = await readyUser({ mustVisit: [] });
  const poi = await call('/api/map/poi', { token, method: 'POST', body: { keyword: '海滨', region: '珠海' } });
  assert.equal(poi.body.code, 0);
  assert.ok(poi.body.data.total >= 2, `expected clarifying duplicates, got ${poi.body.data.total}`);
  const ids = poi.body.data.items.map(item => item.id).sort();
  assert.ok(ids.includes('A') && ids.includes('B'));
  assert.ok(poi.body.data.items.every(item => item.source === 'estimate'));
  assert.ok(poi.body.data.items.every(item => String(item.address).includes('珠海')));

  // Exact owned alias / name matches; a longer unknown hotel name does not silently claim catalog identity.
  const owned = await call('/api/map/geocode', { token, method: 'POST', body: { text: '合成海滨A', city: '珠海' } });
  assert.equal(owned.body.code, 0);
  assert.equal(owned.body.data.attractionId, 'A');
  assert.equal(owned.body.data.source, 'estimate');

  const outside = await call('/api/map/geocode', { token, method: 'POST', body: { text: '广州市中心广场', city: '广州' } });
  assert.equal(outside.body.code, 0);
  assert.equal(outside.body.data, null);

  const hotel = await call('/api/map/geocode', { token, method: 'POST', body: { text: '合成测试酒店珠海湾' } });
  assert.equal(hotel.body.code, 0);
  assert.equal(hotel.body.data, null);

  const emptyPoi = await call('/api/map/poi', { token, method: 'POST', body: { keyword: '澳门塔', region: '珠海' } });
  assert.equal(emptyPoi.body.code, 0);
  assert.equal(emptyPoi.body.data.total, 0);

  // Unowned origin cannot be generated into a savable owned journey.
  await call('/api/condition', {
    token, method: 'PATCH',
    body: { origin: '广州市中心广场', destination: 'C', mustVisit: [] },
  });
  await call('/api/condition/confirm', { token, method: 'POST', body: {} });
  const bad = await call('/api/plan/generate', { token, method: 'POST', body: {} });
  assert.ok(bad.body.code === 1001 || bad.body.code === 2002 || bad.body.code === 3001, bad.body.message);
});
