/** Inspect and bind a new workspace APK. Never installs, downloads, or operates a device. */
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync,lstatSync,realpathSync} from 'node:fs';
import {resolve,dirname,basename,sep} from 'node:path';import {fileURLToPath} from 'node:url';
const project=resolve(dirname(fileURLToPath(import.meta.url)),'..'),workspace=resolve(project,'../..');
function safe(p,root){assert.ok(p.startsWith(root+sep));const real=realpathSync(root);for(let a=p;a.startsWith(root+sep);a=dirname(a))if(existsSync(a))assert.ok(!lstatSync(a).isSymbolicLink()&&realpathSync(a).startsWith(real+sep),'Linked output refused');}
const runName=process.argv[2],builtAfter=process.argv[3];assert.match(runName??'',/^[a-z0-9-]+$/);assert.ok(Number.isFinite(Date.parse(builtAfter)),'Fresh build start is required');
const evidence=resolve(project,'docs/typography-polish-2026-11-10/delivery',runName);safe(evidence,project);assert.ok(!existsSync(evidence),'Never overwrite evidence');mkdirSync(evidence,{recursive:true});
const parent=resolve(workspace,'.agent_tmp/askway-g5/apk-inspection');safe(parent,workspace);mkdirSync(parent,{recursive:true});const scratch=mkdtempSync(resolve(parent,'run-'));mkdirSync(resolve(scratch,'java-home'));
const java='C:/Program Files/Eclipse Adoptium/jdk-21.0.10.7-hotspot/bin/java.exe',signer='D:/AndroidSdk/Sdk/build-tools/34.0.0/lib/apksigner.jar',aapt='D:/AndroidSdk/Sdk/build-tools/34.0.0/aapt.exe';
for(const path of [java,signer,aapt])assert.ok(existsSync(path),'Existing read-only tools required');
const env={...process.env,TEMP:scratch,TMP:scratch,NODE_DISABLE_COMPILE_CACHE:'1',JAVA_TOOL_OPTIONS:'',JDK_JAVA_OPTIONS:'',_JAVA_OPTIONS:''};
function run(executable,args,cwd=project){const r=spawnSync(executable,args,{cwd,env,encoding:'utf8',windowsHide:true,maxBuffer:12*1024*1024});assert.equal(r.status,0,'APK inspection command failed');return r.stdout??'';}
// aapt on Windows accepts an ASCII filename in a Unicode working directory, but not the absolute Unicode path.
function inspect(args,apk){return run(aapt,[...args,basename(apk)],dirname(apk));}
const apk=resolve(project,'askway-android/app/build/outputs/apk/debug/app-debug.apk'),bytes=readFileSync(apk),sha256=createHash('sha256').update(bytes).digest('hex');
const buildBindingPath=resolve(project,process.argv[4]??'');safe(buildBindingPath,project);
const buildBinding=JSON.parse(readFileSync(buildBindingPath,'utf8'));
assert.equal(buildBinding.passed,true);assert.equal(buildBinding.exitCode,0);assert.equal(buildBinding.inputsMatchedBeforeAfter,true);
assert.equal(buildBinding.startedAt,builtAfter);assert.equal(buildBinding.apk?.sha256,sha256);assert.equal(buildBinding.apk?.bytes,bytes.length);
assert.ok(Array.isArray(buildBinding.inputs)&&buildBinding.inputs.length>50,'Full build input binding is required');
for(const entry of buildBinding.inputs){const p=resolve(project,entry.path);safe(p,project);const input=readFileSync(p);assert.equal(input.length,entry.bytes);assert.equal(createHash('sha256').update(input).digest('hex'),entry.sha256,'Build source changed after assembly');}
assert.ok(lstatSync(apk).mtimeMs>=Date.parse(builtAfter),'APK predates this build');assert.notEqual(sha256,'e34b0d46eeb926dfdf914653a0a83618ee74b06de0cf0f4c7b1e352604548429','Old G4 payload is not G5 delivery');
const badging=inspect(['dump','badging'],apk),pkg=badging.match(/^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m);
assert.deepEqual(pkg?.slice(1),['com.askway.app','7','0.4.2']);assert.equal(Number(badging.match(/^sdkVersion:'(\d+)'/m)?.[1]),24);assert.equal(Number(badging.match(/^targetSdkVersion:'(\d+)'/m)?.[1]),34);
const signature=run(java,['-XX:-UsePerfData',`-Djava.io.tmpdir=${scratch}`,`-Duser.home=${resolve(scratch,'java-home')}`,'-jar',signer,'verify','--verbose','--print-certs',apk]);
const certificateSha256=signature.match(/Signer #1 certificate SHA-256 digest: ([0-9a-f]+)/i)?.[1]?.toLowerCase();
const baseline=JSON.parse(readFileSync(resolve(project,'docs/route-upgrade-2026-10-31/android/debug-signature.json'),'utf8'));assert.equal(certificateSha256,baseline.certificateSha256.toLowerCase());
const contents=inspect(['list'],apk).split(/\r?\n/),audio=contents.filter(p=>/^assets\/audio\/[^/]+\.mp3$/.test(p)),libs=contents.filter(p=>/^lib\/[^/]+\/[^/]+\.so$/.test(p));assert.equal(audio.length,20);assert.equal(libs.length,2);assert.ok(libs.some(p=>p.startsWith('lib/arm64-v8a/')));
const permissionList=text=>[...text.matchAll(/^uses-permission(?:-sdk-23)?: name='([^']+)'/gm)].map(m=>m[1]).sort();
const permissions=permissionList(badging);for(const forbidden of ['android.permission.POST_NOTIFICATIONS','android.permission.ACCESS_BACKGROUND_LOCATION'])assert.ok(!permissions.includes(forbidden));
const originalApk=resolve(project,'交付/AskWay-0.4.2-waypoint-reminders/AskWay-0.4.2-G4-waypoint-reminders-debug.apk');
const originalLibs=inspect(['list'],originalApk).split(/\r?\n/).filter(p=>/^lib\/[^/]+\/[^/]+\.so$/.test(p));
assert.deepEqual(libs.sort(),originalLibs.sort(),'G5 must retain the exact G4 native libraries and ABIs');
assert.deepEqual(permissions,permissionList(inspect(['dump','badging'],originalApk)),'G5 must not add permissions');
const source=readFileSync(resolve(project,'askway-android/app/src/main/AndroidManifest.xml'),'utf8');assert.ok(!/<service\b/.test(source),'No new background/foreground service');
const resources=inspect(['dump','resources'],apk),required=['btn_planning_pois','btn_tour_pois','waypoint_suggestion_card','tv_waypoint_status','btn_waypoint_mode','btn_waypoint_suggestions','btn_waypoint_ignore','along_route_reminder_panel','tv_along_route_reminder','btn_reminder_close','btn_reminder_detail','switch_along_route_reminders','text_scale_choices','text_scale_small','text_scale_standard','text_scale_large','text_body_small','text_body_standard','text_body_large','text_secondary_small','text_secondary_standard','text_secondary_large','text_title_small','text_title_standard','text_title_large','text_emphasis_small','text_emphasis_standard','text_emphasis_large'];for(const id of required)assert.ok(resources.includes(id),`New APK missing ${id}`);
const sourceBindings=buildBinding.inputs.map(e=>({...e,path:'dev/'+e.path}));
const result={passed:true,checkedAt:new Date().toISOString(),builtAfter,apk,sha256,bytes:bytes.length,deltaFromG4Bytes:bytes.length-47544633,applicationId:'com.askway.app',versionName:'0.4.2',versionCode:7,minSdk:24,targetSdk:34,certificateSha256,matchesBaselineSignature:true,audioCount:audio.length,soCount:libs.length,nativeLibraries:libs,nativeLibrariesMatchG4:true,permissions,required,sourceBindings,buildBindingPath,buildBindingSha256:createHash('sha256').update(readFileSync(buildBindingPath)).digest('hex'),inputsMatchedBeforeAfter:true,deviceVerified:false,hostTemporaryEvidence:scratch};
writeFileSync(resolve(evidence,'signature.log'),signature);writeFileSync(resolve(evidence,'result.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({...result,sourceBindings:sourceBindings.length,hostTemporaryEvidence:undefined},null,2));

