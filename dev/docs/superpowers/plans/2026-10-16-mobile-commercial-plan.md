# 问途手机商业产品体验 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox syntax for tracking.

**Goal:** 在手机内实现完整旅行规划和游览流程，以问途/行程/我的组织产品。

**Architecture:** 增量扩展现有服务端旅行归属和草稿消息；Android 新增独立规划与旅行集合 API，复用会话、地图、缓存和执行保护。主导航/账号/行程由独立模块负责，集成者统一修改 ApiClient、版本与交付脚本。

**Tech Stack:** Kotlin/XML/Material3/Retrofit/Room；Node22/Express/SQLite。

**Spec:** ../specs/2026-10-16-mobile-commercial-design.md

**完成状态（2026-10-17）：** 下列实施和电脑侧交付项已完成。Android最后一项登录切页问题已经修复并独立复核，标准单测92项、独立JVM套件107项通过，debug/release重新构建和签名校验通过。服务端/Web沿用2026-10-16最后复验记录。证据见[交付与验证报告](../../commercial-2026-10-16/交付与验证报告.md)和[最终代码审查](../../commercial-2026-10-16/final-code-review.md)。真机安装和运行仍按验收表待测，不包含在下列电脑侧完成状态中。

## Global Constraints

- 所有写入仅在 D:/AAA大三上/软件工程，缓存/临时输出使用 .agent_cache/.agent_tmp。
- 不安装依赖、不下载、不改全局配置；外部既有工具只读；不提交或推送 git。
- Android minSdk24/compileSdk34/targetSdk34，现有依赖版本不变。
- 一级导航固定「问途｜行程｜我的」；白/浅灰/海蓝；用户文案使用规划/保存/游览。
- 旧 API、账号隔离、离线缓存、逐版本进度及签名兼容。
- 在线路线及全部短期凭证仅放内存；不确定操作用原载荷重试。

## Task 1: 旅行分组与持久草稿

Files: server db schema/index, modules/planning service/routes, dialog/service, tripplan/service, app routes, tests/mobile-planning.test.mjs.

Interfaces: Draft/Journey 契约见 Spec；旧 /api/trips 和全用户版本基准不变。

- [x] 写 HTTP/SQLite 失败测试：首次 GET draft 200；POST new 后 prefId/journeyId 改变；旧消息保留在旧组且新消息列表为空；跨账号读取不泄漏；同内容新旅行新增版本；迁移旧版本仅一个历史组。
- [x] 用既有 Node22 编译和执行测试，记录 RED。
- [x] 实现新路由与迁移，限定保存去重到当前旅行；异步对话捕获草稿身份。
- [x] 验证新测试和原服务端回归，记录 GREEN。

```ts
const next = await post('/api/planning/new', {expectedPrefId:draft.condition.preference.prefId});
assert.notEqual(next.journeyId,draft.journeyId);
assert.deepEqual(next.messages,[]);
```

## Task 2: 手机规划流程

Files: data/PlanningApi.kt, data/dto/PlanningDto.kt, planning/*.kt, res/layout/fragment_planning.xml, planning JVM tests. ApiClient 由集成者修改。

Interfaces: PlanningFragment；ApiClient.createPlanningService(session)；Activity 的 showAccount/showTripList。新增 draft/new API 与 Task1一致。

- [x] 写真实 repository 行为失败测试，覆盖业务候选、迟到会话、生成期间条件变化、保存复核和同载荷不确定重试。
- [x] 记录 RED 后实现专用 PlanningOutcome.Data/Failure/Stale；所有状态与凭证仅内存，重启从 Draft 恢复自有条件和消息。
- [x] 实现欢迎/示例/输入/摘要编辑/确认生成、地图路线预览、逐站移除替换、变化比较采用撤销、保存复核和继续行程入口。
- [x] 统一 Gradle 编译单测后修复，记录 GREEN。

```kotlin
assertTrue(outcome is PlanningOutcome.Data)
assertEquals("TIMEOUT_WITH_CANDIDATE", (outcome as PlanningOutcome.Data).data.status)
assertEquals(originalSaveRequest, fake.requests.last())
```

## Task 3: 主导航、我的与旅行卡片

Files: MainActivity, account/AccountFragment, trip/TripListFragment/TripCardAdapter/JourneyGrouping, data/JourneyApi/JourneyDto, trip DTO/codec additive fields, res layout/menu/drawable/values。TripDetailFragment 逻辑由集成者负责。

Interfaces: Activity showPlanning/showTripList/showAccount/showTripDetail；Journey DTO与Task1一致；ApiClient.createJourneyService(session)。

- [x] 写分组行为测试：同journey多个版本归一张卡；不同journey不混合；legacy旧记录归历史组；所选执行版本和进度不随刷新变化。
- [x] 记录 RED 后实施三导航、账号与服务设置页、旅行卡片和组内修订选择，保留本机离线入口。
- [x] 重排游览 XML，保留全部既有 binding ID 和固定播放器；全局资源统一色彩/尺寸/按钮语义。
- [x] 与 Task2 集成后由统一 Gradle 验证，记录 GREEN。

```kotlin
assertEquals(2, groupJourneys(listOf(aV1,aV2,bV1)).size)
assertEquals(listOf("a1","a2"), groupJourneys(listOf(aV1,aV2)).single().versions.map { it.versionId })
```

## Task 4: 集成、验证与交付

Files: ApiClient.kt，必要的游览逻辑/验证脚本，版本配置，交付/AskWay-0.4.0，docs/commercial-2026-10-16。

- [x] 新增 API 工厂复用捕获 scope/token 的现有 client；接通三个模块并核查每条 Spec。
- [x] Android :app:testDebugUnitTest 和 server/web 原回归；失败复现后修正。
- [x] 独立任务审查与跨模块最终审查，处理重要发现。
- [x] debug/release 离线构建，核对版本、签名、资源、ARM64库、音频；生成校验和与试用说明。
- [x] 制作界面预览并检查布局，明确预览/构建/JVM/真机证据区别；交付最终源码和 APK。
