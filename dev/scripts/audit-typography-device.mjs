/** Actual debug View measurements, not a host rendering substitute. */
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,dirname,sep} from 'node:path';import {fileURLToPath} from 'node:url';
const dev=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const [label,output]=process.argv.slice(2);if(!/^[a-z0-9-]+$/.test(label??''))throw Error('Exact evidence label required');
const windows=JSON.parse(readFileSync(resolve(dev,'docs/typography-polish-2026-11-10/device',label,'views.json'),'utf8'));
const checks=[];const add=(name,passed,details)=>checks.push({name,passed,details});
const overlaps=(a,b)=>Math.min(a.screenLeft+a.visibleWidthDp,b.screenLeft+b.visibleWidthDp)>Math.max(a.screenLeft,b.screenLeft)&&Math.min(a.screenTop+a.visibleHeightDp,b.screenTop+b.visibleHeightDp)>Math.max(a.screenTop,b.screenTop);
for(const [index,w]of windows.entries()){
 const v=w.views.filter(v=>v.shown);for(const t of v.filter(v=>v.textSizePx!==undefined))add('resource-px:'+index+':'+t.path,Math.abs(t.textSizePx-t.resourcePx)<=0.1,{id:t.id,actual:t.textSizePx,expected:t.resourcePx});
 for(const r of v.filter(v=>v.id==='rv_journeys'))add('list-has-layout-height',r.heightDp>=48,{heightDp:r.heightDp});
 for(const t of v.filter(v=>v.id.startsWith('navigation_bar_item_')&&v.id.includes('label_view'))){
  const item=t.path.split('/').slice(0,-2).join('/');const icons=v.filter(v=>v.id==='navigation_bar_item_icon_view'&&v.path.startsWith(item+'/'));
  // Coordinates are physical pixels; convert measured visible dimensions to the same unit.
  const px=r=>({...r,visibleWidthDp:r.visibleWidthDp*w.density,visibleHeightDp:r.visibleHeightDp*w.density});
  add('navigation-label-within-window:'+t.path,t.visibleHeightDp>=t.heightDp-0.5,{heightDp:t.heightDp,visibleHeightDp:t.visibleHeightDp});
  for(const icon of icons)add('navigation-icon-label-separated:'+t.path,!overlaps(px(t),px(icon)),{labelTop:t.screenTop,iconTop:icon.screenTop,iconBottom:icon.screenTop+icon.visibleHeightDp*w.density});
 }
 const toolbar=v.find(v=>v.id==='toolbar');if(toolbar){for(const t of v.filter(v=>v.class.includes('TextView')&&v.path.startsWith(toolbar.path+'/')))add('toolbar-title-within-bar',t.visibleHeightDp>=t.heightDp-0.5,{heightDp:t.heightDp,visibleHeightDp:t.visibleHeightDp});}
 for(const b of v.filter(v=>v.enabled&&v.clickable))add('target-intrinsic:'+b.path,b.widthDp>=48&&b.heightDp>=48,{id:b.id,width:b.widthDp,height:b.heightDp});
}
const result={scope:'Actual installed Android View measurements; scroll reachability/paint colors/manual visual review require separate evidence',label,configurations:windows.map(({api,tier,fontScale,uiMode})=>({api,tier,fontScale,uiMode})),tests:checks.length,failures:checks.filter(c=>!c.passed),passed:checks.every(c=>c.passed),checks};
if(output){const p=resolve(dev,output);if(!p.startsWith(dev+sep)||existsSync(p))throw Error('Fresh contained output required');writeFileSync(p,JSON.stringify(result,null,2),{flag:'wx'});}
console.log(JSON.stringify({...result,checks:undefined}));if(!result.passed)process.exitCode=1;
