/** Current G5 registration inventory, with exact pre-G5 originals. Never changes product or applies recovery. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,lstatSync,realpathSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const project=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),workspace=resolve(project,'..');
const inventoryName='dev/docs/typography-polish-2026-11-10/delivery/source-delta.json';
const originals=JSON.parse(readFileSync(resolve(workspace,'.agent_tmp/askway-g5/before/originals.json'),'utf8'));
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
function safe(p,base) {if(!p.startsWith(base+sep))throw Error('Outside inventory root');for(let a=p;a.startsWith(base+sep);a=dirname(a))if(existsSync(a)&&(lstatSync(a).isSymbolicLink()||!realpathSync(a).startsWith(realpathSync(base)+sep)))throw Error('Linked inventory path');}
const files=[],unusedRegisteredPaths=[];
for(const e of originals.entries) {
 const p=resolve(project,e.path);safe(p,project);
 if(e.existed){const b=resolve(workspace,e.original);safe(b,workspace);if(hash(b)!==e.sha256)throw Error('Original bytes damaged');}
 if(e.path===inventoryName){unusedRegisteredPaths.push(e.path);continue;}
 if(!existsSync(p)){if(e.existed)throw Error('Pre-existing source removed');unusedRegisteredPaths.push(e.path);continue;}
 const current=hash(p);files.push({path:e.path,sha256:current,bytes:lstatSync(p).size,existedBefore:e.existed,beforeSha256:e.sha256??null,original:e.original??null,changed:!e.existed||current!==e.sha256});
}
const output=resolve(project,inventoryName);safe(output,project);mkdirSync(dirname(output),{recursive:true});
writeFileSync(output,JSON.stringify({schemaVersion:1,generatedAt:new Date().toISOString(),baseline:'Current full G1-G4 working bytes, not HEAD or pre-G4',files,registeredOriginals:originals.entries.length,unusedRegisteredPaths,manifestSelfExcluded:true,evidenceRetainedOnApply:true},null,2)+'\n');
console.log(JSON.stringify({registered:originals.entries.length,originals:originals.entries.filter(e=>e.existed).length,files:files.length,changed:files.filter(f=>f.changed).length,unused:unusedRegisteredPaths.length}));
