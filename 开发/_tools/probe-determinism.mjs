// 规划确定性探针：同一用户同一条件连续生成 4 次，比较景点序列
const B = 'http://127.0.0.1:3000';
async function call(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(B + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await res.text(); try { return JSON.parse(t); } catch { return { _raw: t, _s: res.status }; }
}
const acc = 'det_' + Date.now();
const reg = await call('POST', '/api/auth/register', { account: acc, password: 'pass1234', nickname: 'det' });
const token = reg.data.token;
await call('POST', '/api/dialog/message', { text: '我想2026-10-11上午9点从海滨泳场出发去野狸岛，玩6个小时，必须去珠海渔女和珠海大剧院，步行不超过6000米，预算100元每人，2个人' }, token);
for (const [f, v] of Object.entries({ tripDate: '2026-10-11', departTime: '09:00', durationLimit: 360, origin: '海滨泳场', destination: '野狸岛', partySize: 2, walkLimit: 6000, budgetAmount: 100, budgetScope: 'PER_PERSON', mustVisit: ['珠海渔女', '珠海大剧院（日月贝）'] })) {
  await call('POST', '/api/dialog/field', { field: f, value: v }, token);
}
await call('POST', '/api/condition/confirm', {}, token);
for (let i = 1; i <= 4; i++) {
  const g = await call('POST', '/api/plan/generate', {}, token);
  const acts = g.data?.activities ?? [];
  console.log(`#${i} code=${g.code} status=${g.data?.status} spots=${acts.length}: ` + acts.map(a => `${a.attractionName}(${a.legMode},${a.legSource},${a.legRouteTime}s)`).join(' | '));
}

console.log('\n--- 重算探针（addAvoid=爱情邮局） ---');
for (let i = 1; i <= 2; i++) {
  const rc = await call('POST', '/api/plan/recompute', { addAvoid: ['爱情邮局（城市客厅）'] }, token);
  const b = rc.data?.before?.activities ?? [];
  const a = rc.data?.after?.activities ?? [];
  console.log(`run${i} code=${rc.code} changes=${JSON.stringify(rc.data?.changes)}`);
  console.log(`  before: ` + b.map(x => x.attractionName).join(' | '));
  console.log(`  after : ` + a.map(x => x.attractionName).join(' | '));
}
