# AskWay 2026-11-29 内容接口契约

所有接口前缀 `/api`；统一响应 `{code:0,data,message}`，失败沿用现有错误码及HTTP状态。列表 `{total,items,page,pageSize}`，支持 `page=1&pageSize=20`（最大50）；公开列表可匿名，其余需 Bearer。正文为纯文本，不解释HTML。

## 发现

- `GET /discover?keyword=&theme=&favorites=1`，favorites要求登录。
- `GET /discover/:id`。
- `PUT /discover/:id/favorite` `{active:boolean}` → `{favorite:boolean}`。
- `POST /discover/:id/apply` `{expectedPrefId,expectedUpdatedAt,clientRequestId?:string,stops:[{attractionId,stayMinutes}]}` → 现有ConditionView。须已明确确认覆盖；只接受当前目录2–7个有序地点，服务端重建坐标/名称/角色；0分钟为仅经过。替换routeStops、origin、destination、mustVisit（清空旧必去）、waypointMode（MANUAL），保留日期/预算/人数/交通等其他条件。旧版本409，忙碌429，不自动确认/生成/保存。取消预览不调用此接口。

Article: `{id,title,summary,body,city,theme,tags:string[],coverKey,sourceRefs:[{label,url}],verificationStatus:'UNVERIFIED',status:'DRAFT'|'PUBLISHED'|'HIDDEN',version:number,updatedAt,stops:[{attractionId,stayMinutes,attraction:Attraction}],favorite:boolean}`。coverKey取 `bay`、`island`、`city`；封面为客户端自有素材。正文与编辑推荐不代表现场事实已核验。

## 社区

- `GET /community/posts?keyword=&topic=&type=STORY|QUESTION&mine=1&favorites=1`。
- `POST /community/posts` `{title,body,type:'STORY'|'QUESTION',topic,attractionIds:string[],mediaIds:string[],clientRequestId?:string}`。
- `GET/PATCH/DELETE /community/posts/:id`。PATCH接受同创建内容字段（不含clientRequestId），仅本人。DELETE→`{deleted:true}`。
- `PUT /community/posts/:id/like`、`/favorite` `{active:boolean}` → `{liked,likeCount}`或`{favorite}`。
- `GET /community/posts/:id/comments` → 列表。
- `POST /community/posts/:id/comments` `{body,parentId?:string}`。
- `PATCH /community/comments/:id` `{body}`；`DELETE /community/comments/:id`。
- `POST /community/reports` `{targetType:'POST'|'COMMENT',targetId,reason}` → `{id,status:'OPEN'}`。
- `GET /community/me` → `{role:'USER'|'ADMIN',restricted:boolean,postCount,favoriteCount}`。

Post: `{id,author:{userId,nickname},isMine:boolean,title,body,type,topic,attractionIds:string[],media:[{id,url,mimeType,bytes}],status:'PENDING'|'PUBLISHED'|'REJECTED'|'HIDDEN',moderationNote,createdAt,updatedAt,likeCount,commentCount,liked:boolean,favorite:boolean}`。
Comment: `{id,postId,parentId:string|null,author:{userId,nickname},isMine,body,status,moderationNote,createdAt,updatedAt}`。
新发及编辑帖子/评论进入PENDING；作者仍可看；公开仅PUBLISHED。修改、删除检查属主，游客不能互动。被限制账号既有token也会在服务端拒绝所有认证操作。无虚构帖子/账号/热度。

## 图片

- `POST /community/media` `{filename,mimeType,dataBase64}` → `{id,url,mimeType,bytes}`。mimeType仅image/jpeg、image/png、image/webp；解码后每张≤4MiB，每帖≤6张；总请求≤6MiB；服务端检查实际文件签名并移除JPEG/PNG/WebP元数据。每账号持有媒体总量≤100MiB。
- `GET /community/media/:id` 返回实际图片，`X-Content-Type-Options:nosniff`。仅被已发布帖子引用的图片公开读取；其他仅作者/admin带Bearer可读。刚选择时客户端直接预览本地文件；修改未发布帖子可Bearer fetch成blob，不把token放URL。
- `DELETE /community/media/:id` 删除本人尚未关联帖子的图片；已关联409。
- 上传与删除同步维护SQLite登记及服务器独立持久化media目录；备份必须包含DB与该目录。

## 管理端（每次服务器校验ADMIN）

- `GET /admin/overview` → `{pendingPosts,pendingComments,openReports,articles,restrictedUsers}` 数量。
- `GET /admin/posts?status=PENDING`、`GET /admin/comments?status=PENDING` → 列表。
- `PATCH /admin/posts/:id`、`PATCH /admin/comments/:id` `{status:'PUBLISHED'|'REJECTED'|'HIDDEN',note:string,expectedUpdatedAt:string}` → 对象。
- `GET /admin/reports?status=OPEN|RESOLVED` → 列表（含target:{title?,body,status,postId}，仅管理员读取审核上下文）；`PATCH /admin/reports/:id` `{status:'RESOLVED',resolution:string}`。
- `GET /admin/users?keyword=` → `{total,items:[{userId,account,nickname,role,restricted,restrictionReason}]}`；`PATCH /admin/users/:id` `{restricted:boolean,reason:string}`。不能限制自己或管理员。
- `GET /admin/discover` → 列表；`POST /admin/discover`、`PATCH /admin/discover/:id` 内容字段 `{title,summary,body,city,theme,tags,coverKey,sourceRefs,stops:[{attractionId,stayMinutes}],status:'DRAFT'|'PUBLISHED'|'HIDDEN'}`；PATCH需 `expectedVersion:number` 防覆盖。

首次管理员仅由服务维护者执行 `node scripts/set-admin.mjs <已有账号>` 授予，无默认密码、无注册提权。角色在 `/auth/me` 用户和 `/community/me` 返回；已有登录可刷新识别。

隐私：创建帖子严格白名单字段，拒绝tripId/versionId/token/budget等额外字段。分享行程必须客户端选地点和正文后预览，再用普通建帖接口提交独立公开内容。

内容限制：帖子标题1–120、正文1–8000、主题1–40；评论1–2000；举报原因3–1000，均trim后校验。主题首批固定为海湾初见、海岛与建筑、认识这座城。

clientRequestId：创建帖子或应用精选时可传唯一请求号；相同请求重试返回原成功；同号不同输入409。应用后草稿已再次变化则409，避免返回旧草稿覆盖新输入。

审核并发保护：帖子/评论审核必须带管理员当时看到的updatedAt；作者编辑或另一管理员处理后旧请求409，必须刷新原文重新审核。
