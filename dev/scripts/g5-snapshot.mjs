/** Register exact pre-G5 bytes before each edit; never replaces an existing original. */
import {existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, constants, lstatSync, realpathSync,openSync,closeSync,unlinkSync} from 'node:fs';
import {resolve, dirname, relative, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const project=resolve(dirname(fileURLToPath(import.meta.url)),'..','..');
const workspace=resolve(project,'..');
const before=resolve(workspace,'.agent_tmp/askway-g5/before');
const manifest=resolve(before,'originals.json');
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
function safe(p,root){
  if(!p.startsWith(root+sep))throw Error('Path is outside the allowed root');
  const real=realpathSync(root);
  for(let a=p;a.startsWith(root+sep);a=dirname(a))if(existsSync(a)&&(lstatSync(a).isSymbolicLink()||!realpathSync(a).startsWith(real+sep)))throw Error('Linked path refused');
}
export function snapshot(paths){
  safe(before,workspace);mkdirSync(before,{recursive:true});safe(manifest,before);
  const lock=resolve(before,'.registration.lock');safe(lock,before);
  let fd;const until=Date.now()+5000;
  while(fd===undefined){try{fd=openSync(lock,'wx');}catch(error){if(error.code!=='EEXIST'||Date.now()>=until)throw error;Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,25);}}
  try{
  const data=existsSync(manifest)?JSON.parse(readFileSync(manifest,'utf8')):{schemaVersion:1,createdAt:new Date().toISOString(),project,workspace,entries:[]};
  for(const name of paths){
    const p=resolve(project,name);safe(p,project);const path=relative(project,p).split(sep).join('/');
    if(data.entries.some(e=>e.path===path))continue;
    const present=existsSync(p),original=resolve(before,'files',path);safe(original,before);
    if(present){if(!lstatSync(p).isFile())throw Error('Only ordinary files can be snapshotted');mkdirSync(dirname(original),{recursive:true});copyFileSync(p,original,constants.COPYFILE_EXCL);}
    data.entries.push({path,existed:present,...(present?{original:relative(workspace,original).split(sep).join('/'),sha256:sha(original),bytes:lstatSync(original).size}:{}),registeredAt:new Date().toISOString()});
    writeFileSync(manifest,JSON.stringify(data,null,2)+'\n');
  }
  return data;
  }finally{closeSync(fd);safe(lock,before);unlinkSync(lock);}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const result=snapshot(process.argv.slice(2));console.log(JSON.stringify({registered:result.entries.length,originals:result.entries.filter(e=>e.existed).length}));}

