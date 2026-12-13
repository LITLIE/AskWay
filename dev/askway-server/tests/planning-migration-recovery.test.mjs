import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const workspace = fileURLToPath(new URL('../../../../', import.meta.url));
const scratch = resolve(workspace, '.agent_tmp/askway-commercial/migration-recovery');
mkdirSync(scratch, { recursive: true });
const runDir = mkdtempSync(resolve(scratch, 'run-'));
Object.assign(process.env, {
  DB_PATH: resolve(runDir, 'recovery.db'), MAP_PROVIDER: 'local', AMAP_WEB_KEY: '',
  LLM_API_KEY: '', LLM_BASE_URL: '', LLM_MODEL: '', LLM_FALLBACK_MODELS: '',
  JWT_SECRET: 'migration-recovery-test-only-secret', NODE_ENV: 'test', LOG_LEVEL: 'silent',
  TEMP: runDir, TMP: runDir, NODE_DISABLE_COMPILE_CACHE: '1',
});
const raw = new Database(process.env.DB_PATH);
raw.exec(readFileSync(new URL('../src/db/schema.sql', import.meta.url), 'utf8'));
raw.prepare('INSERT INTO USER VALUES (?,?,?,?,?,?,?)')
  .run('legacy-recovery', 'legacy-recovery', 'hash', 'salt', '旧用户', '2026-01-01', '2026-01-01');
raw.prepare(`INSERT INTO TRIP_VERSION
  (version_id,user_id,version_no,status,summary,confirmed_pref_snapshot,created_at,updated_at)
  VALUES (?,?,?,'CONFIRMED','{}','{}',?,?)`)
  .run('legacy-recovery-v1', 'legacy-recovery', 1, '2026-01-01', '2026-01-01');
raw.exec(`CREATE TRIGGER fail_journey_migration BEFORE INSERT ON JOURNEY_GROUP
  BEGIN SELECT RAISE(ABORT, 'synthetic migration failure'); END`);
const database = await import('../dist/db/index.js');
after(() => {
  database.closeDatabase();
  raw.close();
  rmSync(runDir, { recursive: true, force: true });
});

test('failed journey migration never publishes a ready connection and retries atomically after SQLite recovery', () => {
  assert.throws(() => database.getDb(), /synthetic migration failure/);
  assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM JOURNEY_GROUP').get().n, 0);
  assert.equal(raw.prepare('SELECT journey_id FROM TRIP_VERSION').get().journey_id, null);
  assert.equal(raw.prepare("SELECT COUNT(*) AS n FROM DATA_MIGRATION WHERE migration_id='planning-journeys-v1'").get().n, 0);
  // A second caller must still see the migration error, never an uninitialized connection.
  assert.throws(() => database.getDb(), /synthetic migration failure/);
  raw.exec('DROP TRIGGER fail_journey_migration');
  const ready = database.getDb();
  assert.equal(ready.pragma('user_version', { simple: true }), 4);
  assert.deepEqual(ready.prepare('SELECT journey_id,title FROM JOURNEY_GROUP').all(), [
    { journey_id: 'J-history-legacy-recovery', title: '历史行程' },
  ]);
  assert.equal(ready.prepare('SELECT journey_id FROM TRIP_VERSION').get().journey_id, 'J-history-legacy-recovery');
  assert.equal(ready.prepare("SELECT COUNT(*) AS n FROM DATA_MIGRATION WHERE migration_id='planning-journeys-v1'").get().n, 1);
  database.closeDatabase();
  assert.equal(database.getDb().prepare('SELECT COUNT(*) AS n FROM JOURNEY_GROUP').get().n, 1);
});
