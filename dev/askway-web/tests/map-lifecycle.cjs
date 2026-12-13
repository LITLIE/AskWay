/** Real AmapMap effect with an in-memory SDK boundary; never loads scripts or contacts AMap. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const ts = require(path.join(root, 'node_modules/typescript'));
const file = path.join(root, 'src/features/map/AmapMap.tsx');
const source = fs.readFileSync(file, 'utf8').replace(/import\.meta\.env/g, '({VITE_AMAP_JS_KEY:"synthetic-key"})');
const compiled = ts.transpileModule(source, { fileName:file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const typesFile=path.join(root,'src/features/map/types.ts'),typesModule={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(typesFile,'utf8'),{fileName:typesFile,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:typesModule.exports,module:typesModule,URLSearchParams});
async function setup(pending = false, initial = {}) {
  const refs = [], effects = [], timers = new Map(), listeners = new Set(), errors = [], markers = [], polylines=[], maps=[], circles=[];
  let destroyed = 0, created = 0, fitViews = 0, timerId = 0, rejectLoad, refCursor = 0, effectCursor = 0;
  let scheduled = [];
  const sdk = { Map: class { constructor() { created++;this.handlers={};this.centers=[];maps.push(this); } add() {} remove() {} resize() {} setDefaultCursor() {} setCenter(center){this.centers.push(center);this.handlers.zoomstart?.({type:'zoomstart'});} setFitView() { fitViews++; } on(type,fn) {this.handlers[type]=fn;} off(type) {delete this.handlers[type];} destroy() { destroyed++; } }, Marker: class { constructor(options) { this.options = options; this.handlers = {}; markers.push(this); } setPosition(position){this.options.position=position;} setMap(){} on(type, callback) { this.handlers[type] = callback; } }, Pixel: class {}, Circle:class {constructor(options){this.options=options;circles.push(this);}setCenter(center){this.options.center=center;}setRadius(radius){this.options.radius=radius;}setMap(){}}, Polyline: class {constructor(options){this.options=options;this.handlers={};polylines.push(this);}setOptions(options){Object.assign(this.options,options);}on(type,callback){this.handlers[type]=callback;}} };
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
    if (name === './types') return typesModule.exports;
    if (name === './RouteLegend') return {default:props=>({type:'RouteLegend',props})};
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
  return { timers, listeners, errors, markers,polylines,maps,circles, rerender, cleanup, reject: () => rejectLoad(new Error('late load rejection')), destroyed: () => destroyed, created: () => created, fitViews: () => fitViews };
}
const cases = [
  ['same route with a new array reference keeps SDK, road layers and initial view',async()=>{
    const points=[{id:'a',seq:0,name:'起',lat:22.2,lng:113.5},{id:'b',seq:1,name:'终',lat:22.3,lng:113.6}];
    const h=await setup(false,{points});const roads=h.polylines.length;await h.rerender({points:points.map(p=>({...p}))});
    assert.equal(h.created(),1);assert.equal(h.destroyed(),0);assert.equal(h.fitViews(),1);assert.equal(h.polylines.length,roads);h.cleanup();
  }],
  ['height changes resize without destroying SDK or fitting view again',async()=>{
    const h=await setup(false,{points:[{id:'a',seq:1,name:'起',lat:22.2,lng:113.5}]});await h.rerender({height:520});assert.equal(h.created(),1);assert.equal(h.destroyed(),0);assert.equal(h.fitViews(),1);h.cleanup();
  }],
  ['position updates reuse blue marker and meter accuracy circle without redrawing road',async()=>{
    const points=[{id:'a',seq:0,name:'起',lat:22.2,lng:113.5},{id:'b',seq:1,name:'终',lat:22.3,lng:113.6}];
    const h=await setup(false,{points,position:{lat:22.25,lng:113.55,accuracyMeters:300,elapsedMillis:1000,system:'GCJ02'}});const roads=h.polylines.length;
    await h.rerender({position:{lat:22.251,lng:113.551,accuracyMeters:40,elapsedMillis:2000,system:'GCJ02'}});
    assert.equal(h.circles.length,1);assert.equal(h.circles[0].options.radius,40);assert.equal(h.polylines.length,roads);assert.equal(h.fitViews(),1);assert.equal(h.created(),1);h.cleanup();
  }],
  ['candidate changes do not recreate SDK, redraw route or refit view',async()=>{
    const h=await setup(false,{points:[{id:'a',seq:1,name:'起',lat:22.2,lng:113.5}],candidate:{name:'候选',lat:22.25,lng:113.55}});const roads=h.polylines.length;
    await h.rerender({candidate:{name:'新候选',lat:22.26,lng:113.56}});assert.equal(h.created(),1);assert.equal(h.fitViews(),1);assert.equal(h.polylines.length,roads);
    assert.ok(h.markers.some(m=>JSON.stringify(m.options.position)==='[113.56,22.26]'));h.cleanup();
  }],
  ['draft marker updates leave generated route layers untouched',async()=>{
    const h=await setup(false,{points:[{id:'a',seq:0,name:'起',lat:22.2,lng:113.5},{id:'b',seq:1,name:'终',lat:22.3,lng:113.6}],draftPoints:[{stopId:'s',name:'草稿',role:'WAYPOINT',coord:{lat:22.25,lng:113.55}}]});const roads=h.polylines.length;
    await h.rerender({draftPoints:[{stopId:'s',name:'草稿改',role:'WAYPOINT',coord:{lat:22.26,lng:113.56}}]});assert.equal(h.polylines.length,roads);assert.equal(h.fitViews(),1);assert.equal(h.created(),1);h.cleanup();
  }],
  ['empty plan supports explicit GCJ02 pick mode but normal clicks never choose',async()=>{
    let picks=0,chosen;const h=await setup(false,{onPick:coord=>{picks++;chosen=coord;}});const event={lnglat:{getLat:()=>22.26,getLng:()=>113.56}};
    h.maps[0].handlers.click?.(event);assert.equal(picks,0);await h.rerender({pickMode:true});h.maps[0].handlers.click?.(event);
    assert.equal(picks,1);assert.equal(JSON.stringify(chosen),'{"lat":22.26,"lng":113.56}');assert.equal(h.created(),1);h.cleanup();
  }],
  ['program camera does not report gesture while genuine SDK gesture does',async()=>{
    let gestures=0;const h=await setup(false,{onUserGesture:()=>gestures++,cameraRequest:{seq:1,lat:22.26,lng:113.56}});
    assert.equal(h.maps[0].centers.length,1);assert.equal(gestures,0);h.maps[0].handlers.zoomstart?.({originalEvent:{type:'wheel'}});assert.equal(gestures,1);h.cleanup();
  }],
  ['NONE renders no solid polyline even if a legacy convenience path exists',async()=>{
    const h=await setup(false,{points:[{seq:0,id:'origin',name:'起',lat:22.2,lng:113.5},{seq:1,id:'dest',name:'终',lat:22.23,lng:113.53,legSeq:1,legSource:'amap',legMode:'WALK',geometryQuality:'NONE',path:[{lat:22.2,lng:113.5},{lat:22.23,lng:113.53}]}]});
    assert.equal(h.polylines.length,1);assert.equal(h.polylines.every(line=>line.options.strokeStyle==='dashed'),true);
    assert.ok(h.markers.some(marker=>marker.options.content.textContent==='路线待查询'));h.cleanup();
  }],
  ['PARTIAL passes two independent provider fragments and the exact dashed gap to SDK',async()=>{
    const a={lat:22.2,lng:113.5},b={lat:22.21,lng:113.51},c={lat:22.22,lng:113.52},d={lat:22.23,lng:113.53};
    const h=await setup(false,{points:[{seq:0,id:'origin',name:'起',...a},{seq:1,id:'dest',name:'终',...d,legSeq:1,legSource:'amap',legMode:'BUS',geometryQuality:'PARTIAL',geometrySegments:[{points:[a,b],stepIndexes:[0]},{points:[c,d],stepIndexes:[2]}],gaps:[{from:b,to:c,reason:'MISSING_POLYLINE'}]}]});
    assert.equal(h.polylines.length,3);assert.equal(h.polylines.filter(line=>line.options.strokeStyle==='solid').length,2);
    assert.equal(JSON.stringify(h.polylines[2].options.path),'[[113.51,22.21],[113.52,22.22]]');h.cleanup();
  }],
  ['step hover updates the matching road width without rebuilding or refitting map',async()=>{
    const points=[{seq:0,id:'origin',name:'起',lat:22.2,lng:113.5},{seq:1,id:'dest',name:'终',lat:22.23,lng:113.53,legSeq:1,legSource:'amap',legMode:'WALK',geometryQuality:'FULL',geometrySegments:[{points:[{lat:22.2,lng:113.5},{lat:22.23,lng:113.53}],stepIndexes:[0]}]}];let hovered;
    const h=await setup(false,{points,onStepHover:value=>hovered=value});await h.rerender({hoveredStep:{legSeq:1,stepIndex:0}});
    assert.equal(h.polylines[0].options.strokeWeight,9);assert.equal(h.created(),1);assert.equal(h.fitViews(),1);
    h.polylines[0].handlers.mouseover();assert.equal(JSON.stringify(hovered),'{"legSeq":1,"stepIndex":0}');h.cleanup();
  }],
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
