# 问途手机商业产品体验改造设计

日期：2026-10-16。用户已批准本设计的总体方向并要求实施。

## 目标与范围

手机作为主要入口，完成需求对话、条件核对、路线生成、局部调整比较、采用/撤销、保存、历史查阅及现场游览。一级导航固定为「问途｜行程｜我的」。采用白色/浅灰/海蓝，减少技术配置和版本术语在首页的占用。使用现有 Kotlin/XML、Material3、Retrofit、Room、Node22/Express/SQLite，不安装依赖、不替换技术栈。

## 结构与职责

问途页包含欢迎/示例、对话消息、可编辑的条件摘要、路线预览、明确的当前操作；方案由地图/景点顺序/汇总承载，局部移除或替换先比较后采用。行程页按一次旅行展示卡片，其修订版位于卡片内部。我的页管理登录注册、出行偏好说明、离线资料状态、服务地址及反馈说明。游览页强调当前站/下一步、地图、导航与讲解；保留固定播放器以及可撤销到达/完成。

每个账号同时有一份活动草稿。新建规划创建新条件和旅行组，保留已保存历史。进程重启恢复自有条件和消息；未保存在线路线需要重新生成。历史行程可查看和执行，当前草稿负责继续修改和保存。原有旧版本每用户归入一个明确的历史行程组，不猜测旧记录对应多次旅行。

## 服务端增量契约

- GET `/api/planning/draft`：`{journeyId,title,condition:ConditionView,messages:[{id,role:'user'|'assistant',text,createdAt}]}`。
- POST `/api/planning/new`：`{expectedPrefId:string}`，返回 Draft DTO；检查当前草稿身份，与既有修改操作互斥，创建新条件和旅行组。
- GET `/api/journeys`：`{total,items:[{journeyId,title,tripDate,versions:TripVersion[],latestVersionId,latestVersionNo}]}`。
- 既有 condition/dialog/plan/trips API 保持兼容；全账号 versionNo 和 expectedVersionNo 不变。内容去重比较限定旅行组，同内容不同旅行应保存为不同版本。
- 保存快照的 summary 增加 journeyId/title 自有元数据，供离线客户端分组；旧快照仍能解码。
- 消息持久化限用户文本和由自有条件生成的确定性回复；异步对话捕获 prefId 并阻止迟到结果写入新草稿。

## 手机接口与文件边界

PlanningApi/PlanningDto/PlanningRepository/PlanningSession/PlanningFragment 位于独立 planning 模块。JourneyApi/JourneyDto 用于旅行集合，不修改 AskWayApi 的既有测试契约。ApiClient 新增对应工厂方法，由集成者统一修改。主 Activity 暴露 `showPlanning()`、`showTripList()`、`showAccount()`、`showTripDetail()`；规划保存后通过 `showTripList()` 继续，不擅自切换执行版本。

## 状态与可靠性

请求捕获 SessionContext 并校验 scope、epoch、请求代数和条件身份。采用/撤销/保存结果不确定时保留原请求并提供同凭证重试，不能承诺未保存，不能静默更换版本基准。方案凭证、provider payload、调整/撤销/保存复核凭证只放进程内存，不写 Bundle/SharedPreferences/Room。条件变化使旧方案不可保存。无解和超时仍展示业务返回的候选/建议。保存复核先展示变化，确认后继续。账号切换/服务器切换保持旧缓存隔离；同账号续登失败保留本机执行入口。

地图/交通失败可降级但来源清楚。费用/步行不完整保留未知标识。定位权限、信号、地图授权、播放失败都有具体恢复操作。登录注册移到我的，未登录首页仍可看到说明和示例。

## 验证与交付

新增真实 SQLite/HTTP 回归覆盖草稿隔离、消息恢复、旅行归属、内容去重和旧数据迁移。手机 JVM 覆盖业务候选、账号迟到响应、条件失效、结果不确定重试、组内版本和离线恢复。完成现有 server/web 回归、Android 标准单测与 debug/release 离线构建。制作源码对应的界面预览与验收记录。没有真机运行的项目保持待验证，不能把构建或静态检查当作实地通过。

所有创建、修改、缓存、临时输出仅在 D:/AAA大三上/软件工程。外部工具与既有依赖只读。构建使用 scripts/build-android-workspace.ps1，Node22 使用既有可执行文件并重定向 TEMP/TMP；不启动会写外部配置的浏览器、adb 或安装器。继续当前功能分支，避免工作区外 checkout 和受保护 .git 写入。
