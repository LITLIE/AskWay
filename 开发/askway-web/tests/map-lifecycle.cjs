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
async function setup(pending = false) {
  const refs = [], effects = [], timers = new Map(), listeners = new Set(), errors = [];
  let destroyed = 0, timerId = 0, rejectLoad;
  const sdk = { Map: class { add() {} setFitView() {} on() {} off() {} destroy() { destroyed++; } }, Marker: class {}, Pixel: class {}, Polyline: class {} };
  const loader = { load: () => pending ? new Promise((_resolve, reject) => { rejectLoad = reject; }) : Promise.resolve(sdk) };
  const module = { exports: {} };
  const jsx = (type, props) => ({ type, props });
  vm.runInNewContext(compiled, { exports: module.exports, module, require(name) {
    if (name === 'react') return { useRef: initial => { const ref = { current: initial }; refs.push(ref); return ref; }, useState: initial => [initial, () => {}], useEffect: effect => effects.push(effect) };
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === '@mui/material') return new Proxy({}, { get: (_o, key) => key });
    if (name === '@amap/amap-jsapi-loader') return { default: loader };
    if (name === './types') return { pointLabel: point => String(point.seq) };
    throw new Error(name);
  }, window: { addEventListener: (type, fn) => { if (type === 'error') listeners.add(fn); }, removeEventListener: (type, fn) => { if (type === 'error') listeners.delete(fn); } }, document: { createElement: () => ({ style: {}, textContent: '' }) }, setTimeout: fn => { timers.set(++timerId, fn); return timerId; }, clearTimeout: id => timers.delete(id), Promise, Error }, { filename: file });
  module.exports.default({ points: [], onFail: reason => errors.push(reason) });
  refs[0].current = {};
  const cleanup = effects[0]();
  for (let n = 0; n < 8; n++) await Promise.resolve();
  return { timers, listeners, errors, cleanup, reject: () => rejectLoad(new Error('late load rejection')), destroyed: () => destroyed };
}
const cases = [
  ['successful map load clears its loading deadline', async () => { const h = await setup(); assert.equal(h.timers.size, 0); h.cleanup(); }],
  ['map unmount removes the exact error listener and destroys the map', async () => { const h = await setup(); assert.equal(h.listeners.size, 1); h.cleanup(); assert.equal(h.listeners.size, 0); assert.equal(h.destroyed(), 1); }],
  ['late loader rejection after unmount cannot set fallback state', async () => { const h = await setup(true); h.cleanup(); h.reject(); for (let n = 0; n < 8; n++) await Promise.resolve(); assert.equal(h.errors.length, 0); assert.equal(h.timers.size, 0); }],
];
(async () => { let failed = 0; for (const [name, test] of cases) { try { await test(); process.stdout.write('PASS ' + name + '\n'); } catch (e) { failed++; process.stdout.write('FAIL ' + name + ': ' + e.message + '\n'); } } process.stdout.write(`${cases.length - failed}/${cases.length} passed\n`); process.exitCode = failed ? 1 : 0; })();
