// 边界探针：无解（硬约束不静默放宽 + 冲突说明 + 调整建议）与跨用户越权
const B = 'http://127.0.0.1:3000';
async function call(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(B + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await res.text(); try { return JSON.parse(t); } catch { return { _raw: t, _s: res.status }; }
}
async function newUser(tag) {
  const acc = `${tag}_${Date.now()}_${Math.floor(Math.random() * 1e4)}`;
  const reg = await call('POST', '/api/auth/register', { account: acc, password: 'pass1234', nickname: tag });
  return reg.data.token;
}

console.log('===== A) 无解：极短时长 + 两处必去（硬约束不得静默放宽） =====');
const tA = await newUser('infea');
for (const [f, v] of Object.entries({
  tripDate: '2026-10-11', departTime: '09:00', durationLimit: 20,
  origin: '海滨泳场', destination: '野狸岛', partySize: 1,
  walkLimit: 100000, budgetAmount: 1000, budgetScope: 'PER_PERSON',
  mustVisit: ['珠海渔女', '野狸岛', '珠海大剧院（日月贝）'],
})) await call('POST', '/api/dialog/field', { field: f, value: v }, tA);
await call('POST', '/api/condition/confirm', {}, tA);
const gA = await call('POST', '/api/plan/generate', {}, tA);
console.log(`generate: code=${gA.code} message=${gA.message} status=${gA.data?.status}`);
console.log(`  validation.passed=${gA.data?.validation?.passed}`);
console.log(`  violations=${JSON.stringify((gA.data?.validation?.violations ?? []).map(v => ({ code: v.code, msg: v.message })))}`);
console.log(`  warnings=${JSON.stringify(gA.data?.warnings)}`);
console.log(`  adjustments=${JSON.stringify(gA.data?.adjustments)}`);
console.log(`  save(无解应被拒): `);
const sA = await call('POST', '/api/trips/save', {}, tA);
console.log(`    code=${sA.code} message=${sA.message}`);

console.log('\n===== B) 跨用户越权读取（期望 code=1003） =====');
const tU1 = await newUser('u1');
for (const [f, v] of Object.entries({
  tripDate: '2026-10-11', departTime: '09:00', durationLimit: 360, origin: '海滨泳场', destination: '野狸岛',
  partySize: 2, walkLimit: 6000, budgetAmount: 100, budgetScope: 'PER_PERSON', mustVisit: ['珠海渔女'],
})) await call('POST', '/api/dialog/field', { field: f, value: v }, tU1);
await call('POST', '/api/condition/confirm', {}, tU1);
const s1 = await call('POST', '/api/trips/save', {}, tU1);
const vid = s1.data?.versionId;
console.log(`u1 保存: code=${s1.code} versionNo=${s1.data?.versionNo} versionId=${vid}`);
const tU2 = await newUser('u2');
const read = await call('GET', `/api/trips/${vid}`, undefined, tU2);
console.log(`u2 读取 u1 的版本: HTTP=${read.status} code=${read.code} message=${read.message}`);

console.log('\n===== C) 冲突条件确认（必去∩不去，期望 2002） =====');
const tC = await newUser('conf');
for (const [f, v] of Object.entries({
  tripDate: '2026-10-11', departTime: '09:00', durationLimit: 360, origin: '海滨泳场', destination: '野狸岛',
  partySize: 2, walkLimit: 6000, budgetAmount: 100, budgetScope: 'PER_PERSON',
  mustVisit: ['珠海渔女'], avoidVisit: ['珠海渔女'],
})) await call('POST', '/api/dialog/field', { field: f, value: v }, tC);
const cC = await call('POST', '/api/condition/confirm', {}, tC);
console.log(`confirm: code=${cC.code} message=${cC.message}`);
