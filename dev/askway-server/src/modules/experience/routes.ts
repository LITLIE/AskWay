import { Router, type Request } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../shared/response.js';
import { validate } from '../../shared/validation.js';
import { rateLimit, withOperationLimit } from '../../shared/resource-limits.js';
import { requireAuth, optionalAuth } from '../auth/middleware.js';
import { getDb } from '../../db/index.js';
import { accountAccess, assertAdmin } from './access.js';
import * as service from './service.js';
import { uploadMedia, readableMedia, deleteMedia } from './media.js';

const text=(min:number,max:number)=>z.string().trim().min(min).max(max);
const toggle=z.object({active:z.boolean()}).strict();
const stop=z.object({attractionId:text(1,128),stayMinutes:z.number().int().min(0).max(1440)}).strict();
const stops=z.array(stop).min(2).max(7);
const querySchema=z.object({page:z.coerce.number().int().min(1).default(1),pageSize:z.coerce.number().int().min(1).max(50).default(20),
  keyword:text(0,100).optional(),theme:text(0,40).optional(),topic:text(0,40).optional(),type:z.enum(['STORY','QUESTION']).optional(),
  favorites:z.enum(['1','0']).transform(v=>v==='1').optional(),mine:z.enum(['1','0']).transform(v=>v==='1').optional(),
  unanswered:z.enum(['1','0']).transform(v=>v==='1').optional(),status:text(0,20).optional()});
const postSchema=z.object({title:text(1,120),body:text(1,8000),type:z.enum(['STORY','QUESTION']),topic:text(1,40),
  attractionIds:z.array(text(1,128)).max(7).default([]),mediaIds:z.array(text(1,128)).max(6).default([]),clientRequestId:text(1,128).optional()}).strict();
const articleSchema=z.object({title:text(1,120),summary:text(1,300),body:text(1,16000),city:text(1,40),theme:text(1,40),
  tags:z.array(text(1,24)).max(8),coverKey:z.enum(['bay','island','city']),
  sourceRefs:z.array(z.object({label:text(1,120),url:z.string().url().max(1000).refine(v=>/^https?:\/\//i.test(v),'来源必须为HTTP(S)地址')}).strict()).min(1).max(12),
  stops,status:z.enum(['DRAFT','PUBLISHED','HIDDEN'])}).strict();
const moderation=z.object({status:z.enum(['PUBLISHED','REJECTED','HIDDEN']),note:text(0,500),expectedUpdatedAt:text(1,100)}).strict();
const id=(req:Request)=>req.userId!;
const q=(req:Request)=>validate(querySchema,req.query);
const list=(items:unknown[],query:z.infer<typeof querySchema>)=>service.paged(items,query.page,query.pageSize);

export const discoverRouter=Router();
discoverRouter.use(optionalAuth);
discoverRouter.get('/',asyncHandler(async(req,res)=>{const query=q(req);res.success(list(service.listArticles(req.userId,query),query));}));
discoverRouter.get('/:id',asyncHandler(async(req,res)=>res.success(service.articleDto(service.articleRow(req.params.id!,req.userId),req.userId))));
discoverRouter.put('/:id/favorite',requireAuth,asyncHandler(async(req,res)=>{service.articleRow(req.params.id!,id(req));res.success(service.setFavorite(id(req),'ARTICLE',req.params.id!,validate(toggle,req.body).active));}));
discoverRouter.post('/:id/apply',requireAuth,asyncHandler(async(req,res)=>{
  const input=validate(z.object({expectedPrefId:text(1,200),expectedUpdatedAt:text(1,100),stops,clientRequestId:text(1,128).optional()}).strict(),req.body);
  res.success(await withOperationLimit(id(req),async()=>service.applyArticle(id(req),req.params.id!,input)),'路线点已应用，请核对条件后生成路线');
}));

export const communityRouter=Router();
communityRouter.use(optionalAuth);
communityRouter.get('/me',requireAuth,asyncHandler(async(req,res)=>{
  const user=id(req),count=(sql:string)=>(getDb().prepare(sql).get(user) as service.Row).n;
  res.success({...accountAccess(user),postCount:count("SELECT COUNT(*) n FROM COMMUNITY_POST WHERE user_id=? AND status<>'DELETED'"),favoriteCount:count('SELECT COUNT(*) n FROM CONTENT_FAVORITE WHERE user_id=?')});
}));
communityRouter.post('/media',requireAuth,asyncHandler(async(req,res)=>{
  const body=validate(z.object({filename:text(1,200),mimeType:z.enum(['image/jpeg','image/png','image/webp']),dataBase64:z.string().min(1).max(5592408)}).strict(),req.body);
  res.success(uploadMedia(id(req),body),'图片已上传');
}));
communityRouter.get('/media/:id',asyncHandler(async(req,res)=>{
  const media=readableMedia(req.params.id!,req.userId);
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','private, no-store');
  res.type(media.mimeType);res.sendFile(media.path);
}));
communityRouter.delete('/media/:id',requireAuth,asyncHandler(async(req,res)=>res.success(deleteMedia(id(req),req.params.id!))));
communityRouter.get('/posts',asyncHandler(async(req,res)=>{const query=q(req);res.success(service.listPosts(req.userId,query));}));
communityRouter.post('/posts',requireAuth,rateLimit(20,3600_000),asyncHandler(async(req,res)=>res.success(service.savePost(id(req),undefined,validate(postSchema,req.body)),'已提交审核，可在我的发布中查看')));
communityRouter.get('/posts/:id',asyncHandler(async(req,res)=>res.success(service.postDto(service.postRow(req.params.id!,req.userId),req.userId))));
communityRouter.patch('/posts/:id',requireAuth,asyncHandler(async(req,res)=>res.success(service.savePost(id(req),req.params.id!,validate(postSchema.omit({clientRequestId:true}),req.body)),'修改已提交审核')));
communityRouter.delete('/posts/:id',requireAuth,asyncHandler(async(req,res)=>res.success(service.deletePost(id(req),req.params.id!))));
communityRouter.put('/posts/:id/like',requireAuth,asyncHandler(async(req,res)=>res.success(service.setLike(id(req),req.params.id!,validate(toggle,req.body).active))));
communityRouter.put('/posts/:id/favorite',requireAuth,asyncHandler(async(req,res)=>{service.postRow(req.params.id!,id(req));res.success(service.setFavorite(id(req),'POST',req.params.id!,validate(toggle,req.body).active));}));
communityRouter.get('/posts/:id/comments',asyncHandler(async(req,res)=>{const query=q(req);res.success(list(service.listComments(req.params.id!,req.userId),query));}));
communityRouter.post('/posts/:id/comments',requireAuth,rateLimit(60,3600_000),asyncHandler(async(req,res)=>res.success(service.createComment(id(req),req.params.id!,validate(z.object({body:text(1,2000),parentId:text(1,128).optional()}).strict(),req.body)),'评论已提交审核')));
communityRouter.patch('/comments/:id',requireAuth,asyncHandler(async(req,res)=>res.success(service.editComment(id(req),req.params.id!,validate(z.object({body:text(1,2000)}).strict(),req.body).body))));
communityRouter.delete('/comments/:id',requireAuth,asyncHandler(async(req,res)=>res.success(service.editComment(id(req),req.params.id!))));
communityRouter.post('/reports',requireAuth,rateLimit(30,3600_000),asyncHandler(async(req,res)=>res.success(service.reportContent(id(req),validate(z.object({targetType:z.enum(['POST','COMMENT']),targetId:text(1,128),reason:text(3,1000)}).strict(),req.body)),'举报已提交管理员')));

export const adminRouter=Router();
adminRouter.use(requireAuth,(req,_res,next)=>{try{assertAdmin(req.userId);next();}catch(error){next(error);}});
adminRouter.get('/overview',asyncHandler(async(req,res)=>res.success(service.overview(id(req)))));
adminRouter.get('/discover',asyncHandler(async(req,res)=>{const query=q(req);res.success(list(service.listArticles(id(req),query,true),query));}));
adminRouter.post('/discover',asyncHandler(async(req,res)=>res.success(service.saveArticle(id(req),undefined,validate(articleSchema,req.body)))));
adminRouter.patch('/discover/:id',asyncHandler(async(req,res)=>res.success(service.saveArticle(id(req),req.params.id!,validate(articleSchema.extend({expectedVersion:z.number().int().positive()}),req.body)))));
adminRouter.get('/posts',asyncHandler(async(req,res)=>{const query=q(req);res.success(service.listPosts(id(req),query,true));}));
adminRouter.get('/posts/:id',asyncHandler(async(req,res)=>res.success(service.postDto(service.postRow(req.params.id!,id(req),true),id(req)))));
adminRouter.patch('/posts/:id',asyncHandler(async(req,res)=>{const body=validate(moderation,req.body);res.success(service.moderate(id(req),'POST',req.params.id!,body.status,body.note,body.expectedUpdatedAt));}));
adminRouter.get('/comments',asyncHandler(async(req,res)=>{const query=q(req);res.success(list(service.listComments(undefined,id(req),query,true),query));}));
adminRouter.patch('/comments/:id',asyncHandler(async(req,res)=>{const body=validate(moderation,req.body);res.success(service.moderate(id(req),'COMMENT',req.params.id!,body.status,body.note,body.expectedUpdatedAt));}));
adminRouter.get('/reports',asyncHandler(async(req,res)=>{const query=q(req);res.success(list(service.listReports(id(req),query.status),query));}));
adminRouter.patch('/reports/:id',asyncHandler(async(req,res)=>{const body=validate(z.object({status:z.literal('RESOLVED'),resolution:text(1,1000)}).strict(),req.body);res.success(service.resolveReport(id(req),req.params.id!,body.resolution));}));
adminRouter.get('/users',asyncHandler(async(req,res)=>{const query=q(req);res.success(list(service.listUsers(id(req),query.keyword),query));}));
adminRouter.patch('/users/:id',asyncHandler(async(req,res)=>{const body=validate(z.object({restricted:z.boolean(),reason:text(0,500)}).strict(),req.body);res.success(service.restrictUser(id(req),req.params.id!,body.restricted,body.reason));}));
