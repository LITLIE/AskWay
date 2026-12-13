import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const workspace=path.resolve(root,'../..');
// Execute the actual validation prefix, stopping before any output creation or build.
function validate(temp,evidence='docs/waypoint-reminders-2026-11-09/verification/path-test-001'){
 const source=fs.readFileSync(new URL('./verify-workspace.mjs',import.meta.url),'utf8');
 const prefix=source.slice(source.indexOf('const temp ='),source.indexOf('mkdirSync(temp,'));
 runInNewContext(prefix,{workspace,root,process:{env:{ASKWAY_VERIFICATION_TMP:temp,ASKWAY_EVIDENCE_DIR:evidence}},...fs,...path});
}
for(const stage of [3,4,5])test(`allows isolated G${stage} verification output`,()=>assert.doesNotThrow(()=>validate(`.agent_tmp/askway-g${stage}/verification-safe-001`)));
for(const name of ['.agent_tmp/askway-g5/before','.agent_tmp/askway-g5','.agent_tmp/askway-g5/verification-safe/../before','.agent_tmp/askway-g5/verification-safe/../../askway-g5/before','.agent_tmp/askway-g5/recovery','.agent_tmp/askway-g5/verification-safe/'])test(`refuses G5 recovery/traversal ${name}`,()=>assert.throws(()=>validate(name)));
for(const name of ['.agent_tmp/askway-g4/before','.agent_tmp/askway-g4','.agent_tmp/askway-g4/verification-safe/../before','.agent_tmp/askway-g4/verification-safe/../../askway-g4/before','..','.agent_tmp/askway-g4/recovery'])test(`refuses recovery/traversal ${name}`,()=>assert.throws(()=>validate(name)));
test('refuses linked evidence ancestor',()=>{
 const parent=path.resolve(root,'docs/waypoint-reminders-2026-11-09/verification');fs.mkdirSync(parent,{recursive:true});
 const own=fs.mkdtempSync(path.resolve(parent,'path-owned-'));
 const target=path.resolve(own,'target'),link=path.resolve(own,'linked');fs.mkdirSync(target);fs.symlinkSync(target,link,'junction');
 try{assert.throws(()=>validate('.agent_tmp/askway-g4/verification-junction-001',path.relative(root,path.resolve(link,'evidence'))));}
 finally{fs.unlinkSync(link);fs.rmdirSync(target);fs.rmdirSync(own);}
});
test('refuses a linked temporary target before any deletion',()=>{
 const parent=path.resolve(workspace,'.agent_tmp/askway-g4');fs.mkdirSync(parent,{recursive:true});
 const own=fs.mkdtempSync(path.resolve(parent,'path-owned-')),link=path.resolve(parent,`verification-link-${Date.now()}`);
 fs.symlinkSync(own,link,'junction');try{assert.throws(()=>validate(path.relative(workspace,link)));}finally{fs.unlinkSync(link);fs.rmdirSync(own);}
});
test('refuses reuse of existing output without removing it',()=>{
 const parent=path.resolve(workspace,'.agent_tmp/askway-g4');fs.mkdirSync(parent,{recursive:true});
 const own=fs.mkdtempSync(path.resolve(parent,'verification-existing-'));
 try{assert.throws(()=>validate(path.relative(workspace,own)));assert.ok(fs.existsSync(own));}finally{fs.rmdirSync(own);}
});
