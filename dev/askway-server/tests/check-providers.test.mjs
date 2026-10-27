/**
 * Smoke: missing-key mode of check-providers.mjs reports SKIPPED and exits 0.
 * Does not perform live network calls (forces --no-ping and clears provider keys).
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = join(root, 'scripts', 'check-providers.mjs');

test('check-providers missing-key mode exits 0 with SKIPPED (no live ping)', () => {
  const child = spawnSync(process.execPath, [script, '--no-ping'], {
    encoding: 'utf8',
    cwd: root,
    env: {
      ...process.env,
      MAP_PROVIDER: 'local',
      AMAP_WEB_KEY: '',
      LLM_API_KEY: '',
      LLM_BASE_URL: '',
      LLM_MODEL: '',
      LLM_FALLBACK_MODELS: '',
      // Avoid accidentally loading operator secrets if a real .env exists on some machines:
      // dotenv still loads .env file; override after by putting empty values in env —
      // dotenv does not override existing process.env by default, so set empties first
      // via env above. Also point away from production JWT noise (unused by script).
      NODE_ENV: 'test',
    },
  });
  assert.equal(child.status, 0, `stderr=${child.stderr}\nstdout=${child.stdout}`);
  assert.match(child.stdout, /SKIPPED/);
  assert.match(child.stdout, /Map provider/);
  assert.match(child.stdout, /Model provider/);
  assert.match(child.stdout, /300/);
  assert.doesNotMatch(child.stdout, /sk-[a-zA-Z0-9]{10,}/);
});

test('check-providers --require-keys fails when keys missing', () => {
  const child = spawnSync(process.execPath, [script, '--no-ping', '--require-keys'], {
    encoding: 'utf8',
    cwd: root,
    env: {
      ...process.env,
      MAP_PROVIDER: 'amap',
      AMAP_WEB_KEY: '',
      LLM_API_KEY: '',
      LLM_BASE_URL: '',
      LLM_MODEL: '',
      NODE_ENV: 'test',
    },
  });
  assert.equal(child.status, 1, `stderr=${child.stderr}\nstdout=${child.stdout}`);
  assert.match(child.stdout, /FAIL \(--require-keys\)/);
});
