/** Inspect the freshly built debug APK; no build, download, delivery copy, or device action. */
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,existsSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {dirname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const project=resolve(dirname(fileURLToPath(import.meta.url)),'..'),workspace=resolve(project,'../..');
const evidence=resolve(project,process.env.ASKWAY_EVIDENCE_DIR||'docs/along-route-poi-2026-11-06/delivery/apk');assert.ok(evidence.startsWith(project+sep));
assert.ok(!existsSync(resolve(evidence,'result.json')),'Never overwrite a completed APK inspection; choose a new evidence attempt');
const scratch=resolve(workspace,'.agent_tmp/askway-g3/apk-inspection');assert.ok(scratch.startsWith(workspace+sep));
mkdirSync(scratch,{recursive:true});mkdirSync(resolve(scratch,'java-home'),{recursive:true});mkdirSync(evidence,{recursive:true});
const java='C:/Program Files/Eclipse Adoptium/jdk-21.0.10.7-hotspot/bin/java.exe',signer='D:/AndroidSdk/Sdk/build-tools/34.0.0/lib/apksigner.jar',aapt='D:/AndroidSdk/Sdk/build-tools/34.0.0/aapt.exe';
for(const tool of [java,signer,aapt])assert.ok(existsSync(tool),'Existing tool required; no installation');
const env={...process.env,TEMP:scratch,TMP:scratch,NODE_DISABLE_COMPILE_CACHE:'1',JAVA_TOOL_OPTIONS:'',JDK_JAVA_OPTIONS:'',_JAVA_OPTIONS:''};
const run=(executable,args,cwd=project)=>{const r=spawnSync(executable,args,{cwd,env,encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024});assert.equal(r.status,0,`${executable} exit ${r.status}`);return {output:(r.stdout??'')+(r.stderr??''),exitCode:r.status};};
const startedAt=new Date().toISOString(),started=performance.now();let result;
try{
  const folder=resolve(project,'askway-android/app/build/outputs/apk/debug'),apk=resolve(folder,'app-debug.apk');
  const metadata=JSON.parse(readFileSync(resolve(folder,'output-metadata.json'),'utf8'));assert.equal(metadata.applicationId,'com.askway.app');
  const badging=run(aapt,['dump','badging','app-debug.apk'],folder),pkg=badging.output.match(/^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m);
  assert.deepEqual(pkg?.slice(1),['com.askway.app','7','0.4.2']);assert.equal(Number(badging.output.match(/^sdkVersion:'(\d+)'/m)?.[1]),24);assert.equal(Number(badging.output.match(/^targetSdkVersion:'(\d+)'/m)?.[1]),34);
  const signature=run(java,['-XX:-UsePerfData','-Dfile.encoding=UTF-8',`-Djava.io.tmpdir=${scratch}`,`-Duser.home=${resolve(scratch,'java-home')}`,'-jar',signer,'verify','--verbose','--print-certs',apk]);
  const certificateSha256=signature.output.match(/Signer #1 certificate SHA-256 digest: ([0-9a-f]+)/i)?.[1]?.toLowerCase();
  const baseline=JSON.parse(readFileSync(resolve(project,'docs/route-upgrade-2026-10-31/android/debug-signature.json'),'utf8'));assert.equal(certificateSha256,baseline.certificateSha256.toLowerCase());
  writeFileSync(resolve(evidence,'signature.log'),signature.output,'utf8');
  const contents=run(aapt,['list','app-debug.apk'],folder).output.split(/\r?\n/),abis=[...new Set(contents.map(p=>/^lib\/([^/]+)\//.exec(p)?.[1]).filter(Boolean))].sort(),audioCount=contents.filter(p=>/^assets\/audio\/[^/]+\.mp3$/i.test(p)).length;
  assert.ok(abis.includes('arm64-v8a'));assert.equal(audioCount,20);
  const resources=run(aapt,['dump','resources','app-debug.apk'],folder).output;
  const g3ResourceIds=['btn_planning_pois','tv_planning_pois','btn_tour_pois','tv_tour_pois'];
  assert.ok(g3ResourceIds.every(id=>resources.includes(id)),'Fresh APK must contain all four G3 planning/tour resources');
  const bytes=readFileSync(apk);result={startedAt,endedAt:new Date().toISOString(),durationSeconds:(performance.now()-started)/1000,exitCode:0,passed:true,
    applicationId:'com.askway.app',versionName:'0.4.2',versionCode:7,minSdk:24,targetSdk:34,certificateSha256,matchesBaselineDebugSignature:true,
    apk,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),abis,audioCount,g3ResourceIds,signatureExitCode:signature.exitCode,badgingExitCode:badging.exitCode,deviceVerified:false};
}catch(e){result={startedAt,endedAt:new Date().toISOString(),durationSeconds:(performance.now()-started)/1000,exitCode:1,passed:false,error:e.message,deviceVerified:false};process.exitCode=1;}
finally{assert.ok(scratch.startsWith(workspace+sep));rmSync(scratch,{recursive:true,force:true});writeFileSync(resolve(evidence,'result.json'),JSON.stringify(result,null,2)+'\n','utf8');console.log(JSON.stringify(result,null,2));}
