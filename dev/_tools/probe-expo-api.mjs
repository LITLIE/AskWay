const B = 'http://127.0.0.1:3000';
async function call(method, path, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;
  const r = await fetch(B + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  try { return JSON.parse(t); } catch { return { _raw: t, _s: r.status }; }
}
const INPUT = '这周日上午10点，一家三口去珠海情侣路玩5小时，总共300块，想去世博馆和日月贝，不想走太多路';

async function newUser(tag) {
  const reg = await call('POST', '/api/auth/register', { account: `${tag}_${Date.now()}_${Math.floor(Math.random()*1e4)}`, password: 'pass1234', nickname: tag });
  return reg.data.token;
}

console.log('===== A) 全新用户（无历史状态）=====');
{
  const t = await newUser('fresh');
  const r = await call('POST', '/api/dialog/message', { text: INPUT }, t);
  console.log('source=', r.data.source, ' modelUsed=', r.data.modelUsed);
  console.log('mustVisit=', JSON.stringify(r.data.preference.mustVisit), ' avoidVisit=', JSON.stringify(r.data.preference.avoidVisit));
  console.log('unmatched=', JSON.stringify(r.data.unmatched));
  console.log('messages=', JSON.stringify(r.data.messages, null, 0));
}

console.log('\n===== B) 复用用户：先加「珠海渔女」，再发同一条（验证跨轮累积，非幻觉）=====');
{
  const t = await newUser('reuse');
  await call('POST', '/api/dialog/message', { text: '必须去珠海渔女' }, t);
  const r = await call('POST', '/api/dialog/message', { text: INPUT }, t);
  console.log('source=', r.data.source, ' modelUsed=', r.data.modelUsed);
  console.log('mustVisit=', JSON.stringify(r.data.preference.mustVisit), '  ← ZS-001 来自上一轮「必须去珠海渔女」的累积');
  console.log('unmatched=', JSON.stringify(r.data.unmatched));
}
