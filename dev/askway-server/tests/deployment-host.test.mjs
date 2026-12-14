import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const serverRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const configProbe = 'import { appConfig } from "./dist/config.js"; process.stdout.write(JSON.stringify({host:appConfig.host,nodeEnv:appConfig.nodeEnv}));';

function loadHost(nodeEnv, host = '') {
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', configProbe], {
    cwd: serverRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      NODE_ENV: nodeEnv,
      HOST: host,
      JWT_SECRET: 'deployment-host-verification-secret-at-least-32-bytes',
      TRUSTED_PROXY_IPS: '',
      MAP_PROVIDER: 'local',
    },
    windowsHide: true,
  });
  return JSON.parse(output);
}

test('production binds to loopback by default while development keeps LAN access', () => {
  assert.deepEqual(loadHost('production'), { host: '127.0.0.1', nodeEnv: 'production' });
  assert.deepEqual(loadHost('development'), { host: '0.0.0.0', nodeEnv: 'development' });
  assert.deepEqual(loadHost('production', '127.0.0.2'), { host: '127.0.0.2', nodeEnv: 'production' });
});

