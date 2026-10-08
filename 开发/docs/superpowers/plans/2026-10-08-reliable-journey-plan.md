# 问途可靠行程改进实施计划

> **For agentic workers:** 使用 superpowers:subagent-driven-development 按独立模块实施并复核；没有Git仓库时保留工作区内原文件快照，不自动初始化或提交。

**Goal:** 实现可估算、可解释、可恢复的单日三端行程，关闭07审计的主要代码缺口。

**Architecture:** 根代理负责共享类型、SQLite迁移、条件与保存及安全边界；规划代理负责planner/validator；Web代理负责全部Web；Android代理负责全部Android。共享接口以设计为准，跨模块改动先协调。

**Tech Stack:** 现有Node22/Express/SQLite、React/MUI、Kotlin/Room；不增加依赖。

**Spec:** [设计](../specs/2026-10-08-reliable-journey-design.md)

## 全局限制

- 所有新文件、缓存、日志、构建输出只能在D:/AAA大三上/软件工程内；外部路径只读。
- 不运行npm安装、默认Gradle、adb或浏览器，除非先确保全部写入路径受控或按用户规则获得许可。
- 未知事实可估算并提示；已知硬冲突必须阻止保存；保留历史业务记录。
- 独立模块先回归后改码；集成后再完整验证与独立审查。

## Task 1: 共享契约与非破坏迁移（根代理）

Files: shared/types.ts, shared/validation.ts, db/index.ts/schema.sql, condition/service.ts, content/service.ts, dialog/*。
Produces: 设计中RoutePoint/TripLeg、allowedModes、openInfo.windows、petPolicy、可信度与时区字段。

- [x] 新测试：旧schema打开后新增列且USER/TRIP_VERSION行不变；allowedModes=[]拒绝；更新交通方式变DRAFT，确认后保留。
- [x] 增量列检测使用 `PRAGMA table_info`，缺列才ALTER TABLE；在迁移事务内更新user_version。
- [x] 对话默认/推断字段标PENDING并保留说明；确认将已有值升级，缺失字段不伪造。
- [x] 直接Node22+tsc编译，运行迁移与条件回归。

## Task 2: 完整规划与独立校验（规划代理）

Files: modules/planner/*, modules/validator/service.ts, tests/journey-regressions.test.mjs。
Consumes: Task1契约；Produces: rebuildJourney与含legs/终点/可信度的Itinerary。

- [x] 编写手算测试：最后一段超时、单WALK、开放窗口等待、闭馆、禁宠、未知估计、按人费用、巴士日票、截止取消、正确时区。
- [x] 实现完整试排与末段预留、统一时间工具、独立context校验。
- [x] 重算replace/removeMust为原子变更，失败不提交，输出量化差异。
- [x] 运行新测试与原17后端回归，保留原断言的业务意图。

## Task 3: 保存与安全（根代理）

Files: tripplan/service.ts/routes.ts, map/*, config.ts, auth/*, app.ts, shared/*。
Consumes: rebuildJourney；Produces: 新TripDetail、默认关闭跨请求缓存、配额与会话边界。

- [x] 测试保存末段/模式/条件指纹、旧版本兼容、保存中条件竞争、限流与令牌归属。
- [x] 仅本地自有估算进入journey_snapshot；高德几何保持当次响应，原始响应不落库。
- [x] 把成本校验与完整context连接到保存；新增版本标记Asia/Shanghai，读取旧版不转换。
- [x] 使用crypto.scrypt异步接口和自有轻量限流中间件，测试冷却/恢复及并发上限。

## Task 4: Web可解释规划（Web代理）

Files: Web src/api/types.ts, state/AppContext.tsx, condition/dialog/itinerary/map/trips以及tests。
Consumes: Task1/2/3接口。

- [x] 回归allowedModes、原子替换、更新后量化解释、IME、失败保留草稿和session边界。
- [x] 展示完整起终点/末段与逐项未知提示，只有真实几何才称道路路线；高德导航链接兜底。
- [x] 统一新时区与旧数据回退，地图effect清理，保持原主流程可发现。
- [x] Node22直接tsc/vite与状态测试；不把替身测试当浏览器验收。

## Task 5: Android可靠执行（Android代理）

Files: Android data/local, trip, data/ApiClient, guide, location, map,纯逻辑tests与runner。
Consumes: version.userId、RoutePoint/TripLeg/timeZone/warnings增量。

- [x] Room v2迁移保留原进度，新增scope、快照、execution/latest指针。
- [x] 测试作用域/版本选择/缓存白名单，持久化恢复替代进程内唯一快照。
- [x] 不可变请求身份、HTTP业务码与取消穿透，进度原子字段更新。
- [x] 定位gate、成功播放登记、TTS代次和主线程、导航跳转。
- [x] 扩充纯JVM编译和真实仓库fake-api测试，明确Room/Fragment真机边界。

## Task 6: 集成、证据与交付（根代理＋独立审查）

- [x] 全量受控验证：后端新旧回归、72规则断言、Web状态/构建、Android可执行测试。
- [x] 审查跨端接口、迁移非破坏性、未知提示、末段一致性、身份与取消竞态。
- [x] 检查完整Android构建是否能在工作区缓存完成；若工具可能外写，准备明确路径/大小/时长/清理说明再请求许可。
- [x] 更新改进记录与验收清单，记录仍需实地核验的事实，不编造真机或调研结果。

## 2026-10-08 续作收口

任务1–6的本地实现、独立复核和可执行验证已完成；详细证据见开发目录08改进交付报告及docs/upgrade-2026-10-08。最终后端77项、Web37项、Android标准Gradle40项、独立JVM46项（其中40项重合，新增6项真实播放器＋Android API替身），另有3项SQLite迁移测试。两份APK已完整重建、验证签名并复制到交付目录。

续作补齐了末段交通方式的保存与指纹、TTS初始化超时重试、库外地点保存范围提示及别名一致性。通过真实启动脚本完成本地HTTP生成、保存和读取，得到7景点、8路段、338分钟的估算方案；记录不冒充浏览器或手机验证。临时测试服务已结束。

仍需人工/设备完成的事项：Redmi手机安装、定位与音频表现、网络/进程恢复的真实操作、现场开放/票价/入口/携宠事实。交付目录的真机验收记录表所有项目均保持待测。本计划中的完成项仅指已授权且可在本地工具中落实的实现和验证。