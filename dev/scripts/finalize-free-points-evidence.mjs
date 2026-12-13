/** Collect this G2 run's checked results. No build, test, network, DB or device operation. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync,copyFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname,sep,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const dev=resolve(dirname(fileURLToPath(import.meta.url)),'..'),repo=resolve(dev,'..'),workspace=resolve(repo,'..');
const root=resolve(dev,'docs/free-points-location-2026-11-06'),delivery=resolve(root,'delivery');
const parse=path=>JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));
const load=path=>parse(resolve(root,path));
const sha=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
const startedAt=new Date().toISOString(),begin=performance.now();
mkdirSync(delivery,{recursive:true});
const continuationNodePath='verification/resume-node-1/verification.json';
const nodeEvidence=existsSync(resolve(root,continuationNodePath))?continuationNodePath:'verification/node-final-1/verification.json';
const node=load(nodeEvidence);assert.equal(node.checks.length,14);node.checks.forEach(check=>assert.equal(check.exitCode,0));
const count=(name)=>node.checks.find(check=>check.name===name).counts;
const server=count('server-regressions'),rules=count('rules-regressions');
const web=node.checks.filter(check=>check.name.startsWith('web-')&&check.counts).reduce((sum,check)=>({tests:sum.tests+check.counts.tests,passed:sum.passed+check.counts.passed,failed:sum.failed+check.counts.failed,skipped:sum.skipped+check.counts.skipped}),{tests:0,passed:0,failed:0,skipped:0});
assert.equal(server.passed,353);assert.equal(rules.passed,72);assert.deepEqual(web,{tests:231,passed:231,failed:0,skipped:0});
const continuationStandardPath='verification/resume-standard-1/run.json';
const standardRun=existsSync(resolve(root,continuationStandardPath))?load(continuationStandardPath):null;
if(standardRun){assert.equal(standardRun.exitCode,0);assert.equal(standardRun.staleXmlCount,0);assert.ok(standardRun.counts);}
const android=standardRun?{...standardRun.counts,staleXml:standardRun.staleXmlCount}:load('verification/android-implementation/r3-standard-final/summary.json');
assert.equal(android.tests,225);assert.equal(android.suites,28);assert.equal(android.failures,0);assert.equal(android.errors,0);assert.equal(android.staleXml,0);
const standardXmlFolder=standardRun?'verification/resume-standard-1/xml':'verification/android-implementation/r3-standard-final';
const xmls=readdirSync(resolve(root,standardXmlFolder)).filter(name=>/^TEST-.*\.xml$/.test(name));assert.equal(xmls.length,28);
let standardSkipped=0;for(const name of xmls){const xml=readFileSync(resolve(root,standardXmlFolder,name),'utf8');standardSkipped+=Number(/<testsuite\b[^>]*\bskipped="(\d+)"/.exec(xml)?.[1]??0);}assert.equal(standardSkipped,0);
const continuationJvmPath='verification/resume-jvm-1/run.json';
const jvmRun=existsSync(resolve(root,continuationJvmPath))?load(continuationJvmPath):null;
if(jvmRun){assert.equal(jvmRun.exitCode,0);assert.ok(jvmRun.counts);}
const jvm=jvmRun?{exit:jvmRun.exitCode,tests:jvmRun.counts.tests,failures:jvmRun.counts.failed}:load('verification/android-implementation/r3-runs.json').find(run=>run.run==='g2-r3-rating-green');assert.equal(jvm.exit,0);assert.equal(jvm.tests,243);assert.equal(jvm.failures,0);
const browser=load('browser/g2-final-r1-attempt4/result.json');assert.equal(browser.passed,true);assert.equal(browser.probes.length,23);assert.equal(browser.failed,0);assert.equal(browser.skipped,0);assert.equal(browser.pageErrors.length,0);assert.equal(load('browser/g2-final-r1-attempt4/run.json').exitCode,0);
const g1=load('browser/g1-final/result.json'),legacy=load('browser/legacy-final/current/result.json');assert.equal(g1.passed,true);assert.equal(g1.checks.length,13);assert.equal(legacy.passed,true);assert.equal(legacy.checks.length,19);assert.equal(legacy.pageErrors.length,0);
for(const path of ['browser/g1-final/run.json','browser/legacy-final/run.json'])assert.equal(load(path).exitCode,0);
const webDevice=load('device/web-cross-end/run2/result.json');assert.equal(webDevice.passed,true);assert.equal(webDevice.checks.length,6);assert.equal(webDevice.pageErrors.length,0);
const roomBefore=load('device/emulator/g2-r3-room-v3-before-offline/result.json'),roomAfter=load('device/emulator/g2-r3-room-v3-after-offline/result.json');
for(const result of [roomBefore,roomAfter]){assert.equal(result.passed,true);assert.equal(result.exitCode,0);assert.equal(result.anchors,4);assert.equal(result.waypoints,2);assert.equal(result.stayMinutes,16);assert.equal(result.fieldsMissing,0);assert.equal(result.maxCoordinateDelta,0);assert.equal(result.forbiddenKeys,0);assert.equal(result.dbUserVersion,3);assert.equal(result.payloadSchema,4);}
const apkEvidence=existsSync(resolve(root,'delivery/resume-apk-1/result.json'))?'delivery/resume-apk-1/result.json':'delivery/apk-final/result.json';
const apk=load(apkEvidence);assert.equal(apk.passed,true);assert.equal(apk.matchesBaselineDebugSignature,true);assert.equal(apk.audioCount,20);assert.equal(apk.sha256,'1fec7b439ca896911175d178491cf1dd2abb9e136e45a50c1f797bd7ec614c16');assert.equal(sha(apk.apk),apk.sha256);
const delivered=resolve(dev,'交付/AskWay-0.4.2-free-points-location/AskWay-0.4.2-free-points-location-debug.apk');assert.equal(sha(delivered),apk.sha256);
assert.ok(readFileSync(resolve(root,'device/emulator/g2-r3-installed-hash/command.log'),'utf8').startsWith(apk.sha256));
const sourceAudit=load('baseline/source-audit.json');assert.equal(sourceAudit.passed,true);assert.equal(sourceAudit.files,819);assert.equal(sourceAudit.g1Matches,69);assert.equal(sourceAudit.g1Mismatches,0);
const credentials=load(existsSync(resolve(root,'verification/resume-credential-copy-1/result.json'))?'verification/resume-credential-copy-1/result.json':'verification/credential-copy-audit.json');assert.equal(credentials.credentialValuesMatched,0);
const live=load('verification/live-keyword-search.json');assert.equal(live.actualRequests,3);assert.equal(live.onlineChecks,3);assert.equal(live.noRawPayloadStored,true);
const realSdkPath=resolve(root,'browser/real-sdk/result.json'),realSdk=existsSync(realSdkPath)?parse(realSdkPath):null;
if(realSdk?.passed){assert.equal(realSdk.actualSdkLoaded,true);assert.equal(realSdk.actualMapCreated,true);assert.equal(realSdk.physicalGps,false);assert.ok(Array.isArray(realSdk.probes)&&realSdk.probes.length>0);realSdk.probes.forEach(probe=>assert.equal(probe.passed,true));}
const realSdkEvidence=realSdk?{attempted:true,actualSdkLoaded:realSdk.actualSdkLoaded===true,actualMapCreated:realSdk.actualMapCreated===true,passed:realSdk.passed===true,
  physicalGps:false,locationInput:realSdk.locationInput??'not used',probes:Array.isArray(realSdk.probes)?realSdk.probes.length:0,
  failureReasonCode:realSdk.failureReasonCode??null,result:'browser/real-sdk/result.json',sha256:sha(realSdkPath)}:{attempted:false,actualSdkLoaded:false,actualMapCreated:false,passed:false,physicalGps:false};
const reviews=resolve(root,'verification/review');mkdirSync(reviews,{recursive:true});
const reviewFiles=['android-final-r3-review.md','web-server-final-r2-review.md'];
for(const name of reviewFiles){const source=resolve(workspace,'.agent_tmp/askway-g2/reviews',name);assert.ok(existsSync(source));copyFileSync(source,resolve(reviews,name));}
const before=parse(resolve(workspace,'.agent_tmp/askway-g2/before/manifest.json')),originals=new Map(before.files.map(file=>[file.path,file]));
const git=args=>{const result=spawnSync('git',['-c','core.quotepath=false','-c','core.fsmonitor=false',...args],{cwd:repo,encoding:'utf8',windowsHide:true,maxBuffer:16*1024*1024});assert.equal(result.status,0);return result.stdout;};
assert.equal(git(['rev-parse','HEAD']).trim(),before.head);assert.equal(git(['branch','--show-current']).trim(),before.branch);
const inventory=git(['ls-files','-c','-o','--exclude-standard']).trim().split(/\r?\n/).filter(Boolean),sourceFiles=[];
for(const path of [...new Set(inventory)].sort()){
  if(path!=='dev/README.md'&&!/^dev\/(askway-android|askway-web|askway-server|scripts|fixtures)\//.test(path))continue;
  const absolute=resolve(repo,path);assert.ok(absolute.startsWith(repo+sep));if(!existsSync(absolute))continue;
  const hash=sha(absolute),original=originals.get(path);if(hash===original?.sha256)continue;
  sourceFiles.push({path,sha256:hash,bytes:statSync(absolute).size,beforeSha256:original?.sha256??null,existedBefore:!!original});
}
const protectedUnchanged=[];
for(const file of before.files){if(!/^dev\/(askway-server|askway-android)\//.test(file.path)||!/(?:\/migrations\/|\/LocationFixGate\.kt$|\/(?:proof|idempotency)\.[^/]+$|askway-server\/src\/db\/|askway-server\/src\/modules\/planner\/receipt\.ts$|askway-server\/src\/modules\/tripplan\/service\.ts$|askway-android\/app\/src\/main\/java\/com\/askway\/app\/data\/local\/)/i.test(file.path))continue;assert.equal(sha(resolve(repo,file.path)),file.sha256,'Protected G1 source changed: '+file.path);protectedUnchanged.push({path:file.path,sha256:file.sha256});}
writeFileSync(resolve(delivery,'source-delta.json'),JSON.stringify({generatedAt:new Date().toISOString(),baseline:'actual T0 G1 before-image; not HEAD',branch:before.branch,head:before.head,files:sourceFiles,protectedUnchanged},null,2)+'\n');
const records=[];
function visit(directory){for(const entry of readdirSync(directory,{withFileTypes:true})){const path=resolve(directory,entry.name);if(entry.isDirectory())visit(path);else if(entry.isFile()&&(entry.name==='run.json'||entry.name==='timing.json'||entry.name.endsWith('-timing.json'))){const data=parse(path);if(Array.isArray(data))continue;records.push({evidence:relative(root,path).replaceAll('\\','/'),startedAt:data.startedAt??data.startedUtc??data.at??null,endedAt:data.endedAt??data.finishedUtc??null,durationSeconds:data.durationSeconds??(data.startedUtc&&data.finishedUtc?(Date.parse(data.finishedUtc)-Date.parse(data.startedUtc))/1000:null),exitCode:data.exitCode??data.exit??null,command:data.command??(data.executable?{executable:data.executable,arguments:data.arguments,workingDirectory:data.workingDirectory}:null),counts:data.counts??data.observedCounts??null,staleXmlCount:data.staleXmlCount??null,runName:data.run??data.label??null,rawRecord:data});}}}
visit(root);records.sort((a,b)=>(a.startedAt??'').localeCompare(b.startedAt??'')||a.evidence.localeCompare(b.evidence));
writeFileSync(resolve(delivery,'commands.json'),JSON.stringify({generatedAt:new Date().toISOString(),source:'Per-command verification/build/browser/device records from this stage; exact Android commands are also documented in verification/android-implementation/report.md. Historical failures are retained and do not count as final passes.',records},null,2)+'\n');
const summary={generatedAt:new Date().toISOString(),goalComplete:false,status:realSdkEvidence.passed?'engineering delivered; actual Web SDK verified; awaiting user physical-phone and Android SDK/location acceptance':'engineering delivered; awaiting user physical-phone and actual SDK/location acceptance',
  branch:before.branch,head:before.head,originals:{files:819,bytes:28919601,g1Matches:69,g1Mismatches:0,recovery:resolve(workspace,'.agent_tmp/askway-g2/before')},
  testCounts:{server,rules,web,androidStandard:{tests:225,suites:28,failures:0,errors:0,skipped:standardSkipped,staleXml:0},androidJvm:{tests:243,failures:0,exitCode:0,overlapsStandard:true,instrumentationExecuted:false}},
  regressionFloorPassed:true,nodeChecks:{count:node.checks.length,exitCode:0},
  continuation:{nodeEvidence,standardEvidence:standardRun?continuationStandardPath:null,jvmEvidence:jvmRun?continuationJvmPath:null,apkEvidence,
    integrityEvidence:existsSync(resolve(root,'verification/resume-integrity-1/result.json'))?'verification/resume-integrity-1/result.json':null,
    productSourceChanged:false,documentsAndEvidenceOnly:true,originalEvidencePreserved:true},
  browser:{g1:13,legacy:19,g2:23,failed:0,skipped:0,pageErrors:0,realDom:true,sdkAndPoiControlled:true,nativeBrowserGeolocationControlled:true,actualSdkAdditionalEvidence:realSdkEvidence},
  actualProvider:{keywordRequests:3,online:3,rawPayloadStored:false},
  device:{type:'user-authorized running MuMu emulator',serial:'127.0.0.1:7555',android:'12',physicalPhone:false,actualAndroidUiSavedV2:true,actualWebUiReadV2AndSavedV3:true,webChecks:6,actualAndroidUiReadV3:true,
    productionRoomDisk:{passed:true,fakeDao:false,anchors:4,waypoints:2,stayMinutes:16,fieldsMissing:0,maxCoordinateDelta:0,forbiddenKeys:0,payloadSchema:4,dbVersion:3,diskSnapshotCount:2},
    g1CachePreservedThroughCover:true,forceStopAndBackendUnavailableRestart:true,globalNetworkDisabled:false,actualSdkAndPhysicalGpsAccepted:false,
    v3SafeExport:'device/web-cross-end/run2/web-v3-for-android.json',v3SafeExportSha256:sha(resolve(root,'device/web-cross-end/run2/web-v3-for-android.json'))},
  artifact:{...apk,deliveredApk:delivered,installedApkHashMatches:true,debugOnly:true},
  reviews:reviewFiles.map(name=>({path:'verification/review/'+name,sha256:sha(resolve(reviews,name)),remainingP1:0,remainingP2:0})),
  rollback:{manifest:resolve(workspace,'.agent_tmp/askway-g2/rollback/manifest.json'),script:resolve(workspace,'.agent_tmp/askway-g2/rollback/restore-g1.ps1'),dryRunEvidence:resolve(workspace,'.agent_tmp/askway-g2/rollback/resume-dry-run'),applyExecuted:false},
  remaining:['Physical phone full three-entry/three-role creation and drag/reorder UI',realSdkEvidence.passed?'Actual Android map SDK picks and foreground location/blue circle/follow gesture observations':'Actual Android/Web map SDK picks and Android foreground location/blue circle/follow gesture observations','Android real IME/permission/approximate/permanent denial/system-off/lifecycle matrix','Physical phone full Wi-Fi/mobile disconnection recovery and actual account switching','Phone audio/guide non-trigger and old route flow observation'],
  acceptance:'acceptance.md',userEntry:'device/USER-ACCEPTANCE.md',commands:'delivery/commands.json',sourceDelta:'delivery/source-delta.json',
  noCommitPushMergeRelease:true,noNewSdkOrBackgroundLocation:true,scope:'G2 only; G3 along-route POI/AUTO/MIXED/reminders/global font sizes not implemented'};
writeFileSync(resolve(delivery,'summary.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({startedAt,endedAt:new Date().toISOString(),durationSeconds:(performance.now()-begin)/1000,exitCode:0,engineeringEvidenceChecked:true,goalComplete:false,testCounts:summary.testCounts,browser:summary.browser,commandRecords:records.length,sourceFiles:sourceFiles.length,summary:resolve(delivery,'summary.json')}));
