/** Rebuild MP3 seek/duration headers without re-encoding any narration. */
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const dev=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const workspace=path.resolve(dev,'../..'),assets=path.join(dev,'askway-android/app/src/main/assets/audio');
const run=path.resolve(process.argv[2]??'');
assert(run.startsWith(workspace+path.sep)&&!fs.existsSync(run),'Fresh workspace repair directory required');
fs.mkdirSync(run,{recursive:true});for(const name of ['before','prepared'])fs.mkdirSync(path.join(run,name));
const env={...process.env,TEMP:run,TMP:run};delete env.FFREPORT;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const execute=(exe,args)=>{
  const r=spawnSync(exe,args,{cwd:run,env,windowsHide:true,encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024});
  assert.equal(r.status,0,(r.stderr??'').slice(0,500));return r.stdout;
};
const pcmHash=file=>execute('D:/anaconda/Library/bin/ffmpeg.exe',['-v','error','-nostdin','-i',file,'-map','0:a:0','-c:a','pcm_s16le','-f','hash','-hash','sha256','-']).trim();
const rows=[];
for(const name of fs.readdirSync(assets).filter(x=>/^ZS-\d{3}\.mp3$/.test(x)).sort()){
  const original=path.join(assets,name),identity=original.replace(/\.mp3$/,'.sha256'),prepared=path.join(run,'prepared',name);
  assert(fs.realpathSync(original).startsWith(workspace+path.sep)&&!fs.lstatSync(original).isSymbolicLink());
  const bytes=fs.readFileSync(original),idBytes=fs.readFileSync(identity),oldHash=hash(bytes),lines=idBytes.toString().trim().split(/\r?\n/);
  assert(lines.length===2&&lines.every(x=>/^[a-f0-9]{64}$/.test(x))&&lines[1]===oldHash,'Original text/audio identity must match');
  fs.writeFileSync(path.join(run,'before',name),bytes,{flag:'wx'});
  fs.writeFileSync(path.join(run,'before',path.basename(identity)),idBytes,{flag:'wx'});
  execute('D:/anaconda/Library/bin/ffmpeg.exe',['-v','error','-nostdin','-n','-i',original,'-map','0:a:0','-c:a','copy','-write_xing','1',prepared]);
  const beforePcm=pcmHash(original),afterPcm=pcmHash(prepared);assert.equal(afterPcm,beforePcm,'Decoded voice must remain byte-identical: '+name);
  const newHash=hash(fs.readFileSync(prepared));
  fs.writeFileSync(path.join(run,'prepared',path.basename(identity)),idBytes.toString().replace(oldHash,newHash),{flag:'wx'});
  rows.push({name,oldHash,newHash,guideTextHash:lines[0],decodedPcmHash:beforePcm,decodedPcmIdentical:true});
}
assert.equal(rows.length,20,'Complete twenty-guide repair required');
// Publish only after all twenty independent PCM comparisons pass.
for(const row of rows){
  assert.equal(hash(fs.readFileSync(path.join(assets,row.name))),row.oldHash,'Source changed during preparation');
  for(const name of [row.name,row.name.replace(/\.mp3$/,'.sha256')])fs.copyFileSync(path.join(run,'prepared',name),path.join(assets,name));
}
const result={passed:true,scope:'Android bundled MP3 duration headers and matching audio-byte identities; guide text and decoded PCM unchanged',guides:rows.length,rows,backup:'before',noAudioReencoding:true};
fs.writeFileSync(path.join(run,'result.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({passed:true,guides:rows.length,allDecodedPcmIdentical:true,noAudioReencoding:true}));
