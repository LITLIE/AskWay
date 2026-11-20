/** Record complete Android build inputs before/after the offline build, without exposing source contents. */
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,writeFileSync,mkdirSync,existsSync,lstatSync,realpathSync} from 'node:fs';
import {resolve,dirname,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const dev=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const android=resolve(dev,'askway-android');
const [run,action,exitCode]=process.argv.slice(2);
assert.match(run??'',/^verification-[a-z0-9-]+$/);
assert.ok(['begin','end'].includes(action));
function safe(p){assert.ok(p.startsWith(dev+sep));for(let a=p;a.startsWith(dev+sep);a=dirname(a))if(existsSync(a))assert.ok(!lstatSync(a).isSymbolicLink()&&realpathSync(a).startsWith(realpathSync(dev)+sep),'Linked build path refused');}
const output=resolve(dev,'docs/waypoint-reminders-2026-11-09/verification',run,'build-binding.json');safe(output);
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
function inputs(){
 const paths=[];
 const visit=p=>{safe(p);if(!existsSync(p))return;const s=lstatSync(p);if(s.isDirectory())for(const name of readdirSync(p).sort())visit(resolve(p,name));else{assert.ok(s.isFile());paths.push(p);}};
 for(const name of ['app/src/main','app/src/debug','app/libs','build.gradle','settings.gradle','gradle.properties','app/build.gradle','local.properties','gradle/libs.versions.toml'])visit(resolve(android,name));
 assert.ok(paths.length>50,'Incomplete Android build inputs');
 return paths.map(p=>({path:relative(dev,p).split(sep).join('/'),sha256:hash(p),bytes:lstatSync(p).size})).sort((a,b)=>a.path.localeCompare(b.path));
}
if(action==='begin'){
 assert.ok(!existsSync(output),'Build evidence already exists');mkdirSync(dirname(output),{recursive:true});
 const data={schemaVersion:1,startedAt:new Date().toISOString(),command:'dev/scripts/build-android-workspace.ps1 -Task :app:assembleDebug',offline:true,inputs:inputs(),passed:false};
 writeFileSync(output,JSON.stringify(data,null,2)+'\n');console.log(JSON.stringify({startedAt:data.startedAt,inputs:data.inputs.length}));
}else{
 const data=JSON.parse(readFileSync(output,'utf8'));assert.ok(!data.endedAt,'Build already finalized');
 assert.equal(Number(exitCode),0,'Offline build failed');const after=inputs();assert.deepEqual(after,data.inputs,'Android inputs changed during the build');
 const apk=resolve(android,'app/build/outputs/apk/debug/app-debug.apk');safe(apk);assert.ok(lstatSync(apk).mtimeMs>=Date.parse(data.startedAt),'APK predates build');
 Object.assign(data,{endedAt:new Date().toISOString(),exitCode:Number(exitCode),inputsMatchedBeforeAfter:true,apk:{path:relative(dev,apk).split(sep).join('/'),sha256:hash(apk),bytes:lstatSync(apk).size},passed:true});
 writeFileSync(output,JSON.stringify(data,null,2)+'\n');console.log(JSON.stringify({passed:true,inputs:after.length,apk:data.apk,buildBinding:output}));
}
