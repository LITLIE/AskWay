"""《问途 AskWay 项目报告》的结构化正文数据。

所有事实均来自 PRS V1.2、立项材料、0.5.0 设计盘点和仓库交付记录。
本模块只保存可审阅的结构化内容；排版由 build_report.py 统一处理。
"""

from __future__ import annotations


PROJECT_NAME = "问途 AskWay——商讨式 AI 导游"
REPORT_TITLE = "问途 AskWay 软件工程项目报告"

TEAM_MEMBERS = [
    ("王子畅", "202411079889", "项目经理；需求、原型、进度及文档汇总"),
    ("张育华", "202411109075", "技术协调；后端接口、数据与关键实现"),
    ("张晓斌", "202411079424", "Android APP、定位与讲解播放"),
    ("马乐泉", "202311079217", "Web 规划、地图及保存交互"),
    ("滕鸿", "202411079601", "Agent、偏好状态及景点资料"),
]


CHAPTER_1 = {
    "intro": [
        "问途（AskWay）面向珠海片区的单日自由行场景，将“商讨条件—生成与编辑路线—"
        "独立校验—保存版本—跨端执行—到点讲解”组织成一条可追溯的业务链。项目以课程"
        "验收和真机试用为目标，不把尚未核验的景点事实、外部地图结果或模型输出当作已确认事实。",
        "0.5.0 在 V1.2 的 16 项 P0 功能之上增加 Windows 客户端、发现精选、社区互动、"
        "内容治理与完整路线点编辑，但仍保持单城、单日出游、电脑局域网服务和人工确认边界。"
        "本章说明项目背景、目标用户和使用环境，为后续需求与设计章节提供共同语境。",
    ],
    "target_users": [
        ("行程规划者", "在 Web 或 Windows 客户端表达日期、时间、预算、同行人数、"
         "必去与不去点等条件，商讨并保存行程。",
         "减少重复说明，保留已确认条件，并在采用调整前理解变化。"),
        ("现场游客", "在 Android APP 登录同一账号，读取已保存版本，查看当前与下一站，"
         "标记到达、播放讲解并按需授权前台定位。",
         "把电脑端定稿安排带到现场，同时保留手动到达、手动播放和离线恢复入口。"),
        ("发现与社区参与者", "浏览珠海编辑精选、收藏或应用路线；发布图文游记/问答、"
         "评论、点赞、收藏和举报。",
         "在不改变规划硬条件的前提下获得路线灵感，并参与经审核的内容交流。"),
        ("内容管理员", "在受保护管理入口审核文章、帖子和评论，处置举报并限制违规账号。",
         "通过逐请求鉴权、乐观锁和审计留痕维护内容秩序。"),
    ],
    "target_note": [
        "立项材料将早期目标用户描述为在校大学生和初入职场年轻白领中的自由行用户，"
        "但现有资料没有足以量化采用率的代表性调查。该项目画像用于限定试用对象和验收任务，"
        "不将未完成的访谈或问卷写成已经获得的市场结论。",
        "课程阶段优先邀请同学进行小范围试用。验收关注用户能否完成真实任务、是否理解"
        "未知与降级提示，以及保存版本能否在同账号手机端正确执行，而不是虚构用户规模或满意度。",
    ],
    "environment_rows": [
        ("电脑服务端", "Windows 电脑（课程验收以本机为主），Node.js 22、Express、"
         "better-sqlite3、SQLite WAL；默认端口 3000。",
         "提供账号、条件、规划、版本、发现、社区与管理 API；业务库默认位于服务端 data 目录。"),
        ("Web 规划端", "桌面浏览器或窄屏浏览器；React 18、Vite 5、MUI 5、TypeScript。",
         "开发入口默认 5173；通过 /api 代理访问同一后端。宽屏用于规划与比较，窄屏保留条件确认和关键操作。"),
        ("Windows 客户端", "Electron 45 + NSIS，Windows x64。",
         "通过 127.0.0.1 随机端口本地代理连接局域网服务；按服务隔离会话，不创建独立业务数据库。"),
        ("Android 客户端", "Kotlin、Android Views/ViewBinding、Retrofit、Room、高德 SDK；"
         "minSdk 24，compile/target SDK 34。",
         "默认模拟器地址为 10.0.2.2:3000，真机必须填写服务电脑局域网 IPv4；前台定位和讲解由用户主动开启。"),
        ("外部能力", "高德 Web/地图能力、OpenAI 兼容模型接口、Android 系统 TTS、APP 预置音频。",
         "在线能力不可用时分别降级到本地估算、规则引擎、自绘地图和文字/TTS；降级来源必须显式标注。"),
    ],
    "business_intro": [
        "一次完整业务从用户表达出游意图开始。系统将自然语言与结构化字段合并为条件集，"
        "在缺失项、冲突和未识别地点解决后进入 CONFIRMED 状态。规划器只使用已确认条件，"
        "生成起点—活动—终点完整路线，并由独立校验器再次检查时间、预算、步行、交通方式、"
        "必去/不去、开放与携宠等硬约束。",
        "用户可比较重算前后差异，只有明确“采用”才写回条件；保存时服务端重新读取当前条件、"
        "校验方案并对旧页面凭证进行防护。保存形成不可变版本，Web、Windows 与 Android 在同一"
        "服务、同一账号作用域内读取；Android 另存执行快照和逐修订进度，在线路线仅作参考，"
        "不静默替换保存基准。",
        "现场游览以当前站、下一站、到达/完成、手动讲解和可选前台到点讲解为主。只有实际开始"
        "播放后才登记已播；定位被拒绝、地图不可用或音频缺失时，均有可继续操作的降级路径。"
        "0.5.0 的发现、社区和管理功能围绕同一账号与内容治理边界展开，不改变上述规划与执行语义。",
    ],
    "business_rows": [
        ("1. 形成条件", "自然语言、条件卡、路线点编辑", "保存日期、时间、预算、人数、偏好和 2—7 个有序锚点；字段缺失与冲突可追踪。"),
        ("2. 确认条件", "DRAFT → CONFIRMED", "存在缺失或冲突时拒绝生成；用户选定的安排与现场事实核验状态分开表示。"),
        ("3. 生成与调整", "候选筛选、有界排序、独立校验", "生成完整路线；比较预览不写条件，采用/撤销由短期签名凭证保护。"),
        ("4. 保存版本", "幂等保存、乐观锁、内容哈希", "保存不可变修订；重复请求返回同一版本，旧页面不能覆盖新条件。"),
        ("5. 跨端执行", "同账号读取、Room 缓存、逐修订进度", "区分保存基准与在线参考；断网或进程恢复后继续执行旧版。"),
        ("6. 现场讲解", "手动播放、前台到点、系统 TTS", "预置音频优先；距离、连续命中、冷却与已播过滤共同防止误触发。"),
        ("7. 内容体验", "发现精选、社区、审核、举报", "精选应用只写当前草稿；“先审后公开”，管理员操作留审计。"),
    ],
}


EVOLUTION_ROWS = [
    ("终端形态", "Web 规划端 + Android APP + 电脑本地后端。",
     "新增 Windows Electron 客户端；Web/Android 均扩展为五入口；三端仍连接同一服务。",
     "桌面不建业务库；Android Room 仅缓存执行快照、版本选择和进度。"),
    ("规划与路线", "16 项 P0；硬约束规划、保存和读取。",
     "路线点 2—7 个、停留 0—1440 分钟；WALK/BIKE/BUS/DRIVE/TAXI；MANUAL/AUTO/MIXED 途经建议。",
     "采用/撤销/保存均有凭证；在线几何不落库。"),
    ("版本与执行", "保存版本、同账号手机读取、本地进度。",
     "旅行分组、逐修订进度、查询版本与执行版本分离、在线参考与保存基准分离。",
     "旧修订进度保留；在线刷新不静默改变执行依据。"),
    ("内容与治理", "20 个景点资料、讲解文字和预置音频。",
     "发现精选、收藏、结构化应用；社区图文/问答、评论、赞、举报；媒体净化；管理员审核/限号/审计。",
     "内容默认先审后公开；未知开放与票价仍标 UNVERIFIED。"),
    ("账号与安全", "scrypt 口令、JWT、账号归属校验。",
     "ADMIN/USER 角色、账号限制、管理 CAS、内容审计；桌面本地代理与按服务 partition。",
     "管理员逐请求鉴权；受限账号对既有 token 立即生效。"),
    ("验收范围", "AC01—AC16、NFR01—NFR12。",
     "增加扩展用例 AC17—AC24，并形成 PR #12 三 job CI 与 0.5.0 跨端实测。",
     "干净 Windows、物理 GPS 和真实高德路况仍未验证。"),
]


EXTENDED_USE_CASES = [
    ("UC17", "浏览发现精选与收藏",
     "行程规划者、现场游客；发现内容已发布。",
     "按主题/关键词筛选，查看来源与核验说明，收藏或取消收藏；未登录可浏览，写操作需登录。",
     "AC17：非管理用户只见 PUBLISHED；收藏按账号持久化；来源和 UNVERIFIED 信息不被隐藏。"),
    ("UC18", "应用精选路线到当前草稿",
     "行程规划者；已登录并存在当前条件集。",
     "预览 2—7 个路线点并编辑顺序/停留，明确确认替换范围后应用；不自动生成或保存。",
     "AC18：校验 expectedPrefId/expectedUpdatedAt；幂等请求哈希一致；冲突拒绝且保留原草稿。"),
    ("UC19", "发布与维护社区内容",
     "现场游客；已登录。",
     "创建图文游记/问答，关联最多 7 个景点、最多 6 张图片；作者可编辑或软删除。",
     "AC19：新建和编辑均进入 PENDING；审核前仅作者/管理员可见；待审状态可追踪。"),
    ("UC20", "评论、点赞、收藏与举报",
     "现场游客；目标内容已发布。",
     "发表评论或单层回复，点赞、收藏或举报；同一用户对同一目标仅保留一条 OPEN 举报。",
     "AC20：评论同样先审后公开；未公开目标不可互动；举报处置后可追溯。"),
    ("UC21", "管理审核、举报与账号限制",
     "内容管理员；具有 ADMIN 角色。",
     "审核文章、帖子、评论，处置举报，查看概览并限制违规账号；不能限制自己或其他管理员。",
     "AC21：逐请求 assertAdmin；expectedUpdatedAt/expectedVersion CAS；关键动作写 CONTENT_AUDIT。"),
    ("UC22", "上传、净化与受控读取图片",
     "社区作者、内容管理员。",
     "上传 JPG/PNG/WebP，服务端解析真实结构、去元数据并生成受控文件名；按可见性读取。",
     "AC22：单图 ≤4 MiB、帖子 ≤6 张、账号累计 ≤100 MiB；待审图片仅作者/管理员可读。"),
    ("UC23", "Windows 客户端连接与切换服务",
     "使用 Windows 客户端的规划者。",
     "输入 http/https 根地址，检查 /api/health，确认后原子保存；切换服务时重开产品页并隔离 partition。",
     "AC23：不合法地址/健康检查失败不写入；写盘失败保留旧窗口；无独立业务数据库。"),
    ("UC24", "旅行分组、逐修订执行与离线恢复",
     "现场游客；已登录并读取保存版本。",
     "选择旅行与修订，区分当前执行版与在线参考；按版本保留到达、播放、完成和冷却状态。",
     "AC24：切换修订不覆盖其他进度；断网/进程恢复可继续执行；保存基准不被在线结果静默替换。"),
]


ROOM_ROWS = [
    ("exec_progress", "(scopeKey, versionId, activityId)",
     "arrived、played、playedAt、cooldownUntil、updatedAt、completed",
     "保存每账号/服务器/版本/活动的现场进度与讲解冷却。"),
    ("owned_snapshots", "(scopeKey, versionId)",
     "payload",
     "保存经白名单编码的自有执行快照；不含在线供应商几何或上下文。"),
    ("trip_state", "scopeKey",
     "executionVersionId、latestVersionId",
     "分别记录作用域内正在执行的版本和列表/最新缓存指向。"),
]


ROOM_NOTES = [
    "Room 数据库为 askway_progress.db，版本 v3。v1→v2 将无法确认归属的旧进度迁入不可达的 "
    "legacy-unscoped 作用域，并新增 owned_snapshots、trip_state；v2→v3 为 exec_progress "
    "增加 completed 字段。",
    "TripCacheRepository 强制快照 userId 与 SessionScope.userId 一致；同版本活动选择不一致时"
    "拒绝覆盖。账号或服务地址切换会推进请求代次、清空执行会话和沿途提醒，迟到响应不能写入新作用域。",
]


MODULE_ROWS = [
    ("auth", "scrypt 口令、JWT HS256、注册/登录/当前用户、认证与资源归属。",
     "/api/auth", "依赖 USER、ACCOUNT_ACCESS；每次受保护请求检查账号仍有效。"),
    ("condition", "条件集 DRAFT/CONFIRMED 状态机、字段合并、冲突与缺失计算、确认门禁。",
     "/api/condition", "依赖 content、planning；硬字段与路线点结构由共享校验约束。"),
    ("content", "景点目录、讲解文本/音频与公开参考坐标。",
     "/api/attractions、/api/guides", "只读自有 ATTRACTION、GUIDE_CONTENT；不调用地图供应商。"),
    ("dialog", "自然语言抽取、模型/规则融合、地点增删、追问与消息持久化。",
     "/api/dialog", "依赖 content、condition、model、planning；30/min + 单账号单并发。"),
    ("experience", "发现精选、收藏、社区、媒体、举报、审核、限号与审计。",
     "/api/discover、/api/community、/api/admin", "依赖 auth、content、condition；管理逐请求鉴权。"),
    ("map", "MapProvider 抽象、在线高德/本地估算、路线候选、POI 与沿途上下文。",
     "/api/map", "上层只依赖 MapProvider；高德失败时显式本地降级。"),
    ("model", "OpenAI 兼容模型调用、降级链、熔断、JSON 条件抽取。",
     "无独立路由；状态经 /api/health", "叶子能力模块，仅依赖配置、共享类型与日志。"),
    ("planner", "候选生成、有限排序/回溯、独立校验编排、预览/采用/撤销与凭证。",
     "/api/plan", "依赖 condition、content、map、validator、planning；20/min + 单账号单并发。"),
    ("planning", "当前旅行、草稿指针、对话消息、新旅行原子切换与旅行列表。",
     "/api/planning、/api/journeys", "依赖 condition、tripplan；新草稿 CAS 校验 expectedPrefId。"),
    ("tripplan", "版本保存/读取、幂等内容哈希、乐观锁、在线刷新与离线快照。",
     "/api/trips", "保存前重新校验；读取接口 no-store；不持久化高德几何。"),
    ("validator", "对完整行程独立重算硬约束、不确定性与指标。",
     "无独立路由；被 planner/tripplan 调用", "叶子模块，不信任规划中间态。"),
]


END_RESPONSIBILITIES = [
    ("Web", "以 /discover、/community、/plan、/trips、/me 为五个主要入口；AppContext 统一管理"
     "会话、条件、对话、方案、采用/撤销、保存和内容状态。token 与外观偏好保存在浏览器存储，"
     "草稿输入按用户隔离。"),
    ("Windows Desktop", "Electron 主进程创建连接页和产品页，按服务 URL 建立独立 partition；本地"
     "回环代理转发 /api 并用秘密 cookie 限定来源。配置采用临时文件 + rename 原子写入，客户端"
     "不建立独立业务数据库。"),
    ("Android", "原生五入口；Retrofit/OkHttp 绑定服务 origin 和会话 token；Room 缓存执行快照、"
     "版本选择与进度；高德优先、自绘降级；前台定位经质量门后交给 TriggerEngine，AudioPlayer "
     "优先预置音频并在缺失时使用系统 TTS。"),
]


DEPLOYMENT_ROWS = [
    ("后端", "Node 22 + Express 4 + better-sqlite3 + TypeScript；PORT=3000；/api/health。",
     "SQLite 24 表、WAL、foreign_keys=ON、user_version=4；媒体独立目录。"),
    ("Web", "React 18 + Vite 5 + MUI 5；开发端口 5173；/api 代理至 localhost:3000。",
     "本地保存 token、主题/字号和按用户隔离的会话草稿。"),
    ("Windows", "Electron 45 + NSIS；127.0.0.1 随机端口本地代理。",
     "会话按服务地址 partition 隔离；连接配置在 %APPDATA%/AskWayDesktop；无业务 DB。"),
    ("Android", "Kotlin + Retrofit/OkHttp + Room + 高德 SDK；默认 10.0.2.2:3000。",
     "真机填写电脑局域网地址；SharedPreferences 保存会话/偏好；Room 保存执行数据。"),
    ("外部服务", "高德 Web API/SDK、OpenAI 兼容模型、系统 TTS、APP 内置 MP3。",
     "模型失败回规则引擎；地图失败回本地估算/自绘；音频缺失回 TTS。"),
]


ARCH_DECISIONS = [
    ("模块化单体优先", "单进程后端划分 11 个业务模块，先降低课程项目的部署、联调与事务复杂度；"
     "模块边界来自真实文件与依赖，不虚构微服务或独立数据库。"),
    ("服务端权威校验", "客户端提交的选择只是意图；保存前服务端基于当前条件、自有景点事实和"
     "独立 validator 重建/校验完整路线。规划器中间态不能直接成为保存依据。"),
    ("自有数据快照", "保存版本只保留自有估算、用户已确认事实、顺序/停留和校验信息；高德几何、"
     "供应商 payload 与短期凭证不写入业务库或 Room 快照。"),
    ("显式降级", "模型、地图、定位、语音任一能力不可用时，系统返回可解释的降级状态；"
     "不以假成功、0 元或伪造路线掩盖未知。"),
    ("作用域隔离", "服务端按 userId 校验归属；Android 以 origin + userId 的 scopeKey 隔离 Room；"
     "Windows 按服务 URL 隔离 Electron partition。"),
    ("凭证与幂等", "重算采用、撤销、保存分别使用短期签名凭证与哈希回执；重复请求返回同一结果，"
     "旧页面不能无凭证覆盖新条件。"),
]


API_GROUPS = [
    ("健康检查", "1", "GET /api/health", "公开；报告地图/模型状态与版本。"),
    ("认证", "3", "POST /register、POST /login、GET /me", "注册/登录限流；me 需 Bearer。"),
    ("条件", "4", "GET/PATCH /、POST /merge、POST /confirm", "需登录；确认前检查缺失与冲突。"),
    ("景点与讲解", "4", "GET /attractions、/attractions/:id、/guides、/guides/:attractionId", "公开只读。"),
    ("对话", "2", "POST /message、POST /field", "30/min + 单账号单并发。"),
    ("规划", "5", "generate、recompute、waypoint-suggestions、adopt、undo", "20/min + 单并发；no-store。"),
    ("行程版本", "5", "save、latest、list、detail、along-route-refresh-intent", "认证；no-store；保存幂等/乐观锁。"),
    ("旅行草稿", "3", "GET /planning/draft、POST /planning/new、GET /journeys", "认证；新旅行 CAS。"),
    ("地图", "5", "status、route、along-route-poi、geocode、poi", "除 status 外需登录；60/min。"),
    ("发现", "4", "列表、详情、收藏、应用", "读可匿名；写需登录；应用需条件 CAS。"),
    ("社区媒体", "16", "媒体 4；帖子 5；赞/收藏 2；评论 4；举报 1", "认证、限流、属主/可见性检查。"),
    ("内容管理", "13", "overview；discover 3；posts 3；comments 2；reports 2；users 2", "逐请求 assertAdmin；CAS + 审计。"),
]


ANDROID_ROOM_CAPTION = "Android 本地 Room 三表及用途"


MODULE_4_1_ROWS = [
    ("后端认证入口", "auth/routes.ts、auth/middleware.ts",
     "register/login/me；requireAuth/optionalAuth；Bearer 校验与 req.userId。"),
    ("后端服务与访问控制", "auth/service.ts、experience/access.ts",
     "scrypt、JWT 签发/校验、资源归属；角色/限制与 assertAdmin。"),
    ("桌面连接", "connection.cjs、main.cjs、preload.cjs",
     "URL 规范化、健康检查、原子配置、本地代理、partition、最小 IPC。"),
    ("Android 会话", "AccountFragment、AppPrefs、SessionScope、ApiClient、TripRepository",
     "登录注册、会话安装/清除、origin+userId 作用域、Bearer 注入。"),
    ("持久数据", "USER、ACCOUNT_ACCESS、connection.json",
     "账号/口令哈希、角色/限制、桌面服务地址与代理端口。"),
]


MODULE_4_1_STEPS = [
    "Android AccountFragment 读取账号/密码并推进请求代次，AppPrefs 先判断是否为同服务同账号续登录。",
    "TripRepository 经 ApiClient 调用 POST /api/auth/login；auth/service.ts 查询 USER，"
    "重新派生 scrypt 并用 timingSafeEqual 比较，再检查 ACCOUNT_ACCESS。",
    "认证成功签发 HS256 JWT；AccountFragment 确认 origin、代次与请求仍为当前后安装会话，"
    "后续请求由拦截器注入 Authorization: Bearer。",
    "桌面连接页输入根地址后，主进程规范化 URL 并请求 /api/health；失败不写配置，成功时"
    "先临时写入 connection.json 再 rename。",
    "切换服务时确认未保存路线影响，销毁旧产品窗口、更新本地代理目标、按新 partition 重开；"
    "写入失败保留旧服务窗口。产品页 /api 请求必须携带本地秘密 cookie，代理剥离 hop headers 后转发。",
]


MODULE_4_2_ROWS = [
    ("对话与模型", "dialog/service.ts、extractor.ts、rules-engine.ts、ModelService",
     "规则优先抽取；模型可用时融合，失败回规则。"),
    ("条件状态", "condition/service.ts、condition/conflict.ts",
     "条件读写、字段合并、确认门禁、冲突/缺失检测。"),
    ("规划编排", "planner/service.ts、candidate.ts、order.ts、explain.ts、receipt.ts",
     "生成、预览/采用/撤销、途经建议；有界回溯与签名凭证。"),
    ("硬约束校验", "validator/service.ts",
     "独立重算完整路线，输出 violations/uncertainties/metrics。"),
    ("地图适配", "map/provider.ts、local.ts、amap.ts、route-query.ts",
     "MapProvider；Local 估算；Amap 在线查询与显式回退。"),
    ("Web 工作流", "AppContext.tsx、PlanPage.tsx、DialogPanel.tsx、ConditionCard.tsx、ItineraryPanel.tsx",
     "对话、条件、生成/重算、采用/撤销、保存与路线修复。"),
]


MODULE_4_2_STEPS = [
    "Web 发送对话或字段编辑；路由执行认证、30/min 限流和单账号单并发。handleMessage 读取当前"
    "条件与景点目录后，先运行规则抽取，再按需调用模型并合并。",
    "事务内重新读取条件并检查 prefId 与 JSON 未变化；应用地点增删语义、重算缺失/冲突与字段"
    "状态，同时追加 PLANNING_MESSAGE。返回条件视图、未匹配地点和抽取来源。",
    "条件确认无缺失、无冲突后进入 CONFIRMED。生成请求先取已确认条件，再执行候选筛选、"
    "起终点解析、有界排序、完整路线重建和独立 validate。",
    "成功方案附 planReceipt；无解或超时以 3001/3002/3003 + HTTP 200 返回可读结果与调整建议。"
    "重算只生成预览和 proposalToken，不写当前条件。",
    "采用在事务中提交条件、写 PLAN_ADOPTION 并返回 undoToken；撤销写 PLAN_UNDO。保存和采用"
    "都会重新比对条件/方案键，旧页面凭证不能覆盖新状态。",
]


MODULE_4_3_ROWS = [
    ("服务端保存", "tripplan/service.ts、planner/receipt.ts、validator/service.ts",
     "凭证校验、自有路线重建、独立校验、幂等/乐观锁与事务。"),
    ("服务端读取", "tripplan/service.ts、planning/store.ts、content/service.ts",
     "latest/list/detail；在线刷新只作参考，不覆盖保存版本。"),
    ("Android 读取与缓存", "TripRepository、TripCacheRepository、RoomTripCacheStore、OwnedSnapshotCodec",
     "同账号读取、景点/讲解合并、scopeKey 白名单快照。"),
    ("Android 现场页", "TripDetailFragment、ProgressRepository、RouteMapHost",
     "当前/下一站、到达/完成、地图、导航、逐版本进度。"),
    ("定位与触发", "ForegroundLocationController、GuideLocationConsumer、TriggerEngine",
     "前台 30s/50m 质量门；半径、连续 3 次、10 分钟冷却。"),
    ("音频", "AudioPlayer、PlaybackSequence",
     "预置 MP3 双哈希校验；缺失回 TTS；代次防迟到回调。"),
]


MODULE_4_3_STEPS = [
    "Web 携带 planReceipt 或 reviewToken、活动和 expectedVersionNo 调用保存。服务端读取凭证、"
    "验证客户端选择，并从自有目录重建完整活动与路段。",
    "若在线路线导致时间/费用变化或校验失败，返回 REVIEW_REQUIRED 和 5 分钟复核 token，"
    "不写版本；复核通过后才进入事务。",
    "事务内按内容哈希与同旅行最新版本比较，重复内容幂等返回；版本号不匹配时拒绝。"
    "新版本以 CONFIRMED 保存，并写保存回执。",
    "Android 同服务同账号读取 latest 或指定版本，TripRepository 合并景点/讲解后缓存到 Room；"
    "游客明确选择执行版本。在线刷新只影响 onlineJourney 展示。",
    "TripDetailFragment 恢复快照和当前修订进度，前台定位更新经质量门进入 TriggerEngine；"
    "命中后 AudioPlayer 播放，实际开始时才写 played/cooldown 到 Room。",
    "断网或服务不可用时保留保存基准与已下载资料，显示真实离线提示；到达、播放和完成仍按"
    "作用域与修订恢复。",
]


SCREENSHOT_4_3 = [
    ("cross-end/web-app-v3-count-fixed.png",
     "Web 读取 Android 保存的 V3 行程（地图为本地自绘/离线估算）"),
    ("device/screenshots/003-v2-active.png",
     "Android“我的行程”正在游览修订 V2"),
    ("device/stage-b/screenshots/004-per-version-counts.png",
     "Android 历史修订选择与逐修订进度保留"),
    ("device/screenshots/002-asset-audio-playing.png",
     "Android 现场到点讲解与预置音频播放"),
    ("device/stage-b/screenshots/004-route-points-detail.png",
     "Android 路线点、停留与沿途提醒入口"),
]


MODULE_4_4_ROWS = [
    ("发现服务", "experience/service.ts",
     "文章可见性、收藏、应用 CAS 与幂等记录。"),
    ("社区服务", "experience/service.ts",
     "帖子/评论/赞/收藏/举报；先审后公开。"),
    ("媒体", "experience/media.ts",
     "结构校验、去元数据、配额与受控读取。"),
    ("治理", "experience/service.ts、experience/access.ts",
     "审核、举报处置、限号、概览；CAS + 审计。"),
    ("Web 界面", "DiscoverPage、CommunityPage、AdminPage、ProtectedImage",
     "发现、社区、管理、受保护图片。"),
    ("Android 界面", "DiscoverFragment、CommunityFragment、ContentDraftSession",
     "发现/社区、预览应用、草稿跨重建恢复。"),
]


MODULE_4_4_STEPS = [
    "发现列表只返回 PUBLISHED 文章；用户预览并编辑 2—7 个路线点后，以 expectedPrefId、"
    "expectedUpdatedAt 和客户端请求号明确应用。服务端校验可见性与点结构，事务更新当前条件，"
    "写 DISCOVER_APPLICATION 幂等记录，不自动生成或保存行程。",
    "社区帖子/评论的新建和编辑均进入 PENDING；作者可查看审核状态，其他用户不可见。",
    "管理员按 updatedAt/version CAS 审核，状态变更和举报处置写 CONTENT_AUDIT；受限账号的既有"
    "token 在下一次请求即被 requireActiveAccount 拒绝。",
    "图片上传先检查 Base64、MIME 与实际结构，再去除元数据、生成服务端文件名并写独立媒体目录；"
    "公开帖子图片可匿名读取，待审图片仅作者/管理员可读。",
    "举报只针对 PUBLISHED 目标，同一用户对同一目标已有 OPEN 时复用。前端不把审核中、被隐藏或"
    "被拒绝的内容伪装为公开内容。",
]


CI_ROWS = [
    ("Server", "Windows / Node 22.22.2；npm ci → build → test",
     "成功", "477/477 通过，0 失败；隔离 SQLite/HTTP。"),
    ("Web and desktop", "Web 14 个测试文件 + 构建；Desktop connection.test.cjs",
     "成功", "Web 380/380；Desktop 6/6。"),
    ("Android", "JDK 21、SDK 34；45 XML 静态检查 + :app:testDebugUnitTest",
     "成功", "BUILD SUCCESSFUL；项目证据 504 tests / 60 个测试套件 / 0 失败/错误/跳过。"),
]


MEASURED_ROWS = [
    ("后端交付证据", "456/456（431 既有 + 20 内容 + 5 health）", "隔离 SQLite/HTTP；历史证据，CI 已增至 477。"),
    ("Web 状态/组件", "14 组 380/380", "之后仅删除重复 region id，未重跑 380；构建与目标检查通过。"),
    ("Chromium 真实 UI", "32 项、0 pageError", "注册、精选应用、生成保存、媒体审核、管理、输入恢复。"),
    ("Android 标准回归", "504 / 60 个测试套件，0 失败/错误/跳过", "004 执行，005 继承；只改展示源码。"),
    ("Android 独立 JVM", "524/524", "与标准 504 有重叠，不能相加。"),
    ("Electron 窗口/代理", "13 项真实窗口检查、0 errors", "三个宽度、切服隔离与会话恢复。"),
    ("Windows 安装/卸载", "最终候选安装、五项 UI、同版覆盖与正常卸载通过", "干净 Windows 未执行。"),
    ("MuMu / 跨端", "V2/V3 回读、账号隔离、离线缓存、图片/评论/举报/限号", "Android 12/API 32；不代表物理 GPS。"),
    ("最终交付一致性", "5 产物 SHA、8 Web 文件、146 源码文件", "平台清单一致；git diff --check 通过。"),
]


UNEXECUTED = [
    "干净 Windows 环境安装/启动未执行；本机清空登记不等于干净系统，不能写成通过。",
    "物理手机 GPS、室外导航、其他 Android 版本和 API 33+ 单色图标未实测；MuMu 不能替代。",
    "release APK 已验签但未安装到设备；0.4.2→0.5.0 用户设备数据迁移不能宣称通过。",
    "Windows 不同版本迁移、安装器代码签名、默认浏览器外链未验证；同版覆盖升级只证明该场景。",
    "真实高德路况与收费 API 未覆盖；当前大量地图证据来自 local 估算或自绘，不得写成在线路况验收。",
    "文章开放、票价、入口等现场事实仍为 UNVERIFIED；未知不能当作已确认或免费。",
    "Android 504 与独立 JVM 524 有重叠，不能相加充数；JVM 不能替代真机定位、音频和磁盘恢复。",
]


ITERATION_ROWS = [
    ("0.2.0", "2026-10-08", "三端原型首次入库",
     "Web 规划、Android 执行、Node/SQLite 后端与 20 个景点基础资料形成可演示链路。"),
    ("0.3.0", "2026-10-09", "规划、交互与现场执行完善",
     "条件/对话、路线展示、到达状态、讲解与本地进度进一步贯通。"),
    ("0.3.1", "2026-10-10", "行程核对与断网恢复",
     "补充行程一致性检查、离线恢复和异常提示。"),
    ("0.4.0", "2026-10-17", "手机完整规划闭环",
     "Android 内完成“问途｜行程｜我的”主要流程，增加旅行组、草稿/对话持久化与逐修订进度。"),
    ("0.4.1 / 0.4.2", "2026-10-30 至 11-03", "移动界面与地图路线修复",
     "统一视觉、路线点地图/道路几何；五交通方式和 A7 真机流程由用户确认。"),
    ("G1", "2026-11-05", "路线点与 MANUAL 硬锚点",
     "2—7 个有序路线点、0—1440 分钟停留、完整区间预算/步行/日终校验。"),
    ("G2", "2026-11-06", "自由选点与前台定位",
     "地图/手工/搜索候选局部草稿；真实 SDK 选点、前台质量门和跨端恢复。"),
    ("G3", "2026-11-06", "沿途 POI",
     "沿真实路线走廊检索、分类去重、配额、失败局部提示与受控缓存。"),
    ("G4", "2026-11-09", "AUTO/MIXED 与现场轻提醒",
     "有界途经建议、预览—采用—撤销；Android 前方 150 米、角度与运动质量约束的轻提醒。"),
    ("G5", "2026-11-20", "字号、主题与可用性",
     "深浅主题、系统/应用字号、长内容与关键操作可读性完成约定范围人工验收。"),
    ("0.5.0", "2026-11-30", "产品体验与内容治理",
     "五入口、发现/社区/管理、Windows 客户端、媒体净化、路线点应用、图标 A 与跨端交付。"),
]


MEMBER_ROWS = [
    (name, student_id, responsibility, f"{name} / 2026-10-27")
    for name, student_id, responsibility in TEAM_MEMBERS
]


REFLECTIONS = [
    ("把“已确认条件”变成系统状态，而不是聊天上下文",
     "项目将 DRAFT/CONFIRMED、字段状态、缺失与冲突分开建模，保存和生成都重新读取服务端条件。"
     "这使多轮商讨、旧页面和跨端读取都有可验证的状态基础，也让“用户选定”与“现场事实已核验”"
     "不会混为一谈。"),
    ("先跑通端到端闭环，再逐层硬化",
     "从 0.2.0 的三端原型到 0.5.0，团队始终围绕“讨论—生成—保存—手机执行—讲解”主线迭代。"
     "路线点、地图降级、凭证、社区和桌面能力都在既有闭环上增量接入，没有因假想复杂度推翻可运行实现。"),
    ("把降级和未知当作一等业务状态",
     "模型、地图、定位、音频和内容核验都可能不可用。项目要求显式标注规则/本地估算/自绘/TTS/待核实，"
     "而不是用看似成功的默认值填补空白。这比单纯增加供应商能力更能保护现场决策。"),
    ("测试分层，同时如实保留边界",
     "CI、状态/组件测试、真实 Chromium、Android JVM、MuMu 和 Windows 安装分别回答不同问题。"
     "团队记录 477/380/504/524 等精确数字，也明确不能相加、不能用模拟器替代物理 GPS。"),
    ("协作需要可复现的工程约束",
     "共享类型、统一响应、迁移登记、幂等回执、签名凭证和 scopeKey 让多人并行开发仍能保持边界。"
     "CI 与交付清单帮助区分“源码已实现”“本机已测”“真机/干净环境已验证”。"),
]


IMPROVEMENTS = [
    "在干净 Windows 电脑与真实物理手机上重新完成安装、局域网连接、前台定位、室外导航和音频试听；"
    "将设备型号、系统版本、网络、权限、截图和失败恢复逐项留证。",
    "在获得授权和预算的前提下执行真实高德路况/POI 与真实收费模型调用，区分供应商结果、本地估算"
    "和用户确认事实；评估许可、配额与长期运行成本。",
    "持续核验 20 个景点的开放、票价、入口、接驳、携宠和讲解来源；未知字段保持 UNVERIFIED，"
    "建立内容复核日期与责任人。",
    "补齐安装器代码签名、正式备份/恢复、版本迁移和发布回滚流程；区分同版覆盖升级与跨版本迁移，"
    "避免把某一次设备结果外推到全部用户环境。",
    "在课程范围之外再评估多日规划、复杂多人协作、实时交通自动改道和商业化能力；在这些需求获得"
    "真实证据前，不扩张当前 P0 范围。",
]


PRS_TABLE_TITLES = {
    0: "PRS V1.2 文档属性",
    1: "PRS V1.2 版本历史",
    2: "需求参考文档",
    3: "术语与缩写解释",
    4: "目标用户群体与预期收益",
    5: "业务规则 BR01—BR10",
    6: "产品范围与交付边界",
    7: "产品角色定义",
    8: "功能性需求分类",
    9: "FR01 设置出游偏好用例描述",
    10: "FR02 生成初始行程用例描述",
    11: "FR03 商讨调整行程用例描述",
    12: "FR04 替换景点用例描述",
    13: "FR05 查看景点详情用例描述",
    14: "FR06 查看地图路线用例描述",
    15: "FR09 检索真实地点用例描述",
    16: "FR10 查询景点间路线用例描述",
    17: "FR07 保存行程用例描述",
    18: "FR08 账号登录与后端连接用例描述",
    19: "FR11 读取行程用例描述",
    20: "FR12 查看移动端行程用例描述",
    21: "FR13 查看文字讲解用例描述",
    22: "FR14 播放语音讲解用例描述",
    23: "FR15 前台到点讲解用例描述",
    24: "FR16 取得讲解语音用例描述",
    25: "用户界面需求 UI01—UI05",
    26: "软硬件环境需求 ENV01—ENV05",
    27: "产品质量需求 NFR01—NFR12",
    28: "接口与通信需求 IF01—IF07",
    29: "数据与信息保护需求 DATA01—DATA06",
    30: "总体用例之间的关系",
    31: "核心业务流程与失败恢复",
    32: "条件与访问状态转移",
    33: "业务数据与数据字典",
    34: "需求来源与验收追踪",
    35: "业务目标与验收安排",
    36: "需求分析结论与待验证事项",
    37: "需求评审报告摘要",
    38: "需求承诺",
    39: "评审检查项目",
    40: "团队成员署名与签认",
}


REQUIREMENT_GROUPS = [
    ("商讨规划（FR01—FR04）", [
        ("FR01", "设置出游偏好", "6.1.1 设置出游偏好", 9),
        ("FR02", "生成初始行程", "6.1.2 生成初始行程", 10),
        ("FR03", "商讨调整行程", "6.1.3 商讨调整行程", 11),
        ("FR04", "替换景点", "6.1.4 替换景点", 12),
    ]),
    ("地点与路线（FR05、FR06、FR09、FR10）", [
        ("FR05", "查看景点详情", "6.2.1 查看景点详情", 13),
        ("FR06", "查看地图路线", "6.2.2 查看地图路线", 14),
        ("FR09", "检索真实地点", "6.2.3 检索真实地点", 15),
        ("FR10", "查询景点间路线", "6.2.4 查询景点间路线", 16),
    ]),
    ("行程保存与账号连接（FR07、FR08）", [
        ("FR07", "保存行程", "6.3.1 保存行程", 17),
        ("FR08", "账号登录与后端连接", "6.3.2 账号登录与后端连接", 18),
    ]),
    ("移动端游览与语音资源（FR11—FR16）", [
        ("FR11", "读取行程", "6.4.1 读取行程", 19),
        ("FR12", "查看移动端行程", "6.4.2 查看移动端行程", 20),
        ("FR13", "查看文字讲解", "6.4.3 查看文字讲解", 21),
        ("FR14", "播放语音讲解", "6.4.4 播放语音讲解", 22),
        ("FR15", "前台到点讲解", "6.4.5 前台到点讲解", 23),
        ("FR16", "取得讲解语音", "6.5.1 取得讲解语音", 24),
    ]),
]


DB_TABLE_CN = {
    "USER": "账号表",
    "PREFERENCE": "条件集表",
    "JOURNEY_GROUP": "旅行分组表",
    "PLANNING_DRAFT": "当前草稿指针表",
    "PLANNING_MESSAGE": "规划对话消息表",
    "ATTRACTION": "景点目录表",
    "GUIDE_CONTENT": "景点讲解表",
    "TRIP_VERSION": "行程版本表",
    "TRIP_ACTIVITY": "行程活动表",
    "PLAN_ADOPTION": "调整采用凭证表",
    "PLAN_UNDO": "调整撤销凭证表",
    "TRIP_SAVE_RECEIPT": "保存幂等回执表",
    "DATA_MIGRATION": "数据迁移登记表",
    "ACCOUNT_ACCESS": "账号访问控制表",
    "DISCOVER_ARTICLE": "发现精选文章表",
    "CONTENT_FAVORITE": "内容收藏表",
    "COMMUNITY_POST": "社区帖子表",
    "COMMUNITY_COMMENT": "社区评论表",
    "COMMUNITY_LIKE": "社区点赞表",
    "COMMUNITY_MEDIA": "社区媒体表",
    "COMMUNITY_POST_MEDIA": "帖子媒体关联表",
    "COMMUNITY_REPORT": "内容举报表",
    "CONTENT_AUDIT": "内容审计表",
    "DISCOVER_APPLICATION": "精选应用幂等表",
}


SCREENSHOT_GROUPS = {
    "4.1.3": [
        ("desktop/connection-window.png", "Windows 客户端连接服务电脑"),
        ("desktop/installed/installed-preferences.png", "Windows 已安装客户端“我的旅行空间”"),
    ],
    "4.2.3": [
        ("browser/product/desktop-plan.png", "Web 规划工作台（含本地估算/待核实提示）"),
        ("browser/product/mobile-dark-large.png", "Web 窄屏深色大字条件确认界面（首屏局部）"),
        ("device/screenshots/002-preview-reordered.png", "Android 路线点顺序与停留编辑"),
    ],
    "4.3.3": SCREENSHOT_4_3,
    "4.4.3": [
        ("browser/product/desktop-discover.png", "Web 发现精选"),
        ("browser/product/admin-editorial.png", "Web 内容管理"),
        ("device/stage-b/screenshots/003-explicit-apply.png", "Android 精选路线明确应用确认（验收测试内容）"),
        ("device/stage-b/screenshots/003-userb-public-image.png", "Android 社区公开图文详情（跨账号图片验收测试内容）"),
    ],
}


DIAGRAMS = {
    2: [
        ("fig2_1_use_case.png", "问途系统总体用例图"),
        ("fig2_2_activity.png", "核心业务活动与状态流程图"),
    ],
    3: [
        ("fig3_1_modules.png", "系统功能模块划分图"),
        ("fig3_2_architecture.png", "系统技术架构与部署图"),
        ("fig3_3_er_core.png", "核心规划与行程域 E-R 图"),
        ("fig3_4_er_experience.png", "发现、社区与治理域 E-R 图"),
    ],
    4: [
        ("fig4_1_class_auth.png", "账号认证与多端连接模块类图"),
        ("fig4_2_seq_auth.png", "账号登录与桌面服务连接序列图"),
        ("fig4_3_class_planning.png", "商讨规划与硬约束校验模块类图"),
        ("fig4_4_seq_planning.png", "商讨规划与调整采用序列图"),
        ("fig4_5_class_execution.png", "行程版本与现场讲解模块类图"),
        ("fig4_6_seq_execution.png", "保存、跨端读取与到点讲解序列图"),
        ("fig4_7_class_experience.png", "发现、社区与内容治理模块类图"),
        ("fig4_8_seq_experience.png", "精选应用与社区审核序列图"),
    ],
}
