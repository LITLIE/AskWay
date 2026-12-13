const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { harness } = require('./ui-regressions.cjs');
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../../fixtures/point-selection-location.json'), 'utf8'));
const tick = async () => { for (let n = 0; n < 12; n++) await Promise.resolve(); };
function setup() {
  assert.equal(fs.existsSync(path.join(__dirname, '../src/features/condition/place-search-state.ts')), true, 'production search consistency controller required');
  const { PlaceSearchController, searchMessage } = harness('src/features/condition/place-search-state.ts').exports;
  const { RouteStopEditSession } = harness('src/features/condition/route-stop-selection.ts').exports;
  const session = new RouteStopEditSession({ prefId: 'p', routeStops: fixture.stops }, 'scope-a');
  let now = 0, next = 0; const timers = new Map(), calls = [], states = [];
  const controller = new PlaceSearchController({ session, onState: state => states.push(state),
    schedule: (callback, delay) => { timers.set(++next, { callback, at: now + delay }); return next; },
    clear: id => timers.delete(id),
    search: (query, signal) => new Promise((resolve, reject) => calls.push({ query, signal, resolve, reject })) });
  const advance = async millis => { now += millis; for (const [id, item] of [...timers]) if (item.at <= now) { timers.delete(id); item.callback(); } await tick(); };
  return { controller, session, timers, calls, states, advance, searchMessage };
}
const result = (name, searchStatus = 'ONLINE', reasonCode) => ({ total: name ? 1 : 0,
  items: name ? [{ id: 'synthetic-provider', name, coord: { lat: 22.2, lng: 113.5 }, source: 'amap' }] : [], searchStatus, ...(reasonCode ? { reasonCode } : {}) });
const cases = [
  ['remount resumes searching but disposed lifecycle callbacks cannot replace the new query', async () => {
    const h=setup(); h.controller.input('旧'); await h.advance(300); h.controller.dispose(); h.controller.activate();
    h.controller.input('新'); await h.advance(300); h.calls[1].resolve(result('新')); await tick(); h.calls[0].resolve(result('旧')); await tick();
    assert.equal(h.controller.state.result.items[0].name,'新');
  }],
  ['Chinese composition and empty keywords do not send a query', async () => {
    const h = setup(); h.controller.compositionStart(); h.controller.input('珠'); await h.advance(1000); assert.equal(h.calls.length, 0);
    h.controller.compositionEnd('珠海'); await h.advance(299); assert.equal(h.calls.length, 0); await h.advance(1); assert.equal(h.calls.length, 1);
    h.controller.input('  '); await h.advance(1000); assert.equal(h.calls.length, 1); assert.equal(h.calls[0].signal.aborted, true);
  }],
  ['300ms debounce cancels previous timer and submits only final text', async () => {
    const h = setup(); h.controller.input('野'); await h.advance(200); h.controller.input('野狸岛'); await h.advance(299);
    assert.equal(h.calls.length, 0); await h.advance(1); assert.equal(h.calls[0].query, '野狸岛'); assert.equal(h.timers.size, 0);
  }],
  ['newer response wins even if cancelled older response arrives last', async () => {
    const h = setup(); h.controller.input('第一'); await h.advance(300); h.controller.input('第二'); await h.advance(300);
    assert.equal(h.calls[0].signal.aborted, true); h.calls[1].resolve(result('第二结果')); await tick(); h.calls[0].resolve(result('第一结果')); await tick();
    assert.equal(h.controller.state.result.items[0].name, '第二结果');
  }],
  ['same word in repeated queries is still bound to a fresh sequence', async () => {
    const h = setup(); h.controller.input('同词'); await h.advance(300); h.controller.input('同词'); await h.advance(300);
    h.calls[1].resolve(result('新')); await tick(); h.calls[0].resolve(result('旧')); await tick(); assert.equal(h.controller.state.result.items[0].name, '新');
  }],
  ['target switch, reorder and target deletion invalidate pending results', async () => {
    for (const mutate of [s => s.selectTarget('g2-d'), s => s.move('g2-w2', 'g2-w1'), s => { s.selectTarget('g2-w1'); s.remove('g2-w1'); }]) {
      const h = setup(); h.controller.input('旧'); await h.advance(300); mutate(h.session); h.calls[0].resolve(result('旧')); await tick();
      assert.equal(h.controller.state.result, null);
    }
  }],
  ['dispose aborts pending I/O, clears memory and suppresses late callbacks', async () => {
    const h = setup(); h.controller.input('旧'); await h.advance(300); const count = h.states.length;
    h.controller.dispose(); h.calls[0].resolve(result('旧')); await tick(); assert.equal(h.states.length, count); assert.equal(h.controller.state.result, null);
  }],
  ['explicit search is immediate but cannot submit unfinished composition', async () => {
    const h = setup(); h.controller.input('地点'); h.controller.searchNow(); await tick(); assert.equal(h.calls.length, 1);
    h.controller.compositionStart(); h.controller.input('未提交'); h.controller.searchNow(); await tick(); assert.equal(h.calls.length, 1);
  }],
  ['normal online empty, local fallback, unconfigured and quota remain distinguishable', async () => {
    const h = setup();
    const messages = ['没有找到', '自有地点库', '未配置', '限流'];
    for (const [index, response] of [result(''), result('库内', 'LOCAL'), result('', 'DEGRADED', 'UNCONFIGURED'), result('回退', 'DEGRADED', 'RATE_LIMITED')].entries()) {
      h.controller.input(`测试${index}`); await h.advance(300); h.calls[index].resolve(response); await tick();
      assert.match(h.searchMessage(h.controller.state), new RegExp(messages[index]));
    }
  }],
  ['network and metered errors clear current results and show retryable failure', async () => {
    const h = setup(); h.controller.input('测试'); await h.advance(300); h.calls[0].reject(new Error('private-network-details')); await tick();
    assert.equal(h.controller.state.phase, 'ERROR'); assert.equal(h.controller.state.result, null); assert.match(h.searchMessage(h.controller.state), /失败/);
    assert.equal(h.searchMessage(h.controller.state).includes('private-network-details'), false);
    h.controller.input('测试'); await h.advance(300); h.calls[1].reject({ code: 1005 }); await tick(); assert.match(h.searchMessage(h.controller.state), /限流/);
  }]
];
(async () => { let failed = 0; for (const [name, run] of cases) { try { await run(); process.stdout.write(`PASS ${name}\n`); } catch (error) { failed++; process.stdout.write(`FAIL ${name}: ${error.message}\n`); } } process.stdout.write(`${cases.length - failed}/${cases.length} passed; ${failed} failed; 0 skipped\n`); process.exitCode = failed ? 1 : 0; })();
