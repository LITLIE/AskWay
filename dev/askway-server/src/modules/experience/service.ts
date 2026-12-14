import { randomUUID, createHash } from 'node:crypto';
import { getDb } from '../../db/index.js';
import { getAttraction, listAttractions } from '../content/service.js';
import { getPreference, updatePreference } from '../condition/service.js';
import { normalizeRouteStops } from '../../shared/route-stops.js';
import { AppError, ErrorCode } from '../../shared/errors.js';
import { logger } from '../../shared/logger.js';
import { accountAccess, assertAdmin } from './access.js';
import { deleteUnreferencedMedia } from './media-lifecycle.js';
import type { RouteStop } from '../../shared/types.js';

export type Row = Record<string, any>;
export const now=()=>new Date().toISOString();
const revisedAt=(prior:string)=>new Date(Math.max(Date.now(),(Date.parse(prior)||0)+1)).toISOString();
export const uid=(prefix:string)=>`${prefix}-${randomUUID()}`;
export function missing(message='内容不存在或暂不可见'): never {throw new AppError(ErrorCode.NOT_FOUND,message);}
export function invalid(message:string): never {throw new AppError(ErrorCode.VALIDATION_FAILED,message);}
export function conflict(message:string): never {throw new AppError(ErrorCode.VERSION_CONFLICT,message);}
export function owner(row:Row,userId:string):void {if(row.user_id!==userId)throw new AppError(ErrorCode.FORBIDDEN,'只能修改自己发布的内容');}
export function admin(userId?:string):boolean {return !!userId && accountAccess(userId).role==='ADMIN';}
export function audit(actor:string,action:string,target:string,detail:unknown):void {
  getDb().prepare('INSERT INTO CONTENT_AUDIT VALUES(?,?,?,?,?,?)').run(uid('AUDIT'),actor,action,target,JSON.stringify(detail),now());
}
export function paged<T>(items:T[],page=1,pageSize=20){return {total:items.length,items:items.slice((page-1)*pageSize,page*pageSize),page,pageSize};}
export function favorite(userId:string|undefined,type:string,id:string):boolean {
  return !!userId && !!getDb().prepare('SELECT 1 FROM CONTENT_FAVORITE WHERE user_id=? AND target_type=? AND target_id=?').get(userId,type,id);
}
export function setFavorite(userId:string,type:string,id:string,active:boolean){
  if(active)getDb().prepare('INSERT OR IGNORE INTO CONTENT_FAVORITE VALUES(?,?,?,?)').run(userId,type,id,now());
  else getDb().prepare('DELETE FROM CONTENT_FAVORITE WHERE user_id=? AND target_type=? AND target_id=?').run(userId,type,id);
  return {favorite:active};
}
export function articleRow(id:string,userId?:string,manage=false):Row {
  const row=getDb().prepare('SELECT * FROM DISCOVER_ARTICLE WHERE id=?').get(id) as Row|undefined;
  if(!row || (!manage && row.status!=='PUBLISHED'))missing();
  if(manage)assertAdmin(userId);
  return row;
}
export function articleDto(row:Row,userId?:string){
  return {id:row.id,title:row.title,summary:row.summary,body:row.body,city:row.city,theme:row.theme,
    tags:JSON.parse(row.tags),coverKey:row.cover_key,sourceRefs:JSON.parse(row.source_refs),verificationStatus:'UNVERIFIED' as const,
    status:row.status,version:row.version,updatedAt:row.updated_at,
    stops:(JSON.parse(row.stops) as Row[]).map(stop=>({...stop,attraction:getAttraction(stop.attractionId)})),favorite:favorite(userId,'ARTICLE',row.id)};
}
export function listArticles(userId?:string,query:Row={},manage=false){
  if(manage)assertAdmin(userId);
  if(query.favorites && !userId)throw new AppError(ErrorCode.UNAUTHORIZED,'请登录后查看收藏');
  const rows=getDb().prepare(`SELECT * FROM DISCOVER_ARTICLE ${manage?'':"WHERE status='PUBLISHED'"} ORDER BY updated_at DESC,id`).all() as Row[];
  return rows.filter(row=>(!query.keyword || `${row.title} ${row.summary} ${row.body} ${row.tags}`.toLocaleLowerCase().includes(query.keyword.toLocaleLowerCase()))
    &&(!query.theme || row.theme===query.theme)&&(!query.favorites||favorite(userId,'ARTICLE',row.id))).map(row=>articleDto(row,userId));
}
export function validateStops(stops:{attractionId:string;stayMinutes:number}[]):RouteStop[]{
  const facts=listAttractions();
  const rows=stops.map((stop,i)=>{
    const fact=facts.find(a=>a.attractionId===stop.attractionId);
    if(!fact)invalid('路线地点已不在当前目录，请重新选择');
    return {stopId:uid('DISC'),role:i===0?'ORIGIN':i===stops.length-1?'DESTINATION':'WAYPOINT',name:fact.name,
      coord:{lat:fact.lat,lng:fact.lng},system:'GCJ02',source:'LIBRARY',verified:false,attractionId:fact.attractionId,stayMinutes:stop.stayMinutes};
  });
  return normalizeRouteStops(rows,facts);
}
export function applyArticle(userId:string,id:string,input:{expectedPrefId:string;expectedUpdatedAt:string;stops:{attractionId:string;stayMinutes:number}[];clientRequestId?:string}){
  articleRow(id,userId);
  const hash=createHash('sha256').update(JSON.stringify({id,expectedPrefId:input.expectedPrefId,expectedUpdatedAt:input.expectedUpdatedAt,stops:input.stops})).digest('hex');
  return getDb().transaction(()=>{
    const pref=getPreference(userId);
    if(input.clientRequestId){
      const prior=getDb().prepare('SELECT request_hash,result FROM DISCOVER_APPLICATION WHERE user_id=? AND request_id=?').get(userId,input.clientRequestId) as Row|undefined;
      if(prior){
        if(prior.request_hash!==hash)conflict('此操作编号已用于另一份路线预览');
        const result=JSON.parse(prior.result);
        if(pref.prefId!==result.preference.prefId || pref.updatedAt!==result.preference.updatedAt)conflict('路线曾应用成功，但草稿此后已修改，请刷新核对');
        return result;
      }
    }
    if(pref.prefId!==input.expectedPrefId || pref.updatedAt!==input.expectedUpdatedAt)conflict('当前草稿已在另一处修改，请刷新条件后重新确认应用');
    const result=updatePreference(userId,{routeStops:validateStops(input.stops),mustVisit:[],waypointMode:'MANUAL'});
    if(input.clientRequestId)getDb().prepare('INSERT INTO DISCOVER_APPLICATION VALUES(?,?,?,?,?)').run(userId,input.clientRequestId,hash,JSON.stringify(result),now());
    return result;
  }).immediate();
}
export function saveArticle(userId:string,id:string|undefined,input:Row){
  assertAdmin(userId);validateStops(input.stops);
  return getDb().transaction(()=>{
    const at=now();
    if(id){
      const prior=articleRow(id,userId,true);
      if(prior.version!==input.expectedVersion)conflict('内容已由其他编辑修改，请刷新后重试');
      getDb().prepare(`UPDATE DISCOVER_ARTICLE SET title=?,summary=?,body=?,city=?,theme=?,tags=?,cover_key=?,source_refs=?,stops=?,status=?,version=version+1,updated_at=? WHERE id=?`)
        .run(input.title,input.summary,input.body,input.city,input.theme,JSON.stringify(input.tags),input.coverKey,JSON.stringify(input.sourceRefs),JSON.stringify(input.stops),input.status,at,id);
    }else{
      id=uid('ARTICLE');getDb().prepare('INSERT INTO DISCOVER_ARTICLE VALUES(?,?,?,?,?,?,?,?,?,?,?,1,?,?)')
        .run(id,input.title,input.summary,input.body,input.city,input.theme,JSON.stringify(input.tags),input.coverKey,JSON.stringify(input.sourceRefs),JSON.stringify(input.stops),input.status,at,at);
    }
    audit(userId,'ARTICLE_SAVE',id,{status:input.status});
    return articleDto(articleRow(id,userId,true),userId);
  }).immediate();
}
export function postRow(id:string,userId?:string,manage=false):Row{
  const row=getDb().prepare('SELECT p.*,u.nickname FROM COMMUNITY_POST p JOIN USER u ON p.user_id=u.user_id WHERE p.id=?').get(id) as Row|undefined;
  if(!row || row.status==='DELETED' || (!manage && row.status!=='PUBLISHED' && row.user_id!==userId))missing();
  if(manage)assertAdmin(userId);
  return row;
}
export function mediaDto(row:Row){return {id:row.id,url:`/api/community/media/${encodeURIComponent(row.id)}`,mimeType:row.mime_type,bytes:row.bytes};}
export function postDto(row:Row,userId?:string){
  const db=getDb();
  return {id:row.id,author:{userId:row.user_id,nickname:row.nickname},isMine:row.user_id===userId,title:row.title,body:row.body,
    type:row.type,topic:row.topic,attractionIds:JSON.parse(row.attraction_ids),
    media:(db.prepare('SELECT m.* FROM COMMUNITY_MEDIA m JOIN COMMUNITY_POST_MEDIA p ON m.id=p.media_id WHERE p.post_id=? ORDER BY p.seq').all(row.id) as Row[]).map(mediaDto),
    status:row.status,moderationNote:row.user_id===userId||admin(userId)?row.moderation_note:'',createdAt:row.created_at,updatedAt:row.updated_at,
    likeCount:(db.prepare('SELECT COUNT(*) AS n FROM COMMUNITY_LIKE WHERE post_id=?').get(row.id) as Row).n,
    commentCount:(db.prepare("SELECT COUNT(*) AS n FROM COMMUNITY_COMMENT WHERE post_id=? AND status='PUBLISHED'").get(row.id) as Row).n,
    liked:!!userId&&!!db.prepare('SELECT 1 FROM COMMUNITY_LIKE WHERE post_id=? AND user_id=?').get(row.id,userId),favorite:favorite(userId,'POST',row.id)};
}
export function listPosts(userId?:string,query:Row={},manage=false){
  if(manage)assertAdmin(userId);
  if((query.mine||query.favorites)&&!userId)throw new AppError(ErrorCode.UNAUTHORIZED,'请登录后查看自己的内容');
  const clauses:string[]=[],params:unknown[]=[];
  if(manage){clauses.push("p.status<>'DELETED'");if(query.status){clauses.push('p.status=?');params.push(query.status);}}
  else if(query.mine){clauses.push("p.status<>'DELETED'",'p.user_id=?');params.push(userId);}
  else clauses.push("p.status='PUBLISHED'");
  if(query.type){clauses.push('p.type=?');params.push(query.type);}
  if(query.topic){clauses.push('p.topic=?');params.push(query.topic);}
  if(query.keyword){clauses.push("instr(lower(p.title || ' ' || p.body || ' ' || p.topic),lower(?))>0");params.push(query.keyword);}
  if(query.favorites){clauses.push("EXISTS(SELECT 1 FROM CONTENT_FAVORITE f WHERE f.user_id=? AND f.target_type='POST' AND f.target_id=p.id)");params.push(userId);}
  if(query.unanswered){clauses.push("p.type='QUESTION' AND NOT EXISTS(SELECT 1 FROM COMMUNITY_COMMENT c WHERE c.post_id=p.id AND c.status='PUBLISHED')");}
  const where=clauses.length?`WHERE ${clauses.join(' AND ')}`:'';
  const db=getDb(),page=query.page??1,pageSize=query.pageSize??20,offset=(page-1)*pageSize;
  const total=(db.prepare(`SELECT COUNT(*) AS n FROM COMMUNITY_POST p JOIN USER u ON p.user_id=u.user_id ${where}`).get(...params) as Row).n as number;
  const rows=db.prepare(`SELECT p.*,u.nickname FROM COMMUNITY_POST p JOIN USER u ON p.user_id=u.user_id ${where}
    ORDER BY p.created_at DESC,p.id LIMIT ? OFFSET ?`).all(...params,pageSize,offset) as Row[];
  return {total,items:rows.map(row=>postDto(row,userId)),page,pageSize};
}
function validatePostContent(userId:string,input:Row):void{
  for(const id of input.attractionIds)if(!getAttraction(id))invalid('关联景点不存在');
  if(new Set(input.mediaIds).size!==input.mediaIds.length)invalid('图片不能重复');
  for(const id of input.mediaIds){
    const media=getDb().prepare('SELECT * FROM COMMUNITY_MEDIA WHERE id=?').get(id) as Row|undefined;
    if(!media||media.user_id!==userId)throw new AppError(ErrorCode.FORBIDDEN,'只能使用自己上传的图片');
  }
}
export function savePost(userId:string,id:string|undefined,input:Row){
  const result=getDb().transaction(()=>{
    const priorPost=id?postRow(id,userId):undefined;
    if(priorPost)owner(priorPost,userId);
    const oldMediaIds=priorPost?(getDb().prepare('SELECT media_id AS id FROM COMMUNITY_POST_MEDIA WHERE post_id=?').all(id) as Row[]).map(row=>row.id as string):[];
    if(!id&&input.clientRequestId){
      const prior=getDb().prepare('SELECT id FROM COMMUNITY_POST WHERE user_id=? AND client_request_id=?').get(userId,input.clientRequestId) as Row|undefined;
      if(prior){
        const existing=postDto(postRow(prior.id,userId),userId);
        if(existing.title!==input.title||existing.body!==input.body||existing.type!==input.type||existing.topic!==input.topic||
          JSON.stringify(existing.attractionIds)!==JSON.stringify(input.attractionIds)||JSON.stringify(existing.media.map(m=>m.id))!==JSON.stringify(input.mediaIds))
          conflict('此发布操作已成功或内容已修改，请查看我的发布后重新编辑');
        return {post:existing,oldMediaIds:[] as string[],newMediaIds:input.mediaIds as string[]};
      }
    }
    validatePostContent(userId,input);
    const at=priorPost?revisedAt(priorPost.updated_at):now();
    if(id)getDb().prepare("UPDATE COMMUNITY_POST SET type=?,title=?,body=?,topic=?,attraction_ids=?,status='PENDING',moderation_note='',updated_at=? WHERE id=?")
      .run(input.type,input.title,input.body,input.topic,JSON.stringify(input.attractionIds),at,id);
    else {id=uid('POST');getDb().prepare("INSERT INTO COMMUNITY_POST VALUES(?,?,?,?,?,?,?,'PENDING','',?,?,?)")
      .run(id,userId,input.type,input.title,input.body,input.topic,JSON.stringify(input.attractionIds),input.clientRequestId??null,at,at);}
    getDb().prepare('DELETE FROM COMMUNITY_POST_MEDIA WHERE post_id=?').run(id);
    input.mediaIds.forEach((mediaId:string,i:number)=>getDb().prepare('INSERT INTO COMMUNITY_POST_MEDIA VALUES(?,?,?)').run(id,mediaId,i));
    return {post:postDto(postRow(id,userId),userId),oldMediaIds,newMediaIds:input.mediaIds as string[]};
  }).immediate();
  // The post and relation changes are committed before deleting files. A deletion
  // failure must not roll back the edit or leave the post pointing at missing media.
  const retained=new Set(result.newMediaIds);
  for(const mediaId of result.oldMediaIds){
    if(retained.has(mediaId))continue;
    try{deleteUnreferencedMedia(userId,mediaId);}
    catch(error){logger.warn(`社区图片清理失败（media=${mediaId}）：${error instanceof Error?error.message:String(error)}`);}
  }
  return result.post;
}
export function deletePost(userId:string,id:string){
  owner(postRow(id,userId),userId);
  getDb().transaction(()=>{
    getDb().prepare("UPDATE COMMUNITY_POST SET status='DELETED',updated_at=? WHERE id=?").run(now(),id);
    getDb().prepare('DELETE FROM COMMUNITY_POST_MEDIA WHERE post_id=?').run(id);
  }).immediate();
  return {deleted:true};
}
export function setLike(userId:string,id:string,active:boolean){
  const post=postRow(id,userId);if(post.status!=='PUBLISHED')invalid('内容发布后才能点赞');
  if(active)getDb().prepare('INSERT OR IGNORE INTO COMMUNITY_LIKE VALUES(?,?,?)').run(userId,id,now());
  else getDb().prepare('DELETE FROM COMMUNITY_LIKE WHERE user_id=? AND post_id=?').run(userId,id);
  return {liked:active,likeCount:(getDb().prepare('SELECT COUNT(*) AS n FROM COMMUNITY_LIKE WHERE post_id=?').get(id) as Row).n};
}
export function commentRow(id:string,userId?:string,manage=false):Row{
  const row=getDb().prepare('SELECT c.*,u.nickname FROM COMMUNITY_COMMENT c JOIN USER u ON c.user_id=u.user_id WHERE c.id=?').get(id) as Row|undefined;
  if(!row||row.status==='DELETED'||(!manage&&row.status!=='PUBLISHED'&&row.user_id!==userId))missing();
  if(manage)assertAdmin(userId);else if(row.user_id!==userId)postRow(row.post_id,userId);
  return row;
}
export function commentDto(row:Row,userId?:string){return {id:row.id,postId:row.post_id,parentId:row.parent_id,
  author:{userId:row.user_id,nickname:row.nickname},isMine:row.user_id===userId,body:row.body,status:row.status,
  moderationNote:row.user_id===userId||admin(userId)?row.moderation_note:'',createdAt:row.created_at,updatedAt:row.updated_at};}
export function listComments(postId:string|undefined,userId?:string,query:Row={},manage=false){
  if(manage)assertAdmin(userId);else postRow(postId!,userId);
  const rows=getDb().prepare("SELECT c.*,u.nickname FROM COMMUNITY_COMMENT c JOIN USER u ON c.user_id=u.user_id WHERE c.status<>'DELETED' ORDER BY c.created_at,c.id").all() as Row[];
  return rows.filter(row=>(!postId||row.post_id===postId)&&(manage?(!query.status||row.status===query.status):(row.status==='PUBLISHED'||row.user_id===userId)))
    .map(row=>commentDto(row,userId));
}
export function createComment(userId:string,postId:string,input:{body:string;parentId?:string}){
  const post=postRow(postId,userId);if(post.status!=='PUBLISHED')invalid('内容发布后才能评论');
  if(input.parentId){const parent=commentRow(input.parentId,userId);if(parent.post_id!==postId||parent.status!=='PUBLISHED')invalid('回复对象不属于当前帖子或尚未发布');}
  const id=uid('COMMENT'),at=now();getDb().prepare("INSERT INTO COMMUNITY_COMMENT VALUES(?,?,?,?,?,'PENDING','',?,?)").run(id,postId,userId,input.parentId??null,input.body,at,at);
  return commentDto(commentRow(id,userId),userId);
}
export function editComment(userId:string,id:string,body?:string){
  const prior=commentRow(id,userId);owner(prior,userId);
  if(body===undefined){getDb().prepare("UPDATE COMMUNITY_COMMENT SET status='DELETED',updated_at=? WHERE id=?").run(now(),id);return {deleted:true};}
  getDb().prepare("UPDATE COMMUNITY_COMMENT SET body=?,status='PENDING',moderation_note='',updated_at=? WHERE id=?").run(body,revisedAt(prior.updated_at),id);
  return commentDto(commentRow(id,userId),userId);
}
export function reportContent(userId:string,input:{targetType:'POST'|'COMMENT';targetId:string;reason:string}){
  const target=input.targetType==='POST'?postRow(input.targetId,userId):commentRow(input.targetId,userId);
  if(target.status!=='PUBLISHED')invalid('仅可举报公开发布的内容');
  const old=getDb().prepare("SELECT id FROM COMMUNITY_REPORT WHERE user_id=? AND target_type=? AND target_id=? AND status='OPEN'").get(userId,input.targetType,input.targetId) as Row|undefined;
  if(old)return {id:old.id,status:'OPEN'};
  const id=uid('REPORT'),at=now();getDb().prepare("INSERT INTO COMMUNITY_REPORT VALUES(?,?,?,?,?,'OPEN','',?,?)").run(id,userId,input.targetType,input.targetId,input.reason,at,at);
  return {id,status:'OPEN'};
}
export function moderate(userId:string,type:'POST'|'COMMENT',id:string,status:string,note:string,expectedUpdatedAt:string){
  assertAdmin(userId);
  return getDb().transaction(()=>{
    const row=type==='POST'?postRow(id,userId,true):commentRow(id,userId,true);
    if(row.updated_at!==expectedUpdatedAt)conflict('内容已修改或由其他管理员处理，请刷新并重新审核');
    getDb().prepare(`UPDATE ${type==='POST'?'COMMUNITY_POST':'COMMUNITY_COMMENT'} SET status=?,moderation_note=?,updated_at=? WHERE id=?`)
      .run(status,note,revisedAt(row.updated_at),id);
    audit(userId,`${type}_MODERATE`,id,{status,note});
    return type==='POST'?postDto(postRow(id,userId,true),userId):commentDto(commentRow(id,userId,true),userId);
  }).immediate();
}
export function listReports(userId:string,status?:string){
  assertAdmin(userId);const rows=getDb().prepare('SELECT r.*,u.nickname FROM COMMUNITY_REPORT r JOIN USER u ON r.user_id=u.user_id ORDER BY created_at DESC').all() as Row[];
  return rows.filter(row=>!status||row.status===status).map(row=>{
    const target=row.target_type==='POST'
      ?getDb().prepare('SELECT title,body,status,id AS postId FROM COMMUNITY_POST WHERE id=?').get(row.target_id)
      :getDb().prepare('SELECT body,status,post_id AS postId FROM COMMUNITY_COMMENT WHERE id=?').get(row.target_id);
    return {id:row.id,reporter:{userId:row.user_id,nickname:row.nickname},targetType:row.target_type,targetId:row.target_id,
      target:target??null,reason:row.reason,status:row.status,resolution:row.resolution,createdAt:row.created_at,updatedAt:row.updated_at};
  });
}
export function resolveReport(userId:string,id:string,resolution:string){assertAdmin(userId);
  if(!getDb().prepare('SELECT 1 FROM COMMUNITY_REPORT WHERE id=?').get(id))missing();
  getDb().transaction(()=>{getDb().prepare("UPDATE COMMUNITY_REPORT SET status='RESOLVED',resolution=?,updated_at=? WHERE id=?").run(resolution,now(),id);audit(userId,'REPORT_RESOLVE',id,{resolution});}).immediate();
  return {id,status:'RESOLVED',resolution};
}
export function listUsers(userId:string,keyword=''){assertAdmin(userId);return (getDb().prepare('SELECT user_id,account,nickname FROM USER ORDER BY created_at DESC').all() as Row[])
  .filter(row=>`${row.account} ${row.nickname}`.toLocaleLowerCase().includes(keyword.toLocaleLowerCase()))
  .map(row=>({userId:row.user_id,account:row.account,nickname:row.nickname,...accountAccess(row.user_id)}));}
export function restrictUser(actor:string,id:string,restricted:boolean,reason:string){assertAdmin(actor);
  if(id===actor||accountAccess(id).role==='ADMIN')invalid('不能限制自己或管理员');
  if(!getDb().prepare('SELECT 1 FROM USER WHERE user_id=?').get(id))missing('账号不存在');
  getDb().transaction(()=>{getDb().prepare(`INSERT INTO ACCOUNT_ACCESS VALUES(?,'USER',?,?,?) ON CONFLICT(user_id) DO UPDATE SET restricted=excluded.restricted,restriction_reason=excluded.restriction_reason,updated_at=excluded.updated_at`).run(id,restricted?1:0,reason,now());audit(actor,'ACCOUNT_RESTRICT',id,{restricted,reason});}).immediate();
  return {userId:id,...accountAccess(id)};
}
export function overview(userId:string){assertAdmin(userId);const count=(sql:string)=>(getDb().prepare(sql).get() as Row).n;return {
  pendingPosts:count("SELECT COUNT(*) n FROM COMMUNITY_POST WHERE status='PENDING'"),pendingComments:count("SELECT COUNT(*) n FROM COMMUNITY_COMMENT WHERE status='PENDING'"),
  openReports:count("SELECT COUNT(*) n FROM COMMUNITY_REPORT WHERE status='OPEN'"),articles:count('SELECT COUNT(*) n FROM DISCOVER_ARTICLE'),restrictedUsers:count('SELECT COUNT(*) n FROM ACCOUNT_ACCESS WHERE restricted=1')};}
