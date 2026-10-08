#!/usr/bin/env node
/** Build installed dependencies only; all temporary files and caches stay in the workspace. */
import {execFileSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const workspace=resolve(root,'../..');
const args=process.argv.slice(2),targets=args.filter(a=>!a.startsWith('--'));
if (targets.some(t=>!['server','web','android'].includes(t)) || args.some(a=>a.startsWith('--')&&!['--skip-android','--release'].includes(a))) throw new Error('Use server/web/android, --skip-android or --release');
if (Number(process.versions.node.split('.')[0])!==22) throw new Error('Use installed Node 22; no runtime or package will be downloaded.');
const temp=resolve(workspace,'.agent_tmp/askway-build');mkdirSync(temp,{recursive:true});
const env={...process.env,TEMP:temp,TMP:temp,NODE_DISABLE_COMPILE_CACHE:'1'};
function run(file,argv,cwd){execFileSync(file,argv,{cwd,env,stdio:'inherit',windowsHide:true});}
const wanted=name=>targets.length===0||targets.includes(name);
if(wanted('server')){
  const server=resolve(root,'askway-server');
  run(process.execPath,['node_modules/typescript/bin/tsc','-p','tsconfig.json'],server);
  run(process.execPath,['scripts/copy-assets.mjs'],server);
}
if(wanted('web')){
  const web=resolve(root,'askway-web');
  run(process.execPath,['node_modules/typescript/bin/tsc','-b'],web);
  run(process.execPath,['node_modules/vite/bin/vite.js','build'],web);
}
if(wanted('android')&&!args.includes('--skip-android')){
  run(process.env.ASKWAY_PWSH||'pwsh',['-NoProfile','-NonInteractive','-File',resolve(root,'scripts/build-android-workspace.ps1'),'-Task',args.includes('--release')?':app:assembleRelease':':app:assembleDebug'],root);
}
console.log('Requested build targets completed. No packages were installed.');
