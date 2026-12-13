/** Resource contrast audit. Actual rendered overlays and photos still require visual measurement. */
import {readFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const dev=resolve(dirname(fileURLToPath(import.meta.url)),'..'),res=resolve(dev,'askway-android/app/src/main/res');
const colors=xml=>Object.fromEntries([...xml.matchAll(/<color name="([^"]+)">([^<]+)<\/color>/g)].map(m=>[m[1],m[2].trim()]));
const day=colors(readFileSync(resolve(res,'values/colors.xml'),'utf8'));
const night={...day,...colors(readFileSync(resolve(res,'values-night/colors.xml'),'utf8'))};
function value(table,name,seen=new Set()) {
  if(seen.has(name))throw Error('Cyclic color resource');seen.add(name);
  const raw=table[name];if(!raw)return null;
  return raw.startsWith('@color/')?value(table,raw.slice(7),seen):raw;
}
function luminance(hex) {
  const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
}
const pairs=[['ink_primary','surface'],['ink_secondary','surface'],['ink_primary','askway_bg'],['ink_secondary','askway_bg'],['brand_dark','surface'],['brand_dark','sea_soft'],['on_brand','brand'],['warn','surface'],['on_error','warn'],['success','surface'],['waypoint_ink','waypoint_background'],['waypoint_secondary','waypoint_background'],...['scenic','park','shopping','food'].map(c=>['on_poi','poi_'+c])];
const rows=[];
for(const [theme,table] of [['light',day],['dark',night]]) {
  const waypoint=colors(readFileSync(resolve(res,theme==='dark'?'values-night/waypoint_suggestions.xml':'values/waypoint_suggestions.xml'),'utf8'));Object.assign(table,waypoint);
  for(const [foreground,background] of pairs) {
    const fg=value(table,foreground),bg=value(table,background),ratio=fg&&bg?(Math.max(luminance(fg),luminance(bg))+0.05)/(Math.min(luminance(fg),luminance(bg))+0.05):null;
    rows.push({theme,foreground,background,fg,bg,ratio,minimum:4.5,passed:ratio!==null&&ratio>=4.5});
  }
  // Resolve the actual card drawable used by PlanningFragment, rather than
  // assuming every card uses the surface resource. A fixed white fill can
  // otherwise pass the palette audit while rendering pale text in dark mode.
  for(const [drawable,foreground] of [['bg_stage_idle','ink_secondary'],['bg_sea_badge','brand_dark']]) {
    const xml=readFileSync(resolve(res,'drawable/'+drawable+'.xml'),'utf8');
    const reference=xml.match(/<solid\b[^>]*android:color="([^"]+)"/)?.[1];
    const fg=value(table,foreground),bg=reference?.startsWith('@color/')?value(table,reference.slice(7)):reference;
    const ratio=fg&&bg?(Math.max(luminance(fg),luminance(bg))+0.05)/(Math.min(luminance(fg),luminance(bg))+0.05):null;
    rows.push({theme,drawable,foreground,background:reference,fg,bg,ratio,minimum:4.5,passed:ratio!==null&&ratio>=4.5});
  }
  // The real API32 RadioButton used colorPrimary before an explicit selector:
  // its rendered dark checked dot was 2.47:1 on the actual settings surface.
  const account=readFileSync(resolve(res,'layout/fragment_account.xml'),'utf8');
  for(const id of ['text_scale_small','text_scale_standard','text_scale_large']) {
    const tag=[...account.matchAll(/<RadioButton\b[^>]*>/g)].map(m=>m[0]).find(t=>t.includes('@+id/'+id+'"'));
    // Material's support tint overrides the framework android:buttonTint.
    // The installed006 pixel characterization proves the namespace matters.
    const tint=tag?.match(/app:buttonTint="([^"]+)"/)?.[1];
    let selected=value(table,'brand');
    if(tint?.startsWith('@color/')) {
      const selector=resolve(res,'color/'+tint.slice(7)+'.xml');
      selected=null;
      if(existsSync(selector)) {
        const items=[...readFileSync(selector,'utf8').matchAll(/<item\b[^>]*\/>/g)].map(m=>m[0]);
        const checked=items.find(t=>t.includes('android:state_checked="true"')&&!t.includes('android:state_enabled="false"'));
        const color=checked?.match(/android:color="([^"]+)"/)?.[1];
        selected=color?.startsWith('@color/')?value(table,color.slice(7)):color??null;
      }
    }
    const bg=value(table,'sea_soft'),ratio=selected&&bg?(Math.max(luminance(selected),luminance(bg))+0.05)/(Math.min(luminance(selected),luminance(bg))+0.05):null;
    rows.push({theme,control:id,meaning:'checked radio dot/ring',foreground:tint??'observed default colorPrimary',fg:selected,bg,minimum:3,ratio,passed:ratio!==null&&ratio>=3});
  }
  const switchTag=account.match(/<com\.google\.android\.material\.switchmaterial\.SwitchMaterial\b[^>]*>/)?.[0];
  const thumb=switchTag?.match(/app:thumbTint="([^"]+)"/)?.[1];
  let selectedThumb=value(table,'brand');
  if(thumb?.startsWith('@color/')) {
    const selector=resolve(res,'color/'+thumb.slice(7)+'.xml');selectedThumb=null;
    if(existsSync(selector)) {
      const item=[...readFileSync(selector,'utf8').matchAll(/<item\b[^>]*\/>/g)].map(m=>m[0]).find(t=>t.includes('android:state_checked="true"')&&!t.includes('android:state_enabled="false"'));
      const color=item?.match(/android:color="([^"]+)"/)?.[1];selectedThumb=color?.startsWith('@color/')?value(table,color.slice(7)):color??null;
    }
  }
  const switchBg=value(table,'sea_soft'),switchRatio=selectedThumb&&switchBg?(Math.max(luminance(selectedThumb),luminance(switchBg))+0.05)/(Math.min(luminance(selectedThumb),luminance(switchBg))+0.05):null;
  rows.push({theme,control:'switch_along_route_reminders',meaning:'checked switch thumb',foreground:thumb??'observed default colorPrimary',fg:selectedThumb,bg:switchBg,minimum:3,ratio:switchRatio,passed:switchRatio!==null&&switchRatio>=3});
}
const darkSurface=value(night,'surface')??value(night,'white');
rows.push({theme:'dark',name:'night surface is actually dark',luminance:luminance(darkSurface),maximum:0.12,passed:luminance(darkSurface)<=0.12});
const result={scope:'Solid resource colors, ordinary text4.5:1; actual UI/background/compositing not measured',tests:rows.length,failures:rows.filter(r=>!r.passed).length,passed:rows.every(r=>r.passed),rows};
console.log(JSON.stringify(result));if(!result.passed)process.exitCode=1;
