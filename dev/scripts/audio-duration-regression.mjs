/** Decode the actual bundled media; no installs, no dependency-cache or host writes. */
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

const dev=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const assetRoot=path.join(dev,'askway-android/app/src/main/assets/audio');
const evidence=path.resolve(process.argv[2]??'');
assert(evidence.startsWith(path.resolve(dev,'../../')+path.sep),'Workspace evidence required');
assert(!fs.existsSync(evidence),'Fresh evidence required');fs.mkdirSync(evidence,{recursive:true});
const env={...process.env,TEMP:evidence,TMP:evidence};
const executable='D:/anaconda/Library/bin/ffprobe.exe';
assert(fs.existsSync(executable),'Existing ffprobe required');
const rows=[];
for(const name of fs.readdirSync(assetRoot).filter(x=>/^ZS-\d{3}\.mp3$/.test(x)).sort()){
  const file=path.join(assetRoot,name),args=['-v','error','-count_frames','-show_entries','format=duration:stream=codec_name,sample_rate,duration,nb_read_frames','-of','json',file];
  const result=spawnSync(executable,args,{cwd:evidence,env,windowsHide:true,encoding:'utf8',timeout:15000,maxBuffer:1024*1024});
  assert.equal(result.status,0,'Decode actual MP3 '+name);
  const json=JSON.parse(result.stdout),stream=json.streams.find(x=>x.codec_name==='mp3');
  assert(stream,'MP3 stream required');const sampleRate=Number(stream.sample_rate),frames=Number(stream.nb_read_frames),reported=Number(json.format.duration);
  assert(sampleRate>0&&frames>0&&reported>0,'Complete decoded audio facts');
  const decodedSeconds=frames*(sampleRate>=32000?1152:576)/sampleRate;
  // One MPEG frame allows Info-frame and encoder-delay differences, not stale concatenated lengths.
  const tolerance=1152/sampleRate+0.001;
  const passed=Math.abs(reported-decodedSeconds)<=tolerance;
  rows.push({name,reportedSeconds:reported,decodedFrames:frames,sampleRate,decodedSeconds,tolerance,passed});
  fs.writeFileSync(path.join(evidence,name+'.probe.json'),result.stdout,{flag:'wx'});
}
assert.equal(rows.length,20,'All twenty bundled guides must be checked');
const result={scope:'Reported MP3 duration agrees with full file decode within one frame',passed:rows.every(x=>x.passed),tests:rows.length,rows};
fs.writeFileSync(path.join(evidence,'result.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({passed:result.passed,tests:rows.length,failures:rows.filter(x=>!x.passed)}));
assert(result.passed,'Bundled MP3 duration metadata must match complete decoded audio');
