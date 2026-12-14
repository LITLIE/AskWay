import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scryptSync } from 'node:crypto';

const workspace = fileURLToPath(new URL('../../../../', import.meta.url));
const scratch = resolve(workspace, '.agent_tmp/askway-upgrade/auth-hardening');
mkdirSync(scratch, { recursive: true });
const dir = mkdtempSync(resolve(scratch, 'run-'));
Object.assign(process.env, {
  DB_PATH: resolve(dir, 'auth.db'), MEDIA_PATH: resolve(dir, 'media'), NODE_ENV: 'test', MAP_PROVIDER: 'local',
  AMAP_WEB_KEY: '', LLM_API_KEY: '', AUTH_RATE_MAX: '100', AUTH_ME_RATE_MAX: '5', TRUSTED_PROXY_IPS: '',
  JWT_SECRET: 'test-auth-hardening-secret-at-least-32-bytes', TEMP: dir, TMP: dir,
});

const { createApp } = await import('../dist/app.js');
const { closeDatabase, getDb, initDatabase } = await import('../dist/db/index.js');
const { logger } = await import('../dist/shared/logger.js');
initDatabase();
const app = createApp();
const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}/api/auth`;

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDatabase();
  assert.ok(dir.startsWith(workspace));
  rmSync(dir, { recursive: true, force: true });
});

async function post(path, body) {
  const response = await fetch(base + path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

test('registration trims values, gives a generic duplicate message, and omits credentials from logs', async () => {
  const originalInfo = logger.info;
  const entries = [];
  logger.info = (...args) => entries.push(JSON.stringify(args));
  try {
    const account = 'private-duplicate-qa';
    const password = 'strong-passphrase-47';
    const first = await post('/register', { account: ` ${account} `, password, nickname: '  测试昵称  ' });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.data.user.account, account);
    assert.equal(first.body.data.user.nickname, '测试昵称');

    const duplicate = await post('/register', { account, password, nickname: '另一个昵称' });
    assert.equal(duplicate.status, 400);
    assert.equal(duplicate.body.message, '账号已存在');
    assert.doesNotMatch(JSON.stringify(duplicate.body), new RegExp(account));
    assert.doesNotMatch(entries.join('\n'), new RegExp(account));
    assert.doesNotMatch(entries.join('\n'), new RegExp(password));

    for (const body of [
      { account: '   ', password, nickname: '有效昵称' },
      { account: 'valid-account', password, nickname: '   ' },
      { account: 'valid-account', password: 'password', nickname: '有效昵称' },
      { account: 'valid-account', password: 'aaaaaaaa', nickname: '有效昵称' },
    ]) assert.equal((await post('/register', body)).status, 400);
  } finally {
    logger.info = originalInfo;
  }
});

test('accounts created with a six-character legacy password can still log in', async () => {
  const db = getDb();
  const account = 'legacy-six-qa';
  const password = 'oldpwd';
  const salt = 'legacy-password-salt';
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO USER(user_id,account,pwd_hash,pwd_salt,nickname,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?)`).run('U-legacy-six-qa', account, scryptSync(password, salt, 64).toString('hex'), salt, '旧账号', now, now);
  const response = await post('/login', { account, password });
  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.data.user.account, account);
});

test('the independently budgeted /me endpoint also limits invalid-token requests by client IP', async () => {
  const request = () => fetch(base + '/me', { headers: { authorization: 'Bearer invalid-token' } });
  for (let index = 0; index < 5; index++) assert.equal((await request()).status, 401);
  const limited = await request();
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
});
