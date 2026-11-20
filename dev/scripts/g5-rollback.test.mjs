/** Exercise the real read-only rollback CLI in isolated workspace fixtures; never --apply. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync,copyFileSync,existsSync,realpathSync,lstatSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';

const project=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),workspace=resolve(project,'..');
const parent=resolve(workspace,'.agent_tmp/askway-g5/rollback-tests');
for(let path=parent;path.startsWith(workspace+sep);path=dirname(path))if(existsSync(path)){
 assert.ok(!lstatSync(path).isSymbolicLink()&&realpathSync(path).startsWith(realpathSync(workspace)+sep));
}
mkdirSync(parent,{recursive:true});
const run=mkdtempSync(resolve(parent,'run-'));
const hash=value=>createHash('sha256').update(value).digest('hex');
const inventoryName='dev/docs/typography-polish-2026-11-10/delivery/source-delta.json';
let sequence=0;
function fixture(selfRegistered=true){
 const root=resolve(run,String(++sequence)),checkout=resolve(root,'project');
 const before=resolve(root,'.agent_tmp/askway-g5/before');
 const script=resolve(checkout,'dev/scripts/verify-g5-rollback.mjs');
 mkdirSync(dirname(script),{recursive:true});
 copyFileSync(resolve(project,'dev/scripts/verify-g5-rollback.mjs'),script);
 const entries=[{path:'dev/existing.txt',existed:true,original:'.agent_tmp/askway-g5/before/files/dev/existing.txt',sha256:hash('before'),bytes:6},
  {path:'dev/new.txt',existed:false},{path:'dev/missing.txt',existed:false},
  ...(selfRegistered?[{path:inventoryName,existed:false}]:[])];
 mkdirSync(resolve(before,'files/dev'),{recursive:true});
 writeFileSync(resolve(before,'files/dev/existing.txt'),'before');
 writeFileSync(resolve(checkout,'dev/existing.txt'),'after');
 writeFileSync(resolve(checkout,'dev/new.txt'),'new');
 const inventory={schemaVersion:1,manifestSelfExcluded:true,files:[
  {path:'dev/existing.txt',sha256:hash('after'),bytes:5,existedBefore:true,beforeSha256:hash('before'),original:entries[0].original},
  {path:'dev/new.txt',sha256:hash('new'),bytes:3,existedBefore:false,beforeSha256:null,original:null}],
  unusedRegisteredPaths:['dev/missing.txt',...(selfRegistered?[inventoryName]:[])]};
 const inventoryPath=resolve(checkout,inventoryName);
 mkdirSync(dirname(inventoryPath),{recursive:true});
 return {root,checkout,before,script,entries,inventory,inventoryPath};
}
function execute(f){
 writeFileSync(resolve(f.before,'originals.json'),JSON.stringify({schemaVersion:1,entries:f.entries}));
 writeFileSync(f.inventoryPath,JSON.stringify(f.inventory));
 const protectedPaths=[resolve(f.checkout,'dev/existing.txt'),resolve(f.checkout,'dev/new.txt'),resolve(f.before,'files/dev/existing.txt'),f.inventoryPath];
 const beforeHashes=protectedPaths.map(path=>hash(readFileSync(path)));
 const result=spawnSync(process.execPath,[f.script],{cwd:f.checkout,encoding:'utf8',windowsHide:true,
  env:{...process.env,TEMP:run,TMP:run,NODE_DISABLE_COMPILE_CACHE:'1'}});
 writeFileSync(resolve(f.root,'preflight.log'),(result.stdout??'')+(result.stderr??''));
 assert.equal(result.error,undefined);
 assert.deepEqual(protectedPaths.map(path=>hash(readFileSync(path))),beforeHashes,'Read-only preflight must not change any source, original or manifest');
 return result;
}
test('finalize-style self-excluded manifest permits a read-only preflight while all ordinary bytes stay bound',()=>{
 const result=execute(fixture());
 assert.equal(result.status,0,result.stderr);
 const report=JSON.parse(result.stdout);
 assert.equal(report.applied,false);assert.equal(report.registered,4);assert.equal(report.currentShaMismatches,0);
});
test('ordinary source edits remain rejected after self-manifest handling',()=>{
 const f=fixture(false);writeFileSync(resolve(f.checkout,'dev/existing.txt'),'unreviewed');
 assert.notEqual(execute(f).status,0);
});
test('damaged pre-G5 original remains rejected',()=>{
 const f=fixture(false);writeFileSync(resolve(f.before,'files/dev/existing.txt'),'damaged');
 assert.notEqual(execute(f).status,0);
});
test('an unregistered inventory file cannot be smuggled into a reviewed recovery',()=>{
 const f=fixture(false);f.inventory.files.push({...f.inventory.files[1],path:'dev/not-registered.txt'});
 assert.notEqual(execute(f).status,0);
});
test('a traversing inventory path is rejected even when its row would otherwise be ignored',()=>{
 const f=fixture(false);f.inventory.files.push({...f.inventory.files[1],path:'../outside.txt'});
 assert.notEqual(execute(f).status,0);
});
test('duplicate inventory paths cannot select the first hash and hide a conflicting second hash',()=>{
 const f=fixture(false);f.inventory.files.push({...f.inventory.files[1],sha256:'0'.repeat(64)});
 assert.notEqual(execute(f).status,0);
});
test('the manifest cannot claim an ordinary file as another self-excluded entry',()=>{
 const f=fixture(false);f.inventory.files.push({...f.inventory.files[1],path:inventoryName});
 assert.notEqual(execute(f).status,0);
});
test('self exclusion must be explicitly declared by the expected inventory schema',()=>{
 const f=fixture(false);f.inventory.manifestSelfExcluded=false;
 assert.notEqual(execute(f).status,0);
});
test('a traversing unused path cannot become an omitted recovery entry',()=>{
 const f=fixture(false);f.inventory.unusedRegisteredPaths.push('../outside.txt');
 assert.notEqual(execute(f).status,0);
});
test('a live source cannot be both hashed and declared unused',()=>{
 const f=fixture(false);f.inventory.unusedRegisteredPaths.push('dev/new.txt');
 assert.notEqual(execute(f).status,0);
});
test('current hashes cannot rewrite whether a source existed or its frozen original identity',()=>{
 const f=fixture(false);f.inventory.files[0].existedBefore=false;f.inventory.files[0].beforeSha256=null;f.inventory.files[0].original=null;
 assert.notEqual(execute(f).status,0);
});

