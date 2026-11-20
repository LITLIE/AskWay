/** Independent XML contract audit. Does not claim Android layout or nonlinear rendering. */
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const dev=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export function auditTypographyTokens(root=dev) {
  const expected=JSON.parse(readFileSync(resolve(root,'fixtures/typography.json'),'utf8'));
  const path=resolve(root,'askway-android/app/src/main/res/values/dimens.xml');
  const xml=existsSync(path)?readFileSync(path,'utf8'):'';
  const values=[...xml.matchAll(/<dimen\s+name="([^"]+)"\s*>\s*([^<]+)\s*<\/dimen>/g)];
  const rows=Object.entries(expected.roles).flatMap(([role,sizes])=>expected.tiers.map((tier,index)=>{
    const name=`text_${role.toLowerCase()}_${tier.toLowerCase()}`,matches=values.filter(m=>m[1]===name);
    const raw=matches[0]?.[2]?.trim()??null;
    return {role,tier,name,expectedSp:sizes[index],raw,passed:matches.length===1&&raw===`${sizes[index]}sp`&&(role!=='BODY'||sizes[index]>=expected.bodyMinimumSp)};
  }));
  return {scope:'XML token contract only; actual platform px/layout/hitRect not measured',passed:rows.length===12&&rows.every(r=>r.passed),tests:rows.length,failures:rows.filter(r=>!r.passed).length,rows};
}
export function layoutRoles(root=dev) {
  const directory=resolve(root,'askway-android/app/src/main/res/layout');
  const rows=[];
  for(const file of readdirSync(directory).filter(f=>f.endsWith('.xml'))) {
    const xml=readFileSync(resolve(directory,file),'utf8').replace(/<!--[\s\S]*?-->/g,'');
    const stack=[];
    for(const match of xml.matchAll(/<\s*(\/?)\s*([\w.:-]+)\b([^<>]*?)(\/?)>/g)) {
      if(match[1]) {const node=stack.pop();if(node?.name!==match[2])throw Error('Unbalanced layout XML');continue;}
      const attrs=Object.fromEntries([...match[3].matchAll(/([\w:-]+)\s*=\s*["']([^"']*)["']/g)].map(m=>[m[1],m[2]]));
      const parent=stack.at(-1),node={name:match[2],attrs,children:[]};parent?.children.push(node);
      if(node.name==='tag'&&attrs['android:id']==='@id/askway_text_role'&&parent)parent.role=attrs['android:value'];
      if(/(?:^|\.)(TextView|Button|EditText|RadioButton|CheckBox|SwitchMaterial|TextInputEditText|MaterialButton|TextInputLayout)$/.test(node.name)) {
        node.file=file;rows.push(node);
      }
      if(!match[4])stack.push(node);
    }
    if(stack.length)throw Error('Unclosed layout XML');
  }
  return rows.map(n=>{const role=n.role??null,valid=['BODY','SECONDARY','TITLE','EMPHASIS'].includes(role);
    const style=n.attrs['android:textAppearance'];const expected=role?`@style/TextAppearance.AskWay.${role[0]+role.slice(1).toLowerCase()}`:null;
    const critical=/Button|EditText|CheckBox|SwitchMaterial|TextInputLayout/.test(n.name)||['tv_along_route_reminder','tv_current_stop','tv_guide_preview','tv_now_playing','tv_audio_source','tv_reason','tv_stop_transport'].some(id=>n.attrs['android:id']==='@+id/'+id);
    return {file:n.file,widget:n.name,id:n.attrs['android:id']??null,role,textAppearance:style??null,critical,passed:valid&&style===expected&&!n.attrs['android:textSize']&&(!critical||role==='BODY')};});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const result=auditTypographyTokens();
  if(process.argv.includes('--layouts')) {const rows=layoutRoles();result.layouts={tests:rows.length,failures:rows.filter(r=>!r.passed).length,rows};result.passed=result.passed&&rows.every(r=>r.passed);}
  console.log(JSON.stringify(result));if(!result.passed)process.exitCode=1;
}
