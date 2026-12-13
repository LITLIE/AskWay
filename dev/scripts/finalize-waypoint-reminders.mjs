/** Inventory the actual G4 delta against registered pre-G4 bytes, never against HEAD. */
import {readFileSync,writeFileSync,existsSync,mkdirSync,lstatSync,realpathSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {spawnSync} from 'node:child_process';
const project=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),workspace=resolve(project,'..');
const phase=resolve(project,'dev/docs/waypoint-reminders-2026-11-09'),manifest=resolve(phase,'delivery/source-delta.json');
const originals=JSON.parse(readFileSync(resolve(workspace,'.agent_tmp/askway-g4/before/originals.json'),'utf8'));
function safe(p,root){if(!p.startsWith(root+sep))throw Error('Inventory path escaped');const real=realpathSync(root);for(let a=p;a.startsWith(root+sep);a=dirname(a))if(existsSync(a)&&(lstatSync(a).isSymbolicLink()||!realpathSync(a).startsWith(real+sep)))throw Error('Linked inventory refused');}
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const files=[];const missing=[];
for(const e of originals.entries){
 const p=resolve(project,e.path);safe(p,project);
 if(e.existed){const before=resolve(workspace,e.original);safe(before,workspace);if(!existsSync(before)||sha(before)!==e.sha256)throw Error('Pre-G4 original differs');}
 if(!existsSync(p)){if(e.existed)throw Error('Previously existing G4 source is missing');missing.push(e.path);continue;}
 if(e.path==='dev/docs/waypoint-reminders-2026-11-09/delivery/source-delta.json')continue;
 files.push({path:e.path,sha256:sha(p),bytes:lstatSync(p).size,existedBefore:e.existed,beforeSha256:e.sha256??null,original:e.original??null});
}
const git=args=>{const r=spawnSync('git',args,{cwd:project,encoding:'utf8',windowsHide:true});if(r.status!==0)throw Error('Git read failed');return r.stdout.trim();};
const data={schemaVersion:1,generatedAt:new Date().toISOString(),head:git(['rev-parse','HEAD']),branch:git(['branch','--show-current']),baseline:'Registered actual G1-G3 uncommitted working tree bytes; not HEAD',files:files.sort((a,b)=>a.path.localeCompare(b.path)),registeredOriginals:originals.entries.filter(e=>e.existed).length,unusedRegisteredPaths:missing,manifestSelfExcluded:true,retainedEvidence:'Browser/device/verification scratch and all prior/refused recovery material are retained; rollback removes only explicitly registered G4 files.'};
safe(manifest,project);mkdirSync(dirname(manifest),{recursive:true});writeFileSync(manifest,JSON.stringify(data,null,2)+'\n');
console.log(JSON.stringify({files:files.length,originals:data.registeredOriginals,missingNew:missing.length,sha256:sha(manifest),head:data.head,branch:data.branch}));
