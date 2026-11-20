import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const workspace = fileURLToPath(new URL('../../../../', import.meta.url));
const parent = resolve(workspace, '.agent_tmp/askway-g2/poi-status');
mkdirSync(parent, { recursive: true });
const run = mkdtempSync(resolve(parent, 'run-'));
Object.assign(process.env, { DB_PATH: resolve(run, 'isolated.db'), TEMP: run, TMP: run,
  MAP_PROVIDER: 'local', AMAP_WEB_KEY: '', LLM_API_KEY: '', NODE_ENV: 'test', LOG_LEVEL: 'silent',
  JWT_SECRET: 'g2-poi-status-disposable-only-0123456789' });
const { getDb, closeDatabase, resolveDbPath } = await import('../dist/db/index.js');
assert.equal(resolveDbPath(), process.env.DB_PATH);
const { runSeed } = await import('../dist/db/seed.js');
runSeed();
const { AmapMapProvider } = await import('../dist/modules/map/amap.js');
const { LocalMapProvider } = await import('../dist/modules/map/local.js');
const { createApp } = await import('../dist/app.js');
const { register } = await import('../dist/modules/auth/service.js');
const fixture = JSON.parse(readFileSync(new URL('../../fixtures/point-selection-location.json', import.meta.url), 'utf8'));
const realFetch = global.fetch;
const fallback = new LocalMapProvider();
const provider = (apiKey = 'synthetic-test-key', cacheTtlMs = 0) => new AmapMapProvider(fallback,
  { apiKey, baseUrl: 'https://provider.invalid', timeoutMs: 50, cacheTtlMs });
const search = (p, options) => {
  assert.equal(typeof p.poiSearchWithStatus, 'function', 'production provider must preserve search status even when empty');
  return p.poiSearchWithStatus('野狸岛', '珠海', options);
};
const mocked = async (fetcher, action) => { global.fetch = fetcher; try { return await action(); } finally { global.fetch = realFetch; } };
const online = pois => new Response(JSON.stringify({ status: '1', pois }), { status: 200 });
const server = createApp().listen(0, '127.0.0.1');
await new Promise(yes => server.once('listening', yes));
const base = `http://127.0.0.1:${server.address().port}`;
const auth = await register('g2_poi_status_test', 'synthetic-password', '合成测试');
after(async () => { global.fetch = realFetch; await new Promise(yes => server.close(yes)); closeDatabase(); rmSync(run, { recursive: true, force: true }); });

test('valid online empty result is ONLINE and does not become a fallback', async () => {
  let calls = 0;
  const result = await mocked(async url => {
    calls++; const u = new URL(url); assert.equal(u.pathname, '/v3/place/text');
    assert.equal(u.searchParams.get('city'), '珠海'); assert.equal(u.searchParams.get('citylimit'), 'true');
    return online([]);
  }, () => search(provider()));
  assert.equal(calls, 1); assert.deepEqual(result, { total: 0, items: [], searchStatus: 'ONLINE' });
});
test('selected online item remains separate from owned catalog identity', async () => {
  const result = await mocked(async () => online([{ id: 'YL', name: '合成供应商地点', location: '113.57,22.27',
    address: fixture.supplierSentinel, tel: fixture.supplierSentinel }]), () => search(provider()));
  assert.equal(result.searchStatus, 'ONLINE'); assert.equal(result.total, 1);
  assert.equal(result.items[0].source, 'amap'); assert.equal(result.items[0].id, 'YL');
  assert.equal(result.items[0].attractionId, undefined);
});
test('optional provider arrays are normalized to the existing string client contract', async () => {
  const result = await mocked(async () => online([{ id: 'synthetic', name: '合成结果', location: '113.57,22.27', type: [], address: [], tel: [], biz_ext: { rating: [], open_time: [] } }]), () => search(provider()));
  assert.equal(result.searchStatus, 'ONLINE'); assert.equal(result.items.length, 1);
  for (const field of ['id', 'name', 'type', 'address', 'tel', 'rating', 'openTime']) assert.equal(typeof result.items[0][field], 'string', `POI ${field} must match typed clients`);
});
test('malformed pois container is a parse failure rather than normal online empty results', async () => {
  for (const pois of [undefined, {}, 'invalid']) {
    const result = await mocked(async () => online(pois), () => search(provider()));
    assert.equal(result.searchStatus, 'DEGRADED'); assert.equal(result.reasonCode, 'PARSE_FAILED');
  }
});
test('unconfigured online provider explicitly preserves UNCONFIGURED even with fallback items', async () => {
  const result = await search(provider(''));
  assert.equal(result.searchStatus, 'DEGRADED'); assert.equal(result.reasonCode, 'UNCONFIGURED');
  assert.ok(result.items.length > 0); assert.equal(result.items.every(p => p.source === 'estimate'), true);
});
for (const [name, response, reason] of [
  ['network failure', () => { throw new TypeError('synthetic network failure'); }, 'NETWORK_ERROR'],
  ['timeout', () => { throw new DOMException('synthetic timeout', 'TimeoutError'); }, 'TIMEOUT'],
  ['HTTP quota', () => new Response('{}', { status: 429 }), 'RATE_LIMITED'],
  ['provider quota', () => new Response(JSON.stringify({ status: '0', infocode: '10003' })), 'RATE_LIMITED'],
  ['invalid key', () => new Response(JSON.stringify({ status: '0', infocode: '10001' })), 'INVALID_KEY'],
  ['malformed response', () => new Response('synthetic-invalid-json'), 'PARSE_FAILED'],
]) test(`${name} returns explicit degraded reason rather than normal no-results`, async () => {
  const result = await mocked(async () => response(), () => search(provider()));
  assert.equal(result.searchStatus, 'DEGRADED'); assert.equal(result.reasonCode, reason);
  assert.equal(result.total, result.items.length);
});
test('intentional LOCAL results carry actual catalog identity and GCJ02 facts', async () => {
  const result = await search(fallback);
  assert.equal(result.searchStatus, 'LOCAL'); assert.ok(result.items.length > 0);
  for (const item of result.items) {
    const owned = getDb().prepare('SELECT name,lat,lng FROM ATTRACTION WHERE attraction_id=?').get(item.attractionId);
    assert.ok(owned); assert.equal(item.name, owned.name);
    assert.deepEqual(item.coord, { lat: owned.lat, lng: owned.lng });
  }
});
test('successful empty-result LRU reuse preserves ONLINE without a second request', async () => {
  let calls = 0; const p = provider('synthetic', 60000);
  await mocked(async () => { calls++; return online([]); }, async () => {
    assert.equal((await search(p)).searchStatus, 'ONLINE'); assert.equal((await search(p)).searchStatus, 'ONLINE');
  });
  assert.equal(calls, 1); assert.equal(p.cacheStats().poi, 1);
});
test('cancelled search rejects instead of consuming fallback or returning new candidate', async () => {
  const abort = new AbortController(); abort.abort(new Error('synthetic cancelled'));
  await assert.rejects(() => search(provider(), { signal: abort.signal }), /synthetic cancelled/);
});
test('keyword endpoint retains authentication and compatible total/items with metadata', async () => {
  const payload = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ keyword: '野狸岛', region: '珠海' }) };
  assert.equal((await realFetch(`${base}/api/map/poi`, payload)).status, 401);
  const response = await realFetch(`${base}/api/map/poi`, { ...payload, headers: { ...payload.headers, authorization: `Bearer ${auth.token}` } });
  assert.equal(response.status, 200); const result = (await response.json()).data;
  assert.equal(result.searchStatus, 'LOCAL'); assert.equal(result.total, result.items.length);
  assert.ok(result.items.every(item => item.attractionId));
});
test('keyword endpoint validates bounded text and never writes search lists to conditions', async () => {
  const before = getDb().prepare('SELECT COUNT(*) n FROM PREFERENCE').get().n;
  const response = await realFetch(`${base}/api/map/poi`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${auth.token}` }, body: JSON.stringify({ keyword: 'x'.repeat(1000), region: '珠海' }) });
  assert.equal(response.status, 400); assert.equal(getDb().prepare('SELECT COUNT(*) n FROM PREFERENCE').get().n, before);
});
