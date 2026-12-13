/** Assemble the local G1 audit from actual result files, never from historical test totals. */
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,readdirSync,statSync,existsSync} from 'node:fs';
import {dirname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const project=resolve(dirname(fileURLToPath(import.meta.url)),'..'),repo=resolve(project,'..'),workspace=resolve(repo,'..');
const docs=resolve(project,'docs/route-stops-2026-11-05'),evidence=resolve(docs,'evidence');assert.ok(evidence.startsWith(workspace+sep));mkdirSync(evidence,{recursive:true});
const json=path=>JSON.parse(readFileSync(resolve(docs,path),'utf8').replace(/^\uFEFF/,''));
const node=json('final-node/verification.json'),nodeRun=json('final-node/node-run.json'),standard=json('final-android/standard/run.json'),jvm=json('final-android/jvm/run.json'),browser=json('browser/final-2/result.json'),build=json('final-android/apk-build/run.json'),apk=json('final-android/apk/result.json');
assert.equal(node.checks.length,11);node.checks.forEach(c=>assert.equal(c.exitCode,0));assert.equal(nodeRun.exitCode,0);
const server=node.checks.find(c=>c.name==='server-regressions').counts,rules=node.checks.find(c=>c.name==='rules-regressions').counts;
const webParts=node.checks.filter(c=>c.name.startsWith('web-')&&c.counts).map(c=>({name:c.name,...c.counts})),web=webParts.reduce((a,c)=>({tests:a.tests+c.tests,passed:a.passed+c.passed,failed:a.failed+c.failed,skipped:a.skipped+c.skipped}),{tests:0,passed:0,failed:0,skipped:0});
assert.ok(server.tests>=273&&rules.tests>=72&&web.tests>=120&&standard.counts.tests>=149&&jvm.counts.tests>=164);
for(const c of [server,rules,web]){assert.equal(c.failed,0);assert.equal(c.skipped,0);}
assert.equal(standard.exitCode,0);assert.equal(standard.staleXmlCount,0);for(const key of ['failures','errors','skipped'])assert.equal(standard.counts[key],0);
assert.equal(jvm.exitCode,0);assert.equal(jvm.counts.failed,0);assert.equal(jvm.counts.skipped,0);assert.equal(jvm.crossEndConfirmed,true);
const stdXml=readFileSync(resolve(docs,'final-android/standard/TEST-com.askway.app.trip.RouteStopCacheRoundtripTest.xml'),'utf8');assert.ok(stdXml.includes('browser export -> TripLatestDto -> TripRepository -> OwnedSnapshotCodec -> TripCacheRepository -> restore; 4 ordered anchors checked'));
assert.equal(browser.passed,true);assert.equal(browser.exitCode,0);assert.equal(browser.checks.length,13);assert.equal(browser.failed,0);assert.equal(browser.skipped,0);
assert.equal(build.exitCode,0);assert.equal(apk.passed,true);assert.equal(apk.exitCode,0);assert.equal(apk.matchesBaselineDebugSignature,true);
const data=json('browser/final-2/cross-end.json').data;assert.equal(data.activities.length,0);assert.equal(data.routeStops.length,4);assert.equal(data.legs.length,3);assert.equal(data.stayEvents.reduce((n,e)=>n+e.stayMinutes,0),15);
const git=args=>{const r=spawnSync('git',args,{cwd:repo,encoding:'utf8',windowsHide:true});assert.equal(r.status,0);return r.stdout.trim();};
assert.equal(git(['branch','--show-current']),'feat/mobile-ui-0.4.1');assert.equal(git(['rev-parse','HEAD']),'fa29d3f6969dee739b122a0e6f45a87a3f1dc061');
const changed=git(['-c','core.quotepath=false','diff','--name-only']).split(/\r?\n/).filter(Boolean),untracked=git(['-c','core.quotepath=false','ls-files','--others','--exclude-standard']).split(/\r?\n/).filter(Boolean);
const codePaths=[...changed,...untracked].filter(p=>/^dev\/(askway-(server|web|android)\/|scripts\/|fixtures\/)/.test(p)&&!p.includes('/docs/')&&!p.endsWith('.log')).sort();
const sourceHashes=Object.fromEntries(codePaths.map(p=>[p,createHash('sha256').update(readFileSync(resolve(repo,p))).digest('hex')]));
const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(resolve(dir,e.name)):[resolve(dir,e.name)]);
const changedAfterStandard=walk(resolve(project,'askway-android/app/src')).filter(p=>statSync(p).mtimeMs>Date.parse(standard.startedAt)).map(p=>p.slice(repo.length+1));assert.deepEqual(changedAfterStandard,[]);
const nodeSourcesChangedAfterVerification=['askway-server/src','askway-server/tests','askway-web/src','askway-web/tests'].flatMap(p=>walk(resolve(project,p))).filter(p=>statSync(p).mtimeMs>Date.parse(nodeRun.startedAt)).map(p=>p.slice(repo.length+1));assert.deepEqual(nodeSourcesChangedAfterVerification,[]);
assert.ok(statSync(resolve(project,'fixtures/route-stops.json')).mtimeMs<=Date.parse(nodeRun.startedAt));
const kept=['1792638038210-需求规格说明书-例子.docx','王子畅_张育华_滕鸿_马乐泉_张晓斌_AskWay_产品需求规格说明书.docx','dev/docs/market-readiness-2026-10-25','dev/docs/superpowers/plans/2026-10-29-mobile-ui-work/final-review-package.txt','dev/docs/superpowers/plans/2026-10-29-mobile-ui-work/task-1-fix-review-package.txt','dev/docs/superpowers/plans/2026-10-29-mobile-ui-work/task-1-review-package.txt','dev/docs/superpowers/plans/2026-11-05-askway-goal-full.md','dev/docs/superpowers/plans/2026-11-05-askway-goal-stage1.md','dev/docs/superpowers/plans/2026-11-05-askway-next-upgrade.md','dev/docs/superpowers/plans/2026-11-05-askway-upgrade-original.md','dev/docs/superpowers/plans/amap-visualization-work/server-review-package.txt'];kept.forEach(p=>assert.ok(existsSync(resolve(repo,p))));
for(const name of ['contract.md','REPORT.md','acceptance.md','progress.md'])assert.ok(existsSync(resolve(docs,name)));
assert.ok(readFileSync(resolve(docs,'progress.md'),'utf8').includes('- [x] T4'));
assert.ok(readFileSync(resolve(project,'README.md'),'utf8').includes('docs/route-stops-2026-11-05/REPORT.md'));
const documentLinkErrors=[];let documentLinksChecked=0;
for(const name of ['contract.md','REPORT.md','acceptance.md','progress.md'])for(const match of readFileSync(resolve(docs,name),'utf8').matchAll(/\[[^\]]+\]\(([^)]+)\)/g)){
  const target=match[1].split('#')[0];if(!target||/^[a-z]+:\/\//i.test(target))continue;
  documentLinksChecked++;if(!existsSync(resolve(docs,target)))documentLinkErrors.push({file:name,target});
}
assert.deepEqual(documentLinkErrors,[]);
const cleanup=existsSync(resolve(evidence,'cleanup.json'))?json('evidence/cleanup.json'):undefined;
const localTime=value=>new Date(Date.parse(value)+8*3600000).toISOString().replace('T',' ').slice(0,19)+' +08:00';
const summary={checkedAt:new Date().toISOString(),branch:git(['branch','--show-current']),head:git(['rev-parse','HEAD']),passed:true,tasks:{T0:true,T1:true,T2:true,T3:true,T4:true},
  testCounts:{server,rules,web,webParts,androidStandard:standard.counts,androidJvm:jvm.counts},
  runs:{node:nodeRun,standard,jvm,browser:{startedAt:browser.startedAt,endedAt:browser.endedAt,durationSeconds:browser.durationSeconds,exitCode:browser.exitCode,checks:13,failed:0,skipped:0},apkBuild:build,apk},
  localTimes:{nodeStart:localTime(nodeRun.startedAt),nodeEnd:localTime(nodeRun.endedAt),standardStart:localTime(standard.startedAt),standardEnd:localTime(standard.endedAt),jvmStart:localTime(jvm.startedAt),jvmEnd:localTime(jvm.endedAt),browserStart:localTime(browser.startedAt),browserEnd:localTime(browser.endedAt)},
  crossEnd:{source:'actual Chromium edited/generated/saved/fresh-read pure V2 -> production Android DTO/repository/codec/cache',points:4,waypoints:2,libraryVisits:0,legs:3,userStayMinutes:15,standardConfirmed:true,jvmConfirmed:true,httpAndDaoIoSubstituted:true,actualRoomDiskTested:false,deviceTested:false},
  constraints:{existingUntrackedPathsPresent:kept,androidSourcesChangedAfterStandard:changedAfterStandard,nodeSourcesChangedAfterVerification,documentLinksChecked,documentLinkErrors,cleanup,noDependenciesInstalled:true,noPushMergePublish:true},sourceHashes};
writeFileSync(resolve(evidence,'summary.json'),JSON.stringify(summary,null,2)+'\n','utf8');
const cases=JSON.parse(readFileSync(resolve(project,'fixtures/route-stops.json'),'utf8'));writeFileSync(resolve(evidence,'fixture-audit.json'),JSON.stringify({schema:cases.schema,synthetic:cases.synthetic,cases:cases.cases.map(c=>({id:c.id,...c.expected})),invalidCases:cases.invalidCases.map(c=>c.id),consumers:['server/route-stops-contract.test.mjs','server/route-stops-planner.test.mjs','server/route-stops-save.test.mjs','web/tests/route-stops.cjs','Android/RouteStopContractTest','Android/RouteStopCacheRoundtripTest']},null,2)+'\n','utf8');
console.log(JSON.stringify({passed:summary.passed,counts:summary.testCounts,localTimes:summary.localTimes,apkBytes:apk.bytes,apkSha256:apk.sha256},null,2));
