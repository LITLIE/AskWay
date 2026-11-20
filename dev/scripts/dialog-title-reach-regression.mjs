/** Actual platform evidence regression: a long title must leave readable body and reachable actions. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const dirs=process.argv.slice(2);assert(dirs.length>0,'Provide actual native capture directories');
let passed=0;
for(const dir of dirs){
 const context=JSON.parse(fs.readFileSync(path.join(dir,'context.json'),'utf8'));
 assert(context.native.integrityPassed,'Actual UI/package/configuration identity required');
 const w=JSON.parse(fs.readFileSync(path.join(dir,'views.json'),'utf8'))[context.native.selectedWindowIndex];
 const shown=w.views.filter(v=>v.shown),title=shown.find(v=>v.id==='alertTitle');
 assert(title&&title.chars>=64,'Long route-title fixture required');
 const close=shown.find(v=>['button1','button2','button3'].includes(v.id)&&v.enabled&&v.clickable&&v.visibleWidthDp>=48&&v.visibleHeightDp>=48);
 assert(close,'RETURN_TARGET_VISIBLE_48DP: 长标题不能挤掉返回／关闭按钮');
 const body=shown.find(v=>/ScrollView/.test(v.class)&&v.visibleWidthDp>=48&&v.visibleHeightDp>=48&&shown.some(text=>text.path.startsWith(v.path+'/')&&text.role==='BODY'&&text.chars>0&&!/Button/.test(text.class)));
 assert(body,'BODY_VIEWPORT_VISIBLE_48DP: 路线正文必须保留可读的滚动区域');
 assert.equal(title.ellipsis,0,'Title facts must remain complete');
 if(title.layoutHeightPx>title.contentHeightPx+1||title.heightDp>title.visibleHeightDp+1){
  const ownScrollable=title.nativeCanScrollUp===true||title.nativeCanScrollDown===true;
  const parents=shown.filter(v=>title.path.startsWith(v.path+'/'));
  assert(ownScrollable||parents.some(v=>/ScrollView/.test(v.class)),'COMPLETE_TITLE_SCROLL_PATH: 完整长标题必须能够滚动查看');
 }
 for(const text of shown.filter(v=>v.textSizePx!==undefined))assert(Math.abs(text.textSizePx-text.resourcePx)<=0.1,'Platform resource text size must remain unchanged');
 passed++;console.log(JSON.stringify({passed:true,capture:path.basename(dir),api:w.api,tier:w.tier,fontScale:w.fontScale,uiMode:w.uiMode,bodyVisibleHeightDp:body.visibleHeightDp,closeVisibleHeightDp:close.visibleHeightDp,titleChars:title.chars}));
}
console.log(JSON.stringify({checks:passed,failed:0,scope:'Real native long-title/body/action reach evidence'}));
