const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { harness } = require('./ui-regressions.cjs');
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, '../../fixtures/point-selection-location.json'), 'utf8'));
const cases = [];
function production() {
  assert.equal(fs.existsSync(path.join(__dirname, '../src/features/map/location-state.ts')), true, 'production display/precise/follow policies required');
  return harness('src/features/map/location-state.ts').exports;
}
for (const sample of fixture.locations) cases.push([`shared location ${sample.id}: coarse display and exact-selection gates differ`, () => {
  const { LocationDisplayGate, canSelectLocation } = production(), fix = { ...sample.fix, system: 'GCJ02' };
  assert.equal(new LocationDisplayGate().evaluate(fix, sample.nowElapsedMillis).accepted, sample.display);
  assert.equal(canSelectLocation(fix, sample.nowElapsedMillis), sample.preciseWithFine);
}]);
for (const coordinate of fixture.coordinates) cases.push([`shared coordinate ${coordinate.id} is converted once`, () => {
  assert.equal(fs.existsSync(path.join(__dirname, '../src/utils/coordinates.ts')), true, 'browser conversion boundary required');
  const actual = harness('src/utils/coordinates.ts').exports.toGcj02(coordinate.input);
  assert.ok(Math.abs(actual.lat - coordinate.expected.lat) <= 1e-9); assert.ok(Math.abs(actual.lng - coordinate.expected.lng) <= 1e-9);
  assert.equal(actual.system, coordinate.expected.system);
}]);
cases.push(
  ['native duplicate and backwards timestamps stay rejected despite wall/performance rounding drift', async () => {
    const {ForegroundLocationSession}=production();let wall=1000000,elapsed=100000.1,success;const states=[];
    const controller=new ForegroundLocationSession({scopeKey:'scope',secure:true,supported:true,nowElapsed:()=>elapsed,nowWall:()=>wall,
      permission:async()=> 'granted',watch:callback=>{success=callback;return 1;},clear(){},onState:state=>states.push(state)});
    controller.setVisible(true);controller.request();await tick();success({timestamp:1000000,coords:{latitude:22.27,longitude:113.57,accuracy:20}});
    const first=controller.state.fix;wall=1000100;elapsed=100100.6;
    success({timestamp:1000000,coords:{latitude:22.28,longitude:113.58,accuracy:20}});assert.ok(controller.state.fix===first,'Duplicate native sample must retain prior accepted position');
    success({timestamp:999999,coords:{latitude:22.28,longitude:113.58,accuracy:20}});assert.ok(controller.state.fix===first,'Backward native sample must retain prior accepted position');controller.close();
  }],
  ['temporary native location errors keep one foreground watch and accept the next valid fix', async () => {
    for (const code of [2,3]) {
      const h=stream(); h.controller.setVisible(true);h.controller.request();await tick();
      h.watches[0].success({timestamp:999999,coords:{latitude:22.27,longitude:113.57,accuracy:300}});
      h.watches[0].failure({code});assert.equal(h.clears(),0);assert.equal(h.controller.state.fix,null);assert.match(h.controller.state.message,/手动/);
      h.watches[0].success({timestamp:1000000,coords:{latitude:22.27,longitude:113.57,accuracy:20}});
      assert.ok(h.controller.currentFix(true));h.controller.request();await tick();assert.equal(h.watches.length,1);h.controller.close();assert.equal(h.clears(),1);
    }
  }],
  ['duplicate, backward, future, invalid coordinates and nonpositive accuracy are rejected', () => {
    const { LocationDisplayGate } = production(), gate = new LocationDisplayGate(), fix = { lat: 22.2, lng: 113.5, accuracyMeters: 20, elapsedMillis: 99999 };
    assert.equal(gate.evaluate(fix, 100000).accepted, true); assert.equal(gate.evaluate(fix, 100000).accepted, false);
    assert.equal(gate.evaluate({ ...fix, elapsedMillis: 99998 }, 100000).accepted, false);
    for (const bad of [{ lat: NaN }, { lng: Infinity }, { lat: 91 }, { accuracyMeters: NaN }, { accuracyMeters: -1 }, { elapsedMillis: Infinity }]) assert.equal(new LocationDisplayGate().evaluate({ ...fix, ...bad }, 100000).accepted, false);
  }],
  ['camera follows only by explicit enablement; program updates do not cancel and hidden does not move', () => {
    const { MapFollowState } = production(), s = new MapFollowState(); assert.equal(s.following, false);
    assert.equal(s.recenter(true), true); assert.equal(s.following, false); assert.equal(s.onFix(true), false);
    assert.equal(s.toggle(true), true); assert.equal(s.onFix(true), true); s.programCamera(); assert.equal(s.following, true);
    s.userGesture(); assert.equal(s.following, false); s.toggle(true); s.overview(); assert.equal(s.following, false);
    s.toggle(true); s.pickMode(); assert.equal(s.following, false); s.toggle(true); s.setVisible(false); assert.equal(s.onFix(true), false);
    s.setVisible(true); assert.equal(s.following, false); assert.equal(s.recenter(false), false);
  }]
);
const tick = async () => { for (let n = 0; n < 12; n++) await Promise.resolve(); };
function stream({ secure = true, supported = true, denied = false, deferredPermission = false } = {}) {
  const { ForegroundLocationSession } = production(); let clock = 100000, clears = 0, permissionRelease;
  const watches = [], states = [];
  const controller = new ForegroundLocationSession({ scopeKey: 'scope-a', secure, supported, nowElapsed: () => clock, nowWall: () => 1000000,
    permission: () => deferredPermission ? new Promise(yes => { permissionRelease = yes; }) : Promise.resolve(denied ? 'denied' : 'granted'),
    watch: (success, failure) => { watches.push({ success, failure }); return watches.length; }, clear: () => { clears++; }, onState: state => states.push(state) });
  return { controller, watches, states, clears: () => clears, advance: millis => { clock += millis; controller.refresh(); }, releasePermission: value => permissionRelease(value) };
}
cases.push(
  ['visible request starts exactly one watch and hidden late callback is ignored', async () => {
    const h = stream(); h.controller.setVisible(true); assert.equal(h.watches.length, 0); h.controller.request(); h.controller.request(); await tick(); assert.equal(h.watches.length, 1);
    h.watches[0].success({ timestamp: 999999, coords: { latitude: 22.27, longitude: 113.57, accuracy: 300 } });
    assert.equal(h.controller.state.fix.accuracyMeters, 300); assert.equal(h.controller.currentFix(true), null);
    const length = h.states.length; h.controller.setVisible(false); assert.equal(h.clears(), 1); const afterHide = h.states.length;
    h.watches[0].success({ timestamp: 1000000, coords: { latitude: 22.27, longitude: 113.57, accuracy: 20 } }); assert.equal(h.states.length, afterHide); assert.ok(afterHide >= length);
    h.controller.setVisible(true); await tick(); assert.equal(h.watches.length, 2); h.controller.close(); assert.equal(h.clears(), 2);
  }],
  ['fresh exact snapshot expires without another position event and can no longer set a point', async () => {
    const h = stream(); h.controller.setVisible(true); h.controller.request(); await tick();
    h.watches[0].success({ timestamp: 999999, coords: { latitude: 22.27, longitude: 113.57, accuracy: 20 } });
    const fix = h.controller.currentFix(true); assert.ok(fix); assert.equal(fix.system, 'GCJ02'); h.advance(30000); assert.equal(h.controller.currentFix(true), null); assert.equal(h.controller.state.fix, null);
  }],
  ['late permission result after close never creates a watch or changes another scope', async () => {
    const h = stream({ deferredPermission: true }); h.controller.setVisible(true); h.controller.request(); h.controller.close(); h.releasePermission('granted'); await tick(); assert.equal(h.watches.length, 0);
  }],
  ['unsupported, insecure and denied states preserve manual actions without starting a watch', async () => {
    for (const options of [{ supported: false }, { secure: false }, { denied: true }]) {
      const h = stream(options); h.controller.setVisible(true); h.controller.request(); await tick(); assert.equal(h.watches.length, 0); assert.match(h.controller.state.message, /手动/);
    }
  }],
  ['browser timeout/denial stops watching and preserves manual fallback', async () => {
    const h = stream(); h.controller.setVisible(true); h.controller.request(); await tick(); h.watches[0].failure({ code: 1, message: 'private diagnostic' });
    assert.equal(h.clears(), 1); assert.match(h.controller.state.message, /拒绝.*手动/); assert.equal(h.controller.state.message.includes('private diagnostic'), false);
  }]
);
(async () => { let failed = 0; for (const [name, run] of cases) { try { await run(); process.stdout.write(`PASS ${name}\n`); } catch (error) { failed++; process.stdout.write(`FAIL ${name}: ${error.message}\n`); } } process.stdout.write(`${cases.length - failed}/${cases.length} passed; ${failed} failed; 0 skipped\n`); process.exitCode = failed ? 1 : 0; })();
