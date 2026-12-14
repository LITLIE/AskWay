/** Executes production AppContext/TSX with API, hook and storage substitutes.
 * Real browser, native storage events and React scheduling remain integration-test concerns.
 * No files, caches, network calls or package installs are performed by this test.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createHarness,deferred}=require('./state-regressions.cjs');
const {harness,all,nodes,texts}=require('./ui-regressions.cjs');
const root=path.resolve(__dirname,'..'),ts=require(path.join(root,'node_modules/typescript'));
const clone=x=>JSON.parse(JSON.stringify(x));
const stops=[{attractionId:'ZS-001',stayMinutes:0},{attractionId:'ZS-002',stayMinutes:35}];
function view(owner='A',revision='2026-11-29T01:00:00.000Z'){
  return {preference:{prefId:'pref-'+owner,userId:owner,status:'CONFIRMED',updatedAt:revision,origin:'起点',destination:'终点',tripDate:'2026-12-20',partySize:2,budgetAmount:300,mustVisit:[],avoidVisit:[],fieldStates:{}},missing:[],conflicts:[]};
}
async function setup(){
  const h=createHarness(),views=new Map([['A',view('A')],['B',view('B')]]),calls=[];
  h.api.getCondition=async()=>views.get(h.client.getToken());
  h.api.applyEditorialRoute=async(id,payload)=>{calls.push({id,payload:clone(payload),owner:h.client.getToken()});const old=views.get(h.client.getToken());const next={...old,preference:{...old.preference,status:'DRAFT',updatedAt:'2026-11-29T02:00:00.000Z',routeStops:clone(payload.stops),mustVisit:[],waypointMode:'MANUAL'}};views.set(h.client.getToken(),next);return next;};
  await h.login();
  return {...h,calls,views,expected:()=>{const p=h.render().condition.preference;return{prefId:p.prefId,updatedAt:p.updatedAt}},apply:()=>h.render().applyEditorial('article-1',(()=>{const p=h.render().condition.preference;return{prefId:p.prefId,updatedAt:p.updatedAt}})(),stops,'application-1')};
}
const memoryStorage=()=>{const values=new Map();return{values,getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)}};
function component(entry,app,options={}){
  let cursor=0,tree,mounted=true,dirty=false;const slots=[],effects=new Map(),pending=[],modules=new Map(),timers=new Map();let timerId=0;
  const storage=options.storage??memoryStorage();
  const react={
    useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],value=>{if(!mounted)return;const next=typeof value==='function'?value(slots[i]):value;if(!Object.is(next,slots[i])){slots[i]=next;dirty=true;}}]},
    useRef(initial){const i=cursor++;if(!(i in slots))slots[i]={current:initial};return slots[i]},
    useEffect(fn,deps){const i=cursor++,prior=effects.get(i);if(!prior||!deps||deps.some((v,j)=>!Object.is(v,prior.deps?.[j]))){effects.set(i,{deps,cleanup:prior?.cleanup});pending.push({i,fn});}},
    useMemo:fn=>fn(),useCallback:fn=>fn,
  };
  const api=options.api??{get:async()=>({items:[],total:0}),post:async()=>({}),patch:async()=>({}),put:async()=>({}),del:async()=>({})};
  const contentApi={posts:async()=>({items:[],total:0}),articles:async()=>({items:[],total:0}),profile:async()=>({role:'USER'}),...options.contentApi};
  const jsx=(type,props)=>({type,props});
  function load(file){
    if(!path.extname(file))file+=fs.existsSync(file+'.tsx')?'.tsx':'.ts';if(modules.has(file))return modules.get(file);
    const module={exports:{}};modules.set(file,module.exports);
    const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
    vm.runInNewContext(code,{module,exports:module.exports,require(name){
      if(name==='react')return react;if(name==='react/jsx-runtime')return{jsx,jsxs:jsx,Fragment:'Fragment'};
      if(name==='react-router-dom')return{useNavigate:()=>()=>{},useLocation:()=>({state:null}),useSearchParams:()=>[new URLSearchParams()]};
      if(name==='@mui/material')return new Proxy({},{get:(_o,key)=>key});
      if(name.startsWith('@mui/icons-material/'))return{default:name.split('/').pop()};
      if(name.endsWith('state/AppContext'))return{useAppContext:()=>app};
      if(name.endsWith('api/client'))return{api,getToken:()=>app.token};
      if(name.endsWith('api/content'))return{contentApi,messageOf:e=>e.message,statusLabel:s=>s};
      if(name.endsWith('components/ContentState'))return{default:'ContentState'};
      if(options.stubChildren?.some(child=>name.endsWith(child)))return{default:name.split('/').pop()};
      if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name));throw Error('Unexpected import '+name);
    },Date,Math,Map,Set,Promise,Error,AbortController,URL,URLSearchParams,sessionStorage:storage,crypto:{randomUUID:()=>`request-${++timerId}`},FileReader:options.FileReader,
    setTimeout(fn){const i=++timerId;timers.set(i,fn);return i},clearTimeout(i){timers.delete(i)},fetch:()=>{throw Error('Network forbidden in unit test');}}, {filename:file});
    return module.exports;
  }
  const production=load(path.join(root,entry));
  function render(){cursor=0;dirty=false;tree=production.default();return tree}
  function flush(){if(!mounted)return tree;for(let count=0;count<20;count++){if(dirty||!tree)render();const jobs=pending.splice(0);for(const {i,fn}of jobs){effects.get(i)?.cleanup?.();const cleanup=fn();effects.get(i).cleanup=typeof cleanup==='function'?cleanup:undefined;}if(!dirty&&!pending.length)return tree;}throw Error('Effect loop');}
  return{app,api,storage,render(){render();return flush()},tree:()=>tree,flush,runTimers(){const jobs=[...timers.values()];timers.clear();jobs.forEach(fn=>fn())},unmount(){mounted=false;for(const effect of effects.values())effect.cleanup?.();timers.clear();},exports:production};
}
const input=h=>all(h.tree(),'TextField').find(n=>n.props.inputProps?.['aria-label']==='出行想法');
const field=(h,label)=>all(h.tree(),'TextField').find(n=>n.props.label===label);
const button=(h,label)=>all(h.tree(),'Button').find(n=>texts(n)===label);
const send=h=>all(h.tree(),'IconButton').find(n=>n.props['aria-label']==='发送出行想法');
const tick=async()=>{for(let i=0;i<8;i++)await Promise.resolve()};
function dialogApp(){return{token:'A-token',user:{userId:'A'},messages:[],busy:false,sending:false,sendMessage:async()=>true,cancelDialog(){},refreshCondition(){},openAuth(){}}}
function communityApp(){return{token:'A-token',user:{userId:'A'},attractions:[],attractionName:id=>id,openAuth(){}}}

const attractionFixture=(id='ZS-001')=>({attractionId:id,name:'合成景点'+id,type:'海滨公园',lat:22.2,lng:113.5,coordSystem:'GCJ02',stayDurationMin:30,openInfo:{state:'KNOWN',text:'历史开放参考'},feeInfo:{state:'UNKNOWN',amount:0,text:'收费尚未核验'},verifyStatus:'UNVERIFIED',safetyNote:'留意现场围挡',sourceRefs:['公开资料待现场核实','https://example.invalid/reference','javascript:unsafe']});
const editorialFixture=()=>({id:'editorial-fixture',title:'合成攻略',summary:'合成简介',body:'合成编辑建议',city:'珠海',theme:'海湾初见',tags:['慢游'],coverKey:'bay',sourceRefs:[{label:'来源',url:'https://example.invalid/'}],verificationStatus:'UNVERIFIED',status:'PUBLISHED',version:1,updatedAt:'2026-11-30',favorite:false,stops:[{attractionId:'ZS-001',stayMinutes:1200,attraction:attractionFixture()},{attractionId:'ZS-002',stayMinutes:0,attraction:attractionFixture('ZS-002')}]});
const cases=[
 ['catalog attraction details label unverified facts and never turn unknown zero fee into free admission',()=>{
  const tree=harness('src/features/discover/AttractionDetails.tsx').render({attraction:attractionFixture()});const text=texts(tree).replace(/\s+/g,'');
  assert.match(text,/查看合成景点ZS-001景点资料/);assert.match(text,/目录资料：未核验/);assert.match(text,/开放参考（未核验）/);assert.match(text,/收费参考（未核验）/);assert.match(text,/不是实时营业或收费查询/);assert.match(text,/参考位置不保证是可通行入口/);assert.doesNotMatch(text,/免费|¥0/);
  const links=all(tree,'a');assert.equal(links.length,1);assert.equal(links[0].props.href,'https://example.invalid/reference');assert.equal(links[0].props.rel,'noopener noreferrer');
 }],
 ['verified catalog markers remain historical reference rather than a real-time guarantee',()=>{
  const attraction={...attractionFixture(),verifyStatus:'VERIFIED',feeInfo:{state:'KNOWN',amount:20,text:'目录票价参考20元'}};
  const text=texts(harness('src/features/discover/AttractionDetails.tsx').render({attraction})).replace(/\s+/g,'');assert.match(text,/目录标记：已核验/);assert.match(text,/不保证今天的现场安排不变/);assert.match(text,/收费参考（目录记录）/);
 }],
 ['editorial stop contract accepts zero through 1440 and rejects blank fractional or oversized stays',()=>{
  const rules=harness('src/features/discover/editorial-route.ts').exports;
  assert.equal(rules.EDITORIAL_STAY_MAX,1440);for(const n of [0,720,721,1200,1440])assert.equal(rules.validEditorialStops([{attractionId:'A',stayMinutes:n},{attractionId:'B',stayMinutes:0}]),true);
  for(const n of [-1,1441,1.5,NaN,Infinity])assert.equal(rules.validEditorialStops([{attractionId:'A',stayMinutes:n},{attractionId:'B',stayMinutes:0}]),false);
  assert.ok(Number.isNaN(rules.parseEditorialStay('')));assert.equal(rules.parseEditorialStay('0'),0);assert.equal(rules.validEditorialStops([{attractionId:'A',stayMinutes:0},{attractionId:'A',stayMinutes:0}]),false);
 }],
 ['discovery exposes read-only attraction details and allows a 1440-minute reference without applying on browse',async()=>{
  const article=editorialFixture();let writes=0;const app={...communityApp(),condition:view(),attractions:article.stops.map(s=>s.attraction),applyEditorial:async()=>{writes++;return true}};
  const h=component('src/features/discover/DiscoverPage.tsx',app,{contentApi:{articles:async()=>({items:[article],total:1})}});h.render();h.runTimers();await tick();h.render();button(h,'阅读攻略与路线灵感').props.onClick();h.render();
  assert.equal(nodes(h.tree()).filter(n=>n.type?.name==='AttractionDetails').length,2);assert.equal(writes,0);button(h,'预览并编辑路线点').props.onClick();h.render();
  const accept=all(h.tree(),'FormControlLabel').find(n=>n.props.label==='我已核对替换范围，同意应用到当前草稿');accept.props.control.props.onChange(null,true);h.render();
  const stay=all(h.tree(),'TextField').find(n=>n.props.label==='参考停留/分');assert.equal(stay.props.inputProps.max,1440);assert.equal(button(h,'明确应用到当前草稿').props.disabled,false);
  stay.props.onChange({target:{value:'1440'}});h.render();assert.equal(button(h,'明确应用到当前草稿').props.disabled,false);
  all(h.tree(),'TextField').find(n=>n.props.label==='参考停留/分').props.onChange({target:{value:''}});h.render();assert.equal(button(h,'明确应用到当前草稿').props.disabled,true);assert.equal(writes,0);
 }],
 ['admin editorial stay field uses the same 1440 bound and blocks invalid values before save',async()=>{
  const article=editorialFixture(),app={...communityApp(),attractions:article.stops.map(s=>s.attraction)};let writes=0;
  const api={get:async path=>path.includes('overview')?{}:path.includes('/discover?')?{items:[article],total:1}:{items:[],total:0},patch:async()=>{writes++},post:async()=>{writes++}};
  const h=component('src/features/admin/AdminPage.tsx',app,{api,contentApi:{profile:async()=>({role:'ADMIN'})},stubChildren:['community/CommunityPage']});h.render();await tick();h.render();await tick();h.render();
  all(h.tree(),'Tabs')[0].props.onChange(null,'discover');h.render();await tick();h.render();button(h,'编辑 / 发布 / 下架').props.onClick();h.render();
  const stay=all(h.tree(),'TextField').find(n=>n.props.label==='参考停留/分');assert.equal(stay.props.inputProps.max,1440);assert.equal(all(h.tree(),'Button').find(n=>texts(n).replace(/\s+/g,'')==='保存并发布').props.disabled,false);
  stay.props.onChange({target:{value:'1441'}});h.render();assert.equal(all(h.tree(),'Button').find(n=>texts(n).replace(/\s+/g,'')==='保存并发布').props.disabled,true);assert.equal(writes,0);
 }],

 ['admin classification switch clears the previous item shape before rendering its new reviewer',async()=>{
  const article=editorialFixture(),app={...communityApp(),attractions:[]};const pending=deferred();
  const api={get:async path=>path.includes('overview')?{}:path.includes('/discover?')?{items:[article],total:1}:{items:[],total:0}};
  const h=component('src/features/admin/AdminPage.tsx',app,{api,contentApi:{profile:async()=>({role:'ADMIN'})},stubChildren:['community/CommunityPage']});h.render();await tick();h.render();await tick();h.render();
  all(h.tree(),'Tabs')[0].props.onChange(null,'discover');h.render();await tick();h.render();assert.ok(button(h,'编辑 / 发布 / 下架'));
  api.get=()=>pending.promise;all(h.tree(),'Tabs')[0].props.onChange(null,'comments');assert.doesNotThrow(()=>h.render());assert.equal(button(h,'编辑 / 发布 / 下架'),undefined);h.unmount();pending.resolve({items:[],total:0});await tick();
 }],
 ['new-journey confirmation can be cancelled without changing the draft or calling the API',async()=>{
  let calls=0;const app={user:{userId:'A'},condition:view(),itinerary:null,busy:false,sending:false,startNewJourney:async()=>{calls++;return true}};
  const h=component('src/features/plan/PlanPage.tsx',app,{stubChildren:['DialogPanel','ConditionCard','ItineraryPanel','WaypointSuggestionPanel']});h.render();
  button(h,'新的旅行').props.onClick();h.render();assert.equal(all(h.tree(),'Dialog')[0].props.open,true);assert.match(texts(h.tree()),/未保存.*清空/);
  button(h,'保留当前草稿').props.onClick();h.render();assert.equal(all(h.tree(),'Dialog')[0].props.open,false);assert.equal(calls,0);assert.equal(app.condition.preference.prefId,'pref-A');
 }],
 ['new-journey action rejects busy work and uncertain adoption save or undo outcomes',async()=>{
  for(const kind of ['busy','adoption','save','undo']){
    const h=await setup();await h.render().generate();let calls=0,pending,release;h.api.newPlanningDraft=async()=>{calls++;return{condition:view()}};
    if(kind==='busy'){const d=deferred();h.api.getCondition=()=>d.promise;pending=h.render().refreshCondition();release=()=>d.resolve(view());}
    else if(kind==='save'){h.api.saveTrip=async()=>{throw Error('response lost')};await h.render().persistTrip();}
    else{await h.render().recompute({addAvoid:['spot-1']});if(kind==='adoption'){h.api.adoptAdjustment=async()=>{throw Error('response lost')};await h.render().adoptAdjustment();}else{await h.render().adoptAdjustment();h.api.undoRecompute=async()=>{throw Error('response lost')};await h.render().undoRecompute();}}
    const before=h.render().condition;assert.equal(await h.render().startNewJourney(),false);assert.equal(calls,0);assert.equal(h.render().condition,before);if(release){release();await pending;}
  }
 }],
 ['successful new journey uses the current pref guard and clears draft route messages while preserving saved versions',async()=>{
  const h=await setup(),versions=[{versionId:'saved-A',versionNo:4,summary:{journeyId:'old-journey'}}];h.api.listTrips=async()=>({items:versions});await h.login('A');await h.render().generate();await h.render().persistTrip();
  const previous=h.render().condition.preference;assert.ok(h.render().itinerary);let guard;const blank={...view(),preference:{...view().preference,prefId:'new-pref-A',status:'DRAFT',origin:null,destination:null,tripDate:null,budgetAmount:null}};
  h.api.newPlanningDraft=async expectedPrefId=>{guard=expectedPrefId;return{condition:blank,messages:[]}};
  assert.equal(await h.render().startNewJourney(),true);assert.equal(guard,previous.prefId);assert.equal(h.render().condition,blank);assert.equal(h.render().itinerary,null);assert.equal(h.render().savedReceipt,null);assert.equal(h.render().planDirty,false);assert.equal(h.render().messages.length,0);assert.equal(h.render().versions,versions);
 }],
 ['failed new-journey requests preserve current conditions unsaved route and saved history',async()=>{
  const h=await setup();await h.render().generate();const before={condition:h.render().condition,itinerary:h.render().itinerary,messages:h.render().messages,versions:h.render().versions};h.api.newPlanningDraft=async()=>{throw Error('synthetic network failure')};
  assert.equal(await h.render().startNewJourney(),false);for(const key of Object.keys(before))assert.equal(h.render()[key],before[key]);assert.equal(h.render().planDirty,true);
 }],
 ['new-journey duplicate clicks coalesce and previous account completion cannot reset the next account',async()=>{
  const h=await setup(),a=deferred(),b=deferred();let calls=0;h.api.newPlanningDraft=()=>{calls++;return a.promise};const oldCallback=h.render().startNewJourney,first=oldCallback();assert.equal(await oldCallback(),false);assert.equal(calls,1);
  h.render().logout();await h.login('B');h.api.newPlanningDraft=()=>{calls++;return b.promise};const secondCallback=h.render().startNewJourney,second=secondCallback();a.resolve({condition:view('A'),messages:[]});assert.equal(await first,false);assert.equal(h.render().user.userId,'B');assert.equal(await secondCallback(),false);assert.equal(calls,2);
  const freshB={...view('B'),preference:{...view('B').preference,prefId:'fresh-B',status:'DRAFT'}};b.resolve({condition:freshB,messages:[]});assert.equal(await second,true);assert.equal(h.render().condition,freshB);
 }],
 ['applying editorial sends only structured points and explicit draft identity, without generating or saving',async()=>{
  const h=await setup();await h.render().generate();const before=h.render().condition;let generated=0,saved=0;h.api.generateItinerary=async()=>{generated++};h.api.saveTrip=async()=>{saved++};
  assert.equal(await h.apply(),true);assert.equal(h.calls.length,1);assert.deepEqual(h.calls[0].payload,{expectedPrefId:before.preference.prefId,expectedUpdatedAt:before.preference.updatedAt,stops,clientRequestId:'application-1'});
  assert.equal(h.render().condition.preference.budgetAmount,300);assert.equal(h.render().condition.preference.tripDate,'2026-12-20');assert.equal(h.render().condition.preference.status,'DRAFT');assert.equal(h.render().itinerary,null);assert.equal(generated,0);assert.equal(saved,0);
 }],
 ['stale preview rejects without an API call or changing the existing route',async()=>{
  const h=await setup();await h.render().generate();const expected=h.expected();h.views.set('A',view('A','2026-11-29T01:01:00.000Z'));await h.render().refreshCondition();
  assert.equal(await h.render().applyEditorial('article',expected,stops,'stale'),false);assert.equal(h.calls.length,0);assert.equal(h.render().condition.preference.updatedAt,'2026-11-29T01:01:00.000Z');
 }],
 ['busy read and active dialog block editorial application',async()=>{
  for(const kind of ['read','dialog']){const h=await setup(),d=deferred();if(kind==='read')h.api.getCondition=()=>d.promise;else h.api.sendDialogMessage=()=>d.promise;
    const pending=kind==='read'?h.render().refreshCondition():h.render().sendMessage('合成输入');assert.equal(h.render().busy,true);assert.equal(await h.apply(),false);assert.equal(h.calls.length,0);d.resolve({...view(),messages:[]});await pending;}
 }],
 ['a pending comparison must be resolved before applying editorial points',async()=>{
  const h=await setup();await h.render().generate();await h.render().recompute({addAvoid:['spot-1']});const preview=h.render().adjustmentPreview;
  assert.ok(preview);assert.equal(await h.apply(),false);assert.equal(h.calls.length,0);assert.equal(h.render().adjustmentPreview,preview);
 }],
 ['uncertain adoption, save and undo each protect the existing route from editorial replacement',async()=>{
  for(const kind of ['adoption','save','undo']){const h=await setup();await h.render().generate();
    if(kind==='save'){h.api.saveTrip=async()=>{throw Error('lost save response')};await h.render().persistTrip();assert.equal(h.render().saveUncertain,true);}
    else{await h.render().recompute({addAvoid:['spot-1']});if(kind==='adoption'){h.api.adoptAdjustment=async()=>{throw Error('lost adoption response')};await h.render().adoptAdjustment();assert.equal(h.render().adoptionUncertain,true);}
      else{await h.render().adoptAdjustment();h.api.undoRecompute=async()=>{throw Error('lost undo response')};await h.render().undoRecompute();assert.equal(h.render().undoUncertain,true);}}
    const current=h.render().itinerary;assert.equal(await h.apply(),false);assert.equal(h.calls.length,0);assert.equal(h.render().itinerary,current);
  }
 }],
 ['save-review confirmation cannot be bypassed by applying a discovery route',async()=>{
  const h=await setup();await h.render().generate();h.api.saveTrip=async()=>({status:'REVIEW_REQUIRED',canSave:true,reviewToken:'review',changes:[],refreshedPlan:h.plan});await h.render().persistTrip();
  assert.ok(h.render().saveReview);assert.equal(await h.apply(),false);assert.equal(h.calls.length,0);
 }],
 ['two rapid apply clicks issue one request even before a rerender',async()=>{
  const h=await setup(),d=deferred();let calls=0;h.api.applyEditorialRoute=()=>{calls++;return d.promise};const callback=h.render().applyEditorial,expected=h.expected();
  const first=callback('article',expected,stops,'same');const second=callback('article',expected,stops,'same');assert.equal(calls,1);assert.equal(await second,false);
  d.resolve({...view(),preference:{...view().preference,status:'DRAFT',updatedAt:'new'}});assert.equal(await first,true);
 }],
 ['a rejected or lost apply response retains draft and route and allows the same request to retry',async()=>{
  const h=await setup();await h.render().generate();const before=h.render().condition,route=h.render().itinerary;const real=h.api.applyEditorialRoute;let attempts=0;
  h.api.applyEditorialRoute=async(...args)=>{if(++attempts===1)throw Error('connection lost');return real(...args)};
  assert.equal(await h.apply(),false);assert.equal(h.render().condition,before);assert.equal(h.render().itinerary,route);assert.equal(await h.apply(),true);assert.equal(attempts,2);
 }],
 ['late application from a previous account cannot restore its draft or messages',async()=>{
  const h=await setup(),d=deferred();h.api.applyEditorialRoute=()=>d.promise;const pending=h.apply();h.render().logout();await h.login('B');const b=h.render().condition;
  d.resolve({...view('A'),preference:{...view('A').preference,status:'DRAFT'}});assert.equal(await pending,false);assert.equal(h.render().condition,b);assert.equal(h.render().user.userId,'B');assert.equal(h.render().messages.length,0);
 }],
 ['a new account can apply while a previous account application is still awaiting its response',async()=>{
  const h=await setup(),d=deferred();const real=h.api.applyEditorialRoute;h.api.applyEditorialRoute=()=>d.promise;const old=h.apply();h.render().logout();await h.login('B');h.api.applyEditorialRoute=real;
  const success=await h.apply();d.resolve(view('A'));await old;assert.equal(success,true);assert.equal(h.render().condition.preference.userId,'B');assert.equal(h.calls.length,1);
 }],
 ['a previous account completion cannot release the new account pending application lock',async()=>{
  const h=await setup(),a=deferred(),b=deferred();h.api.applyEditorialRoute=()=>a.promise;const first=h.apply();h.render().logout();await h.login('B');let calls=0;
  h.api.applyEditorialRoute=()=>{calls++;return b.promise};const callback=h.render().applyEditorial,expected=h.expected();const second=callback('article',expected,stops,'B-first');
  a.resolve(view('A'));await first;assert.equal(h.render().busy,true);
  assert.equal(await callback('article',expected,stops,'B-duplicate'),false);assert.equal(calls,1);
  b.resolve({...view('B'),preference:{...view('B').preference,status:'DRAFT',updatedAt:'B-applied'}});assert.equal(await second,true);assert.equal(h.render().condition.preference.userId,'B');
 }],
 ['a newer condition mutation wins over a delayed successful application response',async()=>{
  const h=await setup(),d=deferred();h.api.applyEditorialRoute=()=>d.promise;const applying=h.apply();const newer={...view(),preference:{...view().preference,budgetAmount:500,status:'DRAFT',updatedAt:'newer'}};
  h.api.editDialogField=async()=>({...newer,messages:[]});await h.render().saveField('budgetAmount',500);d.resolve({...view(),preference:{...view().preference,budgetAmount:300,status:'DRAFT',updatedAt:'older'}});
  assert.equal(await applying,false);assert.equal(h.render().condition.preference.budgetAmount,500);
 }],
 ['dialog duplicate clicks invoke one send and clear the successful matching draft',async()=>{
  const app=dialogApp(),d=deferred();let calls=0;app.sendMessage=()=>{calls++;return d.promise};const h=component('src/features/dialog/DialogPanel.tsx',app);h.render();input(h).props.onChange({target:{value:'同一个出行想法'}});h.render();const click=send(h).props.onClick;click();click();assert.equal(calls,1);d.resolve(true);await tick();h.render();assert.equal(input(h).props.value,'');assert.equal(h.storage.getItem('askway.planning.input.A'),null);
 }],
 ['failed sends preserve input and recover it after navigation remount',async()=>{
  const app=dialogApp();app.sendMessage=async()=>false;const storage=memoryStorage(),h=component('src/features/dialog/DialogPanel.tsx',app,{storage});h.render();input(h).props.onChange({target:{value:'需要保留的输入'}});h.render();send(h).props.onClick();await tick();h.render();assert.equal(input(h).props.value,'需要保留的输入');h.unmount();
  const reopened=component('src/features/dialog/DialogPanel.tsx',app,{storage});reopened.render();assert.equal(input(reopened).props.value,'需要保留的输入');
 }],
 ['a completed send clears cache even after the dialog component was unmounted',async()=>{
  const app=dialogApp(),d=deferred(),storage=memoryStorage();app.sendMessage=()=>d.promise;const h=component('src/features/dialog/DialogPanel.tsx',app,{storage});h.render();input(h).props.onChange({target:{value:'已发送的输入'}});h.render();send(h).props.onClick();h.unmount();d.resolve(true);await tick();assert.equal(storage.getItem('askway.planning.input.A'),null);
 }],
 ['late send success keeps different input entered after returning to the page',async()=>{
  const app=dialogApp(),d=deferred(),storage=memoryStorage();app.sendMessage=()=>d.promise;const h=component('src/features/dialog/DialogPanel.tsx',app,{storage});h.render();input(h).props.onChange({target:{value:'旧输入'}});h.render();send(h).props.onClick();h.unmount();
  const reopened=component('src/features/dialog/DialogPanel.tsx',app,{storage});reopened.render();input(reopened).props.onChange({target:{value:'后来输入的新想法'}});reopened.render();d.resolve(true);await tick();assert.equal(storage.getItem('askway.planning.input.A'),'后来输入的新想法');assert.equal(input(reopened).props.value,'后来输入的新想法');
 }],
 ['planning input restores only the current account draft',async()=>{
  const app=dialogApp(),storage=memoryStorage();storage.setItem('askway.planning.input.B','乙的输入');const h=component('src/features/dialog/DialogPanel.tsx',app,{storage});h.render();input(h).props.onChange({target:{value:'甲的输入'}});h.render();app.token='B-token';app.user={userId:'B'};h.render();assert.equal(input(h).props.value,'乙的输入');assert.equal(storage.getItem('askway.planning.input.A'),'甲的输入');
 }],
 ['community draft persistence does not copy the old composer into a newly signed-in account',async()=>{
  const app=communityApp(),storage=memoryStorage(),h=component('src/features/community/CommunityPage.tsx',app,{storage});h.render();button(h,'写游记 / 提问').props.onClick();h.render();field(h,'标题').props.onChange({target:{value:'甲的私人草稿'}});h.render();assert.equal(JSON.parse(storage.getItem('askway.community.draft.A')).draft.title,'甲的私人草稿');
  app.token='B-token';app.user={userId:'B'};h.render();assert.equal(storage.getItem('askway.community.draft.B'),null);button(h,'写游记 / 提问').props.onClick();h.render();assert.equal(field(h,'标题').props.value,'');
 }],
 ['removing an unlinked community image calls the owner-scoped delete endpoint',async()=>{
  const app=communityApp(),deleted=[];let reader;class Reader{constructor(){reader=this}readAsDataURL(){}}
  const api={post:async()=>({id:'media-remove',mimeType:'image/png',bytes:12}),del:async path=>{deleted.push(path);return{deleted:true}}};
  const h=component('src/features/community/CommunityPage.tsx',app,{api,FileReader:Reader});h.render();button(h,'写游记 / 提问').props.onClick();h.render();
  nodes(h.tree()).find(n=>n.type==='input'&&n.props.type==='file').props.onChange({target:{files:[{name:'draft.png',type:'image/png',size:12}],value:'local'}});reader.result='data:image/png;base64,AAAA';reader.onload();await tick();h.render();
  button(h,'移除此图').props.onClick();await tick();h.render();assert.deepEqual(deleted,['/api/community/media/media-remove']);assert.doesNotMatch(texts(h.tree()),/media-remove/);
 }],
 ['discarding a new community draft deletes its remaining unlinked images',async()=>{
  const app=communityApp(),deleted=[];let reader;class Reader{constructor(){reader=this}readAsDataURL(){}}
  const api={post:async()=>({id:'media-discard',mimeType:'image/png',bytes:12}),del:async path=>{deleted.push(path);return{deleted:true}}};
  const h=component('src/features/community/CommunityPage.tsx',app,{api,FileReader:Reader});h.render();button(h,'写游记 / 提问').props.onClick();h.render();
  nodes(h.tree()).find(n=>n.type==='input'&&n.props.type==='file').props.onChange({target:{files:[{name:'draft.png',type:'image/png',size:12}],value:'local'}});reader.result='data:image/png;base64,AAAA';reader.onload();await tick();h.render();
  button(h,'取消草稿').props.onClick();h.render();button(h,'确认取消').props.onClick();await tick();h.render();assert.deepEqual(deleted,['/api/community/media/media-discard']);assert.match(texts(h.tree()),/草稿已放弃/);
 }],
 ['community unanswered filter requests only questions and cards identify places',async()=>{
  const app=communityApp(),calls=[];const row={id:'post-1',author:{nickname:'作者'},title:'出行问题',body:'正文',type:'QUESTION',topic:'交通',attractionIds:['ZS-1','ZS-2','ZS-3'],media:[],status:'PUBLISHED',likeCount:1,commentCount:0};
  const h=component('src/features/community/CommunityPage.tsx',app,{contentApi:{posts:async params=>{calls.push(params);return{items:[row],total:1}}}});h.render();h.runTimers();await tick();h.render();
  assert.match(texts(h.tree()),/ZS-1/);assert.match(texts(h.tree()),/ZS-2/);assert.doesNotMatch(texts(h.tree()),/ZS-3/);assert.match(texts(h.tree()),/暂无回复/);
  const unanswered=all(h.tree(),'FormControlLabel').find(n=>n.props.label==='暂无公开回复');assert.ok(unanswered);unanswered.props.control.props.onChange(null,true);h.render();h.runTimers();await tick();assert.equal(calls.at(-1).unanswered,'1');assert.equal(calls.at(-1).type,'QUESTION');
 }],
 ['an account switch while FileReader is pending cancels the upload before sending any media',async()=>{
  const app=communityApp();let reader,posts=0;class Reader{constructor(){reader=this}readAsDataURL(){}}
  const api={post:async()=>{posts++;return{id:'media',mimeType:'image/png',bytes:1}},get:async()=>({items:[],total:0})};const h=component('src/features/community/CommunityPage.tsx',app,{api,FileReader:Reader});h.render();button(h,'写游记 / 提问').props.onClick();h.render();
  const upload=nodes(h.tree()).find(n=>n.type==='input'&&n.props.type==='file');upload.props.onChange({target:{files:[{name:'private.png',type:'image/png',size:12}],value:'local'}});assert.ok(reader);
  app.token='B-token';app.user={userId:'B'};h.render();reader.result='data:image/png;base64,AAAA';reader.onload();await tick();h.render();assert.equal(posts,0);
 }],
];
(async()=>{let failed=0;for(const[name,run]of cases){try{await run();process.stdout.write('PASS '+name+'\n')}catch(error){failed++;process.stdout.write('FAIL '+name+': '+error.stack+'\n')}}process.stdout.write(`${cases.length-failed}/${cases.length} passed\n`);process.exitCode=failed?1:0})();
