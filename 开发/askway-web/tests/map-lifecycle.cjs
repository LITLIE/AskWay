/** Real AmapMap effect with an in-memory SDK boundary; never loads scripts or contacts AMap. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const ts = require(path.join(root, 'node_modules/typescript'));
const file = path.join(root, 'src/features/map/AmapMap.tsx');
const source = fs.readFileSync(file, 'utf8').replace(/import\.meta\.env/g, '({VITE_AMAP_JS_KEY:"synthetic-key"})');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
async function setup(pending = false, initial = {}) {
  const refs = [], effects = [], timers = new Map(), listeners = new Set(), errors = [], markers = [];
  let destroyed = 0, created = 0, fitViews = 0, timerId = 0, rejectLoad, refCursor = 0, effectCursor = 0;
  let scheduled = [];
  const sdk = { Map: class { constructor() { created++; } add() {} setFitView() { fitViews++; } on() {} off() {} destroy() { destroyed++; } }, Marker: class { constructor(options) { this.options = options; this.handlers = {}; markers.push(this); } on(type, callback) { this.handlers[type] = callback; } }, Pixel: class {}, Polyline: class {} };
  const loader = { load: () => pending ? new Promise((_resolve, reject) => { rejectLoad = reject; }) : Promise.resolve(sdk) };
  const module = { exports: {} };
  const jsx = (type, props) => ({ type, props });
  vm.runInNewContext(compiled, { exports: module.exports, module, require(name) {
    if (name === 'react') return {
      useRef: initial => { const index = refCursor++; return refs[index] ?? (refs[index] = { current: initial }); },
      useState: initial => [initial, () => {}],
      useEffect(effect, deps) { const index = effectCursor++, old = effects[index]; if (!old || deps.some((value, i) => !Object.is(value, old.deps[i]))) scheduled.push(() => { old?.cleanup?.(); effects[index] = { deps, cleanup: effect() }; }); },
    };
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === '@mui/material') return new Proxy({}, { get: (_o, key) => key });
    if (name === '@amap/amap-jsapi-loader') return { default: loader };
    if (name === './types') return { pointLabel: point => String(point.seq) };
    throw new Error(name);
  }, window: { addEventListener: (type, fn) => { if (type === 'error') listeners.add(fn); }, removeEventListener: (type, fn) => { if (type === 'error') listeners.delete(fn); } }, document: { createElement: () => ({ style: {}, textContent: '' }) }, setTimeout: fn => { timers.set(++timerId, fn); return timerId; }, clearTimeout: id => timers.delete(id), Promise, Error }, { filename: file });
  let props = { points: [], onFail: reason => errors.push(reason), ...initial };
  const rerender = async update => {
    props = { ...props, ...update }; refCursor = 0; effectCursor = 0; scheduled = [];
    module.exports.default(props); refs[0].current ??= {};
    scheduled.forEach(commit => commit());
    for (let n = 0; n < 8; n++) await Promise.resolve();
  };
  await rerender({});
  const cleanup = () => effects.forEach(effect => effect.cleanup?.());
  return { timers, listeners, errors, markers, rerender, cleanup, reject: () => rejectLoad(new Error('late load rejection')), destroyed: () => destroyed, created: () => created, fitViews: () => fitViews };
}
const cases = [
  ['selection highlights markers without rebuilding or fitting the map again', async () => {
    const points = [{ id: 'a', seq: 1, role: 'attraction', name: 'A', lat: 22.2, lng: 113.5 }, { id: 'b', seq: 2, role: 'attraction', name: 'B', lat: 22.3, lng: 113.6 }];
    const h = await setup(false, { points, selectedId: 'a', onSelect() {} });
    await h.rerender({ selectedId: 'b' });
    assert.equal(h.created(), 1); assert.equal(h.destroyed(), 0); assert.equal(h.fitViews(), 1);
    assert.equal(h.markers[0].options.content.style.background, '#0b6e99');
    assert.equal(h.markers[1].options.content.style.background, '#d77713'); h.cleanup();
  }],
  ['marker uses the latest selection callback without recreating the map', async () => {
    let oldCalls = 0, latest;
    const h = await setup(false, { points: [{ id: 'a', seq: 1, role: 'attraction', name: 'A', lat: 22.2, lng: 113.5 }], onSelect() { oldCalls++; } });
    await h.rerender({ onSelect(id) { latest = id; } });
    assert.equal(h.created(), 1); h.markers[0].handlers.click();
    assert.equal(oldCalls, 0); assert.equal(latest, 'a'); h.cleanup();
  }],
  ['successful map load clears its loading deadline', async () => { const h = await setup(); assert.equal(h.timers.size, 0); h.cleanup(); }],
  ['map unmount removes the exact error listener and destroys the map', async () => { const h = await setup(); assert.equal(h.listeners.size, 1); h.cleanup(); assert.equal(h.listeners.size, 0); assert.equal(h.destroyed(), 1); }],
  ['late loader rejection after unmount cannot set fallback state', async () => { const h = await setup(true); h.cleanup(); h.reject(); for (let n = 0; n < 8; n++) await Promise.resolve(); assert.equal(h.errors.length, 0); assert.equal(h.timers.size, 0); }],
];
(async () => { let failed = 0; for (const [name, test] of cases) { try { await test(); process.stdout.write('PASS ' + name + '\n'); } catch (e) { failed++; process.stdout.write('FAIL ' + name + ': ' + e.message + '\n'); } } process.stdout.write(`${cases.length - failed}/${cases.length} passed\n`); process.exitCode = failed ? 1 : 0; })();
