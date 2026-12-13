import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const workspace=fileURLToPath(new URL('../../../../',import.meta.url));
const scratch=resolve(workspace,'.agent_tmp/askway-route-dialog');mkdirSync(scratch,{recursive:true});const run=mkdtempSync(resolve(scratch,'test-'));
Object.assign(process.env,{DB_PATH:resolve(run,'test.db'),TEMP:run,TMP:run,MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LLM_MODEL:'',LLM_BASE_URL:'',LOG_LEVEL:'silent',NODE_ENV:'test',JWT_SECRET:'workspace-route-dialog-test'});
const {closeDatabase}=await import('../dist/db/index.js');const {runSeed}=await import('../dist/db/seed.js');runSeed();
const {register}=await import('../dist/modules/auth/service.js');const {updatePreference}=await import('../dist/modules/condition/service.js');const {handleMessage}=await import('../dist/modules/dialog/service.js');
let seq=0;
async function user(){const id=(await register('route-mode-'+(++seq),'test-password','测试')).user.userId;updatePreference(id,{tripDate:'2026-11-01',departTime:'09:00',durationLimit:360,origin:'海滨泳场',destination:'野狸岛',partySize:2,mustVisit:['ZS-001'],avoidVisit:[]});return id;}
after(()=>{closeDatabase();rmSync(run,{recursive:true,force:true});});
for(const [text,expected,label] of [
  ['全程驾车',['DRIVE'],'驾车'],['只打车',['TAXI'],'打车'],['允许驾车和打车',['DRIVE','TAXI'],'驾车、打车'],
  ['允许步行、骑行、公交、驾车和打车',['WALK','BIKE','BUS','DRIVE','TAXI'],'驾车、打车'],
])test('explicit transport selection is stored and echoed: '+text,async()=>{
  const id=await user();const result=await handleMessage(id,text);assert.deepEqual(result.preference.allowedModes,expected);assert.ok(result.messages.some(message=>message.includes(label)));assert.equal(result.preference.origin,'海滨泳场');assert.deepEqual(result.preference.mustVisit,['ZS-001']);assert.deepEqual(result.preference.unresolvedPlaces,{mustVisit:[],avoidVisit:[]});
});
test('new explicit refusal removes only the matching mode and preserves earlier choices',async()=>{
  const id=await user();updatePreference(id,{allowedModes:['WALK','DRIVE','TAXI']});const result=await handleMessage(id,'不想打车');assert.deepEqual(result.preference.allowedModes,['WALK','DRIVE']);assert.deepEqual(result.preference.unresolvedPlaces,{mustVisit:[],avoidVisit:[]});
});
test('no transport intent preserves the original three-mode default',async()=>{
  const id=await user();const result=await handleMessage(id,'预算改成300元');assert.deepEqual(result.preference.allowedModes,['WALK','BIKE','BUS']);
});
