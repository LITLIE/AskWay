import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {test} from 'node:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('health reports the effective map provider when amap has no key', () => {
  const dir = mkdtempSync(join(tmpdir(), 'askway-health-'));
  const appUrl = new URL('../dist/app.js', import.meta.url).href;
  const script = `const {createApp}=await import(${JSON.stringify(appUrl)});
const s=createApp().listen(0,'127.0.0.1');await new Promise(r=>s.once('listening',r));
const body=await (await fetch('http://127.0.0.1:'+s.address().port+'/api/health')).json();
s.close();console.log(JSON.stringify(body.data));process.exit(0);`;
  try {
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8',
      env: {...process.env, NODE_ENV: 'test', MAP_PROVIDER: 'amap', AMAP_WEB_KEY: '', LLM_API_KEY: '',
        DB_PATH: join(dir, 'test.db'), JWT_SECRET: 'health-test-secret-0123456789abcdef'},
    });
    assert.equal(child.status, 0, child.stderr);
    // Child stdout also contains pino request logs; pick the printed health payload.
    const lines = child.stdout.trim().split('\n').filter(Boolean);
    const payload = lines.map(line => { try { return JSON.parse(line); } catch { return null; } })
      .find(obj => obj && typeof obj.mapProvider === 'string' && obj.service === 'askway-server');
    assert.ok(payload, child.stdout);
    assert.equal(payload.mapProvider, 'local');
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});
