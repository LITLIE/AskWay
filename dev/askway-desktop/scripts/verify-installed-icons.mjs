import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),resedit=require('resedit');
const desktop=resolve(dirname(fileURLToPath(import.meta.url)),'..'),root=resolve(desktop,'../../../.agent_tmp/askway-install-validation');
const ico=readFileSync(resolve(desktop,'resources/icon.ico')),count=ico.readUInt16LE(4),expected=[];
for(let i=0;i<count;i++){const offset=6+i*16,size=ico.readUInt32LE(offset+8),start=ico.readUInt32LE(offset+12);expected.push({width:ico[offset]||256,hash:createHash('sha256').update(ico.subarray(start,start+size)).digest('hex')});}
const targets=[resolve(root,'AskWay/问途 AskWay.exe'),resolve(desktop,'dist/AskWay-0.5.0-Windows-x64-Setup.exe'),resolve(root,'AskWay/Uninstall 问途 AskWay.exe')];
const files=[];for(const file of targets){const binary=readFileSync(file),exe=resedit.NtExecutable.from(binary),resources=resedit.NtExecutableResource.from(exe),groups=resedit.Resource.IconGroupEntry.fromEntries(resources.entries);const entries=groups.flatMap(group=>group.getIconItemsFromEntries(resources.entries)).map(icon=>({width:icon.width||256,hash:createHash('sha256').update(Buffer.from(icon.isRaw()?icon.bin:icon.generate())).digest('hex')}));for(const icon of expected)assert.ok(entries.some(actual=>actual.width===icon.width&&actual.hash===icon.hash),file+' has exact '+icon.width+'px approved icon');files.push({file,sizes:expected.map(i=>i.width)});}
const report={checkedAt:new Date().toISOString(),passed:true,source:'用户选定方向A',exactPNGResources:files};writeFileSync(resolve(root,'evidence/icon-resource-verification.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));

