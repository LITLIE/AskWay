// T03 端到端验证脚本（对话编排 → 规划 → 独立校验 → 版本化保存 → 乐观锁 → 重算）
// 用法： node _tools/e2e-t03.mjs
const B = 'http://127.0.0.1:3000';

async function call(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(B + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { _raw: text, _status: res.status }; }
  return { status: res.status, json };
}

function line(t) { console.log(`\n===== ${t} =====`); }

const acc = 'e2e_' + Date.now();

line('1) 注册 / 登录');
const reg = await call('POST', '/api/auth/register', { account: acc, password: 'pass1234', nickname: '端到端' });
const token = reg.json.data.token;
console.log(`register: code=${reg.json.code} token_len=${token.length}`);
const login = await call('POST', '/api/auth/login', { account: acc, password: 'pass1234' });
console.log(`login   : code=${login.json.code} token_len=${login.json.data.token.length}`);

line('2) 对话抽取条件（RulesEngine 降级，无 LLM Key）');
const dialogText = '我想2026-10-11上午9点从海滨泳场出发去野狸岛，玩6个小时，必须去珠海渔女和珠海大剧院，步行不超过6000米，预算100元每人，2个人';
const dlg = await call('POST', '/api/dialog/message', { text: dialogText }, token);
const p = dlg.json.data?.preference ?? {};
console.log(`dialog: code=${dlg.json.code} source=${dlg.json.data?.source} missing=${JSON.stringify(dlg.json.data?.missing)}`);
console.log(`  preference: origin=${p.origin} dest=${p.destination} must=${JSON.stringify(p.mustVisit)} ` +
  `duration=${p.durationLimit} walk=${p.walkLimit} budget=${p.budgetAmount} scope=${p.budgetScope} ` +
  `party=${p.partySize} depart=${p.departTime} date=${p.tripDate}`);
console.log(`  messages=${JSON.stringify(dlg.json.data?.messages)}`);

line('3) 字段级编辑补齐 + 查看条件 + 确认');
const needFields = {
  tripDate: '2026-10-11', departTime: '09:00', durationLimit: 360,
  origin: '海滨泳场', destination: '野狸岛', partySize: 2,
  walkLimit: 6000, budgetAmount: 100, budgetScope: 'PER_PERSON',
  mustVisit: ['珠海渔女', '珠海大剧院（日月贝）'],
};
for (const [field, value] of Object.entries(needFields)) {
  const r = await call('POST', '/api/dialog/field', { field, value }, token);
  if (r.json.code !== 0) console.log(`  field ${field} -> code=${r.json.code} ${r.json.message}`);
}
const condPre = await call('GET', '/api/condition', undefined, token);
console.log(`condition: status=${condPre.json.data?.status} missing=${JSON.stringify(condPre.json.data?.missing)}`);
const confirm = await call('POST', '/api/condition/confirm', {}, token);
console.log(`confirm : code=${confirm.json.code} status=${confirm.json.data?.status}`);

line('4) 生成行程（真实高德 + 估算并存）');
const gen = await call('POST', '/api/plan/generate', {}, token);
console.log(`generate: code=${gen.json.code} status=${gen.json.data?.status} passed=${gen.json.data?.validation?.passed} violations=${JSON.stringify(gen.json.data?.validation?.violations?.map(v => v.code))}`);
const acts = gen.json.data?.activities ?? [];
for (const a of acts) {
  console.log(`  #${a.seq} ${a.attractionName}  ${a.legMode} ${a.legRouteTime}s  ${a.legSource}  arrive=${a.plannedArrive}`);
}
console.log(`  summary=${JSON.stringify(gen.json.data?.summary)}  estimated=${gen.json.data?.estimated}`);

line('5) 保存 V1（携带生成活动）');
const save1 = await call('POST', '/api/trips/save', { activities: acts }, token);
console.log(`save1: code=${save1.json.code} msg=${save1.json.message} data=${JSON.stringify(save1.json.data)}`);
const v1No = save1.json.data?.versionNo;

line('6) 幂等：再次提交完全相同内容（期望 created=false）');
const save1b = await call('POST', '/api/trips/save', { activities: acts }, token);
console.log(`save1b: code=${save1b.json.code} created=${save1b.json.data?.created} versionNo=${save1b.json.data?.versionNo} (期望 created=false, versionNo=${v1No})`);

line('7) 幂等：不携带活动，服务端重新生成后保存（跨重生成去重验证）');
const save2 = await call('POST', '/api/trips/save', {}, token);
console.log(`save2: code=${save2.json.code} created=${save2.json.data?.created} versionNo=${save2.json.data?.versionNo}`);

line('8) 读取最新行程 / 版本列表');
const latest = await call('GET', '/api/trips/latest', undefined, token);
console.log(`latest: code=${latest.json.code} versionNo=${latest.json.data?.version?.versionNo} spots=${latest.json.data?.activities?.length}`);
const versionList = await call('GET', '/api/trips', undefined, token);
console.log(`list  : code=${versionList.json.code} total=${versionList.json.data?.total}`);

line('9) 乐观锁：基于错误版本号提交（期望 code=4001）');
const lock = await call('POST', '/api/trips/save', { activities: acts, expectedVersionNo: 999 }, token);
console.log(`lock: code=${lock.json.code} msg=${lock.json.message}`);

line('10) 重算：追加不去项');
const rc = await call('POST', '/api/plan/recompute', { addAvoid: ['爱情邮局（城市客厅）'] }, token);
console.log(`recompute: code=${rc.json.code} changes=${JSON.stringify(rc.json.data?.changes)}`);

line('11) 读取不存在版本（期望 code=1004）');
const nf = await call('GET', '/api/trips/V-not-exist', undefined, token);
console.log(`not-found: HTTP=${nf.status} code=${nf.json.code} msg=${nf.json.message}`);

console.log('\n===== E2E 完成 =====');
