/** Inspect the built artifact without installing it or extracting private data. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync,statSync,existsSync} from 'node:fs';
import {resolve,dirname,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const asar=require('@electron/asar');
const desktop=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const archive=resolve(desktop,'dist/win-unpacked/resources/app.asar');
const packageInfo=JSON.parse(readFileSync(resolve(desktop,'package.json'),'utf8').replace(/^\uFEFF/,''));
const installer=resolve(desktop,`dist/AskWay-${packageInfo.version}-Windows-x64-Setup.exe`);
assert.ok(existsSync(installer));assert.ok(existsSync(archive));
const entries=asar.listPackage(archive,{isPack:false});
assert.equal(entries.some(name=>/(^|[\\/])\.env(?:\.|$)|\.(?:db|keystore|p12|pem)$/i.test(name)),false,'No server secrets or business databases in client');
const compared=[];
function verifyTree(folder){for(const entry of readdirSync(resolve(desktop,folder),{withFileTypes:true})){const file=folder+'/'+entry.name;if(entry.isDirectory())verifyTree(file);else{const expected=readFileSync(resolve(desktop,file)),actual=asar.extractFile(archive,file.split('/').join(sep));assert.equal(hash(actual),hash(expected),file+' packaged bytes match source');compared.push({file,sha256:hash(actual),bytes:actual.length});}}}
verifyTree('src');verifyTree('web');
const packaged=JSON.parse(asar.extractFile(archive,'package.json').toString('utf8').replace(/^\uFEFF/,''));
assert.equal(packaged.version,packageInfo.version);assert.equal(packaged.main,'src/main.cjs');
const report={checkedAt:new Date().toISOString(),passed:true,version:packageInfo.version,installer:{file:relative(desktop,installer),bytes:statSync(installer).size,sha256:hash(readFileSync(installer))},archive:{bytes:statSync(archive).size,sha256:hash(readFileSync(archive))},sourceFiles:compared,installExecuted:false,codeSigned:false,icon:'approved-direction-A-multisize-16-24-32-48-64-128-256'};
writeFileSync(resolve(desktop,'dist/artifacts.json'),JSON.stringify(report,null,2));
writeFileSync(resolve(desktop,'dist/SHA256SUMS.txt'),report.installer.sha256+'  '+installer.split(/[\\/]/).at(-1)+'\n');
console.log(JSON.stringify({...report,sourceFiles:compared.length},null,2));


