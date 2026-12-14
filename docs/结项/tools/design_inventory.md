# AskWay 0.5.0 阶段 2 设计素材精确盘点

> 用途：供阶段 2-乙直接撰写《项目报告》第 3 章、第 4 章并绘制 2 张 E-R 图、4 套类图、4 套序列图。  
> 仓库：`AskWay`  
> 核查基线：`main`，HEAD `68e56151dc346e821541949cf3a7a2dfd6146bfc`，即 PR #12 合并提交 `Merge pull request #12 from LITLIE/chore/merge-0.5.0-and-ci`。  
> 核查时间：2026-12-13（Asia/Shanghai）。  
> 严格只读：除本文件外未修改仓库；本文件中的类名、函数名、路径、表名、字段名、测试数字均取自当前源码或已记录证据。

## 0. 先给乙的硬口径

1. **后端正好 11 个业务模块**：`auth/condition/content/dialog/experience/map/model/planner/planning/tripplan/validator`。其中 `model`、`validator` 是内部能力模块，不单独挂载 HTTP 路由；其余模块在 `app.ts` 装配。
2. **服务端 SQLite 正好 24 张表**：`schema.sql` 13 张核心规划/行程域表 + `experience-migration.ts` 11 张发现/社区/治理域表。`planning-migration.ts`、`public-coordinates.ts` 只做数据/列迁移，不再增表。
3. **三端不是三套独立后端**：Web、Windows Electron、Android 都访问同一台局域网 Node 服务；桌面客户端不建业务数据库，Android 的 Room 只缓存执行快照、版本选择和逐修订进度。
4. **PR #12 的真实 CI 是 3 个 job，不是计划里曾写的 4 个并行 job**：`Server`、`Web and desktop`、`Android`，三项均成功。实际测试数字见第 5 节，不能把历史文档中的 456 直接写成当前 CI 数字。
5. **“类图”中的 TypeScript 模块多为函数/命名空间式模块，不是 class**。建议图中把真实模块名（如 `dialog/service.ts`）画成构造型/命名空间节点；只在存在真实 class 的地方使用 `ModelService`、`LocalMapProvider`、`AmapMapProvider`、Android `TriggerEngine`、`AudioPlayer` 等类名，避免虚构 `XxxServiceImpl`。
6. 所有 HTTP 响应统一为 `{ code, data, message }`；成功 `code=0`。规划业务码 `3001/3002/3003` 为 HTTP 200 携带业务数据，不应画成普通 5xx。

---

## 1. 系统模块、部署与三端职责

### 1.1 运行形态、端口与数据边界

| 系统部件 | 技术栈/入口 | 默认地址、端口 | 数据与连接边界 |
| --- | --- | --- | --- |
| 后端 | Node 22 + Express 4 + better-sqlite3 + TypeScript | `PORT=3000`；健康检查 `/api/health` | SQLite 默认 `dev/askway-server/data/askway.db`（相对 server 根），媒体默认 `data/media`；WAL、`foreign_keys=ON`、`synchronous=NORMAL`、`user_version=4` |
| Web | React 18 + Vite 5 + MUI 5 + TypeScript | Vite `5173`，`/api` 代理到 `http://localhost:3000` | Token 在 `localStorage['askway.token']`；主题/字号在 `localStorage`；草稿在 `sessionStorage` |
| Windows Desktop | Electron 45 + NSIS + 打包后的 Web | 本地回环 HTTP 代理由系统分配随机端口（`listen(0,'127.0.0.1')`，端口持久化到 `connection.json.port`）；上游默认可为 `http://<服务电脑>:3000` | `contextIsolation=true`、`nodeIntegration=false`、`sandbox=true`；按服务 URL 建独立 Electron partition；无独立业务 DB |
| Android | Kotlin + Android Views/ViewBinding + Retrofit/OkHttp + Room + 高德 SDK | 默认 `BuildConfig.DEFAULT_BASE_URL = "http://10.0.2.2:3000/"`；应用内可改局域网根地址 | SharedPreferences `askway_prefs` 保存会话/偏好；Room `askway_progress.db` 保存执行缓存和进度；只对已下载且核验过的资料承诺离线使用 |

补充：

- Web 请求超时 120 s；Android OkHttp connect 10 s、read 20 s、write 20 s，禁止跟随重定向；Desktop 健康检查 7 s、代理上游 135 s。
- 后端 CORS 默认 `CORS_ORIGIN=http://localhost:5173`；Electron 产品页经本地代理同源访问 `/api`。
- 高德地图几何和供应商专有字段不落库。`ATTRACTION` 只存自有目录与公开参考坐标；保存的 `journey_snapshot` 只保留自有估算/用户已确认事实，不持久化高德路线几何。

### 1.2 后端 11 模块：职责、核心文件、API 前缀与依赖边界

| 模块 | 核心文件 | 精确职责 | 对外入口/前缀 | 主要依赖/边界 |
| --- | --- | --- | --- | --- |
| `auth` | `auth/service.ts`、`middleware.ts`、`routes.ts` | scrypt 口令哈希、JWT HS256 签发/校验、注册/登录/当前用户、`requireAuth`/`optionalAuth`、资源归属校验 | `/api/auth`：`POST /register`、`POST /login`、`GET /me` | 依赖 `USER`、`ACCOUNT_ACCESS`/`requireActiveAccount`；`requireAuth` 每次请求校验账号存在且未被限制 |
| `condition` | `condition/service.ts`、`conflict.ts`、`routes.ts` | 条件集 DRAFT/CONFIRMED 状态机、字段级合并、硬冲突检测、缺失字段计算、确认门禁、当前草稿归组 | `/api/condition`：`GET /`、`PATCH /`、`POST /merge`、`POST /confirm` | 依赖 `content` 景点目录、`planning/store` 当前旅行；`conflict.ts` 本身只依赖共享类型 |
| `content` | `content/service.ts`、`routes.ts` | 景点目录、讲解文本/音频 URL、公开参考坐标标注 | `/api/attractions`、`/api/attractions/:id`、`/api/guides`、`/api/guides/:attractionId` | 只读自有 `ATTRACTION`、`GUIDE_CONTENT`；不调用地图供应商 |
| `dialog` | `dialog/service.ts`、`extractor.ts`、`rules-engine.ts`、`intent-edits.ts`、`slot-filling.ts`、`routes.ts` | 自然语言条件抽取、模型/规则融合、地点增删语义、冲突/缺失追问、对话消息持久化 | `/api/dialog`：`POST /message`、`POST /field` | 依赖 `content`、`condition`、`model`、`planning`；路由加认证、30/min 限流、单账号单并发操作锁 |
| `experience` | `experience/service.ts`、`access.ts`、`media.ts`、`routes.ts` | 发现精选、收藏、结构化应用；社区帖子/评论/赞/举报；图片净化与受控访问；管理员审核、举报处置、限号、审计 | `/api/discover`、`/api/community`、`/api/admin` | 依赖 `auth` 中间件、`content`、`condition`、`USER` 及 11 张 experience 表；后台每次请求 `assertAdmin` |
| `map` | `provider.ts`、`index.ts`、`local.ts`、`amap.ts`、`route-query.ts`、`poi-geometry.ts`、`along-route-service.ts`、`routes.ts` | `MapProvider` 抽象、路线/地理编码/POI/沿途 POI、在线高德与本地估算双路、降级原因、路线候选缓存、沿途上下文 | `/api/map`：`GET /status`、`POST /route`、`POST /along-route-poi`、`POST /geocode`、`POST /poi` | 上层只依赖 `MapProvider`；`LocalMapProvider` 读自有 `ATTRACTION`；`AmapMapProvider` 内含本地兜底；不反向依赖 planner |
| `model` | `adapter.ts`、`status.ts` | OpenAI 兼容 `/chat/completions`、模型降级链、进程内熔断、JSON 条件抽取、可用性诊断 | 无独立路由；状态经 `/api/health` 暴露 | 叶子模块；只依赖配置、共享校验/类型、logger |
| `planner` | `service.ts`、`candidate.ts`、`order.ts`、`explain.ts`、`receipt.ts`、`route-selection.ts`、`waypoint-*.ts`、`deadline.ts`、`routes.ts` | 已确认条件生成、有界候选排序/回溯、独立校验、解释/汇总/调整建议、重算预览、采用/撤销、签名凭证、三模式途经建议 | `/api/plan`：`POST /generate`、`/recompute`、`/waypoint-suggestions`、`/adopt`、`/undo` | 依赖 `condition`、`content`、`map`、`validator`、`planning`、SQLite 凭证表；`Cache-Control: no-store`、认证、20/min、单账号单并发 |
| `planning` | `service.ts`、`store.ts`、`routes.ts` | 当前旅行/草稿、`JOURNEY_GROUP`/`PLANNING_DRAFT`/`PLANNING_MESSAGE`、新旅行原子切换、对话消息追加、已保存旅行分组 | `/api/planning`：`GET /draft`、`POST /new`；`/api/journeys`：`GET /` | 依赖 `condition`；`journeys` 路由复用 `tripplan/listJourneys`；新草稿 CAS 校验 `expectedPrefId` |
| `tripplan` | `service.ts`、`routes.ts` | 版本保存/读取/列表、保存前独立校验、幂等内容哈希、乐观锁、旅行归组、在线路线刷新、选择仅存/离线快照 | `/api/trips`：`POST /save`、`GET /latest`、`GET /`、`GET /:id`、`POST /:id/along-route-refresh-intent` | 依赖 `condition`、`content`、`map`、`planner/order+explain+receipt`、`validator`、`auth`、`planning`；读取接口 `no-store` |
| `validator` | `service.ts` | 对完整行程做独立硬约束/不确定性校验，不接受 planner 中间态；计算时长、费用、步行、必去/不去等指标 | 无独立路由；被 planner/tripplan 调用 | 叶子模块；仅依赖共享类型、`route-stops`；不依赖 planner/map/provider |

**模块依赖注意（画图时保留真实边界）：**

- `auth` 与 `experience` 在访问控制上互相引用模块文件：`auth/service.ts`、`middleware.ts` 调 `experience/access.ts`，`experience/routes.ts` 用 `auth/middleware.ts`。这是当前真实结构，不应画成完全单向无环。
- `planning/routes.ts` 为 `/api/journeys` 调 `tripplan/listJourneys`，因此 `planning -> tripplan` 存在一条读取依赖；`tripplan` 又依赖 `planning/store`，形成局部双向边界。
- `planner -> validator`，但 `validator` 不反向依赖 `planner`；`zod`/共享类型使 `validator` 保持叶模块。
- `map` 不认识 planner；planner/tripplan 通过 `MapProvider` 接口注入/调用地图能力。

### 1.3 后端 HTTP API 精确清单

以下路径均为实际 `app.use` 挂载后的完整路径。

| 方法 | 完整路径 | 鉴权/限流 | 真实处理入口 |
| --- | --- | --- | --- |
| GET | `/api/health` | 公开 | `app.ts` 内联；报告实际 `mapProvider.kind`、`modelAvailable`、模型链、熔断快照、版本 `0.5.0` |
| POST | `/api/auth/register` | 公开；`AUTH_RATE_MAX` 默认 30/min | `register` |
| POST | `/api/auth/login` | 公开；同上 | `login` |
| GET | `/api/auth/me` | `requireAuth` | `getUserById` |
| GET | `/api/condition` | `requireAuth` | `buildView(getPreference)` |
| PATCH | `/api/condition` | `requireAuth` | `updatePreference` |
| POST | `/api/condition/merge` | `requireAuth` | `mergeField` |
| POST | `/api/condition/confirm` | `requireAuth` | `confirmPreference` |
| GET | `/api/attractions` | 公开 | `listAttractions` |
| GET | `/api/attractions/:id` | 公开 | `getAttraction` |
| GET | `/api/guides?attractionId=` | 公开 | `listGuides` |
| GET | `/api/guides/:attractionId` | 公开 | `getGuide` |
| POST | `/api/dialog/message` | `requireAuth` + 30/min + 单并发 | `handleMessage` |
| POST | `/api/dialog/field` | `requireAuth` + 30/min + 单并发 | `applyFieldEdit` |
| POST | `/api/plan/generate` | `requireAuth` + 20/min + 单并发；`no-store` | `generateItinerary`，附 `alongRouteContext` |
| POST | `/api/plan/recompute` | 同上 | `recomputeItinerary`，仅预览，不改条件 |
| POST | `/api/plan/waypoint-suggestions` | 同上 | `waypointSuggestions` |
| POST | `/api/plan/adopt` | 同上 | `adoptItinerary`，提交条件并返回 undo token |
| POST | `/api/plan/undo` | 同上 | `undoRecomputeItinerary` |
| POST | `/api/trips/save` | `requireAuth` + 单并发；`no-store` | `saveTrip` |
| GET | `/api/trips/latest` | `requireAuth`、30/min；可选 `refreshRoute=true` | `getLatestTrip` / `refreshTripRoutes` |
| GET | `/api/trips` | `requireAuth` | `listTrips` |
| GET | `/api/trips/:id` | `requireAuth`、30/min；可选 `refreshRoute=true` | `getTripById` / `refreshTripRoutes` |
| POST | `/api/trips/:id/along-route-refresh-intent` | `requireAuth`、30/min | `prepareVersionRefresh` |
| GET | `/api/planning/draft` | `requireAuth` | `getPlanningDraft` |
| POST | `/api/planning/new` | `requireAuth` + 单并发 | `newPlanningDraft` |
| GET | `/api/journeys` | `requireAuth` | `listJourneys` |
| GET | `/api/map/status` | 公开；`no-store` | Provider 状态/缓存 |
| POST | `/api/map/route` | `requireAuth`、60/min | `queryRouteWithBudget` |
| POST | `/api/map/along-route-poi` | `requireAuth`、60/min | `queryAlongRoutePois` |
| POST | `/api/map/geocode` | `requireAuth`、60/min + 单并发 | `mapProvider.geocode` |
| POST | `/api/map/poi` | `requireAuth`、60/min + 单并发 | `searchPoiWithStatus` |
| GET | `/api/discover` | 可选认证 | `listArticles` |
| GET | `/api/discover/:id` | 可选认证 | `articleDto(articleRow(...))` |
| PUT | `/api/discover/:id/favorite` | `requireAuth` | `setFavorite(...,'ARTICLE',...)` |
| POST | `/api/discover/:id/apply` | `requireAuth` + 单并发 | `applyArticle` |
| GET | `/api/community/me` | `requireAuth` | `accountAccess` + 帖子/收藏计数 |
| POST | `/api/community/media` | `requireAuth`、30/min、独立 6 MiB JSON 解析 | `uploadMedia` |
| GET | `/api/community/media/:id` | 可选认证 | `readableMedia`，`private,no-store` |
| DELETE | `/api/community/media/:id` | `requireAuth` | `deleteMedia` |
| GET | `/api/community/posts` | 可选认证 | `listPosts` |
| POST | `/api/community/posts` | `requireAuth`、20/min | `savePost` |
| GET | `/api/community/posts/:id` | 可选认证 | `postDto(postRow(...))` |
| PATCH | `/api/community/posts/:id` | `requireAuth` | `savePost(...,id,...)`，重新进入待审 |
| DELETE | `/api/community/posts/:id` | `requireAuth` | `deletePost`（软删除） |
| PUT | `/api/community/posts/:id/like` | `requireAuth` | `setLike` |
| PUT | `/api/community/posts/:id/favorite` | `requireAuth` | `setFavorite(...,'POST',...)` |
| GET | `/api/community/posts/:id/comments` | 可选认证 | `listComments` |
| POST | `/api/community/posts/:id/comments` | `requireAuth`、60/min | `createComment` |
| PATCH | `/api/community/comments/:id` | `requireAuth` | `editComment` |
| DELETE | `/api/community/comments/:id` | `requireAuth` | `editComment(...,body=undefined)` 软删除 |
| POST | `/api/community/reports` | `requireAuth`、30/min | `reportContent` |
| GET | `/api/admin/overview` | `requireAuth` + 每请求 `assertAdmin` | `overview` |
| GET/POST | `/api/admin/discover` | 同上 | `listArticles(...,manage=true)` / `saveArticle` |
| PATCH | `/api/admin/discover/:id` | 同上 | `saveArticle` + `expectedVersion` |
| GET | `/api/admin/posts`、`/api/admin/posts/:id` | 同上 | 管理视图 |
| PATCH | `/api/admin/posts/:id` | 同上 | `moderate('POST',...)` + `expectedUpdatedAt` CAS |
| GET | `/api/admin/comments` | 同上 | 管理评论列表 |
| PATCH | `/api/admin/comments/:id` | 同上 | `moderate('COMMENT',...)` + `expectedUpdatedAt` CAS |
| GET | `/api/admin/reports` | 同上 | `listReports` |
| PATCH | `/api/admin/reports/:id` | 同上 | `resolveReport` |
| GET | `/api/admin/users` | 同上 | `listUsers` |
| PATCH | `/api/admin/users/:id` | 同上 | `restrictUser`，不能限制自己或管理员 |

### 1.4 Web 端职责与核心文件

| 责任域 | 真实文件 | 事实 |
| --- | --- | --- |
| 路由/五入口 | `src/App.tsx`、`src/components/MainLayout.tsx` | `/discover`、`/community`、`/plan`、`/trips`、`/me`，受保护 `/admin`；根路径重定向到 `/discover`；桌面顶部导航、窄屏底部导航 |
| 全局状态/工作流 | `src/state/AppContext.tsx` | 登录会话、条件/对话/行程、比较采用撤销保存、发现应用、社区/旅行读取、会话 epoch/代次防迟到响应；核心方法含 `sendMessage`、`confirmCondition`、`generate`、`recompute`、`adoptAdjustment`、`undoRecompute`、`persistTrip`、`applyEditorial`、`startNewJourney` |
| REST 封装 | `src/api/client.ts`、`endpoints.ts`、`content.ts`、`types.ts` | 统一 `{code,data,message}` 解包、Bearer 注入、120 s 超时、业务码映射、取消信号 |
| 规划工作台 | `features/plan/PlanPage.tsx`、`features/dialog/DialogPanel.tsx`、`features/condition/*`、`features/itinerary/*`、`features/map/*` | 对话、条件卡、路线点编辑、地图、时间轴、校验提示、方案比较、途经建议 |
| 行程 | `features/trips/TripsPage.tsx`、`TripShareDialog.tsx`、`features/itinerary/*` | 版本列表/详情、线上参考与保存基准分离、主动选择地点分享 |
| 发现/社区/管理 | `features/discover/*`、`features/community/*`、`features/admin/*` | 精选筛选/收藏/结构化应用；图文/问答/评论/举报；管理员文章、审核、举报、限号 |
| 外观/持久化 | `styles/ProductPreferences.tsx`、`api/client.ts`、`features/dialog/DialogPanel.tsx`、`features/community/CommunityPage.tsx` | 主题/字号 localStorage；token `askway.token`；对话草稿与会话草稿 sessionStorage |

Web 真实入口文件：`dev/askway-web/src/main.tsx`，构建产物目录 `dist/`。Web 端不存 SQLite。

### 1.5 Windows Desktop 端职责与核心文件

| 组件/文件 | 真实职责 |
| --- | --- |
| `src/main.cjs` | Electron 主进程；`app.requestSingleInstanceLock()`；数据目录 `%APPDATA%/AskWayDesktop`（可被绝对路径 `ASKWAY_DESKTOP_DATA_DIR` 覆盖）；创建 `sessions/temp/logs/crashes`；读取/原子写入 `connection.json`；主产品窗口、连接设置窗口、IPC、外链确认、地理权限确认、按服务 partition |
| `src/connection.cjs` | `normalizeServiceUrl(input)`、`servicePartition(input)`、`checkService(input)`、`createLocalProxy({webRoot,serviceUrl,onError})`；本地代理 `start/close/setService`；127.0.0.1 随机端口；秘密 cookie；静态资源 + `/api` 转发 |
| `src/preload.cjs` | 暴露 `window.askwayDesktop.info/checkService/openConnectionSettings`；设置页额外暴露 `window.askwayConnection.connect` |
| `src/settings.html/js/css` | 连接服务电脑 UI；只接受 http/https 根地址；检查 `/api/health` 后保存 |
| `resources/icon.ico`、`resources/installer.nsh`、`package.json` | Windows A 图标、NSIS 扩展、x64 NSIS 安装包；`deleteAppDataOnUninstall=false` |

关键边界：

- `BrowserWindow` 均 `contextIsolation:true`、`nodeIntegration:false`、`sandbox:true`；产品窗口 partition 由服务 URL SHA-256 前 32 位组成，隔离不同服务电脑的登录缓存。
- 设置/连接地址仅保留 `origin`，拒绝账号、路径、查询、片段、`0.0.0.0`、`[::]`、末尾点；端口可任意合法值。
- 本地代理为产品页设置 `askway-desktop=<32 bytes hex>`、HttpOnly、SameSite=Strict；所有 `/api/*` 请求必须带该本地 cookie，防跨站直接调用；转发时剥离 `cookie/origin/referer` 等 hop headers。
- `serviceUrl` 未配置时只开连接页；已配置时先启动本地代理再加载产品页。服务切换时先持久化新地址，再销毁旧窗口、切换代理目标并重新打开；写盘失败保持原服务窗口。
- 桌面客户端没有独立 SQLite/业务数据库；登录 token 在产品页 localStorage，业务状态仍由服务端保存。

### 1.6 Android 端职责与核心文件

| 责任域 | 真实文件/类 | 事实 |
| --- | --- | --- |
| 应用/导航 | `AskWayApp.kt`、`MainActivity.kt`、`res/navigation/*` | 原生五入口：发现、社区、问途、行程、我的；`MainActivity` 含行程列表/详情切换与分享入口 |
| 会话/网络 | `data/AppPrefs.kt`、`ApiClient.kt`、`AskWayApi.kt`、`PlanningApi.kt`、`JourneyApi.kt`、`MapApi.kt`、`VersionRefreshApi.kt`、`WaypointSuggestionApi.kt` | 会话绑定服务 origin + userId；Retrofit 请求不可跨账号/服务器；Bearer 注入；无重定向 |
| 认证/设置 | `account/AccountFragment.kt`、`data/SessionScope.kt` | 注册/登录/续登录、服务地址检查保存、主题/字号/沿途提醒、缓存统计、退出 |
| 规划 | `planning/PlanningFragment.kt`、`PlanningRepository.kt`、`PlanningState.kt`、`PlanningSession.kt`、`RouteStopEditState.kt`、`RouteStopEditorDialog.kt`、`WaypointSuggestionState.kt` | 条件卡、对话、路线点编辑、三种途经模式、比较采用撤销、保存/下载离线资料 |
| 行程执行 | `trip/TripDetailFragment.kt`、`TripRepository.kt`、`TripSession.kt`、`TripModels.kt`、`ActivityAdapter.kt`、`ExecutionRefresh.kt`、`JourneyGrouping.kt` | 读取版本、展示当前/下一站、标记到达/完成、导航、在线刷新、保存基准与在线参考分离 |
| 地图/定位 | `map/RouteMapHost.kt`、`AmapViewWrapper.kt`、`SimpleMapView.kt`、`map/*Gate*`、`location/*` | 高德优先、自绘降级；前台定位；显示门 30 s 新鲜度，精确设点要求精确定位权限且 `<=50 m`；地图/定位权限失败仍可手动操作 |
| 到点讲解/音频 | `guide/TriggerEngine.kt`、`GuideLocationConsumer.kt`、`AudioPlayer.kt`、`PlaybackSequence.kt`、`AlongRouteReminder*` | 距离半径 + 连续 3 次 + 10 min 冷却；音频哈希校验预置 MP3，缺失时 TTS；到点/手动播放；沿途 POI 轻提醒 |
| 发现/社区 | `content/DiscoverFragment.kt`、`CommunityFragment.kt`、`ContentApi.kt`、`ContentDraftSession.kt`、`ContentDraftState.kt`、`ContentModels.kt` | 发现筛选/收藏/预览编辑/明确应用；社区帖子/评论/举报/图片；草稿进程重建恢复 |
| 本地存储 | `data/local/AppDatabase.kt`、`ProgressEntity.kt`、`ProgressDao.kt`、`ProgressRepository.kt`、`TripCacheRepository.kt`、`RoomTripCacheStore.kt`、`OwnedSnapshotCodec.kt`、`LocalSchemaMigration.kt` | Room v3，3 张表；按 `scopeKey` 隔离服务器+账号；进度逐版本保留 |

---

## 2. 服务端 SQLite 数据库设计

### 2.1 建表来源与拓扑

- 核心 DDL：`dev/askway-server/src/db/schema.sql`，13 张表。启动时执行，`CREATE TABLE IF NOT EXISTS` 幂等。
- 体验域 DDL：`dev/askway-server/src/db/experience-migration.ts`，11 张表；同时种入 3 篇 `PUBLISHED` 珠海精选（仅在引用景点存在时插入，`INSERT OR IGNORE` 不覆盖编辑修改）。
- 追加列/数据迁移：`dev/askway-server/src/db/index.ts`、`planning-migration.ts`、`public-coordinates.ts`。记录在 `DATA_MIGRATION` 的迁移 ID：
  - `route-stops-2026-11-05-v1`
  - `public-reference-coordinates-2026-10`
  - `planning-journeys-v1`
  - `product-experience-2026-11-29-v1`
- 默认 DB 文件：`dev/askway-server/data/askway.db`；媒体目录：`dev/askway-server/data/media`；SQLite 连接设置：`journal_mode=WAL`、`foreign_keys=ON`、`synchronous=NORMAL`、`user_version=4`。

### 2.2 24 张表清单（报告表 3-1 可直接据此生成）

| # | 域 | 表名 | 作用一句话 | 主要外键/关联 |
| --- | --- | --- | --- | --- |
| 1 | 核心 | `USER` | 账号、口令哈希/盐、昵称 | 被多数业务表引用 |
| 2 | 核心 | `PREFERENCE` | 当前/历史条件集，JSON 保存路线点、状态、缺失项 | `user_id -> USER` |
| 3 | 核心 | `JOURNEY_GROUP` | 一次旅行分组，绑定当前条件集 | `user_id -> USER`、`pref_id -> PREFERENCE` |
| 4 | 核心 | `PLANNING_DRAFT` | 用户当前草稿只指向一个旅行分组 | `user_id -> USER`、`journey_id -> JOURNEY_GROUP` |
| 5 | 核心 | `PLANNING_MESSAGE` | 当前草稿的用户/助手对话文本 | 三列分别指向 `USER/JOURNEY_GROUP/PREFERENCE` |
| 6 | 核心 | `ATTRACTION` | 自有景点目录、开放/费用/核验/来源等事实 | 被 `GUIDE_CONTENT`、`TRIP_ACTIVITY` 引用 |
| 7 | 核心 | `GUIDE_CONTENT` | 景点讲解文本、音频 URL、触发半径 | `attraction_id -> ATTRACTION` |
| 8 | 核心 | `TRIP_VERSION` | 不可变行程版本与已确认条件/自有快照 | `user_id -> USER`、`journey_id -> JOURNEY_GROUP` |
| 9 | 核心 | `TRIP_ACTIVITY` | 版本内有序活动项/计划时间/交通耗时 | `version_id -> TRIP_VERSION`、`attraction_id -> ATTRACTION` |
| 10 | 核心 | `PLAN_ADOPTION` | 调整采用凭证重放，只存前后条件快照 | `user_id -> USER` |
| 11 | 核心 | `PLAN_UNDO` | 撤销凭证重放，只存前后条件快照 | `user_id -> USER` |
| 12 | 核心 | `TRIP_SAVE_RECEIPT` | 保存幂等回执，只存版本/条件键 | `user_id -> USER`、`version_id -> TRIP_VERSION` |
| 13 | 核心 | `DATA_MIGRATION` | 已执行迁移登记 | 无业务 FK |
| 14 | 体验 | `ACCOUNT_ACCESS` | 角色（USER/ADMIN）与账号限制 | `user_id -> USER` 1:1 |
| 15 | 体验 | `DISCOVER_ARTICLE` | 编辑精选文章、路线点 JSON、来源、状态/版本 | 逻辑引用 `ATTRACTION`（JSON stops） |
| 16 | 体验 | `CONTENT_FAVORITE` | 对文章或帖子的账号收藏 | `user_id -> USER`；目标逻辑关联 |
| 17 | 体验 | `COMMUNITY_POST` | 游记/问答帖子、审核状态、幂等发布号 | `user_id -> USER` |
| 18 | 体验 | `COMMUNITY_COMMENT` | 帖子评论/回复、审核状态 | `post_id -> POST`、`user_id -> USER`、`parent_id -> 自身` |
| 19 | 体验 | `COMMUNITY_LIKE` | 帖子点赞（用户+帖子联合主键） | `user_id -> USER`、`post_id -> POST` |
| 20 | 体验 | `COMMUNITY_MEDIA` | 净化后图片的元数据/磁盘文件名 | `user_id -> USER` |
| 21 | 体验 | `COMMUNITY_POST_MEDIA` | 帖子与图片多对多及顺序 | `post_id -> POST`、`media_id -> MEDIA` |
| 22 | 体验 | `COMMUNITY_REPORT` | 对帖子/评论的举报与处置结果 | `user_id -> USER`；目标逻辑关联 |
| 23 | 体验 | `CONTENT_AUDIT` | 管理员操作审计 | `actor_id -> USER` |
| 24 | 体验 | `DISCOVER_APPLICATION` | 精选应用幂等记录（请求哈希+结果） | `user_id -> USER` |

### 2.3 核心规划与行程域 13 表逐字段

说明：SQLite 仅做类型亲和性校验；未写 `NOT NULL` 的字段允许 `NULL`。JSON 字段的实际结构由 TypeScript/Zod 业务层校验。

#### 2.3.1 `USER`

作用：注册账号主表；口令只存 scrypt 哈希和随机盐。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `user_id` | TEXT | PRIMARY KEY | 用户 ID，注册时 `U-<uuid>` |
| `account` | TEXT | NOT NULL, UNIQUE | 登录账号，唯一 |
| `pwd_hash` | TEXT | NOT NULL | scrypt 64 字节派生结果的 hex |
| `pwd_salt` | TEXT | NOT NULL | 16 字节随机盐的 hex |
| `nickname` | TEXT | NOT NULL | 展示昵称 |
| `created_at` | TEXT | NOT NULL | ISO8601 UTC 创建时间 |
| `updated_at` | TEXT | NOT NULL | ISO8601 UTC 更新时间 |

#### 2.3.2 `PREFERENCE`

作用：保存商讨条件；`field_states` 管字段状态，`status` 管整体 DRAFT/CONFIRMED；当前条件由 `PLANNING_DRAFT -> JOURNEY_GROUP.pref_id` 选中。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `pref_id` | TEXT | PRIMARY KEY | 条件集 ID，`P-<uuid>` |
| `user_id` | TEXT | NOT NULL, FK `USER(user_id) ON DELETE CASCADE` | 所属账号 |
| `trip_date` | TEXT | 可空 | 出行日期，`YYYY-MM-DD` |
| `depart_time` | TEXT | 可空 | 出发时刻，`HH:mm` |
| `duration_limit` | INTEGER | 可空 | 可用总时长（分钟） |
| `origin` | TEXT | 可空 | 兼容旧端点的起点名；路线点模式下与首锚点一致 |
| `destination` | TEXT | 可空 | 兼容旧端点的终点名；路线点模式下与末锚点一致 |
| `route_stops` | TEXT | 可空 | JSON `RouteStop[]`：2–7 个有序锚点；NULL 表示旧端点语义 |
| `waypoint_mode` | TEXT | NOT NULL, DEFAULT `'MANUAL'` | `MANUAL/AUTO/MIXED` 途经模式 |
| `budget_scope` | TEXT | 可空 | `PER_PERSON` 或 `PER_GROUP` |
| `budget_amount` | INTEGER | 可空 | 预算金额（元） |
| `party_size` | INTEGER | 可空 | 同行人数 |
| `walk_limit` | INTEGER | 可空 | 步行上限（米） |
| `must_visit` | TEXT | NOT NULL, DEFAULT `'[]'` | JSON 字符串数组，必去景点 ID/不可解析原文由业务处理 |
| `avoid_visit` | TEXT | NOT NULL, DEFAULT `'[]'` | JSON 字符串数组，不去景点 |
| `pet_need` | INTEGER | NOT NULL, DEFAULT `0` | 0/1，是否携宠 |
| `allowed_modes` | TEXT | NOT NULL, DEFAULT `'["WALK","BIKE","BUS"]'` | JSON 允许交通方式，可含 WALK/BIKE/BUS/DRIVE/TAXI |
| `field_notes` | TEXT | NOT NULL, DEFAULT `'{}'` | JSON 字段说明/待确认提示 |
| `unresolved_places` | TEXT | NOT NULL, DEFAULT `'{"mustVisit":[],"avoidVisit":[]}'` | JSON 未能匹配景点库的原始提及 |
| `field_states` | TEXT | NOT NULL, DEFAULT `'{}'` | JSON `{field: MISSING/PENDING/CONFIRMED/CONFLICT}` |
| `status` | TEXT | NOT NULL, DEFAULT `'DRAFT'` | `DRAFT/CONFIRMED` |
| `created_at` | TEXT | NOT NULL | 创建时间 |
| `updated_at` | TEXT | NOT NULL | 每次条件变更单调递增的修订时间 |

索引：`idx_preference_user(user_id)`。

#### 2.3.3 `JOURNEY_GROUP`

作用：把一次旅行、其当前条件集和后续版本归组；标题由日期/起终点自动更新。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `journey_id` | TEXT | PRIMARY KEY | 旅行分组 ID，`J-<uuid>`；迁移历史组为 `J-history-<userId>`/`J-initial-<userId>` |
| `user_id` | TEXT | NOT NULL, FK `USER(user_id) ON DELETE CASCADE` | 所属账号 |
| `pref_id` | TEXT | UNIQUE, FK `PREFERENCE(pref_id) ON DELETE SET NULL` | 当前条件集；可为空 |
| `title` | TEXT | NOT NULL | 旅行标题，如 `2026-12-02 珠海渔女至城市阳台旅行` |
| `created_at` | TEXT | NOT NULL | 创建时间 |
| `updated_at` | TEXT | NOT NULL | 更新时间 |

索引：`idx_journey_group_user(user_id)`。

#### 2.3.4 `PLANNING_DRAFT`

作用：每个用户只有一条当前草稿指向；新旅行通过更新该指针切换，不删除历史。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `user_id` | TEXT | PRIMARY KEY, FK `USER(user_id) ON DELETE CASCADE` | 账号；也保证一个账号仅一个当前草稿 |
| `journey_id` | TEXT | NOT NULL, UNIQUE, FK `JOURNEY_GROUP(journey_id) ON DELETE CASCADE` | 当前旅行分组 |

#### 2.3.5 `PLANNING_MESSAGE`

作用：保存当前草稿的对话文本；在线方案、供应商 payload 和签名票据不落该表。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `message_order` | INTEGER | PRIMARY KEY AUTOINCREMENT | 自增消息顺序 |
| `message_id` | TEXT | NOT NULL, UNIQUE | 公开消息 ID，`M-<uuid>` |
| `user_id` | TEXT | NOT NULL, FK `USER(user_id) ON DELETE CASCADE` | 消息所属账号 |
| `journey_id` | TEXT | NOT NULL, FK `JOURNEY_GROUP(journey_id) ON DELETE CASCADE` | 消息所属旅行 |
| `pref_id` | TEXT | NOT NULL, FK `PREFERENCE(pref_id) ON DELETE CASCADE` | 消息捕获的条件修订 |
| `role` | TEXT | NOT NULL, CHECK `IN ('user','assistant')` | 说话角色 |
| `text` | TEXT | NOT NULL | 消息文本 |
| `created_at` | TEXT | NOT NULL | 创建时间 |

索引：`idx_planning_message_draft(user_id,journey_id,message_order)`。

#### 2.3.6 `ATTRACTION`

作用：自有景点事实目录；是规划候选、讲解、校验和公开参考坐标的唯一目录来源。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `attraction_id` | TEXT | PRIMARY KEY | 景点 ID，如 `ZS-001` |
| `name` | TEXT | NOT NULL | 景点名 |
| `type` | TEXT | 可空 | 类型标签 |
| `lat` | REAL | NOT NULL | 纬度，系统统一 GCJ-02 |
| `lng` | REAL | NOT NULL | 经度，系统统一 GCJ-02 |
| `coord_system` | TEXT | NOT NULL, DEFAULT `'GCJ02'` | 坐标系统标识 |
| `stay_duration_min` | INTEGER | NOT NULL | 默认建议停留（分钟），校验时与服务端事实比对 |
| `open_info` | TEXT | NOT NULL, DEFAULT `'{}'` | JSON 开放信息：`state/text/windows/closedDates` |
| `fee_info` | TEXT | NOT NULL, DEFAULT `'{}'` | JSON 费用：`state/amount/text/scope`；未知不能当免费 |
| `coastline_side` | TEXT | 可空 | 海岸侧别等自有提示 |
| `shade_nearby` | INTEGER | NOT NULL, DEFAULT `0` | 0/1 附近遮阴 |
| `safety_note` | TEXT | NOT NULL, DEFAULT `''` | 安全提示 |
| `bus_reachable` | INTEGER | NOT NULL, DEFAULT `0` | 0/1 巴士可达 |
| `bus_schedule` | TEXT | NOT NULL, DEFAULT `'{}'` | JSON `{known,text}` 班次信息 |
| `verify_status` | TEXT | NOT NULL, DEFAULT `'UNVERIFIED'` | `UNVERIFIED/VERIFIED` |
| `pet_policy` | TEXT | NOT NULL, DEFAULT `'UNKNOWN'` | `ALLOWED/FORBIDDEN/UNKNOWN` |
| `source_refs` | TEXT | NOT NULL, DEFAULT `'[]'` | JSON 来源字符串数组；公开参考坐标附许可/实体 URL |

索引：`idx_attraction_name(name)`。

#### 2.3.7 `GUIDE_CONTENT`

作用：到点讲解内容；一个景点可有多条，单数读取取第一条。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `content_id` | TEXT | PRIMARY KEY | 讲解内容 ID |
| `attraction_id` | TEXT | NOT NULL, FK `ATTRACTION(attraction_id) ON DELETE CASCADE` | 所属景点 |
| `text` | TEXT | NOT NULL | 讲解正文，可作 TTS 兜底 |
| `audio_url` | TEXT | NOT NULL, DEFAULT `''` | 音频 URL，如 `/audio/ZS-002.mp3` |
| `trigger_radius` | INTEGER | NOT NULL, DEFAULT `300` | 到点触发半径（米） |
| `source_refs` | TEXT | NOT NULL, DEFAULT `'[]'` | JSON 来源数组 |

索引：`idx_guide_attraction(attraction_id)`。

#### 2.3.8 `TRIP_VERSION`

作用：保存不可变旅行修订；保存时新建，不原地更新条件快照。实际保存插入 `status='CONFIRMED'`。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `version_id` | TEXT | PRIMARY KEY | 版本 ID，`V-<uuid>` |
| `user_id` | TEXT | NOT NULL, FK `USER(user_id) ON DELETE CASCADE` | 所属账号 |
| `journey_id` | TEXT | 可空, FK `JOURNEY_GROUP(journey_id)`（默认删除行为） | 旅行分组；迁移前历史版本可空 |
| `version_no` | INTEGER | NOT NULL | 账号全局递增版本号 V1、V2… |
| `status` | TEXT | NOT NULL, DEFAULT `'DRAFT'` | `DRAFT/CONFIRMED/READ`；当前保存写 CONFIRMED |
| `summary` | TEXT | NOT NULL, DEFAULT `'{}'` | JSON 汇总（时长、费用、步行、点数、快照种类等） |
| `confirmed_pref_snapshot` | TEXT | NOT NULL, DEFAULT `'{}'` | 保存时的条件 JSON 快照 |
| `journey_snapshot` | TEXT | NOT NULL, DEFAULT `'{}'` | 自有数据估算/用户选择/校验/警告 JSON；不存供应商路线几何 |
| `created_at` | TEXT | NOT NULL | 创建时间 |
| `updated_at` | TEXT | NOT NULL | 更新时间 |

索引：`idx_tripversion_user(user_id,version_no)`；`idx_tripversion_journey(user_id,journey_id,version_no)`。

#### 2.3.9 `TRIP_ACTIVITY`

作用：版本的规范化活动序列；读详情时与 `ATTRACTION` 左连接补充名称/坐标。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `activity_id` | TEXT | PRIMARY KEY | 活动 ID，`A-<uuid>` |
| `version_id` | TEXT | NOT NULL, FK `TRIP_VERSION(version_id) ON DELETE CASCADE` | 所属版本 |
| `seq` | INTEGER | NOT NULL | 从 1 开始的连续序号 |
| `attraction_id` | TEXT | NOT NULL, FK `ATTRACTION(attraction_id)` | 目录景点 |
| `planned_arrive` | TEXT | 可空 | 计划到达 ISO8601 |
| `planned_leave` | TEXT | 可空 | 计划离开 ISO8601 |
| `stay_duration_min` | INTEGER | NOT NULL | 停留分钟 |
| `est_fee` | INTEGER | NOT NULL, DEFAULT `0` | 预估费用（元） |
| `leg_route_time` | INTEGER | NOT NULL, DEFAULT `0` | 上一站到本站耗时（秒） |
| `leg_mode` | TEXT | NOT NULL, DEFAULT `'WALK'` | `WALK/BIKE/BUS/DRIVE/TAXI` |
| `reason` | TEXT | NOT NULL, DEFAULT `''` | 入选/取舍理由 |

索引：`idx_activity_version(version_id,seq)`。

#### 2.3.10 `PLAN_ADOPTION`

作用：把“采用调整”的签名凭证哈希化重放；只保存本账号前后条件快照，不存方案接收凭证、供应商线路、指标、指令或几何。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `token_id` | TEXT | PRIMARY KEY | 采用 token 的 SHA-256 |
| `user_id` | TEXT | NOT NULL, FK `USER(user_id) ON DELETE CASCADE` | 所属账号 |
| `before_pref` | TEXT | NOT NULL | 采用前条件 JSON |
| `after_pref` | TEXT | NOT NULL | 采用后条件 JSON |
| `issued_at` | INTEGER | NOT NULL | 毫秒时间戳 |
| `expires_at` | INTEGER | NOT NULL | 毫秒过期时间；当前 15 min |

索引：`idx_adoption_expiry(expires_at)`。

#### 2.3.11 `PLAN_UNDO`

作用：撤销重放身份；与采用表同构，单独记录撤销生命周期。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `token_id` | TEXT | PRIMARY KEY | 撤销 token 与基准凭证组合后的 SHA-256 |
| `user_id` | TEXT | NOT NULL, FK `USER(user_id) ON DELETE CASCADE` | 所属账号 |
| `before_pref` | TEXT | NOT NULL | 撤销前条件 JSON |
| `after_pref` | TEXT | NOT NULL | 撤销后条件 JSON |
| `issued_at` | INTEGER | NOT NULL | 毫秒时间戳 |
| `expires_at` | INTEGER | NOT NULL | 毫秒过期时间；当前 15 min |

索引：`idx_undo_expiry(expires_at)`。

#### 2.3.12 `TRIP_SAVE_RECEIPT`

作用：已提交保存的幂等回执；不保存完整方案。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `token_id` | TEXT | PRIMARY KEY | 保存方案/复核 token 的 SHA-256 |
| `user_id` | TEXT | NOT NULL, FK `USER(user_id) ON DELETE CASCADE` | 所属账号 |
| `version_id` | TEXT | NOT NULL, FK `TRIP_VERSION(version_id) ON DELETE CASCADE` | 已提交版本 |
| `condition_key` | TEXT | NOT NULL | 条件规范化哈希，防跨条件重放 |
| `issued_at` | INTEGER | NOT NULL | 毫秒时间戳 |
| `expires_at` | INTEGER | NOT NULL | 毫秒过期时间；当前 15 min |

索引：`idx_save_receipt_expiry(expires_at)`。

#### 2.3.13 `DATA_MIGRATION`

作用：迁移幂等登记。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `migration_id` | TEXT | PRIMARY KEY | 迁移稳定标识 |
| `applied_at` | TEXT | NOT NULL | ISO8601 UTC 执行时间 |

### 2.4 发现、社区与治理域 11 表逐字段

#### 2.4.1 `ACCOUNT_ACCESS`

作用：角色与限制覆盖层；无记录等价于普通、未限制用户。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `user_id` | TEXT | PRIMARY KEY, FK `USER(user_id) ON DELETE CASCADE` | 账号（1:1） |
| `role` | TEXT | NOT NULL, DEFAULT `'USER'`, CHECK `IN ('USER','ADMIN')` | 角色 |
| `restricted` | INTEGER | NOT NULL, DEFAULT `0`, CHECK `IN (0,1)` | 是否限制账号 |
| `restriction_reason` | TEXT | NOT NULL, DEFAULT `''` | 限制原因 |
| `updated_at` | TEXT | NOT NULL | 更新时间 |

管理员由运维脚本 `dev/askway-server/scripts/set-admin.mjs` 设置，不在普通注册流程自动授权。

#### 2.4.2 `DISCOVER_ARTICLE`

作用：编辑精选文章与结构化路线灵感；`stops` 是 JSON，非独立关联表。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `id` | TEXT | PRIMARY KEY | 文章 ID |
| `title` | TEXT | NOT NULL | 标题 |
| `summary` | TEXT | NOT NULL | 摘要 |
| `body` | TEXT | NOT NULL | 正文 |
| `city` | TEXT | NOT NULL | 城市，当前种入“珠海” |
| `theme` | TEXT | NOT NULL | 主题 |
| `tags` | TEXT | NOT NULL | JSON 字符串数组，最多 8 个 |
| `cover_key` | TEXT | NOT NULL | 封面键，枚举 `bay/island/city` |
| `source_refs` | TEXT | NOT NULL | JSON `{label,url}[]`，至少 1 条 HTTP(S) 来源 |
| `stops` | TEXT | NOT NULL | JSON `{attractionId,stayMinutes}[]`，2–7 点，0–1440 分钟 |
| `status` | TEXT | NOT NULL, CHECK `IN ('DRAFT','PUBLISHED','HIDDEN')` | 文章状态 |
| `version` | INTEGER | NOT NULL, DEFAULT `1` | 管理编辑乐观锁版本 |
| `created_at` | TEXT | NOT NULL | 创建时间 |
| `updated_at` | TEXT | NOT NULL | 更新时间 |

#### 2.4.3 `CONTENT_FAVORITE`

作用：文章/帖子收藏；无目标 FK，删除目标后可由业务清理或保留。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `user_id` | TEXT | NOT NULL, FK `USER(user_id) ON DELETE CASCADE` | 收藏账号 |
| `target_type` | TEXT | NOT NULL, CHECK `IN ('ARTICLE','POST')` | 目标类型 |
| `target_id` | TEXT | NOT NULL | 目标 ID（逻辑关联） |
| `created_at` | TEXT | NOT NULL | 收藏时间 |

复合主键：`(user_id,target_type,target_id)`。

#### 2.4.4 `COMMUNITY_POST`

作用：社区图文游记/问答；新建和编辑都回 `PENDING`，审核后公开。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `id` | TEXT | PRIMARY KEY | 帖子 ID，`POST-<uuid>` |
| `user_id` | TEXT | NOT NULL, FK `USER(user_id)` | 作者 |
| `type` | TEXT | NOT NULL, CHECK `IN ('STORY','QUESTION')` | 图文游记/问答 |
| `title` | TEXT | NOT NULL | 标题 |
| `body` | TEXT | NOT NULL | 正文 |
| `topic` | TEXT | NOT NULL | 主题 |
| `attraction_ids` | TEXT | NOT NULL | JSON 关联景点 ID 数组，最多 7 |
| `status` | TEXT | NOT NULL, CHECK `IN ('PENDING','PUBLISHED','REJECTED','HIDDEN','DELETED')` | 审核/生命周期 |
| `moderation_note` | TEXT | NOT NULL, DEFAULT `''` | 审核说明 |
| `client_request_id` | TEXT | 可空 | 客户端幂等号 |
| `created_at` | TEXT | NOT NULL | 创建时间 |
| `updated_at` | TEXT | NOT NULL | 修订时间 |

约束：`UNIQUE(user_id,client_request_id)`；SQLite 允许多行该联合值为 NULL。索引：`idx_community_post_status(status,created_at)`、`idx_community_post_owner(user_id,created_at)`。

#### 2.4.5 `COMMUNITY_COMMENT`

作用：评论/单层回复（`parent_id` 自引用）；同样先审后公开。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `id` | TEXT | PRIMARY KEY | 评论 ID，`COMMENT-<uuid>` |
| `post_id` | TEXT | NOT NULL, FK `COMMUNITY_POST(id)` | 所属帖子 |
| `user_id` | TEXT | NOT NULL, FK `USER(user_id)` | 作者 |
| `parent_id` | TEXT | 可空, FK `COMMUNITY_COMMENT(id)` | 回复目标 |
| `body` | TEXT | NOT NULL | 评论正文 |
| `status` | TEXT | NOT NULL, CHECK `IN ('PENDING','PUBLISHED','REJECTED','HIDDEN','DELETED')` | 审核/生命周期 |
| `moderation_note` | TEXT | NOT NULL, DEFAULT `''` | 审核说明 |
| `created_at` | TEXT | NOT NULL | 创建时间 |
| `updated_at` | TEXT | NOT NULL | 修订时间 |

索引：`idx_comment_post(post_id,created_at)`。

#### 2.4.6 `COMMUNITY_LIKE`

作用：帖子点赞唯一性。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `user_id` | TEXT | NOT NULL, FK `USER(user_id)` | 点赞账号 |
| `post_id` | TEXT | NOT NULL, FK `COMMUNITY_POST(id)` | 被点赞帖子 |
| `created_at` | TEXT | NOT NULL | 点赞时间 |

复合主键：`(user_id,post_id)`。

#### 2.4.7 `COMMUNITY_MEDIA`

作用：净化后图片的元数据；实际文件在 `MEDIA_PATH` 独立目录，文件名由服务端 ID 生成。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `id` | TEXT | PRIMARY KEY | 图片 ID，`MEDIA-<uuid>` |
| `user_id` | TEXT | NOT NULL, FK `USER(user_id)` | 上传者 |
| `filename` | TEXT | NOT NULL | 磁盘文件名 `<id>.<jpg 或 png 或 webp>` |
| `mime_type` | TEXT | NOT NULL | `image/jpeg/image/png/image/webp` |
| `bytes` | INTEGER | NOT NULL | 净化后字节数；单图 ≤4 MiB，单账号累计 ≤100 MiB |
| `created_at` | TEXT | NOT NULL | 上传时间 |

#### 2.4.8 `COMMUNITY_POST_MEDIA`

作用：帖子图片多对多与顺序。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `post_id` | TEXT | NOT NULL, FK `COMMUNITY_POST(id)` | 帖子 |
| `media_id` | TEXT | NOT NULL, FK `COMMUNITY_MEDIA(id)` | 图片 |
| `seq` | INTEGER | NOT NULL | 展示顺序，保存时按数组下标 0 起 |

复合主键：`(post_id,media_id)`。

#### 2.4.9 `COMMUNITY_REPORT`

作用：举报与处置；同一用户对同一目标同时仅保留一条 OPEN 由业务保证。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `id` | TEXT | PRIMARY KEY | 举报 ID，`REPORT-<uuid>` |
| `user_id` | TEXT | NOT NULL, FK `USER(user_id)` | 举报人 |
| `target_type` | TEXT | NOT NULL, CHECK `IN ('POST','COMMENT')` | 举报目标类型 |
| `target_id` | TEXT | NOT NULL | 目标 ID（逻辑关联） |
| `reason` | TEXT | NOT NULL | 原因 |
| `status` | TEXT | NOT NULL, DEFAULT `'OPEN'`, CHECK `IN ('OPEN','RESOLVED')` | 处置状态 |
| `resolution` | TEXT | NOT NULL, DEFAULT `''` | 处置说明 |
| `created_at` | TEXT | NOT NULL | 举报时间 |
| `updated_at` | TEXT | NOT NULL | 更新时间 |

索引：`idx_report_status(status,created_at)`。

#### 2.4.10 `CONTENT_AUDIT`

作用：管理员操作审计流。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `id` | TEXT | PRIMARY KEY | 审计 ID，`AUDIT-<uuid>` |
| `actor_id` | TEXT | NOT NULL, FK `USER(user_id)` | 操作管理员 |
| `action` | TEXT | NOT NULL | 动作，如 `ARTICLE_SAVE`、`POST_MODERATE`、`REPORT_RESOLVE`、`ACCOUNT_RESTRICT` |
| `target_id` | TEXT | NOT NULL | 目标 ID |
| `detail` | TEXT | NOT NULL | 动作详情 JSON |
| `created_at` | TEXT | NOT NULL | 记录时间 |

#### 2.4.11 `DISCOVER_APPLICATION`

作用：精选路线应用幂等：同一客户端请求号只对应同一请求哈希和保存结果。

| 字段 | SQLite 类型 | 约束 | 业务含义 |
| --- | --- | --- | --- |
| `user_id` | TEXT | NOT NULL, FK `USER(user_id)` | 应用账号 |
| `request_id` | TEXT | NOT NULL | 客户端请求号 |
| `request_hash` | TEXT | NOT NULL | 文章/条件/点的 SHA-256 |
| `result` | TEXT | NOT NULL | 成功返回的 `ConditionView` JSON |
| `created_at` | TEXT | NOT NULL | 应用时间 |

复合主键：`(user_id,request_id)`。

### 2.5 外键与实际逻辑关联

**真实 FK：**

- `PREFERENCE.user_id -> USER.user_id`（CASCADE）
- `JOURNEY_GROUP.user_id -> USER.user_id`（CASCADE）；`JOURNEY_GROUP.pref_id -> PREFERENCE.pref_id`（SET NULL）
- `PLANNING_DRAFT.user_id -> USER.user_id`（CASCADE）；`PLANNING_DRAFT.journey_id -> JOURNEY_GROUP.journey_id`（CASCADE）
- `PLANNING_MESSAGE.user_id -> USER`、`journey_id -> JOURNEY_GROUP`、`pref_id -> PREFERENCE`（均 CASCADE）
- `GUIDE_CONTENT.attraction_id -> ATTRACTION`（CASCADE）
- `TRIP_VERSION.user_id -> USER`（CASCADE）；`TRIP_VERSION.journey_id -> JOURNEY_GROUP`（无删除动作，默认 RESTRICT/NO ACTION）
- `TRIP_ACTIVITY.version_id -> TRIP_VERSION`（CASCADE）；`TRIP_ACTIVITY.attraction_id -> ATTRACTION`（无删除动作）
- `PLAN_ADOPTION.user_id -> USER`、`PLAN_UNDO.user_id -> USER`、`TRIP_SAVE_RECEIPT.user_id -> USER`（CASCADE）
- `TRIP_SAVE_RECEIPT.version_id -> TRIP_VERSION`（CASCADE）
- `ACCOUNT_ACCESS.user_id -> USER`（CASCADE）
- `CONTENT_FAVORITE.user_id -> USER`（CASCADE）
- `COMMUNITY_POST.user_id -> USER`（默认删除动作）
- `COMMUNITY_COMMENT.post_id -> COMMUNITY_POST`；`user_id -> USER`；`parent_id -> COMMUNITY_COMMENT`（默认删除动作）
- `COMMUNITY_LIKE.user_id -> USER`、`post_id -> COMMUNITY_POST`
- `COMMUNITY_MEDIA.user_id -> USER`
- `COMMUNITY_POST_MEDIA.post_id -> COMMUNITY_POST`、`media_id -> COMMUNITY_MEDIA`
- `COMMUNITY_REPORT.user_id -> USER`
- `CONTENT_AUDIT.actor_id -> USER`
- `DISCOVER_APPLICATION.user_id -> USER`

**只做逻辑关联、没有 FK 的字段（画 E-R 时可用虚线）：**

- `DISCOVER_ARTICLE.stops` JSON 中的 `attractionId` → `ATTRACTION.attraction_id`
- `CONTENT_FAVORITE.target_id` → `DISCOVER_ARTICLE.id` 或 `COMMUNITY_POST.id`，由 `target_type` 区分
- `COMMUNITY_REPORT.target_id` → `COMMUNITY_POST.id` 或 `COMMUNITY_COMMENT.id`，由 `target_type` 区分
- `TRIP_VERSION.summary.journeyId/journeyTitle` 与 `JOURNEY_GROUP` 的 JSON 冗余展示字段
- `TRIP_ACTIVITY` 中的活动与 `GUIDE_CONTENT` 通过 `attraction_id` 在读取时 join，未建 FK

### 2.6 两张 E-R 图的建议节点与边

#### 图 3-3 核心规划与行程域（13 表）

建议节点：

`USER`、`PREFERENCE`、`JOURNEY_GROUP`、`PLANNING_DRAFT`、`PLANNING_MESSAGE`、`ATTRACTION`、`GUIDE_CONTENT`、`TRIP_VERSION`、`TRIP_ACTIVITY`、`PLAN_ADOPTION`、`PLAN_UNDO`、`TRIP_SAVE_RECEIPT`、`DATA_MIGRATION`。

建议主边：

- `USER 1—N PREFERENCE`；`USER 1—N JOURNEY_GROUP`；`PREFERENCE 0..1—0..1 JOURNEY_GROUP`（`pref_id` UNIQUE）
- `USER 1—1 PLANNING_DRAFT`；`JOURNEY_GROUP 1—1 PLANNING_DRAFT`
- `JOURNEY_GROUP 1—N PLANNING_MESSAGE`；`PREFERENCE 1—N PLANNING_MESSAGE`；`USER 1—N PLANNING_MESSAGE`
- `ATTRACTION 1—N GUIDE_CONTENT`；`ATTRACTION 1—N TRIP_ACTIVITY`
- `USER 1—N TRIP_VERSION`；`JOURNEY_GROUP 1—N TRIP_VERSION`；`TRIP_VERSION 1—N TRIP_ACTIVITY`
- `USER 1—N PLAN_ADOPTION`；`USER 1—N PLAN_UNDO`；`USER 1—N TRIP_SAVE_RECEIPT`；`TRIP_VERSION 1—N TRIP_SAVE_RECEIPT`
- `DATA_MIGRATION` 作为独立技术表，不与业务表连线，可在图右下角标注“迁移登记”。

#### 图 3-4 发现、社区与治理域（11 表）

建议节点：

`ACCOUNT_ACCESS`、`DISCOVER_ARTICLE`、`CONTENT_FAVORITE`、`COMMUNITY_POST`、`COMMUNITY_COMMENT`、`COMMUNITY_LIKE`、`COMMUNITY_MEDIA`、`COMMUNITY_POST_MEDIA`、`COMMUNITY_REPORT`、`CONTENT_AUDIT`、`DISCOVER_APPLICATION`，并复用核心域 `USER` 作为参照节点（不重复计数）。

建议主边：

- `USER 1—0..1 ACCOUNT_ACCESS`
- `USER 1—N CONTENT_FAVORITE`；`CONTENT_FAVORITE N—0..1 DISCOVER_ARTICLE`（逻辑）
- `CONTENT_FAVORITE N—0..1 COMMUNITY_POST`（逻辑，与文章二选一）
- `USER 1—N COMMUNITY_POST`；`COMMUNITY_POST 1—N COMMUNITY_COMMENT`；`COMMUNITY_COMMENT 1—N COMMUNITY_COMMENT`（parent）
- `USER 1—N COMMUNITY_LIKE`；`COMMUNITY_POST 1—N COMMUNITY_LIKE`
- `COMMUNITY_POST N—N COMMUNITY_MEDIA`，通过 `COMMUNITY_POST_MEDIA`，带 `seq`
- `USER 1—N COMMUNITY_REPORT`；`COMMUNITY_REPORT N—0..1 COMMUNITY_POST/COMMENT`（逻辑）
- `USER 1—N CONTENT_AUDIT`；`USER 1—N DISCOVER_APPLICATION`
- `DISCOVER_ARTICLE 1—N DISCOVER_APPLICATION`（逻辑，通过文章 ID 隐含在请求哈希/结果中，可按报告表达为“应用记录”虚线）

### 2.7 Android 本地 Room 与 SharedPreferences

#### 2.7.1 Room `askway_progress.db` v3

`AppDatabase` 声明实体：

```kotlin
@Database(
  entities = [ProgressEntity::class, OwnedSnapshotEntity::class, TripStateEntity::class],
  version = 3,
  exportSchema = false
)
abstract class AppDatabase : RoomDatabase()
```

**表 1：`exec_progress`（`ProgressEntity`）**

复合主键：`(scopeKey, versionId, activityId)`。

| 字段 | Kotlin 类型 | 约束/默认 | 含义 |
| --- | --- | --- | --- |
| `scopeKey` | String | 联合主键 | SHA-256(origin + `\0` + userId) 的 hex；服务器+账号隔离 |
| `versionId` | String | 联合主键 | 后端 V-* 版本 |
| `activityId` | String | 联合主键 | 后端 A-* 活动 |
| `arrived` | Boolean | 默认 `false` | 是否已到达 |
| `played` | Boolean | 默认 `false` | 是否已播放讲解 |
| `playedAt` | Long | 默认 `0L` | 播放毫秒时间 |
| `cooldownUntil` | Long | 默认 `0L` | 该活动冷却截止 |
| `updatedAt` | Long | 默认 `0L` | 更新时间 |
| `completed` | Boolean | `@ColumnInfo(defaultValue="0")`，默认 false | 是否完成 |

DAO：`ProgressDao`，`getByVersion`、`insertIfAbsent`、`setArrived`、`setPlayed`、`setCompleted`、`markArrived`、`markPlayed`、`markCompleted`（后三者为事务）。到点/播放/完成进度按版本保留，切换修订不覆盖另一修订。

**表 2：`owned_snapshots`（`OwnedSnapshotEntity`）**

复合主键：`(scopeKey,versionId)`。

| 字段 | 类型 | 约束 | 含义 |
| --- | --- | --- | --- |
| `scopeKey` | String | 联合主键 | 账号+服务器作用域 |
| `versionId` | String | 联合主键 | 版本 |
| `payload` | String | NOT NULL | `OwnedSnapshotCodec` schema 1–4 的白名单 JSON，不含在线供应商几何/上下文 |

**表 3：`trip_state`（`TripStateEntity`）**

主键：`scopeKey`。

| 字段 | 类型 | 约束 | 含义 |
| --- | --- | --- | --- |
| `scopeKey` | String | PRIMARY KEY | 账号+服务器作用域 |
| `executionVersionId` | String? | 可空 | 当前正在执行的版本 |
| `latestVersionId` | String? | 可空 | 当前列表/最新缓存指向 |

迁移：

- v1→v2：旧进度无可靠归属，迁入不可达保留作用域 `'legacy-unscoped'`；建立 `owned_snapshots`、`trip_state`。
- v2→v3：`exec_progress` 增加 `completed INTEGER NOT NULL DEFAULT 0`。
- `TripCacheRepository` 强制 `snapshot.userId == scope.userId`；同版本活动选择不一致拒绝覆盖；延迟旧读取不能覆盖更新快照。

#### 2.7.2 SharedPreferences `askway_prefs`

| 键 | 类型 | 事实 |
| --- | --- | --- |
| `base_url` | String | 服务根地址，经过 `SessionScope.normalizeOrigin` |
| `user_id` | String | 当前账号 ID |
| `jwt_token` | String | 当前 JWT |
| `account` | String | 当前账号显示名 |
| `session_origin` | String | 签发 token 的服务来源；必须等于当前 `base_url` 才复用 |
| `theme_mode` | String | `SYSTEM/LIGHT/DARK`，默认 SYSTEM |
| `text_scale` | String | `SMALL/STANDARD/LARGE` |
| `along_route_reminders_enabled` | Boolean | 默认 true |
| `online_map_consent` | Boolean | 默认 false，控制高德在线地图 SDK 加载 |
| `last_read_version_no`、`last_read_version_id` | 历史兼容键 | 登录安装新会话时移除 |

会话切换会推进 `RequestGeneration.epoch`、清除旧 token/账号/阅读指针、清空 `TripSession` 和沿途提醒会话；旧请求晚到也不能写入新账号。

#### 2.7.3 Web/Desktop 本地键

- Web：`localStorage['askway.token']`、`askway.appearance`、`askway.font-size`；`sessionStorage['askway.planning.input.<userId>']`、`sessionStorage['askway.community.draft.<userId>']`。
- Desktop：`%APPDATA%/AskWayDesktop/connection.json` 保存 `{serviceUrl,port}`；会话数据在 `sessions/`，日志/崩溃/临时文件分目录；不另建业务表。

---

## 3. 四大核心模块详细设计素材

## 3.1 模块 4.1：账号认证与多端连接

### 3.1.1 真实组件、类/模块和核心方法

#### Server

| 组件/类型 | 真实签名 | 责任 |
| --- | --- | --- |
| `auth/service.ts` | `register(account: string, password: string, nickname: string): Promise<Session>` | 查重、生成 `U-<uuid>`、16 字节随机盐、scrypt 64 字节、插 `USER`、签 JWT |
|  | `login(account: string, password: string): Promise<Session>` | 查 `USER`、恒定时间哈希比较、`requireActiveAccount`、签名返回 |
|  | `verifyToken(token: string): string` | `jwt.verify` HS256，返回 `userId` |
|  | `getUserById(userId: string): User \| null` | 返回公开用户，不含哈希/盐 |
|  | `ensureOwnership(resourceUserId: string, currentUserId: string): void` | 资源归属校验，不同即 1003 |
| `auth/middleware.ts` | `requireAuth(req, res, next): void` | 解析 `Authorization: Bearer`、验 token、`requireActiveAccount`、写 `req.userId` |
|  | `optionalAuth(req, res, next): void` | 有 token 则同上，无/坏 token 不阻断；内容浏览使用 |
| `experience/access.ts` | `accountAccess(userId: string): {role:'USER' \| 'ADMIN'; restricted:boolean; restrictionReason:string}` | 查 `ACCOUNT_ACCESS`；无记录默认 USER/不受限 |
|  | `requireActiveAccount(userId: string): void` | 账号不存在 → 1002；`restricted=1` → 1003 |
|  | `assertAdmin(userId?: string): asserts userId is string` | 必须有登录、账号有效、角色 ADMIN |
| `auth/routes.ts` | `authRouter` | `POST /register`、`POST /login`、`GET /me` |
| `shared/validation.ts` | `registerSchema`、`loginSchema` | 注册/登录请求体校验 |

**关键参数：**

- 口令盐：`randomBytes(16).toString('hex')`；scrypt 输出 64 字节。
- JWT：HS256，默认有效期 `JWT_EXPIRES_IN=604800` 秒（7 天）。
- 生产环境若 `JWT_SECRET` 仍是开发默认值或少于 32 字节，`config.ts` 在启动期直接报错。
- `AUTH_RATE_MAX` 默认 30/min；限流键优先 `req.userId`，否则 IP。
- `ACCOUNT_ACCESS` 不随注册自动插入；管理员通过 `scripts/set-admin.mjs` 设置。

#### Desktop

| 组件/模块 | 真实签名/事实 | 责任 |
| --- | --- | --- |
| `connection.cjs` | `normalizeServiceUrl(input): string` | 只保留 http/https origin；拒绝凭据、路径、查询、片段、`0.0.0.0`、`[::]`、末尾点 |
|  | `servicePartition(input): string` | `'persist:service-' + sha256(normalizedUrl).slice(0,32)` |
|  | `checkService(input): Promise<{ok:boolean;serviceUrl?:string;version?:string;message:string}>` | `GET /api/health`，7 s 超时；要求 `code=0`、`service='askway-server'`、`status='up'` |
|  | `createLocalProxy({webRoot,serviceUrl,onError}): {server,setService,start,close}` | 本地回环代理；随机端口；保护 `/api`；静态站点回退 `index.html` |
| `main.cjs` | `openSettings()`、`openProduct()`、`secureWindow(window,allowedOrigin)`、`trusted(event)`、`saveConfig(value)` | Electron 窗口、IPC 信任边界、原子配置保存、外链确认、地理权限确认 |
|  | IPC `askway:info`、`askway:check`、`askway:settings`、`askway:connect` | 连接配置读、健康检查、打开设置、检查并切换服务 |
| `preload.cjs` | `window.askwayDesktop.info/checkService/openConnectionSettings`；设置页 `window.askwayConnection.connect` | contextBridge 暴露最小 API；不暴露 Node |

**连接流程细节：**

1. 连接页输入地址 → `askway:connect` → `normalizeServiceUrl` → `checkService`。
2. 健康检查失败：不写配置；返回可读消息。
3. 若已有主窗口且服务地址不同：弹出“切换服务会重新打开问途、未保存路线可能丢失、不同服务登录/草稿分别保留”的确认。
4. 确认后先 `saveConfig`（先写 `connection.json.next` 再 rename），磁盘失败保留旧服务和窗口。
5. 销毁旧主窗口 → `localProxy.setService(newUrl)` → `openProduct()`。
6. 产品窗口按服务 partition 隔离；现有 token 在 Web localStorage 中，不跨 partition 自动复用。
7. 本地代理收到 `/api/*`：先验 `askway-desktop` 秘密 cookie；再按目标服务转发；剥离 `cookie/origin/referer` 等；响应剥离 `set-cookie/CORS/location` 等。

#### Android

| 组件/类型 | 真实签名/事实 | 责任 |
| --- | --- | --- |
| `AccountFragment` | `authenticate(register: Boolean)` | 校验账号/密码、推进代次、调用 `TripRepository.login/register`、安装会话、显示提示 |
|  | `render(message: String? = null)` | 账号、缓存、服务地址和按钮状态 |
|  | `readCacheStatus()` | `TripCacheRepository(history)` 读取本机已保存份数 |
|  | `showServerDialog()` | 校验服务根地址；`ApiClient.createService(origin).health()`；成功后才 `prefs.setServer` |
| `AppPrefs` | `session(): SessionContext?` | 返回 `{scope,token,account,epoch}`；origin 必须等于当前 `baseUrl` |
|  | `beginAuthentication(account: String, register: Boolean): Boolean` | 同服务同账号非注册可续登录；否则清旧会话并推进代次 |
|  | `installSession(origin, token, userId, account)` | 校验 origin；写 token/user/account/origin；清阅读指针；清旧 `TripSession` |
|  | `clearSession()` | 推进代次、清 token/账号/scope/阅读指针、清 `TripSession` 和沿途提醒 |
|  | `setServer(raw: String): Boolean` | 规范化 origin；变化时先清会话再保存；地址未变返回 false |
| `SessionScope` | `normalizeOrigin(raw): String`、`of(origin,userId): SessionScope` | 根地址规范化；生成作用域，`key=sha256(origin+"\\0"+userId)` |
| `SessionContinuity` | `canRenew(current,origin,account,register): Boolean` | 仅同 origin 且账号拼写完全一致时允许续登录 |
| `ApiClient` | `createService(origin,token?)`、`createService(session)` 等 | 不可变 origin/token 捕获；Bearer 注入；连接/读取/写入超时；禁止重定向 |
| `TripRepository` | `login(...)`、`register(...)`、`health()` | 认证调用统一转 `ApiResult`；不向 UI 抛网络异常 |

### 3.1.2 推荐类图节点与连线

建议在同一张图中分三组。TypeScript 侧没有 `AuthService` 等 class；节点直接使用真实文件模块名，方法写在节点内：

- **Server**：`auth/routes.ts`（`authRouter`）→ `auth/service.ts`（`register/login/verifyToken/getUserById/ensureOwnership`）；`auth/middleware.ts`（`requireAuth/optionalAuth`）→ `experience/access.ts`（`accountAccess/requireActiveAccount/assertAdmin`）；`auth/routes.ts` / `auth/middleware.ts` → `USER`、`ACCOUNT_ACCESS`。
- **Desktop**：`electron main.cjs`（主进程）→ `connection.json`（配置）→ `LocalProxy`（`createLocalProxy` 返回对象：`normalizeServiceUrl/checkService/setService/start/close`）；`settings window` → `main.cjs`；`product window` ← `LocalProxy` → 远端 AskWay 服务。
- **Android**：`AccountFragment` → `AppPrefs` → `SessionScope`/`SessionContinuity`；`AccountFragment` → `TripRepository` → `ApiClient` → `AskWayApi`；`AccountFragment` → `TripCacheRepository`（缓存计数）。

不要画 `AuthServiceImpl` 之类不存在的类。Server 的 service 是模块文件；若要强调类图，可使用 UML 包/命名空间框。

### 3.1.3 推荐序列图（认证 + 桌面代理）

**场景 A：Android 账号登录**

1. `AccountFragment.authenticate(false)`：读取账号/密码，`requests.advance()`，`prefs.beginAuthentication(account,false)`，捕获 `origin`、`epoch`、`request`。
2. `TripRepository(ApiClient.createService(origin))` → `POST /api/auth/login`。
3. `authRouter` 校验 body → `login`：查 `USER` → `hashPassword(password,salt)` → `timingSafeEqual` → `requireActiveAccount`。
4. `signToken(userId)`（HS256/JWT）→ 返回 `{token,user}`。
5. `AccountFragment` 确认代次/地址/请求仍当前 → `prefs.installSession(origin,token,user.userId,user.account)` → 清密码框、渲染成功。
6. 后续 `ApiClient.createService(session)` 构造 Retrofit；拦截器加 `Authorization: Bearer <token>`；服务端 `requireAuth` 验 token 后每次调 `requireActiveAccount`。
7. 若账号被限制：旧 token 仍能通过签名验证，但 `requireActiveAccount` 返回 1003，前端得到统一业务错误。

**场景 B：Desktop 连接与切换**

1. 设置页读取 `askwayDesktop.info()`，显示当前地址/版本。
2. 用户输入地址 → `askwayConnection.connect(url)` → 主进程 `trusted(event)` 确认来源是设置页。
3. `checkService(url)` → `GET <origin>/api/health`；成功后返回规范化 origin + 版本。
4. 需要切换则确认 → `saveConfig` 原子写 → 销毁旧产品窗口 → `localProxy.setService` → `openProduct`。
5. 产品页 HTML 响应写秘密 cookie；页面加载后所有 `/api` 请求必须带该 cookie，代理去掉本地 cookie 后转发到服务电脑；Web client 注入 Bearer token。
6. 若上游超时/断线，代理返回统一 `{code:5000,data:null,message}` 503；桌面显示可恢复提示，不创建本地业务库。

### 3.1.4 隐私与安全事实

- `USER` 不保存明文口令；`pwd_hash`/`pwd_salt` 不下发。
- 登录/注册响应只含 token 和公开用户；`getUserById` 不返回哈希。
- Android token 只在 `askway_prefs`；桌面 token 在产品页 localStorage；服务端不下发模型/地图 Key。
- Admin 由服务端逐请求 `assertAdmin`，不是前端隐藏按钮即安全。
- Desktop 外链仅 http/https、无凭据、需用户确认；所有窗口禁用 Node/启用 sandbox；`will-attach-webview` 拒绝。

---

## 3.2 模块 4.2：商讨规划、路线编辑与硬约束校验

### 3.2.1 真实组件、类/模块和核心方法

#### Dialog / Model

| 组件/类型 | 真实签名 | 责任 |
| --- | --- | --- |
| `dialog/service.ts` | `handleMessage(userId: string, text: string): Promise<DialogReply>` | 取当前条件/景点；模型+规则抽取；事务内 CAS 条件；地点增删语义；旅行写入对话；返回条件视图/消息/来源/未匹配项 |
|  | `applyFieldEdit(userId: string, field: string, value: unknown): DialogReply` | 条件卡字段级编辑，复用 `mergeField` |
| `dialog/extractor.ts` | `extract(text: string, attractions: Attraction[]): Promise<ExtractResult>` | 先规则抽取；模型可用则 `ModelService.extractWithMeta`；规则覆盖同名字段；失败回规则 |
| `dialog/rules-engine.ts` | `extractByRules(text: string, attractions: Attraction[]): PartialPreferenceFields` | 日期/时间/时长/人数/预算/步行上限/地点/交通方式等规则解析；不臆造未知地点 |
| `dialog/intent-edits.ts` | `applyPlaceIntent(text: string, current: Preference, extracted: ConditionPatch, attractions: Attraction[])` | 按子句顺序处理必去/不去/取消/清空/替换；未匹配原文进入 `unresolvedPlaces` |
| `model/adapter.ts` `ModelService` | `isAvailable(): boolean`、`status()`、`chat(messages): Promise<string>`、`chatWithMeta(messages): Promise<ModelReply>`、`extract(text): Promise<PartialPreferenceFields>`、`extractWithMeta(text): Promise<{fields,modelUsed}>` | OpenAI 兼容调用、模型链、超时、熔断；JSON 严格校验 |
| `model/status.ts` | `getModelStatus()`、`isModelAvailable()` | 仅按 Key/Base URL 判断可用性，不在启动期网络探测 |

模型链事实：

- 链 = `[LLM_MODEL, ...LLM_FALLBACK_MODELS]`，去空、去重、保持顺序。
- 单模型默认超时 30 s；连续失败 3 次进入 5 min 冷却；冷却期跳过，结束后放行探测。
- 全部不可用/失败 → `dialog` 回规则引擎，不阻断对话。
- 抽取输出必须满足 `conditionPatchSchema`（`routeStops`/`waypointMode` 在模型抽取中禁用），模型不能伪造坐标/路线点。

#### Condition

| 函数 | 真实签名/事实 |
| --- | --- |
| `getPreference(userId)` | 优先当前 `PLANNING_DRAFT` 绑定的条件；否则取最近更新；无则创建空条件 |
| `createPreference(userId)` | 新建 `P-*`，初始化 `fieldStates`，不覆盖历史 |
| `mergeField(userId,field,value)` | 字段白名单 `TRACKED_FIELDS`；未知字段 1001 |
| `updatePreference(userId,patch,fieldNotes?,unresolvedPlaces?)` | patch 严格校验；路线点/旧端点互斥；失踪地/冲突重算；持久化；返回视图 |
| `confirmPreference(userId)` | 有冲突 → 2002；有缺失 → 2001；否则 `DRAFT→CONFIRMED` |
| `getConfirmedPreference(userId)` | 规划前再次检查冲突、缺失、状态；不满足拒绝 |
| `detectConflicts(pref)` | 未识别地点、必去/不去交集、必去重复、时长/预算/人数非法等 |
| `buildView(pref)` | `{preference,missing,conflicts}` |

硬字段：`tripDate`、`departTime`、`durationLimit`、`origin`、`destination`、`partySize`。

路线点约束（`shared/route-stops.ts`）：

- `routeStops` 2–7 个；角色必须按顺序为 `ORIGIN`、`WAYPOINT*`、`DESTINATION`；`stopId` 唯一；起终点不能同址；重复坐标+相同停留语义需显式删除。
- `source` 为 `LIBRARY` 时必须携带真实 `attractionId` 且与目录坐标一致；库外点不得携带 `attractionId`。
- `stayMinutes` 0–1440 整数；0 表示仅经过。

#### Planning

| 组件/函数 | 真实签名 | 责任 |
| --- | --- | --- |
| `planning/service.ts` | `getPlanningDraft(userId): PlanningDraft` | 当前条件 + 当前旅行 + 已保存对话；返回 `journeyId/title/condition/messages` |
|  | `newPlanningDraft(userId, expectedPrefId): PlanningDraft` | 事务内 CAS 当前条件；`createPreference` + 新 `JOURNEY_GROUP`，更新 `PLANNING_DRAFT` 指针；历史版本保留 |
| `planning/store.ts` | `currentJourney(userId): CurrentJourney \| undefined` | 查 `PLANNING_DRAFT` 与 `JOURNEY_GROUP` |
|  | `ensureCurrentJourney(userId,prefId): CurrentJourney` | 无当前旅行则创建；有则必须对应同一 `prefId`，否则 4001 |
|  | `titleForPreference(pref)`、`updateJourneyTitle(pref)` | 根据日期/起终点生成标题；历史迁移组不覆盖标题 |
|  | `appendDialogMessages(userId,capturedPrefId,text,replies)` | 必须与当前旅行/条件同事务；逐条插用户和助手消息 |
|  | `readDraftMessages(userId,journeyId,prefId)` | 按 `message_order` 返回当前草稿消息 |
| 路由 | `GET /api/planning/draft`、`POST /api/planning/new`、`GET /api/journeys` | 新旅行 `z.strict` 要求 `expectedPrefId`；`/journeys` 复用 `tripplan/listJourneys` |

`planning` 是商讨状态与版本分组的连接层：条件变化通过 `ensureCurrentJourney` 绑到当前旅行；保存后用同一 `JOURNEY_GROUP` 归组版本；`PLANNING_MESSAGE` 只保存用户/助手文本，不保存在线方案。

#### Planner

| 函数/类 | 真实签名/事实 |
| --- | --- |
| `generateItinerary(userId): Promise<Itinerary>` | 取已确认条件 → `generateFromPreference` → 条件变化则 4001 → `receiptFor` 签 plan receipt |
| `generateFromPreference(pref, options = {})` | 筛选候选、解析起终点、`order` 排序、`validate` 独立校验、解释/警告/汇总/调整；最多 5 s |
| `recomputeItinerary(userId, overrides): Promise<RecomputeResult>` | 读基础 plan receipt；normalize add/remove/replace/route selection；生成预览；不改条件；签 proposal |
| `adoptItinerary(userId,{proposalToken})` | 读 proposal；可选重放 `PLAN_ADOPTION`；事务内提交最多必去/不去/路线点选择并确认；写采用记录；签 undo |
| `undoRecomputeItinerary(userId,{undoToken,...})` | 校验 undo token 与当前方案；恢复条件；写 `PLAN_UNDO`；返回撤销后方案 |
| `waypointSuggestions(userId,basePlanReceipt)` | 独立有界建议；只返回建议，不自动改方案；`WaypointSuggestionStore` 绑定 owner/条件键/planKey/到期 |
| `statusToCode(status)` | OK→0、NO_FEASIBLE→3001、TIMEOUT_WITH_CANDIDATE→3003、TIMEOUT_NO_CANDIDATE→3002 |
| `receipt.ts` | 15 min 凭证（`RECEIPT_LIFETIME_MS=15*60000`）；proposal/undo 记录最多保留 1000 条；保存 receipt 最多 10000 条 |
| `planner/order.ts` | `order(input)`：必去优先、候选按邻近/变体排序、有限回溯、乐观截止；`rebuildJourney(pref,spots,origin,destination,provider,modes,deadline,attractions)` 重建完整活动/路段 |
| `candidate.ts` | `filterCandidates(pref,all)`：硬排除不去/未核验等，规则最终由验证层兜底 |

`generateFromPreference` 顺序：

1. `filterCandidates`。
2. `preferenceStops` 或 `resolveRoutePoint` 解析起终点；路线点模式使用锚点，否则景点库→地理编码。
3. `order`：构建候选路径，调用 `rebuildJourney`/地图 provider 获取路段，校验每个候选，超时 5 s 内取首个完整候选。
4. `validate` 独立重算，不信任 order 中间指标。
5. `buildExplanations`、`buildNoonShadeNotes`、`buildTransportSuggestions`、`buildAdjustments`、`buildSummary`。
6. 状态判定；无解附至少一条调整建议；返回 `receiptFor` 的短期签名方案。

#### Map

`MapProvider` 实际接口：

```ts
interface MapProvider {
  readonly kind: 'local' | 'amap';
  routeTime(from, to, mode, options?): Promise<RouteEstimate>;
  geocode(text, city?, options?): Promise<GeocodeResult | null>;
  poiSearch(keyword, region?, options?): Promise<Poi[]>;
  poiSearchWithStatus?(keyword, region?, options?): Promise<PoiSearchResult>;
  poiAround?(coord, options?): Promise<AroundPoiResult>;
  isOnline(): boolean;
}
```

实现：

- `LocalMapProvider`：Haversine × 绕行系数 × 经验速度；`source='estimate'`，`isOnline()=false`；地名/POI 仅匹配自有景点。
- `AmapMapProvider`：高德 Web 服务；`AmapOptions` 包含 `apiKey/baseUrl`；失败时降级本地估算并带 `fallbackReason/source`。
- `createMapProvider()`：配置 `amap` 但无 `AMAP_WEB_KEY` → local；`MAP_PROVIDER` 非法在 config import 直接失败。
- 沿途 POI：`queryAlongRoutePois`、`AlongRoutePoiService`；结果只存在进程内/短期 context，不落库。

#### Validator

`validate(activities, pref, context?): ValidationResult`：

- 返回 `{passed, violations, uncertainties, verdict, metrics}`。
- `verdict`：有 hard violations → `INFEASIBLE`；无 hard 但有 uncertainty → `ESTIMATED`；否则 `FEASIBLE`。
- `metrics`：`totalMinutes`、`totalFee`、`walkMeters`、`busFee`、`mustVisitMissing`、`avoidVisitHit`。

硬失败示例（均为实际代码码）：

- 路线不完整/端点改动：`ROUTE_INCOMPLETE`、`ROUTE_DISCONNECTED`、`ENDPOINT_CHANGED`、`WAYPOINT_ORDER_INVALID`。
- 必去/不去：`MUST_VISIT_MISSING`、`AVOID_VISIT_HIT`、`MUST_AVOID_OVERLAP`。
- 时间/预算/步行：`TIME_LIMIT_EXCEEDED`、`BUDGET_EXCEEDED`、`WALK_LIMIT_EXCEEDED`、`SINGLE_DAY_EXCEEDED`。
- 可达/交通：`MODE_NOT_ALLOWED`、`BUS_UNREACHABLE`。
- 事实一致性：`ATTRACTION_UNKNOWN`、`STAY_DURATION_INVALID`、`ACTIVITY_LEG_MISMATCH`、`ACTIVITY_TIME_INVALID`、`ROUTE_TIME_INVALID`。
- 开放/携宠：`ATTRACTION_CLOSED`、`OUTSIDE_OPEN_WINDOW`、`PET_FORBIDDEN`。

不确定性示例：`OPEN_INFO_UNKNOWN`、`FEE_UNKNOWN`、`TRANSIT_FARE_UNKNOWN`、`ROUTE_ESTIMATED`、`ATTRACTION_UNVERIFIED`、`PET_POLICY_UNKNOWN`、`COORDINATE_REFERENCE_ONLY`。未知不能当免费/已核验。

公交估算：`BUS_DAY_PASS_FEE = 20` 元/人；只在本地估算巴士段按一日票计一次，并标注不确定性。实际高德票价未知则不计入且提示“不代表免费”。

#### Web

`AppContext` 中与 4.2 直接相关的方法：

- `sendMessage(text)` → `/api/dialog/message`
- `saveField(field,value)` → `/api/dialog/field`
- `saveRouteStops(stops,mode)` → `PATCH /api/condition`
- `confirmCondition()` → `/api/condition/confirm`
- `generate()` → `/api/plan/generate`
- `recompute(overrides)` → `/api/plan/recompute`
- `adoptAdjustment()` → `/api/plan/adopt`
- `undoRecompute()` → `/api/plan/undo`
- `queryWaypointSuggestions()`/`previewWaypointSuggestion()` → `/api/plan/waypoint-suggestions` + recompute
- `applyRouteRepairs()` → 批量 `routeSelections` 重算

### 3.2.2 推荐类图节点与连线

以下除 `ModelService`、`WaypointSuggestionStore`、`LocalMapProvider`、`AmapMapProvider` 外，均为真实文件模块，不应改写成虚构 Impl 类：

- `AppContext.tsx` → `api/endpoints.ts` → `condition`、`dialog`、`plan`、`map`、`trips` HTTP 接口。
- `dialog/service.ts`（`handleMessage/applyFieldEdit`）→ `dialog/extractor.ts`（`extract`）→ `dialog/rules-engine.ts` + `ModelService`。
- `dialog/service.ts` → `condition/service.ts`（`getPreference/updatePreference/mergeField/buildView`）→ `condition/conflict.ts`（`detectConflicts`）。
- `condition/service.ts` → `planning/store.ts`（`ensureCurrentJourney/updateJourneyTitle/appendDialogMessages`）。
- `planner/service.ts`（`generateItinerary/generateFromPreference/recomputeItinerary/adoptItinerary/undoRecomputeItinerary`）→ `planner/candidate.ts`、`planner/order.ts`、`MapProvider`、`validator/service.ts`（`validate`）、`planner/receipt.ts`、`WaypointSuggestionStore`。
- `MapProvider` ◁— `LocalMapProvider`、`AmapMapProvider`；`createMapProvider` 决定实现。
- `validator/service.ts` 是叶节点；不要画它调用 planner（代码相反）。

### 3.2.3 推荐序列图（对话 → 确认 → 生成/调整）

1. Web `sendMessage(text)` → `POST /api/dialog/message`。
2. `dialogRouter`：`requireAuth` → `rateLimit(30)` → `withOperationLimit(userId)` → `handleMessage`。
3. `handleMessage`：`getPreference` → `listAttractions` → `extract`。
4. `extract`：规则引擎先解析；模型可用则 `ModelService.extractWithMeta`；模型结果与规则合并，规则优先；模型失败/无 Key 只用规则。
5. 事务内重新读条件，检查 `prefId + JSON` 未变，否则 4001；`applyPlaceIntent` 按子句处理必去/不去；合并 `allowedModes`；`updatePreference` 重算冲突/字段状态并持久化；`appendDialogMessages` 写 `PLANNING_MESSAGE`。
6. 返回 `preference/fieldStates/missing/conflicts/messages/source/unmatched`；Web 展示回显、未识别地点追问、缺失项追问。
7. `confirmCondition` → `POST /api/condition/confirm`：无冲突、无缺失才 DRAFT→CONFIRMED；否则 2001/2002。
8. `generate` → `POST /api/plan/generate`：`generateItinerary` → 已确认条件 → `generateFromPreference`。
9. `generateFromPreference`：`filterCandidates` → 解析起终点 → `order`（`rebuildJourney`/map provider）→ `validate` → 解释/汇总/调整 → 状态映射 → `receiptFor` 签 `planReceipt`。
10. 成功 `code=0`；无解/超时以 3001/3002/3003 + HTTP 200 返回同一 `Itinerary` 载荷和调整建议。
11. `recompute` → 读 `planReceipt` → 计算 add/remove/replace 或路线选择 → 重建/校验 → 只返回 before/after 预览与 `proposalToken`；不写当前条件。
12. `adopt` → 校验 proposal → 事务提交条件 + `PLAN_ADOPTION` → 返回 `after/planReceipt/undoToken`；`undo` 用 `PLAN_UNDO` 恢复。重复采用/撤销以 token 哈希重放，防丢响应导致重复变更。

### 3.2.4 数据/交互约束

- 路线编辑最多 2–7 个点，5 个中间途经点；0 分钟仅经过；UI 与 Server 都校验。
- `ALLOWED_MODES` 扩展为 5 种；旧数据默认只允许 WALK/BIKE/BUS。
- 规划入口 `Cache-Control: no-store`；模型/网络失败不得伪造成功。
- 推荐只读侧路不阻塞主方案采用/保存；主方案与建议、比较预览的状态分开。
- 调整预览不改变当前条件；只有“采用”才落库；保存/撤销/采用均有不确定操作重试与代次围栏。
- `generate` 期间条件变化返回 4001；`adopt`/`undo`/保存也会重新比对条件/方案键，防止旧页面覆盖新状态。

---

## 3.3 模块 4.3：行程版本管理、跨端同步与现场游览讲解

### 3.3.1 Server 真实组件/方法

| 组件/函数 | 真实签名/事实 |
| --- | --- |
| `tripplan/service.ts` | `saveTrip(userId: string, options: SaveOptions = {}): Promise<SaveResult>` |
|  | `refreshTripRoutes(userId,versionId,{provider?}={}): Promise<TripDetail>` |
|  | `getLatestTrip(userId): TripDetail \| null` |
|  | `getTripById(userId,versionId): TripDetail` |
|  | `listTrips(userId): TripVersion[]` |
|  | `listJourneys(userId): JourneyGroup[]` |
| `SaveOptions` | `{planReceipt?,reviewToken?,activities?,destinationLegMode?,expectedVersionNo?,provider?}` |
| `SaveResult` | `SavedResult`（`{status:'SAVED',versionId,versionNo,created,warnings?,onlineJourney?}`）或 `SaveReview`（`{status:'REVIEW_REQUIRED',refreshedPlan,changes,canSave,reviewToken?}`） |
| `content/service.ts` | `listAttractions()`、`getAttraction(id)`、`listGuides(attractionId?)`、`getGuide(attractionId)` |
| `planning/store.ts` | `currentJourney`、`ensureCurrentJourney`、`updateJourneyTitle`、`appendDialogMessages`、`readDraftMessages` |
| `planner/receipt.ts` | `conditionKey`、`planKey`、`planChanges`、`readPlanReceipt`、`receiptFor`、`signTicket`、`readTicket` |

**版本保存真实关键流程：**

1. `step receiptPreference(userId)`：以当前条件为凭证上下文。
2. `readTicket(planReceipt|reviewToken,...)`：plan 或 reviewed plan；同时给保存专用 5 min review token 场景。
3. 校验客户端 `activities.seq/attractionId/legMode` 与凭证内方案一致；`destinationLegMode` 必须等于凭证末段。
4. token SHA-256 → `committedSave` 查 `TRIP_SAVE_RECEIPT`；已提交且版本仍是当前最新 → 直接返回同一版本，`created=false`。
5. 非复核：
   - `rebuildSubmittedJourney` 以服务端自有目录重建起点/终点与完整活动/路段，客户端仅提供顺序/选择；
   - 可能调用在线 provider 重查路线；
   - `onlineView` 做完整 `validate`。
6. 若路线/时间/费用与展示方案不一致，或校验失败：
   - 返回 `REVIEW_REQUIRED` + `refreshedPlan` + `changes`；
   - 通过校验时附 5 min `reviewToken`；
   - 不写 `TRIP_VERSION`。
7. 复核请求带 `reviewToken` 重新校验；条件/景点资料变化 → 4001。
8. 事务：
   - `ensureCurrentJourney`；
   - `contentHash`（seq+attraction+legMode+终点模式+已确认条件，忽略时间抖动）；
   - 与同旅行最新版本内容相同 → 幂等返回既有版本；
   - `expectedVersionNo` 不匹配 → 4001；
   - 新版本号 = 账号当前最大 `version_no + 1`；
   - 插 `TRIP_VERSION`（`status='CONFIRMED'`）与 `TRIP_ACTIVITY`；
   - `rememberSave` 写 `TRIP_SAVE_RECEIPT`，最多保留 10000 条。
9. `summary` 记录 `journeyId/journeyTitle/totalMinutes/totalFee/walkMeters/spotCount/travelModes/feeComplete/timeZone/routeSnapshotKind/onlineRefreshRequired`；`journey_snapshot` 只存自有估算和用户已确认事实；不存高德几何/供应商字段。
10. 若在线段存在，另存一份自有估算轨；失败则 `ownedSelectionOnly` 仅保留选择、顺序、停留，交通信息标待查询，不伪造路线。

**跨端读取：**

- Web/Android 登录同 origin + 同 userId，`GET /api/trips/latest` 或 `GET /api/trips/:id` 读同一版本。
- `refreshRoute=true` 时服务端以保存的不可变选择重新查在线路线，返回 `onlineJourney`，不修改已保存版本；失败只返回 `onlineStatus='unavailable'` 并保留基准。
- Android `TripRepository.fetchLatest` 读取 `TripLatestDto` 后与 `/api/attractions`、`/api/guides` 本地 join 成 `TripSnapshot/Spot`；资料读取失败保留已下载旧资料并给出 `contentWarnings`。

### 3.3.2 Android 真实组件/方法

| 组件/类型 | 真实签名/事实 |
| --- | --- |
| `TripDetailFragment` | `initialize(selected: TripSnapshot, savedInstanceState: Bundle?, active: SessionContext)` |
|  | `setupHeader()`、`setupSteps()`、`setupMap(savedInstanceState,retry)`、`setupControls()`、`observeProgress()` |
|  | `markArrived(spot)`、`markCompleted(spot)`、`playSpot(spot,manual)`、`startTracking()`、`stopTracking()`、`evaluateTrigger(lat,lng)` |
|  | `refreshOnlineRoute()`、`prepareGeometry(baseline)`、`showAlongRoutePois(ids?)`、`navigateNext()` |
| `RouteMapHost` | `configure(consent,savedMapState?,ownerScope,isCurrent,retry)`、`setRoute(spots,legs,refit,offline)`、`setAlongRoutePois(items,selectedId?)`、`updateFix(fix)`、`onResume()/onPause()/onDestroy()` |
| `ForegroundLocationController` | 构造 `(source, now, current, onFix, onStatus, onUnavailable, scheduler)`；`request()`、`visible(Boolean)`、`stop()`、`fresh(): LocationFix?` |
| `TriggerEngine` | `observe(lat,lng,targets,played,cooldownUntil,nowMillis): Decision`；`reset()`；`hitCountOf(activityId)` |
| `GuideLocationConsumer` | `onFix(fix)`、`onUnavailable(event)`；将定位门的接受/拒绝转给触发器 |
| `AudioPlayer` | `play(attractionId,guideText?)`、`pause()`、`resume()`、`stop()`、`release()`、`hasAsset(attractionId,guideText?)` |
| `PlaybackSequence` | `begin(id,text)`、`accepts(id)`、`confirmStarted(id)`、`finishSegment(id)`、`pause/resume/cancel` |
| `TripRepository` | `fetchLatest(versionId?, readResponse?): ApiResult<TripSnapshot?>`；`buildSnapshot(version,activities)`；`toSpot(...)` |
| `TripCacheRepository` | `history()`、`restore()`、`cached(versionId)`、`cacheSaved(snapshot)`、`cacheLatest(snapshot?)`、`select(snapshot)`、`progressCount(versionId)` |
| `ProgressRepository` | `load(versionId)`、`markArrived`、`markPlayed`、`markCompleted`、`playedIds()`、`cooldownMap()`、`arrivedCount()` |
| `VersionOnlineRefreshOperation` | `readResponse()`、`publishSelection(candidate,accepts,store,publish)`、`close()`；一次显式刷新只准备一次 intent token |

**Android 执行状态：**

- `TripSnapshot` 区分保存基准 `spots/legs/summary` 与在线参考 `onlineJourney`；`liveJourney` 只有同选择/同锚点才允许覆盖展示。
- `displaySpots/displayLegs/displaySummary` 选择在线参考或保存基准；地图、时间轴、活动进度不混合两套数据。
- `ProgressEntity` 主键含 `versionId`；同一行程不同修订的到达/播放/完成进度分别保留。
- `TriggerEngine`：默认半径 300 m、连续 3 次、10 min 冷却；已播过滤；相邻景点切换清计数；无定位/权限拒绝可手动选择讲解/到达。
- `AudioPlayer`：预置 `assets/audio/<id>.mp3` 与 `.sha256` 双哈希校验（文本 + 音频）；无预置/校验失败回 TTS；`PlaybackSequence` 以 generation 防止暂停/切站后的迟到回调。
- `RouteMapHost`：高德优先；初始化失败/无 Key/无网时 `SimpleMapView` 自绘；在线地图 consent 默认 false；前后台切换暂停定位/地图；地图状态可保存/恢复。

### 3.3.3 推荐类图节点与连线

- Server：`tripplan/routes.ts`（`tripRouter`）→ `tripplan/service.ts`（`saveTrip/getLatestTrip/getTripById/listTrips/refreshTripRoutes`）→ `condition/service.ts`、`content/service.ts`、`MapProvider`、`planner/order.ts`、`validator/service.ts`、`planner/receipt.ts`、`planning/store.ts`；`tripplan/service.ts` → `TRIP_VERSION`/`TRIP_ACTIVITY`/`TRIP_SAVE_RECEIPT`。
- Android：`TripDetailFragment` → `TripRepository`（网络+join）→ `AskWayApi`/`ContentApi`；`TripDetailFragment` → `TripCacheRepository` → `RoomTripCacheStore` → `AppDatabase`（3 表）；`TripDetailFragment` → `ForegroundLocationController` → `GuideLocationConsumer` → `TriggerEngine`；`TripDetailFragment` → `AudioPlayer` → `PlaybackSequence`；`TripDetailFragment` → `ProgressRepository` → `ProgressDao`。
- `RouteMapHost` 独立承载 `AmapViewWrapper`/`SimpleMapView`，由 `TripDetailFragment` 配置；`AlongRoutePoiController` 负责受控沿途 POI 查询。

### 3.3.4 推荐序列图（保存 → 跨端读取 → 到点讲解）

1. Web `persistTrip(expectedVersionNo)` → `POST /api/trips/save`，携带 `planReceipt`（或 review token）、活动和可选 `expectedVersionNo`。
2. Server `saveTrip`：`receiptPreference` → `readTicket` → 活动选择校验 → token 哈希 → 幂等回执检查。
3. `rebuildSubmittedJourney`：从自有目录重建起点/终点、顺序、路线/时间/费用；provider 查询有界 5 s。
4. `onlineView` → `validate`：若 hard fail 或无凭证差异 → `REVIEW_REQUIRED`，返回刷新方案/变化/5 min review token；否则进入事务。
5. 事务：`TRIP_VERSION` + `TRIP_ACTIVITY` + `TRIP_SAVE_RECEIPT`；同内容幂等；版本号/expectedVersionNo 乐观锁。
6. Web 收到 `SAVED` → `getTripById` 刷新详情 → `TripsPage` 显示版本与点数。
7. Android 同服务/同账号登录 → `GET /api/trips/latest?refreshRoute=true` → `TripRepository` 合并景点/讲解 → `TripCacheRepository.select/cacheLatest`（Room）。
8. `TripDetailFragment.initialize`：恢复快照 → 读 `ProgressEntity` → 配置 `RouteMapHost` → 启动前台定位（仅可见页面）→ `ForegroundLocationController.fresh()` 通过 30 s/50 m 门。
9. 位置更新 → `GuideLocationConsumer.onFix` → `TriggerEngine.observe`：距离半径 + 连续 3 次 + 未播/未冷却 + 最近点切换重置；命中 → `playSpot`。
10. `AudioPlayer.play`：先校验 assets 文本/字节哈希；成功播 MP3；缺失/失败走 TTS；`onPlaybackStarted` 写 `played/playedAt/cooldownUntil` 到 Room。
11. 用户“标记到达/完成”→ `ProgressRepository` 写 `exec_progress`；只影响对应 `versionId`；离线/重启按 scope 恢复。
12. 断网/服务不可用：`refreshTripRoutes` 返回 `onlineStatus='unavailable'`，保留保存基准；Android 展示离线提示，可用已缓存资料和进度；在线地图几何不伪造。

---

## 3.4 模块 4.4：发现精选、社区互动与内容治理

### 3.4.1 Server 真实组件/方法

| 组件/函数 | 真实签名 | 责任 |
| --- | --- | --- |
| `experience/routes.ts` | `discoverRouter`、`communityRouter`、`adminRouter` | 三组路由；发现可匿名读，写需登录；管理逐请求 `assertAdmin` |
| `experience/service.ts` | `articleRow(id,userId?,manage=false): Row` | 非管理仅 PUBLISHED；管理校验管理员 |
|  | `articleDto(row,userId?)` | 返回文章、来源、路线点、收藏状态；`verificationStatus='UNVERIFIED'` |
|  | `listArticles(userId?,query={},manage=false)` | 筛选关键词/主题/收藏；非管理只返回 PUBLISHED |
|  | `applyArticle(userId,id,input): ConditionView` | CAS 校验 `expectedPrefId/expectedUpdatedAt`；`updatePreference({routeStops,mustVisit:[],waypointMode:'MANUAL'})`；幂等 `DISCOVER_APPLICATION` |
|  | `setFavorite(userId,type,id,active)` | 文章/帖子收藏 |
|  | `saveArticle(userId,id \| undefined,input)` | 管理员创建/编辑；编辑 `expectedVersion` CAS；写审计；不改景点核验状态 |
|  | `postRow(id,userId?,manage=false): Row` | 非公开仅作者/管理员可见；DELETED 不返回 |
|  | `postDto(row,userId?)` | 作者、正文、JSON 地点、媒体、审核说明、计数、当前用户赞/收藏 |
|  | `savePost(userId,id \| undefined,input)` | 新/编辑均 `PENDING`；`clientRequestId` 唯一幂等；作者校验；媒体归属校验；重建媒体关联 |
|  | `deletePost(userId,id)` | 软删除 `DELETED`，移除帖子媒体链接 |
|  | `setLike(userId,id,active)` | 仅已发布帖子可赞；返回最新计数 |
|  | `listComments(postId \| undefined,userId?,query={},manage=false)` / `createComment` / `editComment` | 评论审核状态；回复必须与帖子同属且已发布；编辑回 PENDING；删除软删 |
|  | `reportContent(userId,{targetType,targetId,reason})` | 仅已发布目标；同用户同目标已有 OPEN 时复用 |
|  | `moderate(userId,type,id,status,note,expectedUpdatedAt)` | 管理员；`expectedUpdatedAt` CAS；更新状态和备注；写审计 |
|  | `resolveReport(userId,id,resolution)` | 管理员；OPEN→RESOLVED；写审计 |
|  | `listUsers(userId,keyword='')` / `restrictUser(actor,id,restricted,reason)` | 管理员用户列表和限制；不能限制自己或 ADMIN |
|  | `overview(userId)` | 待审帖子/评论、OPEN 举报、文章数、限制账号数 |
| `experience/media.ts` | `sanitizeImage(mime,data): Buffer` | 实际解析 PNG/JPEG/WebP 结构；尺寸/像素上限；删除元数据，仅保留安全可视块/方向 |
|  | `uploadMedia(userId,{filename,mimeType,dataBase64})` | 4 MiB/图、100 MiB/账号；MIME 与实际结构一致；写磁盘+DB；失败清理文件 |
|  | `readableMedia(id,userId?)` | 公开帖子图片或作者/管理员；路径必须位于 mediaRoot |
|  | `deleteMedia(userId,id)` | 仅作者；仍关联帖子拒绝；删盘+DB |
| `experience/access.ts` | `accountAccess/requireActiveAccount/assertAdmin` | 角色/限制 |

**媒体限制：**

- 每帖最多 6 张；每张 ≤4 MiB；账号累计 ≤100 MiB。
- 仅 JPEG/PNG/WebP；PNG 校验 CRC/IHDR/IEND，拒绝动画；JPEG 重建仅保留方向 EXIF；WebP 校验 RIFF/VP8X/VP8/VP8L 并去 EXIF（保留方向）。
- 数据库存净化后字节数；文件名为服务端生成的 `${id}.{jpg|png|webp}`。
- `GET /api/community/media/:id`：PUBLISHED 帖子图片可公开；待审/未关联图片仅作者/管理员；响应 `nosniff`、private no-store。

### 3.4.2 Web/Android 真实调用点

Web：

- `DiscoverPage`：列表、筛选、详情、收藏、预览编辑、明确应用；调用 `/api/discover`、`/api/discover/:id`、`/favorite`、`/apply`。
- `CommunityPage`：帖子列表/详情、发帖/编辑（PENDING）、评论/回复、赞/收藏、举报、本人删除；`ProtectedImage` 用 token 拉取受控图片。
- `AdminPage`：内容管理标签、文章编辑发布/下架、帖子/评论审核、举报处置、账号限制。

Android：

- `DiscoverFragment`：主题/关键词/收藏，详情，来源，`预览并编辑路线点`，`应用到当前规划草稿` 明确确认。
- `CommunityFragment`：类型/主题/我的/收藏筛选，编辑器，最多 6 张图、关联最多 7 个景点，发布前预览，评论/回复/举报，本人编辑删除。
- `ContentDraftSession`/`ContentDraftMemory`：草稿按 owner 存储；`SavedStateHandle` 恢复；提交不确定时不自动重发。

### 3.4.3 推荐类图节点与连线

- `experience/routes.ts` 的 `discoverRouter`/`communityRouter`/`adminRouter` → `experience/service.ts`（文章/帖子/评论/收藏/举报/审核）
- `experience/service.ts` → `experience/access.ts`（`assertAdmin`/`accountAccess`）
- `experience/service.ts` → `content/service.ts`（景点目录）、`condition/service.ts`（应用精选路线）
- `communityRouter` → `experience/media.ts`（`uploadMedia/sanitizeImage/readableMedia/deleteMedia`）
- `experience/media.ts` → `COMMUNITY_MEDIA` + `data/media` 文件系统
- `experience/service.ts` → 相关 experience 表（文章、帖子、评论、赞、收藏、举报、审计、应用记录、账号访问）+ `USER`；媒体表由 `experience/media.ts` 直接操作
- `AdminPage`/Android 管理入口不直接访问 DB，只经 `/api/admin`

### 3.4.4 推荐序列图

**场景 A：发现精选 → 明确应用**

1. `DiscoverPage/DiscoverFragment` → `GET /api/discover`（可选认证）。
2. `discoverRouter` → `listArticles` → 非管理仅 PUBLISHED → `articleDto` 合并收藏状态。
3. 用户打开详情 → 可选 `PUT /api/discover/:id/favorite` → `setFavorite`。
4. 用户点击“预览并编辑路线点” → 本地编辑 2–7 个点、顺序/停留（0–1440）。
5. 用户明确确认“应用到此草稿” → `POST /api/discover/:id/apply`，带 `expectedPrefId/expectedUpdatedAt/stops/clientRequestId`。
6. 服务端 `applyArticle`：`articleRow` 可见性 → 事务 → `getPreference` → CAS 校验 → `validateStops`（库内 ID/坐标/角色）→ `updatePreference({routeStops,mustVisit:[],waypointMode:'MANUAL'})`。
7. 有 `clientRequestId` 时查/写 `DISCOVER_APPLICATION`；重复请求哈希不一致 → 4001；成功后返回 `ConditionView`，**不自动生成/保存**。
8. 前端重新读取/显示条件；用户再走确认/生成/保存。

**场景 B：社区发帖 → 审核 → 公开**

1. 用户填标题/正文/类型/主题/地点/图片 → 客户端预览明确公开字段 → `POST /api/community/posts`。
2. `communityRouter`：`requireAuth` → 20/min → `savePost`。
3. 事务：`clientRequestId` 查重；校验地点存在、图片属于当前用户且不重复；插/更新 `COMMUNITY_POST`（`PENDING`）+ `COMMUNITY_POST_MEDIA`。
4. 返回帖子 DTO；游客/其他用户不可见，作者可见审核状态。
5. 管理员 `PATCH /api/admin/posts/:id`：`{status:'PUBLISHED'|'REJECTED'|'HIDDEN',note,expectedUpdatedAt}`。
6. `moderate`：`assertAdmin` → 读最新行 → `updated_at` 精确匹配 CAS（防未读修改误发布）→ 更新状态/备注 → `CONTENT_AUDIT` → 返回 DTO。
7. 公开展示后，其他账号可点赞/收藏/评论/举报；评论同样 PENDING，管理员逐条审核；举报只可对 PUBLISHED 目标。

**场景 C：图片上传与访问**

1. Android 系统图库/Web 选择文件 → 客户端检查类型/大小/数量。
2. `POST /api/community/media`（独立 6 MiB JSON 限制）→ `uploadMedia`。
3. Base64 校验 → `sanitizeImage` 实际结构校验/去元数据 → 100 MiB 账号配额 → UUID 文件写入 `MEDIA_PATH` → `COMMUNITY_MEDIA`。
4. 返回 `{id,url,mimeType,bytes}`；发帖用 `mediaIds` 关联。
5. 显示时 `GET /api/community/media/:id`：公开帖子 → 可匿名；待审图片 → 仅作者/管理员；文件缺失明确提示，不伪造图片。

---

## 4. 0.5.0 界面截图优选清单

### 4.1 盘点事实

- `dev/docs/product-experience-2026-11-29/` 下实际 PNG 共 **57 张**；已逐文件确认存在并用 ImageMagick `identify` 读取尺寸。
- 下列 14 张优先用于报告，覆盖 Web / Desktop / Android、浅色 / 深色 / 大字 / 音频 / 跨端。均为现有文件，不修改原图。
- “状态说明”中区分“正常成功态”和“主动降级/限制提示”；不把历史失败测试图当作成功态。

### 4.2 推荐 14 张（按报告小节）

| 序 | 文件（相对 `dev/docs/product-experience-2026-11-29/`） | 像素 | 归属 | 画面事实/可用性 |
| --- | --- | --- | --- | --- |
| 1 | `desktop/connection-window.png` | 954×996 | 4.1 | 深色桌面“连接服务电脑”；地址输入、检查连接、连接并进入问途、局域网说明；无报错 |
| 2 | `desktop/installed/installed-preferences.png` | 2127×1782 | 4.1 | 深色已安装 Windows“我的旅行空间”；登录身份、主题深色/大字、服务已连接、手机继续说明；无报错 |
| 3 | `browser/product/desktop-plan.png` | 1366×2385 | 4.2 | Web 1366 宽规划工作台；条件已确认、路线候选地图、时间轴/停留/费用/公交；含“本地/待核实”业务提示，不是页面异常 |
| 4 | `browser/product/mobile-dark-large.png` | 375×2451 | 4.2 | Web 窄屏深色大字；五入口、条件卡、确认状态、生成按钮；无报错 |
| 5 | `device/screenshots/002-preview-reordered.png` | 1080×1920 | 4.2 | Android 深色路线点预览；地点顺序/停留 0–1440、向前/后移动、移除、取消；无报错 |
| 6 | `cross-end/web-app-v3-count-fixed.png` | 1440×2282 | 4.3 | Web 读取 App 保存 V3；3 路线点/0 额外游览、20/40/30 停留、跨端账号说明；地图为本地自绘降级态，需在图注说明“离线/本地估算”，不是页面崩溃 |
| 7 | `device/screenshots/003-v2-active.png` | 1080×1920 | 4.3 | Android 浅色“我的行程”；正在游览·修订 2、62 分钟、2 份安排已保存本机、继续游览；无报错 |
| 8 | `device/stage-b/screenshots/004-per-version-counts.png` | 1080×1920 | 4.3 | Android 深色历史修订选择；V1/V2 各 1 项游览活动，V3 为 3 个路线点，进度按修订保留；无报错 |
| 9 | `device/screenshots/002-asset-audio-playing.png` | 1080×1920 | 4.3 | Android 深色现场游览；标记到达/重播讲解；底部“正在讲解：香炉湾沙滩”、预置 `ZS-002.mp3`、进度条、暂停/停止；无弹窗异常 |
| 10 | `device/stage-b/screenshots/004-route-points-detail.png` | 1080×1920 | 4.3 | Android 深色现场游览；3 个路线点、用户停留 20/40/30、沿途提醒入口、播放器；无报错 |
| 11 | `browser/product/desktop-discover.png` | 1366×1320 | 4.4 | Web 浅色发现首页；三篇珠海编辑精选、主题/搜索/收藏、原创封面、未核验提示；无报错 |
| 12 | `browser/product/admin-editorial.png` | 1440×1000 | 4.4 | Web 深色内容管理；待审/评论/举报/精选/限号计数、精选编辑标签、三篇文章版本；无报错 |
| 13 | `device/stage-b/screenshots/003-explicit-apply.png` | 1080×1920 | 4.4 | Android 深色“应用到当前规划草稿”确认；展示来源文章、替换范围、保留条件、仅应用不自动生成/保存；无报错 |
| 14 | `device/stage-b/screenshots/003-userb-public-image.png` | 1080×1920 | 4.4 | Android 社区公开图文详情（另一账号可见）；标题/正文、A 图、点赞/收藏/举报；无报错；测试内容为合成验收资料，图注应说明“验收测试内容” |

### 4.3 备选图（不建议主报告首选）

| 文件 | 尺寸 | 说明 |
| --- | --- | --- |
| `desktop/electron-planning.png` | 1257×8415 | 完整 Electron 规划长页，内容真实但纵向过长，缩入 A4 会难以阅读；可作附录或裁切 |
| `desktop/installed-final/final-installed-v3.png` | 2127×3309 | Windows 已装最终候选 V3；含“当前在线交通不可用”提示，适合说明离线基准，不适合作为“纯成功态” |
| `browser/product/community-detail.png` | 1366×900 | Web 社区详情/评论；标题明确“隔离测试”，图片为灰色占位，报告观感弱 |
| `device/stage-c/screenshots/004-offline-asset-active.png` | 1080×1920 | 离线预置音频；有“路线待查询”业务提示，可替换第 9 张但画面信息少于 `002-asset-audio-playing` |
| `android/icon-a/icon-a-android-review.png` | 900×580 | A 图标 Android 审阅图；适合视觉规范附录，不是 4.x 功能页 |

### 4.4 截图使用注意

- 第 6 张的地图降级提示必须如实写成“本地自绘/离线估算”，不能写成高德在线路线成功。
- 第 14 张是隔离验收测试内容，图注要标“跨账号公开图片验收”，不要伪装成真实游客内容。
- 第 3 张含“路线服务未配置/自绘地图”等业务提示；如报告要求严格无任何警告，可改用同尺寸 `desktop/installed-final/final-installed-v3.png` 或裁切规划主区域，但不要删除画面中的事实提示。

---

## 5. 实测与测试验收精确数字

### 5.1 PR #12 CI 实际结果

PR #12：`https://github.com/LITLIE/AskWay/pull/12`；标题“merge: 合并 AskWay 0.5.0 与 main，修复兼容性并补齐 CI”；状态 `MERGED`；合并时间 `2026-12-13T14:05:39Z`；合并提交 `68e56151dc346e821541949cf3a7a2dfd6146bfc`；CI run `49116595700`，head `cd2778f5bb5fadda9f0ce8da557bfa77804050e0`，整体 `success`。

| CI job | 实际内容 | 结果 | 精确数字/证据 |
| --- | --- | --- | --- |
| `Server` | Windows；Node 22.22.2；`npm ci` → `npm run build` → `npm test -- --test-concurrency=2` | SUCCESS，13:40:59Z | **477 tests / 0 fail / 0 suites**；日志 `# tests 477`、`# pass 477` |
| `Web and desktop` | Windows；Web `npm ci` → `node --test tests/*.cjs` → `npm run build`；Desktop `npm ci` → `node --test tests/connection.test.cjs` | SUCCESS，13:42:05Z | Web **14 个测试文件、380/380 断言、0 failed**；Desktop **6 tests / 6 pass / 0 fail**；Web build 成功 |
| `Android` | Windows；JDK 21、Python 3.12、SDK 34；`check-layout-structure.py` → `gradlew.bat :app:testDebugUnitTest` | SUCCESS，13:46:24Z | 静态 **45 个 XML** 结构检查通过；Gradle `BUILD SUCCESSFUL`；CI job 日志不打印逐测试数，项目 004/005 证据为 **504 tests / 60 suites / 0 failures/errors/skipped**（当前源码 `@Test` 计数恰为 504、测试类 60） |

**CI 口径提醒：**

- 当前 CI 是 **3 个 job**；不要写“4 个并行检查”。
- Android CI 只做静态 XML 检查和 JVM 单测，不在 CI 打包 APK、不跑真机；不能把 Android 504 和独立 JVM 524 相加。
- Desktop CI 只跑 `connection.test.cjs` 6 项；真实 Electron 13 项窗口检查是另一次证据，不是 CI 的数字。
- Server 477 是本次 CI 实际数；0.5.0 交付报告中的 456 是较早证据（431 既有 + 20 内容 + 5 health），不要混写为同一轮。

### 5.2 0.5.0 交付记录中的实测数字（与 CI 分列）

| 验证层 | 实际结果 | 状态/边界 |
| --- | --- | --- |
| 后端交付证据 | **456/456**（431 既有 + 20 内容 + 5 health），隔离 SQLite/HTTP，不调用真实收费 API | `verification/backend-result.json`；历史证据，CI 已增至 477 |
| Web 状态/组件 | **14 组 / 380 项 / 380 通过 / 0 失败** | `verification/web-regressions.json`；之后只删一个重复 region id，未重跑 380；类型/构建/安装版目标检查通过 |
| Chromium 真实 UI | **32 项检查、0 pageError**；注册、精选收藏/应用、生成保存、媒体审核、管理、主动分享、输入恢复；375/768/1440 大字深色 | `browser/product/result.json`，`passed=true` |
| Android 标准业务回归 | **504 tests / 60 suites / 0 failed / 0 errors / 0 skipped**（候选 004 实际执行，005 继承；005 只改展示源码） | `android/final-candidate/standard-summary.json`；当前源码计数一致 |
| Android 独立 JVM | **524 tests / 0 failures**；与标准 504 **有重叠，不能相加** | `android/final-candidate/jvm-summary.json`；此前 1 项真实 Retrofit/Gson HTTP 契约另存，本次未重跑 |
| Electron 窗口/代理 | **13 项真实窗口检查**，0 errors；登录/生成保存/地图/时间轴/三宽度/切换服务隔离 | `desktop/electron-verification.json`；不是系统安装 |
| Windows 安装/卸载 | 最终候选实际安装、五项真实 UI 检查、唯一资料 region、0 pageerror、正常卸载通过；主程序/快捷方式/HKCU 登记移除，配置保留 | `desktop/installed-final/*`、`installed-latest/*`；**干净 Windows 未测** |
| 服务入口 | PowerShell 5.1/7 隔离库启动、健康、重复启动复用；同端口同库媒体重启保持 | `desktop/windows-powershell-launcher.json`、`service-launcher-verification.json` |
| MuMu / 跨端 | MuMu Android 12/API 32：Web V2→App、App V3→Web；同账号隔离；停服重开缓存/到达状态；预置 `ZS-002.mp3` 有 App AudioFlinger 活动输出 | `device/REPORT.md`、`device/stage-{b,c,d}/REPORT.md`、`audio-evidence.json`；不是物理 GPS/室外声学录音 |
| 最终交付一致性 | 5 个产物 SHA；8 项 Web 文件与当前 dist 一致；146 项源码与工作区逐字节一致；平台 manifest 一致；`git diff --check` 通过 | `verification/final-delivery.json`，状态 `implementation-and-delivery-verified-clean-windows-gate-pending` |

### 5.3 未执行 / 不能夸大的边界

- **干净 Windows 环境安装/启动未执行**：当前主机清空登记不等于干净系统；这是明确未满足门槛，不能写成通过。
- 物理手机 GPS、室外导航、其它 Android 版本、API 33+ 单色图标未实测；MuMu 不能替代。
- release APK 已验签但未安装到设备；用户设备上曾出现安装前重启导致包查询为空，不能宣称 0.4.2→0.5.0 数据迁移通过。
- Windows 不同版本迁移未测；同版覆盖升级有记录，不能外推。
- 安装器未代码签名；未在系统默认浏览器真实打开外链。
- 当前 local 地图/路线估算不等于真实高德路况；真实收费 API 未用于收费用例。
- 文章开放、票价、入口仍标 `UNVERIFIED`；未知事实不能当已确认/免费。
- Android 504 与独立 JVM 524 有重叠，不能相加充数；JVM 不能替代 Room 磁盘/真机系统定位/音频。
- Web 380 之后只删除重复 region id，未重跑 380；应如实写“后续仅类型/构建/目标检查通过”。

### 5.4 报告 4.5 可直接采用的测试表模板

| 测试/验收项 | 数量或结果 | 执行环境 | 说明 |
| --- | --- | --- | --- |
| 后端 CI 单测 | 477/477 通过 | PR #12 GitHub Actions Windows / Node 22.22.2 | 隔离 SQLite/HTTP，0 失败 |
| Web 回归 | 380/380 通过（14 个测试文件） | PR #12 CI Windows / Node 22.22.2 | 构建成功 |
| Desktop 连接/代理单测 | 6/6 通过 | PR #12 CI Windows | 只覆盖连接/代理，不等于 13 项窗口检查 |
| Android XML 静态检查 | 45 个 XML 通过 | PR #12 CI Windows | `check-layout-structure.py` |
| Android 标准单测 | 504/504，60 suites，0 失败/错误/跳过 | 004 实际执行、005 继承 | CI 只记录 Gradle 成功，未打印逐测试数 |
| Android 独立 JVM | 524/524 通过 | 独立 JVM 证据 | 与标准 504 重叠，不可相加 |
| Chromium 真实 UI | 32 项，0 pageError | 隔离后端、真实 Chromium | 375/768/1440 大字深色 |
| Electron 窗口/代理 | 13 项，0 errors | 实际 Electron、隔离后端 | 系统安装另有证据 |
| MuMu 跨端 | 实走 V2/V3 回读、离线缓存、音频、审核/举报/限权 | MuMu Android 12/API 32 | 不代表物理 GPS |
| 最终交付一致性 | 5 产物 SHA、8 Web 文件、146 源码文件 | 2026-11-30 交付目录 | 干净 Windows 门槛仍待确认 |

---

## 6. 给乙的绘图/写作直接提示

### 6.1 第 3 章图表

- 图 3-1 系统模块划分图：中心“模块化单体 Express”，向外 11 个后端模块；三端分别连向 `/api`；把 `model`、`validator` 放在内部能力层，不画独立 HTTP 端点。
- 图 3-2 技术架构与部署：Web(Vite 5173)、Desktop(Electron 本地随机端口代理)、Android(默认 10.0.2.2:3000) → Node 3000 → SQLite 24 表 + media 目录；外接 Amap Web API/LLM/OpenAI-compatible；注明无 Key 双降级。
- E-R 两张严格按第 2.6 节分组；第 13 张 `DATA_MIGRATION` 和技术表可作为独立技术节点。
- 表 3-1 用第 2.2 节 24 行；逐字段表用第 2.3/2.4 节，不要删掉 `DEFAULT/CHECK/FK`。

### 6.2 第 4 章 4 套类图

- 4-1：`auth/routes.ts/auth/middleware.ts/auth/service.ts/experience/access.ts` + Desktop `main.cjs/createLocalProxy` + Android `AccountFragment/AppPrefs/SessionScope/ApiClient/TripRepository`。
- 4-3：`dialog/service.ts/ModelService/dialog/rules-engine.ts/condition/service.ts/condition/conflict.ts/planner/service.ts/planner/order.ts/validator/service.ts/MapProvider及其实现`。
- 4-5：`tripplan/routes.ts/tripplan/service.ts/planner/receipt.ts/validator/service.ts/MapProvider` + `TripDetailFragment/TripRepository/TripCacheRepository/RoomTripCacheStore/ForegroundLocationController/TriggerEngine/GuideLocationConsumer/AudioPlayer/ProgressRepository/RouteMapHost`。
- 4-7：`experience/routes.ts` 的 `discoverRouter/communityRouter/adminRouter` + `experience/service.ts/experience/access.ts/experience/media.ts` + Web 三个页面 + Android `DiscoverFragment/CommunityFragment/ContentDraftSession`。

### 6.3 第 4 章 4 套序列图

- 4-2：Android 登录 + Desktop 服务连接/切换，用第 3.1.3 节。
- 4-4：对话抽取 → 条件确认 → 生成 → 重算预览/采用/撤销，用第 3.2.3 节。
- 4-6：Web 保存版本 → Server 校验/落库/回执 → Android 同账号读取 → Room 缓存 → 定位触发 → 音频/进度，用第 3.3.4 节。
- 4-8：精选应用 + 社区发帖审核 + 图片净化/访问，用第 3.4.4 节。

### 6.4 写作禁区

- 不写“后端 456”作为 PR #12 CI 数字；本次 CI 是 477。
- 不写“4 个 CI job”；实际 3 个。
- 不写“Android 504 + JVM 524 = 1028”；重叠，不能相加。
- 不写“高德真实路况已验证”；大量证据是 local 估算。
- 不写“干净 Windows 已验收”；未执行。
- 不写“物理 GPS/到点讲解已室外验证”；未执行。
- 不把截图中的“本地/待核实/降级”提示删掉或改写成在线成功。
- 不虚构类名、表名、字段名、HTTP 路径；本文件未出现的名称不要自行补充。

