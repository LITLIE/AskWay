/** Production route behavior, in-memory TS compilation; no SDK, API, cache or geometry persistence. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('../node_modules/typescript');
const root = path.resolve(__dirname, '..');
const modules = new Map();
function load(relative) {
  let file = path.resolve(root, relative);
  if (!path.extname(file)) file += fs.existsSync(file + '.tsx') ? '.tsx' : '.ts';
  if (modules.has(file)) return modules.get(file);
  const module = { exports: {} }; modules.set(file, module.exports);
  const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName:file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const jsx = (type, props) => ({ type, props });
  vm.runInNewContext(compiled, { exports: module.exports, module, require(name) {
    if (name === 'react') return { useState: value => [value, () => {}], useRef: value => ({ current: value }), useEffect() {}, useMemo: fn => fn() };
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === '@mui/material') return new Proxy({}, { get: (_o, key) => key });
    if (name.startsWith('@mui/icons-material/')) return { default: name.split('/').pop() };
    if (name === '../../api/endpoints') return {};
    if (name.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(file), name)));
    throw new Error(name);
  }, Date, Math, Number, Map, Set, Promise, URL, URLSearchParams, AbortController, AbortSignal, setTimeout, clearTimeout, Error }, { filename: file });
  return module.exports;
}
const map = load('src/features/map/types.ts');
const a = { lat: 22.2, lng: 113.5 }, b = { lat: 22.21, lng: 113.51 }, c = { lat: 22.22, lng: 113.52 }, d = { lat: 22.23, lng: 113.53 };
const base = { seq: 1, from: { name: '起', coord: a }, to: { name: '终', coord: d }, mode: 'WALK', seconds: 600, meters: 800, source: 'amap', routeId: 'known-route', plannedDepart: '2026-10-31T01:00:00Z', plannedArrive: '2026-10-31T01:10:00Z' };
const full = { ...base, geometryQuality: 'FULL', geometrySegments: [{ points: [a,b,c,d], stepIndexes: [0,1] }], gaps: [], steps: [{ instruction: '沿原指令直行', road: '迎宾路', roadName: '迎宾路', maneuver: 'STRAIGHT', distanceMeters: 800, durationSeconds: 600 }] };
function points(leg) { return map.buildPointsFromPlan([], [], { legs: [leg], origin: leg.from, destination: leg.to, routeComplete: true }); }
function texts(tree) { if (tree == null || typeof tree === 'boolean') return ''; if (Array.isArray(tree)) return tree.map(texts).join(' '); if (typeof tree !== 'object') return String(tree); return texts(tree.props?.children) + (tree.props?.label ? ' '+tree.props.label : ''); }
function nodes(tree) { if (!tree || typeof tree !== 'object') return []; if (Array.isArray(tree)) return tree.flatMap(nodes); return [tree, ...nodes(tree.props?.children)]; }
function hookHarness(query) {
  const file=path.join(root,'src/features/map/useRouteGeometry.ts'),module={exports:{}},slots=[],effects=[];
  let cursor=0,effectCursor=0,scheduled=[];
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(code,{exports:module.exports,module,require(name){
    if(name==='react')return{
      useState(initial){const i=cursor++;if(!(i in slots))slots[i]=initial;return[slots[i],value=>slots[i]=typeof value==='function'?value(slots[i]):value];},
      useRef(initial){const i=cursor++;if(!(i in slots))slots[i]={current:initial};return slots[i];},useMemo:fn=>fn(),
      useEffect(effect,deps){const i=effectCursor++,old=effects[i];if(!old||deps.some((value,n)=>!Object.is(value,old.deps[n])))scheduled.push(()=>{old?.cleanup?.();effects[i]={deps,cleanup:effect()};});},
    };
    if(name==='../../api/endpoints')return{queryRouteGeometry:query};
    if(name==='./route-repair')return load('src/features/map/route-repair.ts');
    if(name==='./along-route-state')return load('src/features/map/along-route-state.ts');
    throw new Error(name);
  },Promise,Map,Set,Object,AbortController,Error});
  return{render(legs,key='session:plan'){cursor=0;effectCursor=0;scheduled=[];const result=module.exports.useRouteGeometry(legs,key,{enabled:true});scheduled.forEach(fn=>fn());return result;},cleanup(){effects.forEach(effect=>effect.cleanup?.());},remount(){effects.forEach(effect=>effect.cleanup?.());effects.length=0;slots.length=0;}};
}
const cases = [
  ['a user-selected alternative cannot be automatically replaced by an unmatched recommendation',()=>{
    const {mergeRouteGeometry}=load('src/features/map/route-repair.ts');
    const selected={...base,userSelected:true,routeId:'scheme-2',geometryQuality:'PARTIAL'};
    const result=mergeRouteGeometry(selected,{...full,routeId:'recommendation'});
    assert.equal(result.kind,'changed');assert.equal(result.leg.routeId,'scheme-2');assert.equal(result.leg.userSelected,true);assert.equal(result.autoEligible,false);assert.equal(result.quote.routeId,'recommendation');
    const exact=mergeRouteGeometry(selected,{...full,routeId:'scheme-2'});assert.equal(exact.autoEligible,true);assert.equal(exact.leg.routeId,'scheme-2');assert.equal(exact.leg.userSelected,true);assert.equal(exact.leg.geometryQuality,'FULL');
  }],
  ['a protected unmatched quote is excluded without blocking other successful automatic repairs',async()=>{
    let calls=0;const h=hookHarness(async()=>{calls++;return{...full,routeId:calls===1?'recommendation':calls===2?'new-default':'exact-selected'};});
    const pending=[{...base,userSelected:true,routeId:'scheme-2',geometryQuality:'PARTIAL'},{...base,seq:2,source:'estimate',routeId:undefined,geometryQuality:'NONE'},{...base,seq:3,userSelected:true,routeId:'exact-selected',geometryQuality:'PARTIAL'}];
    h.render(pending);for(let n=0;n<20;n++)await Promise.resolve();const result=h.render(pending);
    assert.equal(JSON.stringify(result.routeSelections),'[{"legSeq":2,"routeId":"new-default"},{"legSeq":3,"routeId":"exact-selected"}]');
    assert.equal(result.legs[0].routeId,'scheme-2');assert.equal(JSON.stringify(result.protectedLegSeqs),'[1]');assert.ok(result.manualRouteSelections.some(row=>row.legSeq===1&&row.routeId==='recommendation'));h.cleanup();
  }],
  ['owned offline journey shows its saved stops and no route lines even with legacy provider fields',()=>{
    const activity={seq:1,attractionId:'owned',attractionName:'已保存站点',lat:d.lat,lng:d.lng,legMode:'WALK',legSource:'amap'};
    for(const leg of [{...base,polyline:'113.5,22.2;113.53,22.23'},full]){
      const p=map.buildPointsFromTrip([activity],{origin:base.from,destination:base.to,legs:[leg],routeComplete:true});
      assert.equal(map.routeLines(p[0],p[1]).length,0);assert.equal(p.length,2);assert.equal(p[1].geometryQuality,'NONE');assert.equal(p[1].degradationReason,'OFFLINE_GEOMETRY');assert.match(map.routeQualityLabel(p[1]),/离线无路线几何/);
    }
  }],
  ['an online NONE result remains a query gap rather than being relabeled as offline',()=>{
    const p=map.buildPointsFromTrip([],{origin:base.from,destination:base.to,legs:[{...base,geometryQuality:'NONE'}],routeComplete:true},false);
    assert.equal(p[1].geometryQuality,'NONE');assert.equal(p[1].degradationReason,'NO_RESULT');assert.equal(map.routeLines(p[0],p[1]).length,1);assert.equal(map.routeLines(p[0],p[1])[0].dashed,true);
  }],
  ['shared synthetic boundary fixtures produce identical quality and line counts on Web',()=>{
    const fixture=JSON.parse(fs.readFileSync(path.resolve(root,'../fixtures/route-experience.json'),'utf8'));assert.equal(fixture.edgeCases.length,6);
    for(const edge of fixture.edgeCases){
      const p=points(edge.leg),lines=map.routeLines(p[0],p[1]);
      assert.equal(map.routeGeometryQuality(edge.leg),edge.expected.geometryQuality,edge.id+' quality');
      assert.equal(p[1].geometryQuality,edge.expected.geometryQuality,edge.id+' mapped quality');
      assert.equal(lines.filter(line=>!line.dashed).length,edge.expected.solidSegments,edge.id+' solid');assert.equal(lines.filter(line=>line.dashed).length,edge.expected.dashedSegments,edge.id+' dashed');
    }
  }],
  ['renderer guard rejects contradictory FULL segments even when a caller skips the DTO point builder',()=>{
    const fixture=JSON.parse(fs.readFileSync(path.resolve(root,'../fixtures/route-experience.json'),'utf8'));
    for(const edge of fixture.edgeCases){
      const leg=edge.leg,from={...leg.from.coord},to={...leg.to.coord,legSeq:leg.seq,legSource:leg.source,legMode:leg.mode,geometryQuality:leg.geometryQuality,geometrySegments:leg.geometrySegments,gaps:leg.gaps,noMovement:leg.noMovement,degradationReason:leg.degradationReason};
      const lines=map.routeLines(from,to);assert.equal(lines.filter(line=>!line.dashed).length,edge.expected.solidSegments,edge.id+' direct solids');assert.equal(lines.filter(line=>line.dashed).length,edge.expected.dashedSegments,edge.id+' direct gaps');
    }
  }],
  ['shared synthetic fixture has exactly the same leg count, modes, seconds, quality and sources on Web',()=>{
    const fixture=JSON.parse(fs.readFileSync(path.resolve(root,'../fixtures/route-experience.json'),'utf8'));
    assert.equal(fixture.synthetic,true);
    assert.equal(fixture.legs.length,fixture.expected.legCount);
    for(const [field,expected] of [['mode','modes'],['seconds','seconds'],['geometryQuality','geometryQualities'],['source','sources']]) assert.deepEqual(fixture.legs.map(leg=>leg[field]),fixture.expected[expected]);
    const p=map.buildPointsFromPlan([],[],{legs:fixture.legs,origin:fixture.legs[0].from,destination:fixture.legs.at(-1).to,routeComplete:true});
    assert.equal(p.length,6);assert.equal(JSON.stringify(p.slice(1).map(point=>point.geometryQuality)),JSON.stringify(fixture.expected.geometryQualities));
    const lines=p.slice(1).flatMap((point,index)=>map.routeLines(p[index],point));
    assert.equal(lines.filter(line=>!line.dashed).length,4);assert.equal(lines.filter(line=>line.dashed).length,3);
    for(const index of [3,5]) assert.equal(map.routeLines(p[index-1],p[index]).some(line=>!line.dashed),false);
    assert.match(map.routeQualityLabel(p[2]),/缺口.*路线待查询/);
  }],
  ['legacy high-de source with a polyline cannot silently become a confirmed road', () => {
    const p = points({ ...base, polyline: '113.5,22.2;113.53,22.23' });
    assert.equal(p[1].geometryQuality, 'NONE'); assert.equal(map.routeLines(p[0],p[1]).some(line => !line.dashed), false);
  }],
  ['estimate cannot draw solid even when it carries spoofed FULL provider geometry', () => {
    const p = points({ ...full, source: 'estimate' });
    assert.equal(map.routeLines(p[0],p[1]).some(line => !line.dashed), false);
  }],
  ['PARTIAL retains independent road fragments and a dashed labeled gap without connecting fragments', () => {
    const p = points({ ...base, geometryQuality: 'PARTIAL', geometrySegments: [{points:[a,b],stepIndexes:[0]}, {points:[c,d],stepIndexes:[2]}], gaps:[{from:b,to:c,reason:'MISSING_POLYLINE',stepIndex:1}] });
    const lines = map.routeLines(p[0],p[1]);
    assert.equal(JSON.stringify(lines.filter(line=>!line.dashed).map(line=>line.points)), JSON.stringify([[a,b],[c,d]]));
    assert.equal(JSON.stringify(lines.filter(line=>line.dashed).map(line=>line.points)), JSON.stringify([[b,c]]));
    assert.match(map.routeQualityLabel(p[1]), /缺口.*路线待查询/);
  }],
  ['NONE fixture has no solid path and gives the matching invalid-key message', () => {
    const p = points({ ...base, geometryQuality:'NONE', degradationReason:'INVALID_KEY', geometrySegments:[],gaps:[{from:a,to:d,reason:'MISSING_POLYLINE'}] });
    assert.equal(map.routeLines(p[0],p[1]).every(line=>line.dashed), true);
    assert.match(map.routeQualityLabel(p[1]), /路线待查询.*认证失败/);
  }],
  ['bad coordinate invalidates its whole fragment rather than filtering and bridging it', () => {
    const p = points({ ...full, geometrySegments:[{points:[a,{lat:NaN,lng:113.51},d],stepIndexes:[0]}] });
    assert.equal(p[1].geometryQuality, 'NONE'); assert.equal(map.routeLines(p[0],p[1]).some(line=>!line.dashed),false);
  }],
  ['step hover identifies only a segment containing that step', () => {
    const p = points(full), line = map.routeLines(p[0],p[1])[0];
    assert.equal(map.isHighlightedRouteLine(line,{legSeq:1,stepIndex:1}),true);
    assert.equal(map.isHighlightedRouteLine(line,{legSeq:2,stepIndex:1}),false);
    assert.equal(map.isHighlightedRouteLine(line,{legSeq:1,stepIndex:3}),false);
  }],
  ['five modes remain navigable and preserve the old preference default', () => {
    const modes=load('src/api/types.ts');
    assert.equal(JSON.stringify(modes.DEFAULT_TRAVEL_MODES),'["WALK","BIKE","BUS"]');
    for(const mode of ['WALK','BIKE','BUS','DRIVE','TAXI']) assert.ok(map.navigationUrl({...base,mode}));
  }],
  ['detail exposes unmodified provider instructions, road, distance and correct unknown driving fare', () => {
    const {LegRow}=load('src/features/itinerary/Timeline.tsx');
    const tree=LegRow({leg:{...full,mode:'DRIVE',fare:{state:'UNKNOWN',scope:'PER_GROUP',source:'amap'}},historical:false});
    assert.match(texts(tree),/沿原指令直行/); assert.match(texts(tree),/迎宾路/); assert.match(texts(tree),/800/);
    assert.match(texts(tree),/油费.*停车费.*待核实/); assert.doesNotMatch(texts(tree),/¥0|免费/);
    const step=nodes(tree).find(node=>node.props?.['data-step-index']===0); assert.ok(step);
    assert.equal(step.props['data-maneuver'],'STRAIGHT');
  }],
  ['alternative button sends only server route identity through the existing comparison callback', () => {
    let selected;
    const {LegRow}=load('src/features/itinerary/Timeline.tsx');
    const tree=LegRow({leg:{...full, alternatives:[{...full,routeId:'known-route',label:'推荐'},{...full,routeId:'choice-2',label:'方案2',seconds:650}]},historical:false,onRouteSelection:selection=>selected=selection});
    const button=nodes(tree).find(node=>node.type==='Button'&&node.props?.['data-route-id']==='choice-2');
    assert.ok(button);button.props.onClick();assert.equal(JSON.stringify(selected),'{"legSeq":1,"routeId":"choice-2"}');
  }],
  ['supplementation retains receipt-bound time, cost and source while replacing same-route geometry', () => {
    const {mergeRouteGeometry}=load('src/features/map/route-repair.ts');
    const original={...base,geometryQuality:'NONE',queryDepart:'2026-10-31T01:00:00Z',fare:{amount:20,scope:'PER_PERSON',source:'amap'}};
    const merged=mergeRouteGeometry(original,{...full,seconds:601});
    assert.equal(merged.kind,'changed'); assert.equal(merged.leg.seconds,600);
    const same=mergeRouteGeometry(original,{...full,queryDepart:'2026-10-31T02:00:00Z',fare:original.fare});
    assert.equal(same.kind,'repaired'); assert.equal(same.leg.seconds,600); assert.equal(same.leg.fare.amount,20); assert.equal(same.leg.geometryQuality,'FULL');assert.equal(same.leg.queryDepart,'2026-10-31T01:00:00Z');assert.equal(same.leg.plannedDepart,original.plannedDepart);assert.equal(same.leg.plannedArrive,original.plannedArrive);
  }],
  ['supplementation fetches each incomplete leg once with at most three in flight and never retries failures', async () => {
    const {repairRouteGeometry}=load('src/features/map/route-repair.ts');
    let active=0,max=0;const calls=[],results=[];
    await repairRouteGeometry(Array.from({length:7},(_,i)=>({...base,seq:i+1,geometryQuality:'NONE'})), async leg=>{
      calls.push(leg.seq);active++;max=Math.max(max,active);await new Promise(resolve=>setTimeout(resolve,2));active--;if(leg.seq===2)throw new Error('网络请求失败');return full;
    },(seq,result)=>results.push({seq,...result}),new AbortController().signal);
    assert.equal(max,3);assert.equal(calls.length,7);assert.equal(new Set(calls).size,7);
    assert.equal(results.find(result=>result.seq===2).leg.degradationReason,'NETWORK_ERROR');
    assert.equal(results.find(result=>result.seq===1).leg.geometryQuality,'FULL');
  }],
  ['an aborted plan has no late geometry replacements or queued queries', async () => {
    const {repairRouteGeometry}=load('src/features/map/route-repair.ts');const controller=new AbortController(),calls=[],results=[];
    await repairRouteGeometry(Array.from({length:6},(_,i)=>({...base,seq:i+1,geometryQuality:'NONE'})), async leg=>{calls.push(leg.seq);controller.abort();return full;},(seq,result)=>results.push({seq,result}),controller.signal);
    assert.equal(results.length,0);assert.ok(calls.length<=3);
  }],
  ['a non-cooperative query is stopped by the independent three-second budget', async () => {
    const {repairRouteGeometry}=load('src/features/map/route-repair.ts');let result,calls=0;const start=Date.now();
    await repairRouteGeometry([{...base,geometryQuality:'NONE'}],async()=>{calls++;return new Promise(()=>{});},(_seq,value)=>result=value,new AbortController().signal);
    assert.equal(calls,1);assert.equal(result.leg.degradationReason,'TIMEOUT');assert.ok(Date.now()-start<3600);
  }],
  ['full routes, zero movement and offline owned snapshots consume no supplement quota', async () => {
    const {repairRouteGeometry}=load('src/features/map/route-repair.ts');let calls=0;
    await repairRouteGeometry([full,{...base,geometryQuality:'NONE',noMovement:true},{...base,geometryQuality:'NONE',degradationReason:'OFFLINE_GEOMETRY'}],async()=>{calls++;return full;},()=>{},new AbortController().signal);
    assert.equal(calls,0);
  }],
  ['rerendering an unchanged signed plan cannot spend a second supplement request', async () => {
    let calls=0;const h=hookHarness(async()=>{calls++;return full;});
    h.render([{...base,geometryQuality:'NONE'}]);for(let n=0;n<20;n++)await Promise.resolve();
    h.render([{...base,geometryQuality:'NONE'}]);for(let n=0;n<20;n++)await Promise.resolve();
    assert.equal(calls,1);assert.equal(h.render([{...base,geometryQuality:'NONE'}]).legs[0].geometryQuality,'FULL');h.cleanup();
  }],
  ['malformed supplement payload is labeled parse failure and retains the original geometry state', async () => {
    const {repairRouteGeometry}=load('src/features/map/route-repair.ts');let result;
    await repairRouteGeometry([{...base,geometryQuality:'NONE'}],async()=>null,(_seq,value)=>result=value,new AbortController().signal);
    assert.equal(result.leg.degradationReason,'PARSE_FAILED');assert.equal(result.leg.geometryQuality,'NONE');
  }],
  ['returning to the same displayed plan retains the single supplement attempt and its geometry', async () => {
    let calls=0;const h=hookHarness(async()=>{calls++;return full;});
    h.render([{...base,geometryQuality:'NONE'}]);for(let n=0;n<20;n++)await Promise.resolve();h.remount();
    h.render([{...base,geometryQuality:'NONE'}]);for(let n=0;n<20;n++)await Promise.resolve();
    assert.equal(calls,1);assert.equal(h.render([{...base,geometryQuality:'NONE'}]).legs[0].geometryQuality,'FULL');h.cleanup();
  }],
  ['supplement requests use each leg Shanghai calendar including later bus departure across midnight',async()=>{
    const bodies=[],h=hookHarness(async body=>{bodies.push(body);return {...full,mode:body.mode};});
    h.render([{...base,plannedDepart:'2026-10-31T15:55:00Z',geometryQuality:'NONE'}, {...base,seq:2,mode:'BUS',plannedDepart:'2026-10-31T16:05:00Z',geometryQuality:'NONE'}]);
    for(let n=0;n<20;n++)await Promise.resolve();
    assert.equal(bodies[0].tripDate,'2026-10-31');assert.equal(bodies[0].departTime,'23:55');
    assert.equal(bodies[1].tripDate,'2026-11-01');assert.equal(bodies[1].departTime,'00:05');h.cleanup();
  }],
  ['cached same-route geometry cannot overwrite the newly signed downstream departure or arrival',async()=>{
    const h=hookHarness(async()=>full),initial=[{...base,geometryQuality:'NONE'}];h.render(initial);for(let n=0;n<20;n++)await Promise.resolve();
    const next=[{...base,plannedDepart:'2026-10-31T02:00:00Z',plannedArrive:'2026-10-31T02:10:00Z',geometryQuality:'NONE'}];
    const result=h.render(next);assert.equal(result.legs[0].plannedDepart,'2026-10-31T02:00:00Z');assert.equal(result.legs[0].plannedArrive,'2026-10-31T02:10:00Z');h.cleanup();
  }],
  ['server adoption within the same repair session updates the quote and consumes no second geometry query',async()=>{
    let calls=0;const h=hookHarness(async()=>{calls++;return full;});h.render([{...base,source:'estimate',routeId:undefined,geometryQuality:'NONE'}]);for(let n=0;n<20;n++)await Promise.resolve();
    const adopted=[{...full,plannedDepart:'2026-10-31T02:00:00Z',plannedArrive:'2026-10-31T02:10:00Z'}];
    h.render(adopted);for(let n=0;n<20;n++)await Promise.resolve();const result=h.render(adopted);
    assert.equal(calls,1);assert.equal(result.legs[0].source,'amap');assert.equal(result.legs[0].geometryQuality,'FULL');assert.equal(result.legs[0].plannedDepart,'2026-10-31T02:00:00Z');assert.equal(result.changedLegSeqs.length,0);h.cleanup();
  }],
];
(async()=>{let failed=0;for(const[name,test]of cases){try{await test();process.stdout.write('PASS '+name+'\n');}catch(err){failed++;process.stdout.write('FAIL '+name+': '+err.message+'\n');}}process.stdout.write(`${cases.length-failed}/${cases.length} passed\n`);process.exitCode=failed?1:0;})();
