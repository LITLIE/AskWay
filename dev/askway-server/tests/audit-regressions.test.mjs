import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

// All generated files stay inside the workspace; never open the user's database.
const workspace = fileURLToPath(new URL('../../../../', import.meta.url));
const scratch = resolve(workspace, '.agent_tmp/askway-audit/tests');
mkdirSync(scratch, { recursive: true });
const runDir = mkdtempSync(resolve(scratch, 'run-'));
Object.assign(process.env, {
  DB_PATH: resolve(runDir, 'test.db'), MAP_PROVIDER: 'local', AMAP_WEB_KEY: '',
  LLM_API_KEY: '', LLM_BASE_URL: '', LLM_MODEL: '', LLM_FALLBACK_MODELS: '',
  JWT_SECRET: 'audit-test-secret-only-0123456789abcdef', NODE_ENV: 'test',
  TEMP: runDir, TMP: runDir, NODE_DISABLE_COMPILE_CACHE: '1',
});
const { getDb, closeDatabase } = await import('../dist/db/index.js');
const { register } = await import('../dist/modules/auth/service.js');
const { getPreference, updatePreference, mergeField, confirmPreference, getConfirmedPreference } = await import('../dist/modules/condition/service.js');
const { conditionPatchSchema } = await import('../dist/shared/validation.js');
const { saveTrip: rawSaveTrip, getTripById } = await import('../dist/modules/tripplan/service.js');
const { generateFromPreference, recomputeItinerary: rawRecomputeItinerary } = await import('../dist/modules/planner/service.js');
const { order } = await import('../dist/modules/planner/order.js');
const { LocalMapProvider } = await import('../dist/modules/map/local.js');
const { mapProvider } = await import('../dist/modules/map/index.js');
const { modelService } = await import('../dist/modules/model/adapter.js');
const { createApp } = await import('../dist/app.js');
const {saveSelection:saveTrip,adoptSelectionEdit:recomputeItinerary,displayedSelection}=await import('./helpers/receipt-flow.mjs');

const db = getDb();
const insert = db.prepare(`INSERT INTO ATTRACTION
  (attraction_id,name,lat,lng,stay_duration_min,open_info,fee_info)
  VALUES (?,?,?,?,?,?,?)`);
for (const [id, lat] of [['TEST-A', 22.26], ['TEST-B', 22.261], ['TEST-C', 22.262]]) {
  insert.run(id, id, lat, 113.57, 30,
    JSON.stringify({state:'KNOWN',text:'全天'}), JSON.stringify({state:'KNOWN',amount:0,text:'免费'}));
}
// Synthetic places explicitly permit bus access for the saved-mode regression.
db.prepare("UPDATE ATTRACTION SET bus_reachable=1, bus_schedule=?").run(JSON.stringify({known:true,text:'测试班次'}));
let serial = 0;
async function user(patch = {}) {
  const session = await register(`audit-${++serial}`, 'test-password', '审计测试');
  updatePreference(session.user.userId, {
    tripDate:'2026-10-11',departTime:'09:00',durationLimit:180,
    origin:'TEST-A',destination:'TEST-A',partySize:1,
    mustVisit:['TEST-A'], ...patch,
  });
  confirmPreference(session.user.userId);
  return session;
}
function activity(patch = {}) {
  return {seq:1,attractionId:'TEST-A',attractionName:'TEST-A',
    plannedArrive:'2026-10-11T09:00:00.000Z',plannedLeave:'2026-10-11T09:30:00.000Z',
    stayDurationMin:30,estFee:0,legRouteTime:0,legMode:'WALK',legMeters:0,legSource:'estimate',reason:'测试',...patch};
}
const server = createApp().listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
after(async () => {
  await new Promise(resolve => server.close(resolve));
  closeDatabase();
  rmSync(runDir, { recursive:true, force:true });
});

test('editing a confirmed condition requires confirmation again', async () => {
  const {user:{userId}} = await user();
  const view = updatePreference(userId, {tripDate:'2026-10-12'});
  assert.equal(view.preference.status, 'DRAFT');
  assert.throws(() => getConfirmedPreference(userId), e => e.code === 2001);
  confirmPreference(userId);
  assert.equal(getConfirmedPreference(userId).tripDate, '2026-10-12');
});

test('field merge rejects wrong types without corrupting persisted conditions', async () => {
  const {user:{userId}} = await user();
  for (const [field,value] of [['partySize','abc'],['departTime',{}],['petNeed','false'],['mustVisit',42]]) {
    assert.throws(() => mergeField(userId, field, value), e => e.code === 1001);
  }
  assert.equal(getPreference(userId).partySize, 1);
});

test('condition schema rejects impossible dates and times while accepting leap days', async () => {
  for (const patch of [{tripDate:'2026-02-30'},{tripDate:'2026-13-01'},{departTime:'25:00'},{departTime:'09:77'},{origin:'   '}]) {
    assert.equal(conditionPatchSchema.safeParse(patch).success, false, JSON.stringify(patch));
  }
  assert.equal(conditionPatchSchema.safeParse({tripDate:'2028-02-29',departTime:'23:59'}).success, true);
});

test('save rejects a forged zero-cost zero-duration client itinerary', async () => {
  const {user:{userId}} = await user({durationLimit:1});
  await assert.rejects(() => saveTrip(userId, {activities:[activity({stayDurationMin:0,plannedLeave:null})]}),
    e => [3001,1001,4001].includes(e.code));
});

test('same route on a different date creates a new version and persists the new snapshot', async () => {
  const {user:{userId}} = await user();
  const first = await saveTrip(userId, {activities:[activity()]});
  const same = await saveTrip(userId, {activities:[activity()],expectedVersionNo:first.versionNo});
  assert.equal(same.created, false);
  updatePreference(userId, {tripDate:'2026-10-12'});
  confirmPreference(userId);
  const second = await saveTrip(userId, {activities:[activity()],expectedVersionNo:first.versionNo});
  assert.equal(second.created, true);
  assert.equal(second.versionNo, 2);
  assert.equal(getTripById(userId, second.versionId).version.confirmedPrefSnapshot.tripDate, '2026-10-12');
});

test('optimistic locking rejects stale versions and trip ownership is enforced', async () => {
  const owner = await user();
  const other = await user();
  const first = await saveTrip(owner.user.userId, {activities:[activity()]});
  updatePreference(owner.user.userId,{tripDate:'2026-10-12'});confirmPreference(owner.user.userId);
  await assert.rejects(() => saveTrip(owner.user.userId,{activities:[activity()],expectedVersionNo:0}), e => e.code === 4001);
  assert.throws(() => getTripById(other.user.userId, first.versionId), e => e.code === 1003);
});

test('two bus legs charge a single day pass, preserving a feasible mandatory route', async () => {
  const {user:{userId}} = await user({budgetScope:'PER_GROUP',budgetAmount:20,durationLimit:300,mustVisit:['BUS-A','BUS-B']});
  const spots = [22.2,22.3].map((lat,i)=>({attractionId:`BUS-${i?'B':'A'}`,name:`Bus ${i}`,lat,lng:113.1,
    stayDurationMin:10,feeInfo:{state:'KNOWN',amount:0,text:'免费'}}));
  const result = await order({pref:getConfirmedPreference(userId),candidates:spots,
    origin:{lat:22.1,lng:113.1},destination:{lat:22.3,lng:113.1},
    provider:new LocalMapProvider(),deadlineMs:Date.now()+5000});
  assert.deepEqual(result.activities.map(a=>a.attractionId), ['BUS-A','BUS-B']);
});

test('invalid structured model output is rejected before merging', async () => {
  const original = modelService.chatWithMeta;
  modelService.chatWithMeta = async () => ({content:'{"partySize":"wrong","mustVisit":42}',modelUsed:'test'});
  try { await assert.rejects(() => modelService.extractWithMeta('两个人')); }
  finally { modelService.chatWithMeta = original; }
});

test('map metered endpoints require authentication', async () => {
  const response = await fetch(`${base}/api/map/route`, {method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({from:{lat:22.26,lng:113.57},to:{lat:22.261,lng:113.57}})});
  assert.equal(response.status, 401);
});

test('malformed JSON returns a client error in the unified response format', async () => {
  const response = await fetch(`${base}/api/auth/login`, {method:'POST',headers:{'Content-Type':'application/json'},body:'{'});
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, 1001);
});

test('production rejects the known development JWT secret', async () => {
  const configUrl = new URL('../dist/config.js', import.meta.url).href;
  const child = spawnSync(process.execPath, ['--input-type=module','-e',`await import(${JSON.stringify(configUrl)})`], {
    cwd:runDir,encoding:'utf8',env:{...process.env,NODE_ENV:'production',JWT_SECRET:'askway-dev-secret-change-me'},
  });
  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /JWT_SECRET/);
});

test('production rejects a JWT secret shorter than 32 bytes', async () => {
  const configUrl = new URL('../dist/config.js', import.meta.url).href;
  const shortSecret = 'abcdefghijklmnopqrstuvwxyz012'; // 29 bytes
  const child = spawnSync(process.execPath, ['--input-type=module','-e',`await import(${JSON.stringify(configUrl)})`], {
    cwd:runDir,encoding:'utf8',env:{...process.env,NODE_ENV:'production',JWT_SECRET:shortSecret,MAP_PROVIDER:'local'},
  });
  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /JWT_SECRET/);
});

test('config load rejects an invalid MAP_PROVIDER', async () => {
  const configUrl = new URL('../dist/config.js', import.meta.url).href;
  const child = spawnSync(process.execPath, ['--input-type=module','-e',`await import(${JSON.stringify(configUrl)})`], {
    cwd:runDir,encoding:'utf8',
    env:{...process.env,NODE_ENV:'test',MAP_PROVIDER:'google',JWT_SECRET:'audit-test-secret-only-0123456789abcdef'},
  });
  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /MAP_PROVIDER/);
});

test('repeated recomputes retain earlier explicit exclusions', async () => {
  const {user:{userId}} = await user({mustVisit:[]});
  await recomputeItinerary(userId, {addAvoid:['TEST-A']});
  await recomputeItinerary(userId, {addAvoid:['TEST-B']});
  assert.deepEqual(getConfirmedPreference(userId).avoidVisit.sort(), ['TEST-A','TEST-B']);
});

test('unresolved departure is rejected instead of silently moving the start', async () => {
  const {user:{userId}} = await user({origin:'不存在的异地起点XYZ'});
  await assert.rejects(() => generateFromPreference(getConfirmedPreference(userId)), e => e.code === 1001 || e.code === 2002);
});

test('recompute normalizes names before replacing a mandatory stop with an exclusion', async () => {
  db.prepare('UPDATE ATTRACTION SET name = ? WHERE attraction_id = ?').run('测试甲', 'TEST-A');
  const {user:{userId}} = await user();
  try {
    await recomputeItinerary(userId, {addAvoid:['测试甲']});
    const pref = getConfirmedPreference(userId);
    assert.deepEqual(pref.mustVisit, []);
    assert.deepEqual(pref.avoidVisit, ['TEST-A']);
  } finally { db.prepare('UPDATE ATTRACTION SET name = ? WHERE attraction_id = ?').run('TEST-A','TEST-A'); }
});

test('save preserves the confirmed travel mode while recalculating its fare', async () => {
  const {user:{userId}} = await user({destination:'TEST-B'});
  const saved = await saveTrip(userId, {activities:[activity({legMode:'BUS'})],destinationLegMode:'BUS'});
  const detail = getTripById(userId, saved.versionId);
  assert.equal(detail.activities[0].legMode, 'BUS');
  assert.equal(detail.version.summary.totalFee, 20);
});

test('failed recompute does not partially commit changed conditions', async () => {
  const {user:{userId}} = await user({mustVisit:[]});
  const before = getPreference(userId);
  const original = mapProvider.routeTime;
  let repeatedLeg = 0;
  mapProvider.routeTime = async function(from, to, mode) {
    // A->B is queried once for the before-plan and again for the after-plan.
    if (from.lat === 22.26 && to.lat === 22.261 && ++repeatedLeg === 2) throw new Error('simulated route failure');
    return original.call(this, from, to, mode);
  };
  try {
    await assert.rejects(() => recomputeItinerary(userId, {addAvoid:['TEST-A']}), /simulated route failure/);
    assert.deepEqual(getPreference(userId), before);
  } finally { mapProvider.routeTime = original; }
});

test('HTTP flow: register, discuss, confirm, generate, save, recompute and read a new version', async () => {
  let token;
  async function request(path, method = 'GET', body) {
    const response = await fetch(base + path, { method,
      headers:{'Content-Type':'application/json', ...(token ? {Authorization:`Bearer ${token}`} : {})},
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = await response.json();
    assert.equal(payload.code, 0, `${path}: ${payload.message}`);
    return payload.data;
  }
  const session = await request('/api/auth/register','POST',{account:'http-audit',password:'test-password',nickname:'HTTP回归'});
  token = session.token;
  const reply = await request('/api/dialog/message','POST',{text:'2026-10-11上午9点出发，玩3小时，2个人'});
  assert.equal(reply.source, 'rules');
  await request('/api/condition','PATCH',{tripDate:'2026-10-11',departTime:'09:00',durationLimit:180,
    origin:'TEST-A',destination:'TEST-A',partySize:2,mustVisit:[],avoidVisit:[]});
  await request('/api/condition/confirm','POST',{});
  const plan = await request('/api/plan/generate','POST',{});
  assert.equal(plan.status, 'OK');
  assert.equal(plan.validation.passed, true);
  const first = await request('/api/trips/save','POST',{planReceipt:plan.planReceipt});
  const preview = await request('/api/plan/recompute','POST',{basePlanReceipt:plan.planReceipt,addAvoid:['TEST-B']});
  const revised = await request('/api/plan/adopt','POST',{proposalToken:preview.proposalToken});
  assert.equal(revised.after.activities.some(a=>a.attractionId==='TEST-B'), false);
  const second = await request('/api/trips/save','POST',{planReceipt:revised.planReceipt,expectedVersionNo:first.versionNo});
  assert.equal(second.versionNo, 2);
  const latest = await request('/api/trips/latest');
  assert.equal(latest.version.versionId, second.versionId);
  assert.deepEqual(latest.version.confirmedPrefSnapshot.avoidVisit, ['TEST-B']);
});

