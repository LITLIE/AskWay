/** Read-only preflight by default. Apply only when explicitly requested by the user. */
import {existsSync,readFileSync,copyFileSync,unlinkSync,realpathSync,lstatSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const project=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),workspace=resolve(project,'..');
const originalsPath=resolve(workspace,'.agent_tmp/askway-g5/before/originals.json');
const inventoryName='dev/docs/typography-polish-2026-11-10/delivery/source-delta.json';
const inventoryPath=resolve(project,inventoryName);
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
function safe(p,root){
 if(!p.startsWith(root+sep))throw Error('Recovery path outside intended root');
 const real=realpathSync(root);
 for(let a=p;a.startsWith(root+sep);a=dirname(a))if(existsSync(a)&&(lstatSync(a).isSymbolicLink()||!realpathSync(a).startsWith(real+sep)))throw Error('Recovery must not follow symlinks/junctions');
}
function registeredPath(name){
 if(typeof name!=='string'||!name||name.includes('\\')||name.includes(':')||name.split('/').some(part=>!part||part==='.'||part==='..'))throw Error('Recovery requires canonical project-relative paths');
 const target=resolve(project,name);safe(target,project);return target;
}
safe(originalsPath,workspace);safe(inventoryPath,project);
const originals=JSON.parse(readFileSync(originalsPath,'utf8'));
if(!Array.isArray(originals.entries))throw Error('Recovery originals are invalid');
const registered=new Map();
for(const entry of originals.entries){
 registeredPath(entry.path);
 if(registered.has(entry.path)||typeof entry.existed!=='boolean')throw Error('Recovery originals contain duplicate or invalid entries');
 registered.set(entry.path,entry);
}
const inventory=existsSync(inventoryPath)?JSON.parse(readFileSync(inventoryPath,'utf8')):null;
const expectedFiles=new Map(),unused=new Set();
if(inventory){
 if(inventory.schemaVersion!==1||inventory.manifestSelfExcluded!==true||!Array.isArray(inventory.files)||!Array.isArray(inventory.unusedRegisteredPaths))throw Error('Recovery inventory schema or self exclusion is invalid');
 for(const file of inventory.files){
  registeredPath(file.path);const entry=registered.get(file.path);
  if(file.path===inventoryName||!entry||expectedFiles.has(file.path)||!/^[0-9a-f]{64}$/.test(file.sha256??''))throw Error('Recovery inventory contains self, duplicate, unregistered or invalid files');
  if(file.existedBefore!==entry.existed||file.beforeSha256!==(entry.sha256??null)||file.original!==(entry.original??null))throw Error('Recovery inventory differs from the registered original identity');
  expectedFiles.set(file.path,file.sha256);
 }
 for(const name of inventory.unusedRegisteredPaths){
  const target=registeredPath(name),entry=registered.get(name);
  if(!entry||entry.existed||unused.has(name)||expectedFiles.has(name)||(name!==inventoryName&&existsSync(target)))throw Error('Recovery inventory contains invalid unused paths');
  unused.add(name);
 }
 const self=registered.get(inventoryName);
 if(self?.existed)throw Error('A pre-existing inventory cannot use the new-manifest self exclusion');
}
const manifestSha256=inventory?hash(inventoryPath):null;
const rows=originals.entries.map(entry=>{
 const target=registeredPath(entry.path);
 const original=entry.existed?resolve(workspace,entry.original):null;if(original)safe(original,workspace);
 const expected=expectedFiles.get(entry.path);
 // Only this fixed output omits its own recursive hash; every other registration is hashed or genuinely absent.
 const selfExcluded=inventory&&entry.path===inventoryName&&!entry.existed;
 return {...entry,target,original,originalMatches:!entry.existed||(existsSync(original)&&hash(original)===entry.sha256),currentMatches:!inventory||selfExcluded||(!existsSync(target)&&!entry.existed&&unused.has(entry.path))||!!expected&&existsSync(target)&&hash(target)===expected};
});
if(rows.some(r=>!r.originalMatches||!r.currentMatches))throw Error('Recovery preflight failed: original or current file differs');
if(process.argv.includes('--apply')){
 if(!inventory)throw Error('A final G5 source inventory is required before applying rollback');
 if(hash(inventoryPath)!==manifestSha256)throw Error('Recovery inventory changed after preflight');
 // Preflight all paths and bytes before the first mutation. No tree deletion or Git reset.
 for(const row of rows){safe(row.target,project);if(row.path.startsWith('dev/docs/typography-polish-2026-11-10/')||row.path.startsWith('dev/交付/AskWay-0.4.2-typography-polish/'))continue;if(row.existed){if(hash(row.target)!==row.sha256)copyFileSync(row.original,row.target);}else if(existsSync(row.target))unlinkSync(row.target);}
 console.log(JSON.stringify({applied:true,restored:rows.filter(r=>r.existed).length,removedOnlyRegisteredG5Files:rows.filter(r=>!r.existed).length}));
}else console.log(JSON.stringify({applied:false,registered:rows.length,originals:rows.filter(r=>r.existed).length,newPaths:rows.filter(r=>!r.existed).length,originalShaMismatches:0,currentShaMismatches:inventory?0:null,hasFinalInventory:!!inventory,manifestSha256}));

