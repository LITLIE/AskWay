import {readdirSync,readFileSync,mkdirSync,copyFileSync,writeFileSync,existsSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const [name,startedAt]=process.argv.slice(2);
if(!/^[a-z0-9-]+$/.test(name??'')||!Number.isFinite(Date.parse(startedAt)))throw Error('Run name and UTC start required');
const source=resolve(root,'askway-android/app/build/test-results/testDebugUnitTest');
const phase=resolve(root,'docs/typography-polish-2026-11-10');
const dest=resolve(phase,...(name.startsWith('verification-')?['verification',name]:[name]),'android-standard');
if(existsSync(dest))throw Error('Evidence already exists');mkdirSync(dest,{recursive:true});
const rows=[];
for(const file of readdirSync(source).filter(n=>/^TEST-.*\.xml$/.test(n))){
 const xml=readFileSync(resolve(source,file),'utf8'),attrs=xml.match(/<testsuite\s+([^>]+)/)?.[1];
 const a=Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(m=>[m[1],m[2]]));
 const mtimeMs=statSync(resolve(source,file)).mtimeMs;
 rows.push({file,tests:Number(a.tests),failures:Number(a.failures),errors:Number(a.errors),skipped:Number(a.skipped),timestamp:a.timestamp,mtimeUtc:new Date(mtimeMs).toISOString(),stale:mtimeMs<Date.parse(startedAt)-1000||mtimeMs>Date.now()+1000});
 copyFileSync(resolve(source,file),resolve(dest,file));
}
const summary={startedAt,archivedAt:new Date().toISOString(),suites:rows.length,tests:rows.reduce((n,r)=>n+r.tests,0),failures:rows.reduce((n,r)=>n+r.failures,0),errors:rows.reduce((n,r)=>n+r.errors,0),skipped:rows.reduce((n,r)=>n+r.skipped,0),stale:rows.filter(r=>r.stale).length,rows};
writeFileSync(resolve(dest,'summary.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify({...summary,rows:undefined}));
if(!summary.suites||summary.failures||summary.errors||summary.skipped||summary.stale)process.exitCode=1;

