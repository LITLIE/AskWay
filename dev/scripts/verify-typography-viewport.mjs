/** Geometry collection gate. This does not claim scroll reachability or visual acceptance. */
import {readFileSync,realpathSync,lstatSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

export function auditViewport(windows,frame){
 const failures=[],clippedTargets=[];let tests=0;
 const fail=(kind,v={},details={})=>failures.push({kind,id:v.id??null,path:v.path??null,...details});
 if(!frame||!Number.isFinite(frame.width)||!Number.isFinite(frame.height)||frame.width<=0||frame.height<=0)fail('invalid-frame');
 if(!Array.isArray(windows)||!windows.length)fail('missing-windows');
 for(const w of Array.isArray(windows)?windows:[]){
  if(!Number.isFinite(w.density)||w.density<=0||!Array.isArray(w.views)){fail('invalid-density-or-views');continue;}
  for(const v of w.views){
   if(!v.shown)continue;
   const values=[v.screenLeft,v.screenTop,v.widthDp,v.heightDp,v.visibleWidthDp,v.visibleHeightDp];
   if(values.some(n=>!Number.isFinite(n))||[v.widthDp,v.heightDp,v.visibleWidthDp,v.visibleHeightDp].some(n=>n<0)){tests++;fail('invalid-measurement',v);continue;}
   if(v.visibleWidthDp===0||v.visibleHeightDp===0)continue;tests++;
   if(v.visibleWidthDp>v.widthDp+.5||v.visibleHeightDp>v.heightDp+.5)fail('larger-than-view',v);
   const right=v.screenLeft+v.visibleWidthDp*w.density,bottom=v.screenTop+v.visibleHeightDp*w.density;
   if(v.screenLeft < -1||v.screenTop < -1||right>frame.width+1||bottom>frame.height+1)fail('outside-frame',v,{rightPx:right,bottomPx:bottom});
   if(v.enabled&&v.clickable&&(v.visibleWidthDp<48||v.visibleHeightDp<48))clippedTargets.push({id:v.id,path:v.path,visibleWidthDp:v.visibleWidthDp,visibleHeightDp:v.visibleHeightDp});
  }
 }
 if(!tests)fail('no-visible-measurements');
 return {passed:failures.length===0,scope:'Actual visible geometry fits the same-display frame and View extent; clipped target reachability requires separate evidence',tests,failures,clippedTargets};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [label,screenLabel]=process.argv.slice(2);
 if(!/^[a-z0-9-]+$/.test(label??'')||!/^[a-z0-9-]+$/.test(screenLabel??''))throw Error('Exact current evidence labels required');
 const phase=resolve(dirname(fileURLToPath(import.meta.url)),'../docs/typography-polish-2026-11-10/device'),base=realpathSync(phase);
 const read=(name,file)=>{const p=resolve(phase,name,file);if(!realpathSync(p).startsWith(base+sep)||lstatSync(p).isSymbolicLink())throw Error('Linked viewport evidence refused');return readFileSync(p);};
 const windows=JSON.parse(read(label,'views.json')),png=read(screenLabel,'screen.png');
 if(!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error('Actual PNG frame required');
 const result=auditViewport(windows,{width:png.readUInt32BE(16),height:png.readUInt32BE(20)});
 console.log(JSON.stringify(result));if(!result.passed)process.exitCode=1;
}
