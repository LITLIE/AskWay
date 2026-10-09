import assert from 'node:assert/strict';import {after,test} from 'node:test';
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';import {resolve} from 'node:path';import {fileURLToPath} from 'node:url';
const scratch=resolve(fileURLToPath(new URL('../../../../',import.meta.url)),'.agent_tmp/askway-v03/dialog');mkdirSync(scratch,{recursive:true});const run=mkdtempSync(resolve(scratch,'test-'));
Object.assign(process.env,{DB_PATH:resolve(run,'test.db'),TEMP:run,TMP:run,MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LLM_MODEL:'',LLM_BASE_URL:'',LOG_LEVEL:'silent',NODE_ENV:'test',JWT_SECRET:'workspace-only-dialog-regression'});
const {closeDatabase}=await import('../dist/db/index.js');const {runSeed}=await import('../dist/db/seed.js');runSeed();
const {register}=await import('../dist/modules/auth/service.js');const {updatePreference,confirmPreference,getPreference}=await import('../dist/modules/condition/service.js');const {handleMessage}=await import('../dist/modules/dialog/service.js');
let n=0;async function user(){const id=(await register('intent-'+(++n),'test-password','测试')).user.userId;updatePreference(id,{tripDate:'2026-10-11',departTime:'09:00',durationLimit:360,origin:'海滨泳场',destination:'野狸岛',partySize:2,mustVisit:['ZS-001'],avoidVisit:[],budgetAmount:200});confirmPreference(id);return id}
after(()=>{closeDatabase();rmSync(run,{recursive:true,force:true})});
for(const text of ['取消珠海渔女的必去要求','取消所有必去景点','清空必去清单'])test(text+' changes only the intended requirement',async()=>{const id=await user(),r=await handleMessage(id,text);assert.deepEqual(r.preference.mustVisit,[]);assert.equal(r.preference.destination,'野狸岛');assert.equal(r.preference.origin,'海滨泳场');assert.equal(r.preference.budgetAmount,200);assert.equal(r.preference.status,'DRAFT')});
test('not going replaces must with avoid and a later positive request reverses it',async()=>{const id=await user();const r=await handleMessage(id,'不去珠海渔女了');assert.deepEqual(r.preference.mustVisit,[]);assert.deepEqual(r.preference.avoidVisit,['ZS-001']);assert.equal(r.conflicts.length,0);assert.equal(r.preference.destination,'野狸岛');const again=await handleMessage(id,'还是想去珠海渔女');assert.deepEqual(again.preference.mustVisit,['ZS-001']);assert.deepEqual(again.preference.avoidVisit,[])});
test('unresolved mandatory intent persists and blocks confirmation until explicitly replaced',async()=>{const id=await user();const r=await handleMessage(id,'必须去火星公园');assert.ok(r.conflicts.some(c=>c.code==='UNRESOLVED_PLACE'));assert.throws(()=>confirmPreference(id),e=>e.code===2002);await handleMessage(id,'预算改成300元');assert.deepEqual(getPreference(id).unresolvedPlaces.mustVisit,['火星公园']);assert.throws(()=>confirmPreference(id),e=>e.code===2002);updatePreference(id,{mustVisit:['ZS-001']});assert.equal(confirmPreference(id).preference.status,'CONFIRMED')});
test('explicitly cancelling an unresolved must does not alter known must requirements',async()=>{const id=await user();await handleMessage(id,'必须去火星公园');await handleMessage(id,'取消火星公园的必去要求');assert.deepEqual(getPreference(id).mustVisit,['ZS-001']);assert.deepEqual(getPreference(id).unresolvedPlaces.mustVisit,[]);assert.equal(confirmPreference(id).preference.status,'CONFIRMED')});
test('a generic place fragment never selects the bridge viewpoint',async()=>{const id=await user();const r=await handleMessage(id,'想去一个景点');assert.ok(!r.preference.mustVisit.includes('ZS-020'))});
test('explicit destination and scalar correction still work',async()=>{const id=await user();const r=await handleMessage(id,'终点改成珠海大剧院，预算改成300元');assert.equal(r.preference.destination,'珠海大剧院');assert.equal(r.preference.budgetAmount,300);assert.deepEqual(r.preference.mustVisit,['ZS-001'])});
test('cancel an avoidance requirement does not accidentally remove a must',async()=>{const id=await user();await handleMessage(id,'不去博物馆');const r=await handleMessage(id,'取消博物馆的不去要求');assert.deepEqual(r.preference.mustVisit,['ZS-001']);assert.deepEqual(r.preference.avoidVisit,[])});

test('a later clear in the same message cancels an earlier unresolved requirement',async()=>{
 const id=await user();const r=await handleMessage(id,'必须去火星公园，取消所有必去景点');
 assert.deepEqual(r.preference.mustVisit,[]);assert.deepEqual(r.preference.unresolvedPlaces.mustVisit,[]);
 assert.equal(confirmPreference(id).preference.status,'CONFIRMED');
});
test('changing an unresolved avoidance to a must keeps only the latest intent',async()=>{
 const id=await user();await handleMessage(id,'不去火星公园');const r=await handleMessage(id,'还是想去火星公园');
 assert.deepEqual(r.preference.unresolvedPlaces.mustVisit,['火星公园']);assert.deepEqual(r.preference.unresolvedPlaces.avoidVisit,[]);
 assert.equal(r.preference.destination,'野狸岛');assert.throws(()=>confirmPreference(id),e=>e.code===2002);
});
test('explicit must-list replacement removes the earlier mandatory place',async()=>{
 const id=await user();const r=await handleMessage(id,'必去清单改成珠海大剧院');
 assert.deepEqual(r.preference.mustVisit,['ZS-004']);assert.deepEqual(r.preference.unresolvedPlaces.mustVisit,[]);assert.equal(r.preference.destination,'野狸岛');
});

test('S1 adding the beach does not also add its embedded park name',async()=>{
 const id=await user();const r=await handleMessage(id,'必去海天公园沙滩');
 assert.deepEqual(r.preference.mustVisit,['ZS-001','ZS-009']);
 assert.deepEqual(r.preference.unresolvedPlaces.mustVisit,[]);
});
test('S1 avoiding the beach preserves the separately required park',async()=>{
 const id=await user();updatePreference(id,{mustVisit:['ZS-008','ZS-009']});
 const r=await handleMessage(id,'不去海天公园沙滩');
 assert.deepEqual(r.preference.mustVisit,['ZS-008']);assert.deepEqual(r.preference.avoidVisit,['ZS-009']);
});
test('S1 removing the beach requirement preserves the separately required park',async()=>{
 const id=await user();updatePreference(id,{mustVisit:['ZS-008','ZS-009']});
 const r=await handleMessage(id,'取消海天公园沙滩的必去要求');
 assert.deepEqual(r.preference.mustVisit,['ZS-008']);assert.deepEqual(r.preference.avoidVisit,[]);
});
for(const text of ['必须去广州科学技术博物馆','不去广州科学技术博物馆','取消广州科学技术博物馆的必去要求'])test('S1 full foreign place never resolves to a local suffix: '+text,async()=>{
 const id=await user();const expected=text.startsWith('必须去')?['ZS-001']:['ZS-001','ZS-011'];updatePreference(id,{mustVisit:expected});
 const r=await handleMessage(id,text);
 assert.deepEqual(r.preference.mustVisit,expected);assert.deepEqual(r.preference.avoidVisit,[]);
 assert.equal(r.preference.origin,'海滨泳场');assert.equal(r.preference.destination,'野狸岛');
});
test('S1 explicitly naming both the beach and park still selects both',async()=>{
 const id=await user();const r=await handleMessage(id,'必须去海天公园沙滩和海天公园');
 assert.deepEqual(r.preference.mustVisit,['ZS-001','ZS-009','ZS-008']);
});
for(const [add,remove,field] of [
 ['必须去火星公园','取消火星公园南门的必去要求','mustVisit'],
 ['不去火星公园','取消火星公园南门的不去要求','avoidVisit'],
])test('S1 cancelling a longer unresolved name does not remove its shorter sibling: '+field,async()=>{
 const id=await user();await handleMessage(id,add);const r=await handleMessage(id,remove);
 assert.deepEqual(r.preference.unresolvedPlaces[field],['火星公园']);assert.throws(()=>confirmPreference(id),e=>e.code===2002);
});

for(const [text,field] of [['必须去珠海横琴长隆海洋王国','mustVisit'],['不去珠海横琴长隆海洋王国','avoidVisit']])test('S2 long explicit unknown intent persists and blocks confirmation: '+text,async()=>{
 const id=await user();const r=await handleMessage(id,text);
 assert.deepEqual(r.preference.unresolvedPlaces[field],['珠海横琴长隆海洋王国']);
 assert.ok(r.conflicts.some(c=>c.code==='UNRESOLVED_PLACE'));assert.throws(()=>confirmPreference(id),e=>e.code===2002);
 await handleMessage(id,'预算改成300元');assert.deepEqual(getPreference(id).unresolvedPlaces[field],['珠海横琴长隆海洋王国']);
 assert.throws(()=>confirmPreference(id),e=>e.code===2002);
});
test('S2 replacing a must list with unknown and known places preserves the whole new request',async()=>{
 const id=await user();const r=await handleMessage(id,'必去清单改成火星公园和日月贝');
 assert.deepEqual(r.preference.mustVisit,['ZS-004']);assert.deepEqual(r.preference.unresolvedPlaces.mustVisit,['火星公园']);
 assert.throws(()=>confirmPreference(id),e=>e.code===2002);
});
test('S2 replacing an avoidance list with an unknown place clears the previous list',async()=>{
 const id=await user();updatePreference(id,{avoidVisit:['ZS-011']});
 const r=await handleMessage(id,'不去清单改成火星公园');
 assert.deepEqual(r.preference.mustVisit,['ZS-001']);assert.deepEqual(r.preference.avoidVisit,[]);
 assert.deepEqual(r.preference.unresolvedPlaces.avoidVisit,['火星公园']);assert.throws(()=>confirmPreference(id),e=>e.code===2002);
});
test('S2 long names are not truncated and can be listed with a known alias',async()=>{
 const id=await user();const r=await handleMessage(id,'必去珠海横琴国际海洋动物科学研究公园和日月贝');
 assert.deepEqual(r.preference.mustVisit,['ZS-001','ZS-004']);
 assert.deepEqual(r.preference.unresolvedPlaces.mustVisit,['珠海横琴国际海洋动物科学研究公园']);
 assert.throws(()=>confirmPreference(id),e=>e.code===2002);
});
test('S2 replacing a must list with only an unknown place clears every previous must',async()=>{
 const id=await user();const r=await handleMessage(id,'必去清单改成火星公园');
 assert.deepEqual(r.preference.mustVisit,[]);assert.deepEqual(r.preference.unresolvedPlaces.mustVisit,['火星公园']);
 assert.throws(()=>confirmPreference(id),e=>e.code===2002);
});
test('exact mention extraction retains the explicit exclusion verb for a known alias',async()=>{
 const id=await user();const r=await handleMessage(id,'排除规划展览馆');
 assert.deepEqual(r.preference.avoidVisit,['ZS-012']);assert.deepEqual(r.preference.unresolvedPlaces.avoidVisit,[]);
});
test('an explicit avoidance verb keeps an unknown place unresolved',async()=>{
 const id=await user();const r=await handleMessage(id,'避开火星公园');
 assert.deepEqual(r.preference.unresolvedPlaces.avoidVisit,['火星公园']);assert.throws(()=>confirmPreference(id),e=>e.code===2002);
});

for(const text of ['我不再想去珠海渔女了','我不再去珠海渔女了','我不打算去珠海渔女了'])for(const existing of [true,false])test('S3 withdrawal never adds a must or avoidance: '+text+' existing='+existing,async()=>{
 const id=await user();if(!existing)updatePreference(id,{mustVisit:[]});
 const r=await handleMessage(id,text);
 assert.deepEqual(r.preference.mustVisit,[]);assert.deepEqual(r.preference.avoidVisit,[]);
 assert.deepEqual(r.preference.unresolvedPlaces,{mustVisit:[],avoidVisit:[]});
 assert.equal(r.preference.origin,'海滨泳场');assert.equal(r.preference.destination,'野狸岛');
});
test('S3 withdrawing an unresolved must removes it without creating an avoidance',async()=>{
 const id=await user();await handleMessage(id,'必须去火星公园');const r=await handleMessage(id,'我不再想去火星公园了');
 assert.deepEqual(r.preference.mustVisit,['ZS-001']);assert.deepEqual(r.preference.unresolvedPlaces,{mustVisit:[],avoidVisit:[]});
 assert.equal(confirmPreference(id).preference.status,'CONFIRMED');
});

for(const boundary of ['：',':',' \t：　','　: \t'])for(const operation of ['必去','不去']){
 test('R1 colon-separated known intent changes its exact target: '+operation+JSON.stringify(boundary),async()=>{
  const id=await user();if(operation==='必去')updatePreference(id,{mustVisit:[]});
  const r=await handleMessage(id,operation+boundary+'珠海渔女');
  assert.deepEqual(r.preference.mustVisit,operation==='必去'?['ZS-001']:[]);
  assert.deepEqual(r.preference.avoidVisit,operation==='不去'?['ZS-001']:[]);
  assert.deepEqual(r.preference.unresolvedPlaces,{mustVisit:[],avoidVisit:[]});
  assert.equal(r.preference.origin,'海滨泳场');assert.equal(r.preference.destination,'野狸岛');
 });
 test('R1 colon-separated unknown intent blocks confirmation: '+operation+JSON.stringify(boundary),async()=>{
  const id=await user();const r=await handleMessage(id,operation+boundary+'火星公园');
  assert.deepEqual(r.preference.mustVisit,['ZS-001']);assert.deepEqual(r.preference.avoidVisit,[]);
  assert.deepEqual(r.preference.unresolvedPlaces,{mustVisit:operation==='必去'?['火星公园']:[],avoidVisit:operation==='不去'?['火星公园']:[]});
  assert.throws(()=>confirmPreference(id),e=>e.code===2002);
 });
}
for(const boundary of ['：',':']){
 test('R1 a colon after list replacement retains its unresolved target: '+boundary,async()=>{
  const id=await user();const r=await handleMessage(id,'必去清单改成'+boundary+'火星公园');
  assert.deepEqual(r.preference.mustVisit,[]);assert.deepEqual(r.preference.unresolvedPlaces.mustVisit,['火星公园']);
  assert.throws(()=>confirmPreference(id),e=>e.code===2002);
 });
 test('R1 a colon after cancellation preserves exact target matching: '+boundary,async()=>{
  const id=await user();const r=await handleMessage(id,'取消'+boundary+'珠海渔女的必去要求');
  assert.deepEqual(r.preference.mustVisit,[]);assert.deepEqual(r.preference.avoidVisit,[]);
 });
}
