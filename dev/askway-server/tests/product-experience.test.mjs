import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {mkdirSync,mkdtempSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const workspace=fileURLToPath(new URL('../../../../',import.meta.url));
const scratch=resolve(workspace,'.agent_tmp/askway-product-experience/backend-tests');mkdirSync(scratch,{recursive:true});
const run=mkdtempSync(resolve(scratch,'run-'));
Object.assign(process.env,{DB_PATH:resolve(run,'isolated.db'),MEDIA_PATH:resolve(run,'media'),MAP_PROVIDER:'local',AMAP_WEB_KEY:'',LLM_API_KEY:'',LLM_BASE_URL:'',LLM_MODEL:'',LLM_FALLBACK_MODELS:'',NODE_ENV:'test',JWT_SECRET:'content-test-secret-only-0123456789abcdef',TEMP:run,TMP:run,NODE_DISABLE_COMPILE_CACHE:'1',AUTH_RATE_MAX:'1000'});
const {getDb,closeDatabase,initDatabase}=await import('../dist/db/index.js');
const {runSeed}=await import('../dist/db/seed.js');
const {register}=await import('../dist/modules/auth/service.js');
const {createApp}=await import('../dist/app.js');
const {withOperationLimit}=await import('../dist/shared/resource-limits.js');
runSeed();
const admin=await register('editor-qa','password123','合成编辑');
const alice=await register('alice-qa','password123','合成作者甲');
const bob=await register('bob-qa','password123','合成作者乙');
getDb().prepare("INSERT INTO ACCOUNT_ACCESS VALUES(?,'ADMIN',0,'',?)").run(admin.user.userId,new Date().toISOString());
const server=createApp().listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
const base=`http://127.0.0.1:${server.address().port}/api`;
async function req(path,session,body,method=body===undefined?'GET':'POST'){
  const r=await fetch(base+path,{method,headers:{'content-type':'application/json',...(session?{authorization:`Bearer ${session.token}`}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {status:r.status,body:await r.json()};
}
async function data(path,session,body,method){
  const moderationPath=path.match(/^\/admin\/(posts|comments)\/(.+)$/);
  if(moderationPath&&method==='PATCH'&&!body.expectedUpdatedAt){
    const table=moderationPath[1]==='posts'?'COMMUNITY_POST':'COMMUNITY_COMMENT';
    const row=getDb().prepare(`SELECT updated_at FROM ${table} WHERE id=?`).get(moderationPath[2]);
    body={...body,expectedUpdatedAt:row.updated_at};
  }
  const r=await req(path,session,body,method);assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.body.code,0,JSON.stringify(r));return r.body.data;}
const postInput=(extra={})=>({title:'合成路线讨论',body:'这是隔离测试内容，仅用于验证权限和审核。',type:'QUESTION',topic:'路线交流',attractionIds:['ZS-001'],mediaIds:[],...extra});
async function post(session=alice,extra={}){return data('/community/posts',session,postInput(extra));}
async function publish(post,session=admin){return data('/admin/posts/'+post.id,session,{status:'PUBLISHED',note:'隔离测试审核'},'PATCH');}
const images=JSON.parse(readFileSync(new URL('./fixtures/content-images.json',import.meta.url),'utf8'));
const png=images.png;
async function upload(session=alice){return data('/community/media',session,{filename:'synthetic.png',mimeType:'image/png',dataBase64:png});}
after(async()=>{await new Promise(resolve=>server.close(resolve));closeDatabase();assert.ok(run.startsWith(workspace));rmSync(run,{recursive:true,force:true});});

test('discovery has three directory-backed editorial stories without fabricated engagement or verification',async()=>{
  const articles=await data('/discover');assert.equal(articles.total,3);
  for(const article of articles.items){assert.equal(article.verificationStatus,'UNVERIFIED');assert.ok(article.sourceRefs.length);assert.ok(article.stops.every(s=>s.attraction.attractionId===s.attractionId));assert.match(article.body,/尚未|核验/);assert.equal('likeCount' in article,false);}
  const filtered=await data('/discover?keyword='+encodeURIComponent('日月贝'));assert.equal(filtered.total,1);
  assert.equal((await data('/discover?theme='+encodeURIComponent('海湾初见'))).total,1);
});
test('article favorites are idempotent and isolated between accounts',async()=>{
  const id='zhuhai-bay-first';assert.equal((await req(`/discover/${id}/favorite`,undefined,{active:true},'PUT')).status,401);
  await data(`/discover/${id}/favorite`,alice,{active:true},'PUT');await data(`/discover/${id}/favorite`,alice,{active:true},'PUT');
  assert.equal((await data('/discover?favorites=1',alice)).total,1);assert.equal((await data('/discover?favorites=1',bob)).total,0);
  assert.equal((await req('/discover?favorites=1')).status,401);
});
test('browsing leaves draft untouched; structured apply preserves personal conditions and detects stale state',async()=>{
  await data('/condition',alice,{tripDate:'2026-12-20',budgetAmount:200,partySize:2,mustVisit:['ZS-008']},'PATCH');
  const before=await data('/planning/draft',alice);await data('/discover/zhuhai-bay-first',alice);
  assert.deepEqual(await data('/planning/draft',alice),before);
  const input={expectedPrefId:before.condition.preference.prefId,expectedUpdatedAt:before.condition.preference.updatedAt,clientRequestId:'apply-once',stops:[{attractionId:'ZS-003',stayMinutes:0},{attractionId:'ZS-002',stayMinutes:27},{attractionId:'ZS-001',stayMinutes:18}]};
  const applied=await data('/discover/zhuhai-bay-first/apply',alice,input);
  assert.equal(applied.preference.tripDate,'2026-12-20');assert.equal(applied.preference.budgetAmount,200);assert.equal(applied.preference.partySize,2);assert.deepEqual(applied.preference.mustVisit,[]);
  assert.deepEqual(applied.preference.routeStops.map(s=>s.attractionId),['ZS-003','ZS-002','ZS-001']);assert.deepEqual(applied.preference.routeStops.map(s=>s.stayMinutes),[0,27,18]);assert.equal(applied.preference.status,'DRAFT');
  assert.deepEqual(await data('/discover/zhuhai-bay-first/apply',alice,input),applied);
  assert.equal((await req('/discover/zhuhai-bay-first/apply',alice,{...input,clientRequestId:'different'})).status,409);
  await data('/condition',alice,{budgetAmount:250},'PATCH');assert.equal((await req('/discover/zhuhai-bay-first/apply',alice,input)).status,409);
  assert.equal((await data('/condition',alice)).preference.budgetAmount,250);
});
test('apply rejects forged directory points and cannot replace a draft during another running operation',async()=>{
  const pref=(await data('/planning/draft',bob)).condition.preference;const body={expectedPrefId:pref.prefId,expectedUpdatedAt:pref.updatedAt,stops:[{attractionId:'missing',stayMinutes:0},{attractionId:'ZS-001',stayMinutes:0}]};
  assert.equal((await req('/discover/zhuhai-bay-first/apply',bob,body)).status,400);
  let release;const pending=withOperationLimit(bob.user.userId,()=>new Promise(r=>{release=r;}));
  assert.equal((await req('/discover/zhuhai-bay-first/apply',bob,{...body,stops:[{attractionId:'ZS-002',stayMinutes:0},{attractionId:'ZS-001',stayMinutes:0}]})).status,429);release();await pending;
});
test('anonymous community starts empty and never leaks pending posts',async()=>{
  assert.equal((await data('/community/posts')).total,0);const p=await post();assert.equal(p.status,'PENDING');
  assert.equal((await data('/community/posts')).total,0);assert.equal((await req(`/community/posts/${p.id}`)).status,404);
  assert.equal((await req(`/community/posts/${p.id}`,bob)).status,404);assert.equal((await data(`/community/posts/${p.id}`,alice)).isMine,true);
});
test('only the owner can change or delete a post, admin operations require actual server role',async()=>{
  const p=await post();await publish(p);
  assert.equal((await req(`/community/posts/${p.id}`,bob,postInput(),'PATCH')).status,403);
  assert.equal((await req(`/community/posts/${p.id}`,bob,undefined,'DELETE')).status,403);
  assert.equal((await req(`/admin/posts/${p.id}`,bob,{status:'PUBLISHED',note:''},'PATCH')).status,403);
  assert.equal((await req('/admin/overview')).status,401);
  assert.equal((await data('/community/me',alice)).role,'USER');assert.equal((await data('/auth/me',admin)).role,'ADMIN');
});
test('post publication, owner edit, re-review and take-down affect visibility immediately',async()=>{
  const p=await post();await publish(p);assert.equal((await data(`/community/posts/${p.id}`)).status,'PUBLISHED');
  await data(`/community/posts/${p.id}`,alice,postInput({body:'编辑后的隔离内容'}),'PATCH');assert.equal((await req(`/community/posts/${p.id}`)).status,404);
  await publish(p);await data(`/admin/posts/${p.id}`,admin,{status:'HIDDEN',note:'隔离测试下架'},'PATCH');assert.equal((await req(`/community/posts/${p.id}`)).status,404);
  assert.equal((await data(`/community/posts/${p.id}`,alice)).moderationNote,'隔离测试下架');
});
test('post creation is retry-safe and rejects private travel fields',async()=>{
  const one=await post(alice,{clientRequestId:'post-once'}),two=await post(alice,{clientRequestId:'post-once'});assert.equal(one.id,two.id);
  for(const field of ['tripId','versionId','planReceipt','budgetAmount','tripDate','routeStops']){
    assert.equal((await req('/community/posts',alice,postInput({[field]:'PRIVATE'}))).status,400);
  }
});
test('likes and favorites are idempotent with real per-account counts',async()=>{
  const p=await post();await publish(p);
  const a=await data(`/community/posts/${p.id}/like`,alice,{active:true},'PUT');assert.equal(a.likeCount,1);
  const again=await data(`/community/posts/${p.id}/like`,alice,{active:true},'PUT');assert.equal(again.likeCount,1);
  await data(`/community/posts/${p.id}/like`,bob,{active:true},'PUT');assert.equal((await data(`/community/posts/${p.id}`)).likeCount,2);
  await data(`/community/posts/${p.id}/favorite`,alice,{active:true},'PUT');assert.equal((await data('/community/posts?favorites=1',bob)).total,0);
  assert.ok((await data('/community/posts?favorites=1',alice)).items.some(row=>row.id===p.id));
});
test('comments and replies are moderated, constrained to their thread, and author-protected',async()=>{
  const p=await post();await publish(p);const c=await data(`/community/posts/${p.id}/comments`,alice,{body:'合成评论'});
  assert.equal(c.status,'PENDING');assert.equal((await data(`/community/posts/${p.id}/comments`)).total,0);
  assert.equal((await data(`/community/posts?unanswered=1&topic=${encodeURIComponent(p.topic)}`)).items.some(row=>row.id===p.id),true,'pending comments are not public answers');
  await data(`/admin/comments/${c.id}`,admin,{status:'PUBLISHED',note:''},'PATCH');
  assert.equal((await data(`/community/posts?unanswered=1&topic=${encodeURIComponent(p.topic)}`)).items.some(row=>row.id===p.id),false,'a published comment removes the post from unanswered results');
  const reply=await data(`/community/posts/${p.id}/comments`,bob,{body:'合成回复',parentId:c.id});assert.equal(reply.parentId,c.id);
  const other=await post();await publish(other);assert.equal((await req(`/community/posts/${other.id}/comments`,bob,{body:'错误跨帖回复',parentId:c.id})).status,400);
  assert.equal((await req(`/community/comments/${c.id}`,bob,{body:'越权修改'},'PATCH')).status,403);
  await data(`/community/comments/${c.id}`,alice,{body:'本人修改后重审'},'PATCH');assert.equal((await data(`/community/posts/${p.id}/comments`)).total,0);
  await data(`/community/comments/${c.id}`,alice,undefined,'DELETE');
});
test('reports are deduplicated per user and administrator resolution is audited',async()=>{
  const p=await post();await publish(p);const body={targetType:'POST',targetId:p.id,reason:'合成举报说明'};
  const first=await data('/community/reports',bob,body),second=await data('/community/reports',bob,body);assert.equal(first.id,second.id);
  assert.equal((await req('/admin/reports',alice)).status,403);
  await data(`/admin/reports/${first.id}`,admin,{status:'RESOLVED',resolution:'已核查并处理'},'PATCH');
  assert.ok((await data('/admin/reports?status=RESOLVED',admin)).items.some(r=>r.id===first.id));
  assert.ok(getDb().prepare("SELECT 1 FROM CONTENT_AUDIT WHERE action='REPORT_RESOLVE' AND target_id=?").get(first.id));
});
test('restriction invalidates existing token at real endpoints and can be lifted',async()=>{
  await data(`/admin/users/${bob.user.userId}`,admin,{restricted:true,reason:'隔离验证'},'PATCH');
  assert.equal((await req('/community/posts',bob,postInput())).status,403);
  assert.equal((await req('/condition',bob)).status,403);
  assert.equal((await req('/auth/login',undefined,{account:'bob-qa',password:'password123'})).status,403);
  assert.equal((await req(`/admin/users/${admin.user.userId}`,admin,{restricted:true,reason:'不能禁自己'},'PATCH')).status,400);
  await data(`/admin/users/${bob.user.userId}`,admin,{restricted:false,reason:'解除测试'},'PATCH');assert.equal((await req('/condition',bob)).status,200);
});
test('media upload is private until a published post references it and hidden posts revoke public access',async()=>{
  const media=await upload();assert.ok(existsSync(resolve(run,'media',media.id+'.png')));
  assert.equal((await fetch(base+`/community/media/${media.id}`)).status,404);
  assert.equal((await fetch(base+`/community/media/${media.id}`,{headers:{authorization:`Bearer ${bob.token}`}})).status,404);
  assert.equal((await fetch(base+`/community/media/${media.id}`,{headers:{authorization:`Bearer ${alice.token}`}})).status,200);
  const p=await post(alice,{mediaIds:[media.id]});await publish(p);
  const publicImage=await fetch(base+`/community/media/${media.id}`);assert.equal(publicImage.status,200);assert.equal(publicImage.headers.get('x-content-type-options'),'nosniff');
  await data(`/admin/posts/${p.id}`,admin,{status:'HIDDEN',note:'验证撤回图片公开访问'},'PATCH');assert.equal((await fetch(base+`/community/media/${media.id}`)).status,404);
});
test('media type, size, ownership, image count and unreferenced deletion are enforced',async()=>{
  assert.equal((await req('/community/media',alice,{filename:'x.svg',mimeType:'image/svg+xml',dataBase64:Buffer.from('<svg/>').toString('base64')})).status,400);
  assert.equal((await req('/community/media',alice,{filename:'x.png',mimeType:'image/png',dataBase64:Buffer.from('not an image').toString('base64')})).status,400);
  assert.equal((await req('/community/media',alice,{filename:'x.png',mimeType:'image/png',dataBase64:Buffer.alloc(4*1024*1024+1).toString('base64')})).status,400);
  const media=await upload();assert.equal((await req('/community/posts',bob,postInput({mediaIds:[media.id]}))).status,403);
  assert.equal((await req('/community/posts',alice,postInput({mediaIds:Array(7).fill(media.id)}))).status,400);
  assert.equal((await req(`/community/media/${media.id}`,bob,undefined,'DELETE')).status,403);
  await data(`/community/media/${media.id}`,alice,undefined,'DELETE');assert.equal(existsSync(resolve(run,'media',media.id+'.png')),false);
});
test('failed media delete commit keeps both the database row and the uploaded file',async()=>{
  const media=await upload();
  assert.equal(getDb().pragma('foreign_keys',{simple:true}),1);
  getDb().exec(`CREATE TABLE MEDIA_DELETE_COMMIT_GUARD (
    media_id TEXT NOT NULL,
    FOREIGN KEY(media_id) REFERENCES COMMUNITY_MEDIA(id) DEFERRABLE INITIALLY DEFERRED
  )`);
  getDb().prepare('INSERT INTO MEDIA_DELETE_COMMIT_GUARD(media_id) VALUES(?)').run(media.id);
  try {
    assert.equal((await req(`/community/media/${media.id}`,alice,undefined,'DELETE')).status,500);
    assert.ok(getDb().prepare('SELECT 1 FROM COMMUNITY_MEDIA WHERE id=?').get(media.id));
    assert.equal(existsSync(resolve(run,'media',media.id+'.png')),true);
  } finally {
    getDb().exec('DELETE FROM MEDIA_DELETE_COMMIT_GUARD; DROP TABLE MEDIA_DELETE_COMMIT_GUARD');
  }
  await data(`/community/media/${media.id}`,alice,undefined,'DELETE');
  assert.equal(existsSync(resolve(run,'media',media.id+'.png')),false);
});
test('post edits release removed uploads only after the relation transaction succeeds and retain shared uploads',async()=>{
  const session=await register('media-edit-qa','password123','合成媒体编辑');
  const old=await upload(session),shared=await upload(session),next=await upload(session);
  const first=await post(session,{mediaIds:[old.id,shared.id]}),second=await post(session,{mediaIds:[shared.id]});
  await data(`/community/posts/${first.id}`,session,postInput({mediaIds:[shared.id,next.id]}),'PATCH');
  assert.equal(existsSync(resolve(run,'media',old.id+'.png')),false);
  assert.equal(existsSync(resolve(run,'media',shared.id+'.png')),true);
  assert.equal((await req(`/community/media/${shared.id}`,session,undefined,'DELETE')).status,409);
  assert.deepEqual((await data(`/community/posts/${first.id}`,session)).media.map(item=>item.id),[shared.id,next.id]);
  await data(`/community/posts/${second.id}`,session,postInput(),'PATCH');
  assert.equal(existsSync(resolve(run,'media',shared.id+'.png')),true,'another post still references this upload');
  await data(`/community/posts/${first.id}`,session,postInput(),'PATCH');
  assert.equal(existsSync(resolve(run,'media',shared.id+'.png')),false);
});
test('failed post edit rolls back media links and does not remove the prior file',async()=>{
  const session=await register('media-rollback-qa','password123','合成媒体事务');
  const original=await upload(session),replacement=await upload(session),p=await post(session,{mediaIds:[original.id]});
  getDb().exec(`CREATE TRIGGER reject_media_replacement BEFORE INSERT ON COMMUNITY_POST_MEDIA WHEN NEW.media_id='${replacement.id}' BEGIN SELECT RAISE(ABORT,'synthetic failure'); END`);
  try {
    assert.equal((await req(`/community/posts/${p.id}`,session,postInput({mediaIds:[replacement.id]}),'PATCH')).status,500);
  } finally { getDb().exec('DROP TRIGGER reject_media_replacement'); }
  assert.equal(existsSync(resolve(run,'media',original.id+'.png')),true);
  assert.deepEqual((getDb().prepare('SELECT media_id AS id FROM COMMUNITY_POST_MEDIA WHERE post_id=?').all(p.id)).map(row=>row.id),[original.id]);
});
test('post filters use SQL paging while preserving the filtered total',async()=>{
  const session=await register('post-page-qa','password123','合成分页');
  const insert=getDb().prepare(`INSERT INTO COMMUNITY_POST
    (id,user_id,type,title,body,topic,attraction_ids,status,moderation_note,client_request_id,created_at,updated_at)
    VALUES(?,?,'QUESTION',?,'分页内容','分页合成','[]','PENDING','',NULL,?,?)`);
  for(let i=0;i<23;i++){const at=new Date(Date.now()+i).toISOString();insert.run(`PAGE-${i}`,session.user.userId,`问题 ${i}`,at,at);}
  const first=data('/community/posts?mine=1&topic='+encodeURIComponent('分页合成')+'&page=1&pageSize=10',session);
  const second=data('/community/posts?mine=1&topic='+encodeURIComponent('分页合成')+'&page=2&pageSize=10',session);
  const third=data('/community/posts?mine=1&topic='+encodeURIComponent('分页合成')+'&page=3&pageSize=10',session);
  const [a,b,c]=await Promise.all([first,second,third]);
  assert.equal(a.total,23);assert.equal(b.total,23);assert.equal(c.total,23);
  assert.deepEqual([a.items.length,b.items.length,c.items.length],[10,10,3]);
  assert.equal(new Set([...a.items,...b.items,...c.items].map(row=>row.id)).size,23);
});
test('editor publishing uses optimistic version checks and never changes attraction verification',async()=>{
  const article=(await data('/admin/discover',admin)).items[0];const input={title:article.title,summary:article.summary,body:article.body,city:article.city,theme:article.theme,tags:article.tags,coverKey:article.coverKey,sourceRefs:article.sourceRefs,stops:article.stops.map(({attractionId,stayMinutes})=>({attractionId,stayMinutes})),status:'HIDDEN',expectedVersion:article.version};
  const hidden=await data(`/admin/discover/${article.id}`,admin,input,'PATCH');assert.equal(hidden.version,article.version+1);
  assert.equal((await req(`/discover/${article.id}`)).status,404);assert.equal((await req(`/admin/discover/${article.id}`,admin,input,'PATCH')).status,409);
  const shown=await data(`/admin/discover/${article.id}`,admin,{...input,status:'PUBLISHED',expectedVersion:hidden.version},'PATCH');assert.equal(shown.verificationStatus,'UNVERIFIED');
  assert.ok((await data('/attractions')).items.every(a=>a.verifyStatus==='UNVERIFIED'));
});
test('database reopening retains articles, moderation, restrictions, accounts and personal drafts',async()=>{
  const before=await data('/planning/draft',alice),posts=await data('/community/posts?mine=1',alice);
  closeDatabase();initDatabase();assert.deepEqual(await data('/planning/draft',alice),before);assert.deepEqual(await data('/community/posts?mine=1',alice),posts);
  assert.equal((await data('/community/me',admin)).role,'ADMIN');assert.equal((await data('/discover')).total,3);
});


test('uploaded JPEG PNG and WebP remove location-like metadata while retaining JPEG orientation',async()=>{
  const {sanitizeImage}=await import('../dist/modules/experience/media.js');
  for(const [kind,mime] of [['png','image/png'],['jpeg','image/jpeg'],['webp','image/webp']]){
    const original=Buffer.from(images[kind],'base64');assert.equal(original.includes(Buffer.from('PRIVATE-GPS-SYNTHETIC')),true);
    const sanitized=sanitizeImage(mime,original);assert.equal(sanitized.includes(Buffer.from('PRIVATE-GPS-SYNTHETIC')),false);
    assert.ok(sanitized.length<original.length);
    if(kind==='jpeg'||kind==='webp'){const start=sanitized.indexOf(Buffer.from('Exif\0\0'));
      assert.ok(start>0);assert.equal(sanitized.readUInt16LE(start+24),6);
    }

  }
  const corrupt=Buffer.from(images.png,'base64');corrupt[30]^=1;
  assert.throws(()=>sanitizeImage('image/png',corrupt),e=>e.code===1001);
});
test('deleting a post removes public media linkage and lets its author remove the unused file',async()=>{
  const session=await register('media-delete-qa','password123','合成媒体删除验证');
  const media=await upload(session),p=await post(session,{mediaIds:[media.id]});await publish(p);
  assert.equal((await req(`/community/media/${media.id}`,session,undefined,'DELETE')).status,409);
  await data(`/community/posts/${p.id}`,session,undefined,'DELETE');
  assert.equal((await fetch(base+`/community/media/${media.id}`)).status,404);
  await data(`/community/media/${media.id}`,session,undefined,'DELETE');
});
test('a reused publication key with changed payload is rejected instead of silently losing the edits',async()=>{
  const session=await register('retry-difference-qa','password123','合成重试验证');
  await post(session,{clientRequestId:'one-publication'});
  assert.equal((await req('/community/posts',session,postInput({clientRequestId:'one-publication',body:'另一份内容'}))).status,409);
});


test('moderation rejects a post or comment edited since the administrator opened it',async()=>{
  const session=await register('moderation-race-qa','password123','合成审核竞态');
  const p=await post(session);
  await data(`/community/posts/${p.id}`,session,postInput({body:'审核员尚未看过的新正文'}),'PATCH');
  assert.equal((await req(`/admin/posts/${p.id}`,admin,{status:'PUBLISHED',note:'旧界面点击',expectedUpdatedAt:p.updatedAt},'PATCH')).status,409);
  assert.equal((await req(`/community/posts/${p.id}`)).status,404);
  assert.equal((await req(`/admin/posts/${p.id}`,admin,{status:'PUBLISHED',note:'未传版本'},'PATCH')).status,400);
  await publish(p);
  const c=await data(`/community/posts/${p.id}/comments`,session,{body:'管理员读取的旧评论'});
  await data(`/community/comments/${c.id}`,session,{body:'管理员还未读到的新评论'},'PATCH');
  assert.equal((await req(`/admin/comments/${c.id}`,admin,{status:'PUBLISHED',note:'旧界面点击',expectedUpdatedAt:c.updatedAt},'PATCH')).status,409);
  assert.equal((await data(`/community/posts/${p.id}/comments`)).total,0);
  const reviewed=await data(`/admin/comments/${c.id}`,admin,{status:'PUBLISHED',note:'刷新后审核'},'PATCH');
  assert.equal((await data(`/community/posts/${p.id}/comments`)).total,1);
  assert.notEqual(reviewed.updatedAt,c.updatedAt);
});
