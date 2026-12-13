/** Conservative XML content-box/corner audit. Actual Android glyphs still require device review. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const dev=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export function contentOriginInsideRoundedCorner(horizontal,vertical,radius,stroke=0){
  if(![horizontal,vertical,radius,stroke].every(Number.isFinite)||horizontal<0||vertical<0||radius<=0||stroke<0)return false;
  const halfStroke=stroke/2;
  if(horizontal<halfStroke||vertical<halfStroke)return false;
  if(horizontal>=radius||vertical>=radius)return true;
  return Math.hypot(radius-horizontal,radius-vertical)<=radius-halfStroke+1e-7;
}
function parse(xml){
  const stack=[],nodes=[];
  for(const m of xml.replace(/<!--[\s\S]*?-->/g,'').matchAll(/<\s*(\/?)\s*([\w.:-]+)\b([^<>]*?)(\/?)>/g)){
    if(m[1]){assert.equal(stack.pop()?.name,m[2],'Balanced layout XML required');continue;}
    const attrs=Object.fromEntries([...m[3].matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)].map(a=>[a[1],a[2]])),node={name:m[2],attrs,parent:stack.at(-1)};nodes.push(node);if(!m[4])stack.push(node);
  }
  assert.equal(stack.length,0);return nodes;
}
export function auditMapStatusCard(root=dev){
  const resource=resolve(root,'askway-android/app/src/main/res'),layout=readFileSync(resolve(resource,'layout/fragment_trip_detail.xml'),'utf8');
  const dims=Object.fromEntries([...readFileSync(resolve(resource,'values/dimens.xml'),'utf8').matchAll(/<dimen\s+name="([^"]+)"\s*>\s*([^<]+)<\/dimen>/g)].map(m=>[m[1],m[2].trim()]));
  const dp=value=>{if(value.startsWith('@dimen/'))value=dims[value.slice(7)];assert.match(value??'',/^\d+(?:\.\d+)?dp$/,'Geometry must use resolved dp resources');return Number(value.slice(0,-2));};
  const nodes=parse(layout),header=nodes.find(n=>n.attrs['android:id']==='@+id/tv_map_location');assert.equal(header?.name,'TextView');
  let card=header.parent;while(card&&!card.name.endsWith('MaterialCardView'))card=card.parent;assert.ok(card,'Map status must belong to the actual Material card');
  const style=readFileSync(resolve(resource,'values/themes.xml'),'utf8').match(/<style\s+name="AskWay\.Card"[^>]*>([\s\S]*?)<\/style>/)?.[1];assert.ok(style);assert.equal(card.attrs.style,'@style/AskWay.Card');
  const items=Object.fromEntries([...style.matchAll(/<item\s+name="([^"]+)"\s*>([^<]+)<\/item>/g)].map(m=>[m[1],m[2].trim()]));
  const radius=dp(card.attrs['app:cardCornerRadius']??items.cardCornerRadius),stroke=dp(card.attrs['app:strokeWidth']??items.strokeWidth??'0dp');
  const padding=(n,side)=>dp(n.attrs['android:padding'+side]??(side==='Start'?n.attrs['android:paddingLeft']:side==='End'?n.attrs['android:paddingRight']:undefined)??(side==='Start'||side==='End'?n.attrs['android:paddingHorizontal']:n.attrs['android:paddingVertical'])??n.attrs['android:padding']??'0dp');
  const insets={start:0,end:0,top:0,bottom:0};for(let n=header;n!==card;n=n.parent){assert.ok(n);for(const side of ['Start','End','Top','Bottom'])insets[side.toLowerCase()]+=padding(n,side);}
  const checks=['start','end'].map(side=>({name:`${side} text content origin clears the rounded upper corner`,horizontalDp:insets[side],verticalDp:insets.top,passed:contentOriginInsideRoundedCorner(insets[side],insets.top,radius,stroke)}));
  return {scope:'Conservative resource content-box origin versus rounded-card curve and stroke; not Android text/line/hitRect/glyph measurement',target:'tv_map_location',cardStyle:'AskWay.Card',radiusDp:radius,strokeDp:stroke,insetsDp:insets,checks,passed:checks.every(c=>c.passed)};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const result=auditMapStatusCard();console.log(JSON.stringify(result));if(!result.passed)process.exitCode=1;}
