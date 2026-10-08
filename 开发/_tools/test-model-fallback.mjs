/**
 * _tools/test-model-fallback.mjs —— 模型降级链 + 熔断器实测
 *
 * 场景：LLM_MODEL=longcat-2.5（实测超时）→ LLM_FALLBACK_MODELS=auto（可用）。
 * 连续发起多次 dialog 请求：
 *   - 观测每次耗时（前几次应约 = 单次超时 + auto 延迟）；
 *   - 观测 source / modelUsed（应为模型路径，而非 rules）；
 *   - 达到熔断阈值后，后续请求应跳过 longcat-2.5 → 明显变快；
 *   - 每次打印 /api/health 的熔断快照。
 *
 * 运行：cd askway-server && npx tsx ../_tools/test-model-fallback.mjs
 */

const B = 'http://127.0.0.1:3000';
const INPUT = '我这周六上午9点出发，和女朋友在珠海情侣路玩6个小时，预算200块，必须去珠海渔女和日月贝，不想去博物馆，走路别太多';
const ROUNDS = Number(process.env.ROUNDS ?? 4);

async function call(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(B + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const t = await res.text();
  try { return JSON.parse(t); } catch { return { _raw: t, _s: res.status }; }
}

async function breakers() {
  const h = await call('GET', '/api/health');
  return (h.data?.modelBreakers ?? []).map(
    (b) => `${b.model}${b.isPrimary ? '*' : ''}:fail=${b.failures}${b.cooling ? `,cooling=${Math.round(b.cooldownRemainingMs / 1000)}s` : ''}`
  ).join(' | ');
}

const acc = `mfb_${Date.now()}`;
const reg = await call('POST', '/api/auth/register', { account: acc, password: 'pass1234', nickname: 'mfb' });
const token = reg.data?.token;
if (!token) { console.error('注册失败：', JSON.stringify(reg)); process.exit(1); }
console.log(`用户：${acc}\n输入：${INPUT}\n`);

for (let i = 1; i <= ROUNDS; i += 1) {
  const t0 = Date.now();
  const r = await call('POST', '/api/dialog/message', { text: INPUT }, token);
  const ms = Date.now() - t0;
  const p = r.data?.preference ?? {};
  console.log(`—— 第 ${i} 次 ——`);
  console.log(`  code=${r.code} 耗时=${ms}ms  source=${r.data?.source}  modelUsed=${r.data?.modelUsed ?? '(none)'}`);
  console.log(`  抽取：tripDate=${p.tripDate} party=${p.partySize} budget=${p.budgetAmount}/${p.budgetScope} walk=${p.walkLimit} must=${JSON.stringify(p.mustVisit)} avoid=${JSON.stringify(p.avoidVisit)}`);
  console.log(`  missing=${JSON.stringify(r.data?.missing)}`);
  console.log(`  熔断：${await breakers()}\n`);
}

console.log('完成。');
