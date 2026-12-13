import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdirSync,mkdtempSync,readFileSync,rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const workspace = fileURLToPath(new URL('../../../../',import.meta.url));
const scratch = resolve(workspace,'.agent_tmp/askway-upgrade/integration');
mkdirSync(scratch,{recursive:true});
const runDir = mkdtempSync(resolve(scratch,'run-'));
Object.assign(process.env,{DB_PATH:resolve(runDir,'legacy.db'),MAP_PROVIDER:'local',AMAP_WEB_KEY:'',
  LLM_API_KEY:'',LLM_BASE_URL:'',LLM_MODEL:'',NODE_ENV:'test',JWT_SECRET:'test-upgrade-secret-abcdefghijklmnopqrstuvwxyz',TEMP:runDir,TMP:runDir});
const legacy = new Database(process.env.DB_PATH);
legacy.exec(readFileSync(new URL('./fixtures/schema-v1.sql', import.meta.url),'utf8'));
legacy.prepare('INSERT INTO USER VALUES (?,?,?,?,?,?,?)').run('legacy-user','legacy','hash','salt','旧用户','2026-01-01','2026-01-01');
legacy.prepare("INSERT INTO TRIP_VERSION VALUES (?,?,?,?,'{}','{}',?,?)").run('legacy-version','legacy-user',1,'CONFIRMED','2026-01-01','2026-01-01');
legacy.close();
const {getDb,closeDatabase} = await import('../dist/db/index.js');
const {register} = await import('../dist/modules/auth/service.js');
const {getPreference,updatePreference,confirmPreference} = await import('../dist/modules/condition/service.js');
const {conditionPatchSchema} = await import('../dist/shared/validation.js');
const {getAttraction} = await import('../dist/modules/content/service.js');
const {handleMessage} = await import('../dist/modules/dialog/service.js');
const {parseTripDate} = await import('../dist/modules/dialog/rules-engine.js');
const {modelService} = await import('../dist/modules/model/adapter.js');
const {saveTrip:rawSaveTrip,getTripById} = await import('../dist/modules/tripplan/service.js');
const {runSeed} = await import('../dist/db/seed.js');
const {LocalMapProvider} = await import('../dist/modules/map/local.js');
const {resolveRoutePoint,rebuildJourney} = await import('../dist/modules/planner/order.js');
const {listAttractions} = await import('../dist/modules/content/service.js');
const {mapProvider} = await import('../dist/modules/map/index.js');
const {generateItinerary} = await import('../dist/modules/planner/service.js');
const db = getDb();
let sequence = 0;
async function user(){return (await register(`upgrade-${++sequence}`,'test-password','测试')).user.userId;}
after(()=>{closeDatabase();rmSync(runDir,{recursive:true,force:true});});

test('legacy schema migrates without deleting accounts or trip versions',()=>{
  assert.equal(db.prepare('SELECT nickname FROM USER WHERE user_id=?').get('legacy-user').nickname,'旧用户');
  assert.equal(db.prepare('SELECT version_no FROM TRIP_VERSION WHERE version_id=?').get('legacy-version').version_no,1);
  for(const [table,column] of [['PREFERENCE','allowed_modes'],['PREFERENCE','field_notes'],['ATTRACTION','pet_policy'],['TRIP_VERSION','journey_snapshot']]){
    assert.ok(db.prepare(`PRAGMA table_info(${table})`).all().some(c=>c.name===column),column);
  }
});

test('allowed modes are persisted and empty selection is rejected',async()=>{
  const id=await user();
  assert.deepEqual(getPreference(id).allowedModes,['WALK','BIKE','BUS']);
  assert.equal(conditionPatchSchema.safeParse({allowedModes:[]}).success,false);
  updatePreference(id,{tripDate:'2026-10-11',departTime:'09:00',durationLimit:180,origin:'A',destination:'B',partySize:1});
  confirmPreference(id);
  const next=updatePreference(id,{allowedModes:['WALK']});
  assert.equal(next.preference.status,'DRAFT');
  assert.deepEqual(getPreference(id).allowedModes,['WALK']);
});

test('legacy unverified free placeholder stays an estimate rather than known free',()=>{
  db.prepare(`INSERT INTO ATTRACTION(attraction_id,name,lat,lng,stay_duration_min,fee_info,source_refs)
    VALUES(?,?,?,?,?,?,?)`).run('legacy-spot','演示点',22.26,113.57,20,
    JSON.stringify({state:'KNOWN',amount:0,text:'免费（以现场为准）'}),'["公开资料整理/待实地核验"]');
  const spot=getAttraction('legacy-spot');
  assert.equal(spot.feeInfo.state,'UNKNOWN');
  assert.equal(spot.petPolicy,'UNKNOWN');
});

test('inferred budget scope and fuzzy walking limit remain pending until confirmation',async()=>{
  const id=await user();
  updatePreference(id,{tripDate:'2026-10-11',departTime:'09:00',durationLimit:180,origin:'A',destination:'B',partySize:1});
  const reply=await handleMessage(id,'预算200元，走路别太多');
  assert.equal(reply.preference.fieldStates.budgetScope,'PENDING');
  assert.equal(reply.preference.fieldStates.walkLimit,'PENDING');
  assert.ok(reply.preference.fieldNotes.budgetScope);
  const confirmed=confirmPreference(id).preference;
  assert.equal(confirmed.fieldStates.budgetScope,'CONFIRMED');
  assert.equal(confirmed.fieldStates.walkLimit,'CONFIRMED');
});

test('relative dates use Shanghai calendar and next weekday means next calendar week',()=>{
  const RealDate=global.Date;
  let fixed=RealDate.parse('2026-10-11T18:00:00Z');
  global.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}};
  try {
    assert.equal(parseTripDate('今天'),'2026-10-12');
    assert.equal(parseTripDate('明天'),'2026-10-13');
    fixed=RealDate.parse('2026-10-09T04:00:00Z');
    assert.equal(parseTripDate('下周一'),'2026-10-12');
  } finally {global.Date=RealDate;}
});

test('an explicit walking-only message updates allowed transport modes',async()=>{
  const id=await user();
  const reply=await handleMessage(id,'这次全程步行');
  assert.deepEqual(reply.preference.allowedModes,['WALK']);
});

test('saved versions contain a complete local journey and preserve historical compatibility',async()=>{
  const id=await user();
  updatePreference(id,{tripDate:'2026-10-11',departTime:'09:00',durationLimit:180,origin:'legacy-spot',destination:'legacy-spot',partySize:1,allowedModes:['WALK']});
  confirmPreference(id);
  const {saveSelection}=await import('./helpers/receipt-flow.mjs');
  const saved=await saveSelection(id,{activities:[{seq:1,attractionId:'legacy-spot',legMode:'WALK'}]});
  const detail=getTripById(id,saved.versionId);
  assert.equal(detail.timeZone,'Asia/Shanghai');
  assert.equal(detail.legs.length,detail.activities.length+1);
  assert.equal(detail.legs.at(-1).to.attractionId,'legacy-spot');
  assert.equal(detail.activities[0].plannedArrive,'2026-10-11T01:00:00.000Z');
  assert.ok(detail.warnings.length>0);
  const stored=db.prepare('SELECT journey_snapshot FROM TRIP_VERSION WHERE version_id=?').get(saved.versionId).journey_snapshot;
  assert.equal(JSON.parse(stored).legs.every(leg=>leg.source==='estimate' && !leg.polyline),true);
  assert.equal(getTripById('legacy-user','legacy-version').timeZone,undefined);
});

test('password hashing leaves the event loop responsive and duplicate registration stays a business error',async()=>{
  const first=register('async-user','test-password','异步');
  assert.equal(typeof first.then,'function');
  const winner=await Promise.race([first.then(()=> 'hash'),new Promise(resolve=>setImmediate(()=>resolve('loop')))]);
  assert.equal(winner,'loop');
  await first;
  const attempts=await Promise.allSettled([register('same-user','test-password','A'),register('same-user','test-password','B')]);
  assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(attempts.find(x=>x.status==='rejected').reason.code,1001);
});

test('a delayed dialog extraction cannot overwrite a newer direct edit',async()=>{
  const id=await user();
  updatePreference(id,{budgetAmount:50});
  const available=modelService.isAvailable,extract=modelService.extractWithMeta;
  let release;
  modelService.isAvailable=()=>true;
  modelService.extractWithMeta=()=>new Promise(resolve=>{release=resolve;});
  try {
    const pending=handleMessage(id,'预算100元');
    updatePreference(id,{budgetAmount:200});
    release({fields:{budgetAmount:100},modelUsed:'test'});
    await assert.rejects(()=>pending,e=>e.code===4001);
    assert.equal(getPreference(id).budgetAmount,200);
  } finally {modelService.isAvailable=available;modelService.extractWithMeta=extract;}
});

test('re-seeding preserves existing verified facts and revised guide content',()=>{
  db.prepare(`INSERT INTO ATTRACTION(attraction_id,name,lat,lng,stay_duration_min,verify_status,open_info) VALUES(?,?,?,?,?,?,?)`)
    .run('ZS-011','已核验博物馆',22.3,113.5,45,'VERIFIED',JSON.stringify({state:'KNOWN',text:'已核验',windows:[],closedDates:['2026-10-11']}));
  db.prepare('INSERT INTO GUIDE_CONTENT(content_id,attraction_id,text) VALUES(?,?,?)').run('GC-ZS-011','ZS-011','人工修订讲解');
  const before=db.prepare('SELECT * FROM ATTRACTION WHERE attraction_id=?').get('ZS-011');
  runSeed();
  assert.deepEqual(db.prepare('SELECT * FROM ATTRACTION WHERE attraction_id=?').get('ZS-011'),before);
  assert.equal(db.prepare('SELECT text FROM GUIDE_CONTENT WHERE content_id=?').get('GC-ZS-011').text,'人工修订讲解');
});

test('short walk limits and late departure are evaluated against the actual journey',async()=>{
  const id=await user();
  updatePreference(id,{tripDate:'2026-10-11',departTime:'20:00',durationLimit:180,origin:'A',destination:'B',partySize:1,walkLimit:300});
  assert.equal(confirmPreference(id).preference.status,'CONFIRMED');
});

test('a longer unknown place name cannot silently match a known landmark',async()=>{
  const provider=new LocalMapProvider();
  assert.equal(await provider.geocode('演示点酒店'),null);
  assert.equal((await provider.geocode('演示点')).coord.lat,22.26);
});

test('saved fee completeness includes unknown bicycle rental costs',async()=>{
  const id=await user();
  db.prepare('UPDATE ATTRACTION SET fee_info=? WHERE attraction_id=?').run(JSON.stringify({state:'KNOWN',amount:0,scope:'PER_PERSON',text:'合成免费'}),'legacy-spot');
  updatePreference(id,{tripDate:'2026-10-11',departTime:'09:00',durationLimit:180,origin:'legacy-spot',destination:'legacy-spot',partySize:1,allowedModes:['BIKE'],budgetAmount:100,budgetScope:'PER_GROUP'});
  confirmPreference(id);
  updatePreference(id,{destination:'ZS-001'});confirmPreference(id);
  const {saveSelection}=await import('./helpers/receipt-flow.mjs');
  const saved=await saveSelection(id,{activities:[{seq:1,attractionId:'legacy-spot',legMode:'BIKE'}],destinationLegMode:'BIKE'});
  assert.equal(getTripById(id,saved.versionId).version.summary.feeComplete,false);
});

test('an exact local alias retains catalog identity and its known bus restrictions',async()=>{
  db.prepare('UPDATE ATTRACTION SET bus_reachable=0 WHERE attraction_id=?').run('ZS-004');
  const all=listAttractions(),provider=new LocalMapProvider();
  const end=await resolveRoutePoint('日月贝',all,provider);
  assert.equal(end.attractionId,'ZS-004');
  const id=await user();
  updatePreference(id,{tripDate:'2026-10-11',departTime:'09:00',durationLimit:180,origin:'legacy-spot',destination:'日月贝',partySize:1,allowedModes:['BUS']});
  const start=await resolveRoutePoint('legacy-spot',all,provider);
  await assert.rejects(()=>rebuildJourney(getPreference(id),[],start,end,provider,undefined,Date.now()+5000,all),e=>e.code===3001);
});

test('a generated plan is rejected if its confirmed conditions changed during routing',async()=>{
  const id=await user();
  updatePreference(id,{tripDate:'2026-10-11',departTime:'09:00',durationLimit:60,origin:'legacy-spot',destination:'legacy-spot',partySize:1,allowedModes:['WALK']});
  confirmPreference(id);
  const original=mapProvider.routeTime;let release,first=true;
  mapProvider.routeTime=function(from,to,mode){if(first){first=false;return new Promise(resolve=>{release=()=>resolve({seconds:0,meters:0,source:'estimate',mode});});}return original.call(this,from,to,mode);};
  try{
    const work=generateItinerary(id);
    while(!release) await new Promise(resolve=>setImmediate(resolve));
    updatePreference(id,{budgetAmount:50});
    release();
    await assert.rejects(()=>work,e=>e.code===4001);
  }finally{mapProvider.routeTime=original;}
});

