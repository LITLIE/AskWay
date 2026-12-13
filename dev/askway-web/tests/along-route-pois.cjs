/** G3 production behavior tests. Synthetic coordinates only; no provider traffic. */
const assert = require('node:assert/strict');
const { harness, all, texts, nodes } = require('./ui-regressions.cjs');
const { createHarness } = require('./state-regressions.cjs');
const fs = require('node:fs');
const path = require('node:path');
const cases = [];
function logic() {
  assert.equal(fs.existsSync(path.join(__dirname, '../src/features/map/along-route-state.ts')), true, 'G3 production request, projection and selection boundary is missing');
  return harness('src/features/map/along-route-state.ts').exports;
}
const context = { contextId:'synthetic-context', geometryRevision:'r1', expiresAt:'2099-01-01T00:00:00.000Z' };
const coord = (lng,lat=22) => ({lat,lng});
const leg = {seq:1,source:'amap',geometryQuality:'FULL',gaps:[],geometrySegments:[{points:[coord(113),coord(113.02)],stepIndexes:[0]}]};
const poi = {id:'supplier-synthetic',name:'选中的合成公园',category:'PARK',typecode:'110100',coord:coord(113.01),distanceToRouteMeters:0,positions:[{legSeq:1,segmentIndex:0,offsetMeters:1031}],source:'amap'};
const result = {contextId:context.contextId,geometryRevision:'r1',status:'PARTIAL',items:[poi],coverage:{complete:false,candidateSamples:6,selectedSamples:6,attemptedRequests:6,succeededRequests:5,failedRequests:1,cacheHitSamples:0,incompleteLegSeqs:[1],reasons:['TIMEOUT']}};
const stops = [{stopId:'o',role:'ORIGIN',name:'起点',coord:coord(113),system:'GCJ02',source:'USER_TEXT',verified:false,stayMinutes:0},{stopId:'d',role:'DESTINATION',name:'终点',coord:coord(113.02),system:'GCJ02',source:'USER_TEXT',verified:false,stayMinutes:0}];
cases.push(
 ['two pages and repeat loads share one request without category or location input', async()=>{
  const {AlongRoutePoiStore,AlongRoutePoiController}=logic();const store=new AlongRoutePoiStore();let calls=0,release;
  const fetch=async body=>{calls++;assert.equal(JSON.stringify(body),'{"contextId":"synthetic-context","geometryRevision":"r1"}');return new Promise(yes=>release=yes);};
  const a=new AlongRoutePoiController(fetch,store),b=new AlongRoutePoiController(fetch,store);a.bind('account/pref/version',context);b.bind('account/pref/version',context);
  const p=a.load(),q=b.load();await Promise.resolve();assert.equal(calls,1);release(result);await Promise.all([p,q]);await a.load();assert.equal(calls,1);assert.equal(b.state.result.items.length,1);
 }],
 ['scope change and revision change reject late results and clear the old layer', async()=>{
  const {AlongRoutePoiController}=logic();let release;const c=new AlongRoutePoiController(()=>new Promise(yes=>release=yes));c.bind('account-a/p',context);const p=c.load();await Promise.resolve();
  c.bind('account-b/p',{...context,geometryRevision:'r2'});release(result);await p;assert.equal(c.state.result,null);assert.equal(c.state.status,'IDLE');
 }],
 ['response revision mismatch degrades locally without displaying stale points',async()=>{
  const {AlongRoutePoiController}=logic();const c=new AlongRoutePoiController(async()=>({...result,geometryRevision:'r0'}));c.bind('a/p',context);await c.load();assert.equal(c.state.status,'UNAVAILABLE');assert.equal(c.state.result,null);
 }],
 ['expired or missing context and preview mode send no request',async()=>{
  const {AlongRoutePoiController}=logic();let calls=0;const c=new AlongRoutePoiController(async()=>{calls++;return result;});
  c.bind('a',null);await c.load();c.bind('a',{...context,expiresAt:'2000-01-01T00:00:00Z'});await c.load();c.bind('a',context,false);await c.load();assert.equal(calls,0);
 }],
 ['supplier optional fields and raw bulk are reduced to display fields only',()=>{
  const {normalizeAlongRouteResult}=logic();const clean=normalizeAlongRouteResult({...result,raw:'RAW_SENTINEL',items:[{...poi,rating:[],summary:null,address:'ADDRESS_SENTINEL',tel:'TEL_SENTINEL',raw:'RAW_SENTINEL'}]});
  assert.equal(clean.items.length,1);assert.equal(clean.items[0].rating,undefined);assert.equal(clean.items[0].summary,undefined);assert.doesNotMatch(JSON.stringify(clean),/RAW_SENTINEL|ADDRESS_SENTINEL|TEL_SENTINEL/);
 }],
 ['fresh precise location sorts by actual route progress and identifies passed points',()=>{
  const {foregroundPois}=logic();const view=foregroundPois([poi,{...poi,id:'passed',name:'已过',positions:[{legSeq:1,segmentIndex:0,offsetMeters:100}]}],[leg],{...coord(113.005),accuracyMeters:20,elapsedMillis:1000,system:'GCJ02'},2000);
  assert.equal(view.mode,'FORWARD');assert.equal(view.entries[0].poi.id,poi.id);assert.equal(view.entries[1].passed,true);assert.ok(view.entries[0].aheadMeters>400&&view.entries[0].aheadMeters<600);
 }],
 ['no location coarse stale and gap geometry use explicit route order without invented distance',()=>{
  const {foregroundPois}=logic();for(const fix of [null,{...coord(113.005),accuracyMeters:300,elapsedMillis:1000},{...coord(113.005),accuracyMeters:20,elapsedMillis:1}]){
   const view=foregroundPois([poi],[leg],fix,40000);assert.equal(view.mode,'ROUTE_ORDER');assert.equal(view.entries[0].aheadMeters,undefined);
  }
  assert.equal(foregroundPois([poi],[{...leg,geometryQuality:'PARTIAL',gaps:[{}]}],{...coord(113.005),accuracyMeters:20,elapsedMillis:1000},2000).mode,'ROUTE_ORDER');
 }],
 ['self crossing ambiguous progress stays in route order',()=>{
  const {foregroundPois}=logic();const cross={...leg,geometrySegments:[{points:[coord(113,22),coord(113.02,22.02),coord(113,22.02),coord(113.02,22)],stepIndexes:[0]}]};
  assert.equal(foregroundPois([poi],[cross],{...coord(113.01,22.01),accuracyMeters:20,elapsedMillis:1000},2000).mode,'ROUTE_ORDER');
 }],
 ['amap cannot claim owned identity and selection excludes all supplier sentinel fields',()=>{
  const {candidateFromAlongPoi}=logic();const sentinel='G3_SENSITIVE_SUPPLIER_SENTINEL';const selected=candidateFromAlongPoi({...poi,id:sentinel,attractionId:'owned',address:sentinel,tel:sentinel,rating:4,summary:sentinel,tag:sentinel,raw:{bulk:sentinel.repeat(10000)},geometry:sentinel},[{attractionId:'owned',name:poi.name,lat:poi.coord.lat,lng:poi.coord.lng}]);
  assert.equal(selected.source,'POI_SEARCH');assert.equal(selected.attractionId,undefined);assert.doesNotMatch(JSON.stringify(selected),/G3_SENSITIVE_SUPPLIER_SENTINEL/);assert.equal(Object.keys(selected).sort().join(','),'coord,name,source');
 }],
 ['owned selection requires catalog id name and coordinate equality',()=>{
  const {candidateFromAlongPoi}=logic();const catalog=[{attractionId:'owned',name:poi.name,lat:poi.coord.lat,lng:poi.coord.lng}];assert.equal(candidateFromAlongPoi({...poi,source:'owned',attractionId:'owned'},catalog).source,'LIBRARY');assert.equal(candidateFromAlongPoi({...poi,source:'owned',attractionId:'forged'},catalog),null);
 }],
 ['joining creates a new waypoint only as local candidate and cancel writes nothing',()=>{
  const {candidateFromAlongPoi}=logic();const {RouteStopEditSession}=harness('src/features/condition/route-stop-selection.ts').exports;const s=new RouteStopEditSession({prefId:'p',routeStops:stops},'a/p');const selected=candidateFromAlongPoi(poi,[]);const id=s.addWaypoint();s.offer({...selected,targetStopId:id},s.startRequest());assert.equal(s.draft[1].name,'');assert.notEqual(id,poi.id);s.close();assert.equal(stops.length,2);
 }],
 ['low zoom aggregates independent POIs and high zoom retains individual selectable markers',()=>{
  const {clusterAlongPois}=logic();const items=[poi,{...poi,id:'p2',coord:coord(113.01001)}];assert.equal(clusterAlongPois(items,12).length,1);assert.equal(clusterAlongPois(items,15).length,2);
 }],
 ['detail panel renders plain text and zero mutation on details navigation and cancel',()=>{
  logic();let writes=0;const h=harness('src/features/map/AlongRoutePoiPanel.tsx');const props={state:{status:'PARTIAL',result},view:{mode:'ROUTE_ORDER',message:'按路线顺序',entries:[{poi}]},categories:['PARK'],selectedId:poi.id,onSelect(){},onCategories(){},onJoin(){writes++;},joinBlockedReason:null,origin:{name:'起点',coord:coord(113)},mode:'WALK'};
  let tree=h.render(props);assert.match(texts(tree),/距路线直线距离|部分|不完整/);assert.equal(nodes(tree).some(n=>n.props?.dangerouslySetInnerHTML),false);const detail=all(tree,'Button').find(n=>texts(n)==='查看详情');detail.props.onClick();tree=h.render(props);assert.equal(writes,0);assert.ok(all(tree,'Button').find(n=>n.props.href));assert.equal(writes,0);all(tree,'Button').find(n=>texts(n)==='关闭详情').props.onClick();assert.equal(writes,0);
 }],
 ['explicit join editor requires confirmation then keeps insertion and stay controls',()=>{
  logic();const h=harness('src/features/condition/RouteStopEditor.tsx');const props={preference:{prefId:'p',routeStops:stops},attractions:[],busy:false,scopeKey:'a/p',initialCandidate:{name:poi.name,coord:poi.coord,source:'POI_SEARCH'},onApply:async()=>true,onClose(){}};let tree=h.render(props);assert.match(texts(tree),/确认候选填入草稿/);assert.equal(nodes(tree).filter(n=>n.props?.['data-route-stop-role']==='WAYPOINT').length,1);all(tree,'Button').find(n=>texts(n)==='确认候选填入草稿').props.onClick();tree=h.render(props);assert.equal(nodes(tree).filter(n=>n.props?.label==='停留分钟').length,3);
 }],
 ['shared seven stop fixture displays at least eight bounded normalized POIs',()=>{
  const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'../../fixtures/along-route-pois.json'),'utf8'));const {normalizeAlongRouteResult}=logic();const clean=normalizeAlongRouteResult({...result,items:fixture.sevenStop.items});assert.ok(clean.items.length>=8);assert.ok(clean.items.length<=20);
 }]
);
cases.push(
 ['map POI updates selection categories and zoom leave existing SDK roads and fit untouched',async()=>{
  const vm=require('node:vm');const original=fs.readFileSync(path.join(__dirname,'map-lifecycle.cjs'),'utf8');const mod={exports:{}};
  vm.runInNewContext(original.slice(0,original.indexOf('const cases = ['))+'\nmodule.exports={setup};',{module:mod,exports:mod.exports,require,__dirname,Map,Set,Promise,Error,URLSearchParams});
  const groups=zoom=>zoom<14?[[{id:'p1',name:'合成公园',lat:22,lng:113.001,color:'#287b39',symbol:'树'},{id:'p2',name:'合成餐饮',lat:22,lng:113.002,color:'#b94436',symbol:'餐'}]]:[[{id:'p1',name:'合成公园',lat:22,lng:113.001,color:'#287b39',symbol:'树'}]];
  const points=[{id:'o',seq:0,name:'起点',lat:22,lng:113,geometryQuality:'NONE'},{id:'d',seq:1,name:'终点',lat:22,lng:113.02,geometryQuality:'FULL',geometrySegments:[{points:[coord(113),coord(113.02)],stepIndexes:[0]}],legSource:'amap'}];
  let picked;const h=await mod.exports.setup(false,{points,poiGroups:groups,onPoiSelect:id=>picked=id});const roads=h.polylines.length,fit=h.fitViews();assert.equal(h.markers.length>=3,true);h.markers.at(-1).handlers.click();assert.equal(picked,'p1');
  await h.rerender({selectedPoiId:'p1'});await h.rerender({poiGroups:()=>[]});h.maps[0].handlers.zoomend();assert.equal(h.created(),1);assert.equal(h.destroyed(),0);assert.equal(h.polylines.length,roads);assert.equal(h.fitViews(),fit);h.cleanup();
 }],
 ['one account and context share budget when local page pref or receipt scopes differ',async()=>{
  const {AlongRoutePoiStore,AlongRoutePoiController}=logic();let calls=0;const store=new AlongRoutePoiStore(),fetch=async()=>{calls++;return result;};
  const a=new AlongRoutePoiController(fetch,store),b=new AlongRoutePoiController(fetch,store);a.bind('account/pref/receipt',context,true,'account');b.bind('account/version/online',context,true,'account');await a.load();await b.load();assert.equal(calls,1);
 }],
 ['historical joining asks target draft and cancellation leaves all condition and version writes at zero',()=>{
  let writes=0;const detail={version:{versionId:'saved-v',versionNo:2,createdAt:'2026-01-01',summary:{},confirmedPrefSnapshot:{}},activities:[],legs:[],onlineJourney:{activities:[],legs:[]}};
  const app={token:'A',user:{userId:'A'},condition:{preference:{prefId:'p',routeStops:stops,origin:'当前起点',destination:'当前终点'}},attractions:[],versions:[],latestTrip:detail,busy:false,saveField:()=>{writes++;}};
  const h=harness('src/features/trips/TripsPage.tsx',app);let tree=h.render();const panel=nodes(tree).find(n=>n.type?.name==='AlongRoutePoiPanel');panel.props.onJoin(poi);tree=h.render();const dialog=nodes(tree).find(n=>n.props?.['data-testid']==='poi-target-dialog');assert.ok(dialog?.props.open);assert.equal(writes,0);all(dialog,'Button').find(n=>texts(n)==='取消加入').props.onClick();assert.equal(writes,0);assert.equal(nodes(h.render()).find(n=>n.props?.['data-testid']==='poi-target-dialog').props.open,false);
 }],
 ['bulk sensitive supplier data cannot enter chosen stops or the actual save payload',async()=>{
  const sentinel='G3_SENSITIVE_BULK';const {candidateFromAlongPoi}=logic(),{RouteStopEditSession}=harness('src/features/condition/route-stop-selection.ts').exports;
  const selected=candidateFromAlongPoi({...poi,id:sentinel,summary:sentinel,rating:5,address:sentinel,tel:sentinel,tag:sentinel,raw:{large:sentinel.repeat(50000)},geometry:sentinel},[]),s=new RouteStopEditSession({prefId:'p',routeStops:stops},'A/p');const id=s.addWaypoint();s.offer({...selected,targetStopId:id},s.startRequest());s.confirmCandidate();const saved=s.toStops([]);assert.doesNotMatch(JSON.stringify(saved),/G3_SENSITIVE_BULK/);assert.equal(saved[1].name,poi.name);assert.equal(saved[1].stopId===poi.id,false);
  const h=createHarness();await h.login();h.api.generateItinerary=async()=>({...h.plan,alongRouteContext:{...context,contextId:sentinel},pois:[{...poi,id:sentinel,raw:sentinel.repeat(50000)}]});await h.render().generate();let payload;h.api.saveTrip=async body=>{payload=body;return {status:'SAVED',versionId:'v',versionNo:1,created:true};};await h.render().persistTrip();assert.ok(payload);assert.doesNotMatch(JSON.stringify(payload),/G3_SENSITIVE_BULK|alongRoute|geometry|rating|summary|raw|pois/);
 }],
 ['cross page intent retains only one chosen fact and cannot enter another user or draft',()=>{
  const {rememberPoiDraftIntent,takePoiDraftIntent}=logic();const selected={name:poi.name,coord:poi.coord,source:'POI_SEARCH',id:'G3_SENTINEL',raw:'G3_SENTINEL'};
  rememberPoiDraftIntent(selected,'a','p');assert.equal(takePoiDraftIntent('b','p'),null);rememberPoiDraftIntent(selected,'a','p');assert.equal(takePoiDraftIntent('a','q'),null);rememberPoiDraftIntent(selected,'a','p');assert.doesNotMatch(JSON.stringify(takePoiDraftIntent('a','p')),/G3_SENTINEL/);
 }]
);
cases.push(
 ['same context revision helper prefers higher server counter and rejects cross context repair binding',()=>{
  const {newerAlongContext}=logic();assert.equal(typeof newerAlongContext,'function');const a={...context,geometryRevision:'3:aaa'},b={...context,geometryRevision:'2:bbb'};
  assert.equal(newerAlongContext(a,b).geometryRevision,'3:aaa');assert.equal(newerAlongContext(b,a).geometryRevision,'3:aaa');assert.equal(newerAlongContext(a,{...b,contextId:'another'}).contextId,a.contextId);
 }],
 ['planning join applies one whole stop transaction then confirms and generates once',async()=>{
  let writes=0,confirm=0,generate=0;const plan={planReceipt:'p',status:'OK',activities:[],legs:[],summary:{},validation:{passed:true},warnings:[],adjustments:[],routeStops:stops};
  const app={token:'A',user:{userId:'A'},condition:{preference:{prefId:'p',status:'CONFIRMED',routeStops:stops}},attractions:[],itinerary:plan,busy:false,routeGeometryForTest:{legs:[],running:false,changedLegSeqs:[],routeSelections:[]},saveRouteStops:async(value,mode)=>{assert.equal(mode,'MANUAL');assert.equal(value.length,3);writes++;return true;},confirmCondition:async()=>{confirm++;},generate:async()=>{generate++;}};
  const h=harness('src/features/itinerary/ItineraryPanel.tsx',app);let tree=h.render();nodes(tree).find(n=>n.type?.name==='AlongRoutePoiPanel').props.onJoin(poi);tree=h.render();const editor=nodes(tree).find(n=>n.type?.name==='RouteStopEditor');assert.ok(editor);assert.equal(writes,0);
  const s=new (harness('src/features/condition/route-stop-selection.ts').exports.RouteStopEditSession)(app.condition.preference,'A:p');const id=s.addWaypoint();s.offer({...editor.props.initialCandidate,targetStopId:id},s.startRequest());s.confirmCandidate();await s.apply([],editor.props.onApply);assert.equal(writes,1);assert.equal(confirm,1);assert.equal(generate,1);
 }],
 ['account switch while join is applying cannot confirm or generate in the new scope',async()=>{
  let release,confirm=0,generate=0;const app={token:'A',user:{userId:'A'},condition:{preference:{prefId:'p',status:'CONFIRMED',routeStops:stops}},attractions:[],itinerary:{planReceipt:'p',status:'OK',activities:[],legs:[],summary:{},validation:{passed:true},warnings:[],adjustments:[],routeStops:stops},busy:false,routeGeometryForTest:{legs:[],running:false,changedLegSeqs:[],routeSelections:[]},saveRouteStops:()=>new Promise(yes=>release=yes),confirmCondition:async()=>{confirm++;},generate:async()=>{generate++;}};
  const h=harness('src/features/itinerary/ItineraryPanel.tsx',app);let tree=h.render();nodes(tree).find(n=>n.type?.name==='AlongRoutePoiPanel').props.onJoin(poi);const editor=nodes(h.render()).find(n=>n.type?.name==='RouteStopEditor');const p=editor.props.onApply(stops);app.token='B';h.render();release(true);assert.equal(await p,false);assert.equal(confirm,0);assert.equal(generate,0);
 }],
 ['actual API client only persists its token while large online POI context and raw payload remain ephemeral',async()=>{
  const vm=require('node:vm'),ts=require('../node_modules/typescript'),mods=new Map(),storage=new Map(),writes=[],bodies=[];let reply={...result,raw:'G3_STORAGE_SENTINEL'.repeat(50000)};
  function load(file){file=path.resolve(__dirname,'../src',file);if(!path.extname(file))file+='.ts';if(mods.has(file))return mods.get(file);const m={exports:{}};mods.set(file,m.exports);const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
   vm.runInNewContext(code,{module:m,exports:m.exports,require:name=>load(path.relative(path.resolve(__dirname,'../src'),path.resolve(path.dirname(file),name))),localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>{writes.push([key,value]);storage.set(key,value);},removeItem:key=>storage.delete(key)},fetch:async(_url,options)=>{bodies.push(JSON.parse(options.body));return {ok:true,json:async()=>({code:0,message:'',data:reply})};},AbortController,AbortSignal,setTimeout,clearTimeout,Error,Date,window:{dispatchEvent(){}},CustomEvent:class{}});return m.exports;}
  const client=load('api/client.ts'),api=load('api/endpoints.ts');client.setToken('synthetic-token');await api.queryAlongRoutePois(context);reply={status:'SAVED',versionId:'v',versionNo:1,created:true};await api.saveTrip({planReceipt:'user-proof'});
  assert.equal(writes.length,1);assert.equal(writes[0][0],'askway.token');assert.equal(JSON.stringify(bodies[0]),'{"contextId":"synthetic-context","geometryRevision":"r1"}');assert.equal(JSON.stringify(bodies[1]),'{"planReceipt":"user-proof"}');assert.doesNotMatch(JSON.stringify(writes),/G3_STORAGE_SENTINEL|alongRouteContext|supplier/);
 }]
);
cases.push(
 ['explicit retry uses existing context after a failure without creating a new generation',async()=>{
  const {AlongRoutePoiStore,AlongRoutePoiController}=logic();let calls=0;const c=new AlongRoutePoiController(async body=>{calls++;assert.equal(body.contextId,context.contextId);if(calls===1)throw Error('synthetic');return result;},new AlongRoutePoiStore());c.bind('a/p',context);await c.load();assert.equal(c.state.status,'UNAVAILABLE');assert.equal(typeof c.retry,'function');await c.retry();assert.equal(calls,2);assert.equal(c.state.status,'PARTIAL');
 }],
 ['disconnected FULL fragments cannot fabricate continuous foreground distance',()=>{
  const {foregroundPois}=logic();const disconnected={...leg,geometrySegments:[{points:[coord(113),coord(113.005)],stepIndexes:[0]},{points:[coord(113.01),coord(113.02)],stepIndexes:[1]}]};
  const view=foregroundPois([poi],[disconnected],{...coord(113.002),accuracyMeters:20,elapsedMillis:1000},2000);assert.equal(view.mode,'ROUTE_ORDER');assert.equal(view.entries[0].aheadMeters,undefined);
 }]
);
cases.push(['StrictMode setup cleanup setup keeps one new waypoint and restores the initial pending candidate',()=>{
 const vm=require('node:vm'),ts=require('../node_modules/typescript'),slots=[],effects=[];let cursor=0;const m={exports:{}};const file=path.join(__dirname,'../src/features/condition/RouteStopEditor.tsx');
 const jsx=(type,props)=>({type,props});const react={useRef(initial){const i=cursor++;return slots[i]??(slots[i]={current:initial});},useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],v=>slots[i]=typeof v==='function'?v(slots[i]):v];},useEffect(fn){effects.push(fn);},useMemo:fn=>fn()};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module:m,exports:m.exports,require:name=>{
  if(name==='react')return react;if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};if(name==='@mui/material')return new Proxy({},{get:(_o,key)=>key});if(name==='./route-stop-selection')return harness('src/features/condition/route-stop-selection.ts').exports;if(name==='../plan/waypoint-suggestion-state')return harness('src/features/plan/waypoint-suggestion-state.ts').exports;if(name==='../map/location-state')return harness('src/features/map/location-state.ts').exports;if(name==='../map/useForegroundLocation')return {useForegroundLocation:()=>({fix:null,currentFix:()=>null})};if(name==='../map/MapView'||name==='./PlaceSearch')return {default:()=>null};throw Error(name);
 },performance,Math,Date,Map,Set});
 const props={preference:{prefId:'p',routeStops:stops},scopeKey:'a/p',initialCandidate:{name:poi.name,coord:poi.coord,source:'POI_SEARCH'},attractions:[],busy:false,onApply:async()=>true,onClose(){}};
 const render=()=>{cursor=0;effects.length=0;return m.exports.default(props);};render();const setups=[...effects],cleanups=setups.map(fn=>fn());cleanups.forEach(fn=>fn?.());setups.forEach(fn=>fn());let tree=render();assert.equal(nodes(tree).filter(n=>n.props?.['data-route-stop-role']==='WAYPOINT').length,1);const confirm=all(tree,'Button').find(n=>texts(n)==='确认候选填入草稿');assert.ok(confirm,'initial candidate must survive StrictMode lifecycle replay');confirm.props.onClick();tree=render();assert.equal(nodes(tree).filter(n=>n.props?.['data-route-stop-role']==='WAYPOINT').length,1);assert.equal(nodes(tree).filter(n=>n.props?.label==='名称')[1].props.value,poi.name);
}]);
cases.push(
 ['real parent session and child search cleanup preserve the restored external POI offer after StrictMode replay',()=>{
  const {RouteStopEditSession}=harness('src/features/condition/route-stop-selection.ts').exports,{PlaceSearchController}=harness('src/features/condition/place-search-state.ts').exports;
  const session=new RouteStopEditSession({prefId:'p',routeStops:stops},'a/p'),id=session.addWaypoint(),selection={name:poi.name,coord:poi.coord,source:'POI_SEARCH',targetStopId:id};
  session.offer(selection,session.startRequest());const child=new PlaceSearchController({session,search:async()=>({items:[],total:0,searchStatus:'ONLINE'}),onState(){}});
  child.activate();child.dispose();session.close();child.activate();session.activate();session.selectTarget(id);session.offer(selection,session.startRequest());
  // A replaced child also cleans up after the parent restores its externally owned offer.
  child.dispose();child.activate();assert.equal(session.draft.filter(s=>s.role==='WAYPOINT').length,1);assert.equal(session.candidate?.name,poi.name);assert.equal(session.confirmCandidate(),true);assert.equal(session.toStops([])[1].name,poi.name);
 }],
 ['search cleanup preserves a newer external offer but still invalidates its own matching result ticket',async()=>{
  const {RouteStopEditSession}=harness('src/features/condition/route-stop-selection.ts').exports,{PlaceSearchController}=harness('src/features/condition/place-search-state.ts').exports;const session=new RouteStopEditSession({prefId:'p',routeStops:stops},'a/p');let release;
  const child=new PlaceSearchController({session,search:()=>new Promise(yes=>release=yes),schedule:()=>1,clear(){},onState(){}});child.input('合成');child.searchNow();const owned=child.state.ticket;
  session.offer({targetStopId:'o',name:poi.name,coord:poi.coord,source:'POI_SEARCH'},session.startRequest());child.dispose();assert.equal(session.candidate?.name,poi.name);release({items:[],total:0,searchStatus:'ONLINE'});await Promise.resolve();assert.equal(session.matches(owned),false);
  child.activate();child.input('合成');child.searchNow();const current=child.state.ticket;assert.equal(session.matches(current),true);child.dispose();assert.equal(session.matches(current),false);release({items:[],total:0,searchStatus:'ONLINE'});await Promise.resolve();
 }],
 ['explicit search input still clears an externally offered POI before changing selection intent',()=>{
  const {RouteStopEditSession}=harness('src/features/condition/route-stop-selection.ts').exports,{PlaceSearchController}=harness('src/features/condition/place-search-state.ts').exports;const session=new RouteStopEditSession({prefId:'p',routeStops:stops},'a/p');session.offer({targetStopId:'o',name:poi.name,coord:poi.coord,source:'POI_SEARCH'},session.startRequest());const child=new PlaceSearchController({session,search:async()=>({items:[],total:0,searchStatus:'ONLINE'}),schedule:()=>1,clear(){},onState(){}});child.input('用户新意图');assert.equal(session.candidate,null);child.dispose();
 }]
);
cases.push(
 ['supplier display names retain all 128 characters while a 65-character name cannot become a G1 stop',()=>{
  const {normalizeAlongRouteResult,candidateFromAlongPoi}=logic(),name='名'.repeat(128),clean=normalizeAlongRouteResult({...result,items:[{...poi,name}]});assert.equal(clean.items[0].name,name);assert.equal(candidateFromAlongPoi({...poi,name:'名'.repeat(65)},[]),null);
 }],
 ['a long display name has a visible short-name explanation and joining is disabled without silently shortening',()=>{
  const long={...poi,name:'名'.repeat(65)},h=harness('src/features/map/AlongRoutePoiPanel.tsx');const tree=h.render({state:{status:'PARTIAL',result:{...result,items:[long]}},view:{mode:'ROUTE_ORDER',message:'按路线顺序',entries:[{poi:long}]},categories:['PARK'],selectedId:null,onSelect(){},onCategories(){},onJoin(){throw Error('long name must not join');},joinBlockedReason:null});assert.match(texts(tree),/名称较长.*短名/);assert.equal(all(tree,'Button').find(n=>n.props?.['data-testid']==='poi-join').props.disabled,true);assert.equal(texts(tree).includes(long.name),true);
 }]
);
async function clusterHarness(initial) {
 const vm=require('node:vm'),source=fs.readFileSync(path.join(__dirname,'map-lifecycle.cjs'),'utf8');const module={exports:{}};
 let helper=source.slice(0,source.indexOf('const cases = ['));
 helper=helper.replace('async function setup(pending = false, initial = {}) {','async function setup(pending = false, initial = {}) { const stateSlots=[];let stateCursor=0,lastTree;');
 helper=helper.replace('useState: initial => [initial, () => {}]','useState: initial => {const index=stateCursor++;if(!(index in stateSlots))stateSlots[index]=initial;return [stateSlots[index],value=>stateSlots[index]=typeof value===\'function\'?value(stateSlots[index]):value];}');
 helper=helper.replace('refCursor = 0; effectCursor = 0; scheduled = [];','refCursor = 0; stateCursor=0; effectCursor = 0; scheduled = [];');
 helper=helper.replace('module.exports.default(props); refs[0].current','lastTree=module.exports.default(props); refs[0].current');
 helper=helper.replace("document: { createElement: () => ({ style: {}, textContent: '' }) }","document: { createElement: () => ({ style: {}, textContent: '', attributes:{}, handlers:{}, setAttribute(key,value){this.attributes[key]=value;},addEventListener(type,fn){this.handlers[type]=fn;} }) }");
 helper=helper.replace('return { timers, listeners, errors, markers,','return { tree:()=>lastTree,timers, listeners, errors, markers,');
 vm.runInNewContext(helper+'\nmodule.exports={setup};',{module,exports:module.exports,require,__dirname,Map,Set,Promise,Error,URLSearchParams});return module.exports.setup(false,initial);
}
const clusterMembers=[{id:'cluster-1',name:'合成公园一',...coord(113.001),color:'#287b39',symbol:'树'},{id:'cluster-2',name:'合成餐饮二',...coord(113.00101),color:'#b94436',symbol:'餐'}];
const clusterRoute=[{id:'o',seq:0,name:'起',lat:22,lng:113},{id:'d',seq:1,name:'终',lat:22,lng:113.02,geometryQuality:'FULL',geometrySegments:[{points:[coord(113),coord(113.02)],stepIndexes:[0]}],legSource:'amap'}];
cases.push(
 ['cluster click expands every member and choosing the second keeps the map roads camera and follow unchanged',async()=>{
  let picked,gestures=0;const groups=()=>[clusterMembers],h=await clusterHarness({points:clusterRoute,poiGroups:groups,poiScopeKey:'a',onPoiSelect:id=>picked=id,onUserGesture:()=>gestures++});const roads=h.polylines.length,fit=h.fitViews(),centers=h.maps[0].centers.length;
  h.markers.at(-1).handlers.click();assert.equal(picked,undefined,'opening a cluster must not select a representative');await h.rerender({});const dialog=nodes(h.tree()).find(n=>n.props?.['data-testid']==='poi-cluster-dialog');assert.equal(dialog?.props.open,true);const members=nodes(dialog).filter(n=>n.props?.['data-testid']==='poi-cluster-member');assert.equal(members.length,2);members[1].props.onClick();await h.rerender({});assert.equal(picked,'cluster-2');assert.equal(nodes(h.tree()).find(n=>n.props?.['data-testid']==='poi-cluster-dialog').props.open,false);assert.equal(h.created(),1);assert.equal(h.destroyed(),0);assert.equal(h.polylines.length,roads);assert.equal(h.fitViews(),fit);assert.equal(h.maps[0].centers.length,centers);assert.equal(gestures,0);h.cleanup();
 }],
 ['cluster keyboard entry lists members and source or scope changes close stale choices',async()=>{
  let picked;const groups=()=>[clusterMembers],h=await clusterHarness({points:clusterRoute,poiGroups:groups,poiScopeKey:'a',onPoiSelect:id=>picked=id});h.markers.at(-1).options.content.handlers.keydown({key:'Enter',preventDefault(){},stopPropagation(){}});await h.rerender({});let dialog=nodes(h.tree()).find(n=>n.props?.['data-testid']==='poi-cluster-dialog');assert.equal(dialog.props.open,true);const stale=nodes(dialog).filter(n=>n.props?.['data-testid']==='poi-cluster-member')[1].props.onClick;await h.rerender({poiScopeKey:'b'});assert.equal(nodes(h.tree()).find(n=>n.props?.['data-testid']==='poi-cluster-dialog').props.open,false);stale();assert.equal(picked,undefined);h.markers.at(-1).handlers.click();await h.rerender({});assert.equal(nodes(h.tree()).find(n=>n.props?.['data-testid']==='poi-cluster-dialog').props.open,true);await h.rerender({poiGroups:()=>[]});assert.equal(nodes(h.tree()).find(n=>n.props?.['data-testid']==='poi-cluster-dialog').props.open,false);assert.equal(h.created(),1);h.cleanup();
 }],
 ['single marker keeps direct selection and expanded members expose no supplier payload',async()=>{
  let picked;const members=clusterMembers.map(p=>({...p,raw:'G3_CLUSTER_RAW_SENTINEL',address:'G3_CLUSTER_RAW_SENTINEL'})),h=await clusterHarness({points:clusterRoute,poiGroups:()=>[members],poiScopeKey:'a',onPoiSelect:id=>picked=id});h.markers.at(-1).handlers.click();await h.rerender({});assert.doesNotMatch(JSON.stringify(h.tree()),/G3_CLUSTER_RAW_SENTINEL/);await h.rerender({poiGroups:()=>[[clusterMembers[1]]]});h.markers.at(-1).handlers.click();assert.equal(picked,'cluster-2');await h.rerender({});assert.equal(nodes(h.tree()).find(n=>n.props?.['data-testid']==='poi-cluster-dialog').props.open,false);h.cleanup();
 }]
);
cases.push(['late callback from a removed cluster cannot open members from an old POI source or scope',async()=>{
 const groups=()=>[clusterMembers],h=await clusterHarness({points:clusterRoute,poiGroups:groups,poiScopeKey:'a',onPoiSelect(){throw Error('stale source cannot select');}}),stale=h.markers.at(-1).handlers.click;
 await h.rerender({poiGroups:()=>[[clusterMembers[1]]],poiScopeKey:'b'});stale();await h.rerender({});assert.equal(nodes(h.tree()).find(n=>n.props?.['data-testid']==='poi-cluster-dialog').props.open,false);h.cleanup();
}]);
function progressTracker() {const {ForegroundPoiTracker}=logic();assert.equal(typeof ForegroundPoiTracker,'function','fresh unique previous-match tracker required');return new ForegroundPoiTracker();}
const trackedLegs=[{...leg,mode:'WALK'}];
const progressFix=(lng,elapsedMillis)=>({...coord(lng),accuracyMeters:20,elapsedMillis,system:'GCJ02'});
cases.push(
 ['a fresh unique previous projection rejects a large jump without advancing its trusted position',()=>{
  const t=progressTracker();t.bind('a/p',context,trackedLegs,true);assert.equal(t.sort([poi],trackedLegs,progressFix(113.003,1000),2000).mode,'FORWARD');const previous=JSON.stringify(t.previous);const jumped=t.sort([poi],trackedLegs,progressFix(113.016,2000),3000);assert.equal(jumped.mode,'ROUTE_ORDER');assert.match(jumped.message,/变化|跳/);assert.equal(JSON.stringify(t.previous),previous);assert.equal(jumped.entries[0].aheadMeters,undefined);
 }],
 ['a fresh unique previous projection rejects obvious reverse movement without inventing completed activities',()=>{
  const t=progressTracker();t.bind('a/p',context,trackedLegs,true);t.sort([poi],trackedLegs,progressFix(113.016,1000),2000);const time=t.previous.elapsedMillis;const reverse=t.sort([poi],trackedLegs,progressFix(113.005,2000),3000);assert.equal(reverse.mode,'ROUTE_ORDER');assert.match(reverse.message,/反向/);assert.equal(t.previous.elapsedMillis,time);
 }],
 ['expired reset scope revision actual geometry hidden offline and null fix never inherit a trusted match',()=>{
  const t=progressTracker();t.bind('a/p',context,trackedLegs,true);t.sort([poi],trackedLegs,progressFix(113.003,1000),2000);assert.equal(t.sort([poi],trackedLegs,progressFix(113.016,40000),40001).mode,'FORWARD');t.reset();assert.equal(t.previous,null);
  const begin=()=>{t.bind('a/p',context,trackedLegs,true);t.sort([poi],trackedLegs,progressFix(113.003,50000),50001);assert.ok(t.previous);};
  for(const change of [()=>t.bind('b/p',context,trackedLegs,true),()=>t.bind('a/p',{...context,geometryRevision:'r2'},trackedLegs,true),()=>t.bind('a/p',context,[{...trackedLegs[0]}],true),()=>t.bind('a/p',context,trackedLegs,false),()=>t.bind('a/p',null,trackedLegs,true),()=>t.bind('a/p',{...context,expiresAt:'2000-01-01'},trackedLegs,true)]){begin();change();assert.equal(t.previous,null);}
  begin();t.sort([poi],trackedLegs,null,50002);assert.equal(t.previous,null);begin();t.sort([poi],trackedLegs,progressFix(113.003,1000),50002);assert.equal(t.previous,null);
 }],
 ['same-fix rerenders do not advance the previous match and contradictory same-time projections degrade',()=>{
  const t=progressTracker();t.bind('a/p',context,trackedLegs,true);const fix=progressFix(113.003,1000);t.sort([poi],trackedLegs,fix,2000);const previous=JSON.stringify(t.previous);for(let n=0;n<6;n++){assert.equal(t.sort([poi],trackedLegs,{...fix},2001+n).mode,'FORWARD');assert.equal(JSON.stringify(t.previous),previous);}const conflicting=t.sort([poi],trackedLegs,progressFix(113.016,1000),2010);assert.equal(conflicting.mode,'ROUTE_ORDER');assert.match(conflicting.message,/不一致|矛盾/);assert.equal(JSON.stringify(t.previous),previous);assert.equal(JSON.stringify(t),'{}','tracker must not serialize route geometry or a coordinate history');
 }],
 ['previous position never forces a self-crossing or gap branch into foreground ordering',()=>{
  const t=progressTracker();t.bind('a/p',context,trackedLegs,true);t.sort([poi],trackedLegs,progressFix(113.003,1000),2000);const cross=[{...leg,mode:'WALK',geometrySegments:[{points:[coord(113,22),coord(113.02,22.02),coord(113,22.02),coord(113.02,22)],stepIndexes:[0]}]}];t.bind('a/p',context,cross,true);assert.equal(t.sort([poi],cross,{...coord(113.01,22.01),accuracyMeters:20,elapsedMillis:2000},3000).mode,'ROUTE_ORDER');const gap=[{...leg,mode:'WALK',geometryQuality:'PARTIAL',gaps:[{}]}];t.bind('a/p',context,gap,true);assert.equal(t.sort([poi],gap,progressFix(113.003,2000),3000).mode,'ROUTE_ORDER');
 }]
);
function trackedUi(entry,app,boundary={}) {
 const vm=require('node:vm'),source=fs.readFileSync(path.join(__dirname,'ui-regressions.cjs'),'utf8');const mod={exports:{}};
 let code=source.slice(0,source.indexOf('const origin = ')).replace('function harness(entry, app = {}) {','function harness(entry, app = {}, boundary = {}) {');
 code=code.replace("if (name.endsWith('api/client')) return { ApiError: Error };","if (name.endsWith('api/client')) return load(path.join(root,'src/api/client.ts'));");
 code=code.replace('return { exports, render(props = {})','return { exports,modules,render(props = {})');
 code=code.replace('setTimeout, clearTimeout, performance }, { filename: file });','setTimeout:boundary.setTimeout??setTimeout, clearTimeout:boundary.clearTimeout??clearTimeout, performance:boundary.performance??performance,window:boundary.window,document:boundary.document,navigator:boundary.navigator,localStorage:boundary.localStorage,fetch:boundary.fetch,AbortSignal }, { filename: file });');
 vm.runInNewContext(code+'\nmodule.exports={harness};',{module:mod,exports:mod.exports,require,__dirname,Map,Set,Date,Math,Error,Promise,URL,URLSearchParams,AbortController,AbortSignal,setTimeout,clearTimeout,performance});
 const h=mod.exports.harness(entry,app,boundary),module=h.modules.get(path.resolve(__dirname,'../src/features/map/along-route-state.ts')),native=module.ForegroundPoiTracker,instances=[];assert.equal(typeof native,'function');
 module.ForegroundPoiTracker=new Proxy(native,{construct(target,args){const instance=Reflect.construct(target,args,target);instance.observed=[];for(const name of ['bind','sort']){const real=instance[name];instance[name]=function(...params){instance.observed.push({name,params});return Reflect.apply(real,this,params);};}instances.push(instance);return instance;}});return {h,instances};
}
cases.push(
 ['planning wires one real tracker to the existing native location flow and same-fix category renders send no extra query',async()=>{
  let elapsed=1000,watchCalls=0,fixCallback,requests=0;const timers=new Map(),storage=new Map([['askway.token','synthetic-token']]);const boundary={performance:{now:()=>elapsed},window:{isSecureContext:true,addEventListener(){},removeEventListener(){},setInterval:fn=>{timers.set('location',fn);return 1;},clearInterval(){}},document:{hidden:false,addEventListener(){},removeEventListener(){}},navigator:{permissions:{query:async()=>({state:'granted'})},geolocation:{watchPosition:fn=>{watchCalls++;fixCallback=fn;return 1;},clearWatch(){}}},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetch:async()=>{requests++;return {json:async()=>({code:0,data:{...result,items:[{...poi,coord:{lat:0,lng:.01},positions:[{legSeq:1,segmentIndex:0,offsetMeters:1111}]}]}})};},setTimeout:fn=>{timers.set(fn,fn);return fn;},clearTimeout:id=>timers.delete(id)};
  const route=[{...leg,mode:'WALK',from:{name:'合成起',coord:{lat:0,lng:0}},to:{name:'合成终',coord:{lat:0,lng:.02}},geometrySegments:[{points:[{lat:0,lng:0},{lat:0,lng:.02}],stepIndexes:[0]}]}],plan={status:'OK',planReceipt:'p',activities:[],legs:route,origin:route[0].from,destination:route[0].to,summary:{},validation:{passed:true},warnings:[],adjustments:[]},app={token:'A',user:{userId:'A'},condition:{preference:{prefId:'p',status:'CONFIRMED'}},attractions:[],itinerary:plan,busy:false,routeGeometryForTest:{legs:route,running:false,changedLegSeqs:[],routeSelections:[],alongRouteContext:context}};
  const {h,instances}=trackedUi('src/features/itinerary/ItineraryPanel.tsx',app,boundary);let tree=h.render();h.flushEffects();for(let n=0;n<20;n++)await Promise.resolve();const map=nodes(tree).find(n=>n.type?.name==='MapView');map.props.location.request();for(let n=0;n<20;n++)await Promise.resolve();assert.equal(watchCalls,1);fixCallback({coords:{latitude:0,longitude:.002,accuracy:20},timestamp:Date.now()});tree=h.render();assert.equal(instances.length,1);const tracker=instances[0],last=JSON.stringify(tracker.previous);assert.ok(tracker.previous);const baselineRequests=requests;for(let n=0;n<4;n++){const panel=nodes(tree).find(n=>n.type?.name==='AlongRoutePoiPanel');panel.props.onCategories(n%2?['PARK']:['PARK','FOOD']);tree=h.render();assert.equal(JSON.stringify(tracker.previous),last);}assert.equal(requests,baselineRequests);assert.equal(watchCalls,1);const displayedMap=nodes(tree).find(n=>n.type?.name==='MapView'),sort=tracker.observed.filter(c=>c.name==='sort').at(-1);assert.equal(sort.params[2]===displayedMap.props.location.fix,true);
  await new Promise(r=>setTimeout(r,5));elapsed=2000;fixCallback({coords:{latitude:0,longitude:.016,accuracy:20},timestamp:Date.now()});tree=h.render();assert.equal(nodes(tree).find(n=>n.type?.name==='AlongRoutePoiPanel').props.view.mode,'ROUTE_ORDER');assert.equal(requests,baselineRequests);
 }],
 ['history binds a stable real tracker but keeps route ordering when it has no existing location flow',()=>{
  const route=[{...leg,mode:'WALK',from:{name:'合成起',coord:coord(113)},to:{name:'合成终',coord:coord(113.02)}}],detail={version:{versionId:'v',versionNo:1,createdAt:'2026-01-01',summary:{},confirmedPrefSnapshot:{}},activities:[],legs:[],onlineJourney:{activities:[],legs:route,origin:route[0].from,destination:route[0].to,summary:{},validation:{passed:true},warnings:[],queriedAt:'2026-01-01T00:00:00Z'},alongRouteContext:context},app={token:'A',user:{userId:'A'},condition:{preference:{prefId:'p'}},attractions:[],versions:[],latestTrip:detail};const {h,instances}=trackedUi('src/features/trips/TripsPage.tsx',app);let tree=h.render();all(tree,'Tabs').find(n=>n.props.value==='baseline').props.onChange({},'online');tree=h.render();assert.equal(instances.length,1);const tracker=instances[0],last=tracker.observed.filter(c=>c.name==='sort').at(-1);assert.equal(last.params[2],null);assert.equal(tracker.previous,null);const map=nodes(tree).find(n=>n.type?.name==='MapView');assert.equal(map.props.location,undefined);assert.equal(Boolean(map.props.enableLocation),false);assert.equal(nodes(tree).find(n=>n.type?.name==='AlongRoutePoiPanel').props.view.mode,'ROUTE_ORDER');h.render();assert.equal(instances.length,1);
 }]
);
const refreshIntent={intentToken:'G3_SYNTHETIC_INTENT_DO_NOT_PERSIST',expiresAt:'2099-01-01T00:00:00Z'};
const versionTrip=(versionId='v1',withContext=true)=>({version:{versionId,versionNo:1,status:'CONFIRMED',createdAt:'2026-01-01',summary:{routeSnapshotKind:'SELECTION_ONLY'},confirmedPrefSnapshot:{}},activities:[],routeStops:stops,legs:[],origin:stops[0],destination:stops[1],onlineJourney:{activities:[],routeStops:stops,legs:[],origin:stops[0],destination:stops[1],summary:{},validation:{passed:true},warnings:[],queriedAt:'2026-01-01'},...(withContext?{alongRouteContext:context}:{})});
function versionOperation(deps){assert.equal(fs.existsSync(path.join(__dirname,'../src/features/trips/version-route-refresh.ts')),true,'explicit version refresh operation required');const {VersionRouteRefreshOperation}=harness('src/features/trips/version-route-refresh.ts').exports;return new VersionRouteRefreshOperation(deps);}
function intentApiHarness(){const vm=require('node:vm'),ts=require('../node_modules/typescript'),mods=new Map(),requests=[],storage=new Map();let reply=refreshIntent;const root=path.resolve(__dirname,'../src');function load(file){file=path.resolve(root,file);if(!path.extname(file))file+='.ts';if(mods.has(file))return mods.get(file);const mod={exports:{}};mods.set(file,mod.exports);vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require:name=>load(path.relative(root,path.resolve(path.dirname(file),name))),localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetch:async(url,options)=>{requests.push({url,method:options.method,body:options.body});return {json:async()=>({code:0,data:reply})};},AbortController,AbortSignal,URLSearchParams,setTimeout,clearTimeout,Error,Date});return mod.exports;}return {api:load('api/endpoints.ts'),client:load('api/client.ts'),requests,storage,reply:value=>{reply=value;}};}
cases.push(
 ['ordinary latest and version reads never request an along-route refresh intent',async()=>{const h=intentApiHarness();h.reply(versionTrip());await h.api.getLatestTrip(true);await h.api.getTripById('v1',true);assert.equal(h.requests.length,2);assert.equal(h.requests.every(r=>r.method==='GET'),true);assert.equal(h.requests.some(r=>new URL(r.url,'https://unit.invalid').searchParams.has('alongRouteRefreshIntent')),false);}],
 ['explicit API preparation sends empty JSON and places the opaque token only on its same-version refresh GET',async()=>{const h=intentApiHarness();assert.equal(typeof h.api.prepareAlongRouteRefreshIntent,'function');const id='version with spaces',nonce=await h.api.prepareAlongRouteRefreshIntent(id);assert.equal(h.requests.length,1);assert.equal(h.requests[0].method,'POST');assert.equal(Object.keys(JSON.parse(h.requests[0].body)).length,0);assert.equal(new URL(h.requests[0].url,'https://unit.invalid').pathname.includes(encodeURIComponent(id)),true);h.reply(versionTrip(id));await h.api.getTripById(id,true,nonce.intentToken);const query=new URL(h.requests[1].url,'https://unit.invalid');assert.equal(query.searchParams.get('refreshRoute'),'true');assert.equal(query.searchParams.get('alongRouteRefreshIntent')===refreshIntent.intentToken,true);assert.equal(h.storage.size,0);}],
 ['only explicit begin prepares once and private intent data is absent from serialized operation state',async()=>{const sequence=[],op=versionOperation({prepare:async(id,current)=>{assert.equal(current(),true);sequence.push('prepare:'+id);return {...refreshIntent,raw:refreshIntent.intentToken};},load:async(id,token,current)=>{assert.equal(current(),true);assert.equal(token===refreshIntent.intentToken,true);sequence.push('get:'+id);return versionTrip(id);}});op.bind('account-a','v1');assert.equal(sequence.length,0);const result=await op.begin();assert.equal(result.detail.version.versionId,'v1');assert.equal(sequence.join(','),'prepare:v1,get:v1');assert.equal(JSON.stringify(op).includes(refreshIntent.intentToken),false);}],
 ['same-operation retry reuses the issued intent while retry without a click grants nothing',async()=>{let prepares=0,gets=0;const tokens=[],op=versionOperation({prepare:async()=>{prepares++;return refreshIntent;},load:async(id,token)=>{tokens.push(token);if(++gets===1)throw Error(refreshIntent.intentToken);return versionTrip(id);}});op.bind('a','v1');assert.equal(await op.retry(),null);assert.equal(prepares,0);assert.equal(await op.begin(),null);assert.equal(op.state.canRetry,true);assert.equal(JSON.stringify(op.state).includes(refreshIntent.intentToken),false);assert.ok(await op.retry());assert.equal(prepares,1);assert.equal(gets,2);assert.equal(tokens[0]===tokens[1],true);}],
 ['old-server preparation failure preserves the main route without trusting a new unsolicited POI context',async()=>{let prepares=0,gets=0;const op=versionOperation({prepare:async()=>{prepares++;throw {code:1004,message:refreshIntent.intentToken};},load:async(id,token)=>{gets++;assert.equal(token,undefined);return versionTrip(id);}});op.bind('a','v1');const result=await op.begin();assert.equal(result.detail.version.versionId,'v1');assert.equal(result.detail.onlineJourney.validation.passed,true);assert.equal(result.detail.alongRouteContext,undefined);assert.ok(op.state.notice);assert.equal(JSON.stringify(op).includes(refreshIntent.intentToken),false);await op.retry();assert.equal(prepares,1);assert.equal(gets,2);}],
 ['expired intents remain stable tombstones on retry while the main route stays readable',async()=>{let prepares=0;const tokens=[],op=versionOperation({prepare:async()=>{prepares++;return {...refreshIntent,expiresAt:'2000-01-01'};},load:async(id,token)=>{tokens.push(token);return versionTrip(id);}});op.bind('a','v1');const result=await op.begin();assert.equal(result.detail.version.versionId,'v1');assert.equal(result.detail.alongRouteContext,undefined);assert.ok(op.state.notice);await op.retry();assert.equal(prepares,1);assert.equal(tokens[0]===tokens[1],true);}],
 ['account or version change drops a late preparation without starting any GET',async()=>{for(const [scope,id]of [['b','v1'],['a','v2']]){let release,gets=0;const op=versionOperation({prepare:()=>new Promise(yes=>release=yes),load:async v=>{gets++;return versionTrip(v);}});op.bind('a','v1');const old=op.begin();op.bind(scope,id);release(refreshIntent);assert.equal(await old,null);assert.equal(gets,0);assert.equal(await op.retry(),null);}}],
 ['a late version GET cannot overwrite the current explicit operation or release its pending work',async()=>{const pending=new Map(),op=versionOperation({prepare:async()=>refreshIntent,load:id=>new Promise(yes=>pending.set(id,yes))});op.bind('a','v1');const old=op.begin();for(let n=0;n<5;n++)await Promise.resolve();op.bind('a','v2');const current=op.begin();for(let n=0;n<5;n++)await Promise.resolve();pending.get('v1')(versionTrip('v1'));assert.equal(await old,null);assert.equal(['PREPARING','LOADING'].includes(op.state.phase),true);pending.get('v2')(versionTrip('v2'));assert.equal((await current).detail.version.versionId,'v2');}],
 ['AppContext passive reads never prepare and explicit wrappers pass only their local intent to the version reader',async()=>{const h=createHarness();await h.login();let prepares=0;h.api.prepareAlongRouteRefreshIntent=async()=>{prepares++;return refreshIntent;};h.api.getLatestTrip=async()=>versionTrip();let args;h.api.getTripById=async(...values)=>{args=values;return versionTrip(values[0]);};await h.render().loadLatest();await h.render().loadTripById('v1');assert.equal(prepares,0);assert.equal(args[2],undefined);assert.equal(typeof h.render().prepareTripRouteRefresh,'function');const intent=await h.render().prepareTripRouteRefresh('v1');await h.render().loadTripById('v1',{alongRouteRefreshIntent:intent.intentToken,isCurrent:()=>true});assert.equal(prepares,1);assert.equal(args[2]===refreshIntent.intentToken,true);assert.equal(JSON.stringify(h.render()).includes(refreshIntent.intentToken),false);}],
 ['AppContext cancellation fences old preparation and GET auth failures before they can affect another version or account',async()=>{const h=createHarness();await h.login();let release;h.api.prepareAlongRouteRefreshIntent=()=>new Promise(yes=>release=yes);assert.equal(typeof h.render().prepareTripRouteRefresh,'function');const preparing=h.render().prepareTripRouteRefresh('v1');await h.render().doLogin('B','password');release(refreshIntent);await assert.rejects(preparing,e=>e.name==='AbortError');assert.equal(h.render().token,'B');let active=true,reject;h.api.getTripById=()=>new Promise((_yes,no)=>reject=no);const reading=h.render().loadTripById('v1',{alongRouteRefreshIntent:refreshIntent.intentToken,isCurrent:()=>active});active=false;reject(new h.client.ApiError(1003,refreshIntent.intentToken));await assert.rejects(reading,e=>e.name==='AbortError');assert.equal(h.render().token,'B');assert.equal(JSON.stringify(h.render()).includes(refreshIntent.intentToken),false);}],
 ['version rows and page effects stay passive while the visible refresh button performs prepare then same-version GET',async()=>{let prepares=0,latest=0;const reads=[],trip=versionTrip('v1',false),app={token:'A',user:{userId:'A'},condition:{preference:{prefId:'p'}},attractions:[],versions:[trip.version],latestTrip:trip,loadVersions:async()=>{},loadLatest:async()=>{latest++;},prepareTripRouteRefresh:async id=>{prepares++;assert.equal(id,'v1');return refreshIntent;},loadTripById:async(id,opts)=>{reads.push({id,opts});return versionTrip(id);}};const h=harness('src/features/trips/TripsPage.tsx',app);let tree=h.render();h.flushEffects();assert.equal(prepares,0);assert.equal(latest,1);await all(tree,'ListItemButton')[0].props.onClick();tree=h.render();assert.equal(prepares,0);assert.equal(reads[0].opts,undefined);const refresh=nodes(tree).find(n=>n.props?.['data-testid']==='trip-online-refresh');assert.ok(refresh);await refresh.props.onClick();tree=h.render();assert.equal(prepares,1);assert.equal(reads.at(-1).id,'v1');assert.equal(reads.at(-1).opts.alongRouteRefreshIntent===refreshIntent.intentToken,true);assert.equal(JSON.stringify(tree).includes(refreshIntent.intentToken),false);}],
 ['failed explicit UI refresh leaves its main version visible and retries the identical operation token',async()=>{let prepares=0,gets=0;const tokens=[],trip=versionTrip('v1',false),app={token:'A',user:{userId:'A'},condition:{preference:{prefId:'p'}},attractions:[],versions:[],latestTrip:trip,prepareTripRouteRefresh:async()=>{prepares++;return refreshIntent;},loadTripById:async(id,opts)=>{tokens.push(opts?.alongRouteRefreshIntent);if(++gets===1)throw Error(refreshIntent.intentToken);return versionTrip(id);}};const h=harness('src/features/trips/TripsPage.tsx',app);let tree=h.render();const refresh=nodes(tree).find(n=>n.props?.['data-testid']==='trip-online-refresh');assert.ok(refresh);await refresh.props.onClick();tree=h.render();assert.match(texts(tree),/版本 V1/);const retry=nodes(tree).find(n=>n.props?.['data-testid']==='trip-online-refresh-retry');assert.ok(retry);assert.equal(JSON.stringify(tree).includes(refreshIntent.intentToken),false);await retry.props.onClick();assert.equal(prepares,1);assert.equal(tokens[0]===tokens[1],true);}],
 ['opening another version during preparation cancels its nonce chain and never issues an intent GET for the old version',async()=>{let release;const reads=[],v1=versionTrip('v1',false),v2=versionTrip('v2',false),app={token:'A',user:{userId:'A'},condition:{preference:{prefId:'p'}},attractions:[],versions:[v2.version],latestTrip:v1,prepareTripRouteRefresh:()=>new Promise(yes=>release=yes),loadTripById:async(id,opts)=>{reads.push({id,opts});return versionTrip(id,false);}};const h=harness('src/features/trips/TripsPage.tsx',app);let tree=h.render();const refresh=nodes(tree).find(n=>n.props?.['data-testid']==='trip-online-refresh');assert.ok(refresh);const old=refresh.props.onClick();await all(tree,'ListItemButton')[0].props.onClick();release(refreshIntent);await old;tree=h.render();assert.equal(reads.length,1);assert.equal(reads[0].id,'v2');assert.equal(reads[0].opts,undefined);assert.match(texts(tree),/版本 V1/);assert.equal(JSON.stringify(tree).includes(refreshIntent.intentToken),false);}]
);
cases.push(['active explicit GET errors preserve normal auth handling without copying the opaque intent into global UI state',async()=>{
 const h=createHarness();await h.login();h.api.getTripById=async()=>{throw new h.client.ApiError(5000,refreshIntent.intentToken);};await assert.rejects(h.render().loadTripById('v1',{alongRouteRefreshIntent:refreshIntent.intentToken,isCurrent:()=>true}));assert.equal(JSON.stringify(h.render()).includes(refreshIntent.intentToken),false);assert.equal(h.render().token,'A');
 h.api.prepareAlongRouteRefreshIntent=async()=>{throw new h.client.ApiError(1003,refreshIntent.intentToken);};await assert.rejects(h.render().prepareTripRouteRefresh('v1',{isCurrent:()=>true}));assert.equal(h.render().token,null);assert.equal(JSON.stringify(h.render()).includes(refreshIntent.intentToken),false);
}]);
module.exports={cases};
if(require.main===module)(async()=>{let failed=0;for(const [name,test]of cases){try{await test();process.stdout.write('PASS '+name+'\n');}catch(error){failed++;process.stdout.write('FAIL '+name+': '+error.message+'\n');}}process.stdout.write(`${cases.length-failed}/${cases.length} passed\n`);process.exitCode=failed?1:0;})();













