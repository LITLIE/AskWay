# Android RouteStop / MANUAL G1 实施与验证

**最新验收（20:23）**：独立复审发现的缺失/部分/null 坐标误补零问题已修复。标准 **173**、独立 JVM **188** 全通过，已实际使用 `browser/attempt-1/cross-end.json` 跑通两组跨端往返。原 19:50 报告作为历史保留；后续修正详情与命令见本文末尾。

完成时间：2026-11-05 19:50 +08:00。基线 `fa29d3f`，Android `0.4.2 / versionCode 7` 保持不变。无提交、推送、worktree、依赖安装或子代理；写入仅本工作区 Android 源码/测试/临时构建与本轮 Android 证据。未修改共享 fixtures、server、web、contract.md 或其他任务代码。Android 构建已释放，可由 root 运行浏览器导出后的最终回归与 APK 构建。

## 已实现行为

- DTO 末尾追加默认兼容字段：`PreferenceDto`、`ItineraryDto`、`JourneyDto`、`TripLatestDto`、`OnlineJourneyDto` 的 `routeStops / waypointMode`，行程 DTO 的 `stayEvents`；`TripLegDto` 的 `stageIndex / fromStopId / toStopId`；`RoutePointDto.stopId`，活动和 Spot 的 `stageIndex`。新增 `RouteStopDto` 与 `StayEventDto`。默认 `MANUAL`；未解析文字的 `coord` 为 null，不补 `(0,0)`。
- `RouteStops.valid` 覆盖 2–7 个有序点、role、唯一 stopId、有限坐标/范围、来源与 library ID 关系、verified=false、停留与文字长度、同址端点、重复相同停留/note；只用于新方案，不将新端点规则套到旧缓存。
- `PlanningState.canSave` 允许持有效凭证、确认条件、已通过原校验且 routeComplete 的纯锚点路线；plan 与 authoritative Preference 的 RouteStop 列表和模式必须一致。旧协议无新字段仍保留原非空库内活动和库内起终点限制。原 proof、optimistic version、结果不确定重试保持。
- `PlanningRepository` 预览/采用/自动补查采用允许合法纯锚点路线；已有条件比对自动包含坐标、顺序、停留、模式。真实保存入口 `PlanningFragment` 使用新的 guard，并修正按钮/阻断文案。
- 新的 `PlanningMapSpots` 与 `TripSnapshot.mapSpots` 呈现全部用户锚点；锚点、活动分别使用 `@route-stop:`、`@activity:` 身份空间，同名异坐标及 stopId 与活动 ID 相同均不会折叠。地图专用锚点不进入活动/进度/讲解列表；库内活动与讲解保留。明确用户选定的 `(0,0)` 可显示，而旧缺坐标哨兵仍不被当成地点。
- 规划时间轴按锚点区间呈现活动及交通；恢复页、行程卡、地图、提示均显示全部锚点，区分“仅经过”和“用户停留”，显示“未核验”“该地点由你选定，位置可能变化”。纯锚点页不声称“景点已全部完成”。G2 的 Android RouteStop 编辑器未实现，符合本轮范围。
- `TripRepository` → `TripSnapshot` 传递新字段；`sameSelectionAs` 纳入有序锚点、模式、停留身份/分钟、活动 stage 与交通 stage/from/to 身份，防止同版本刷新错写坐标/顺序/停留。在线 overlay 必须匹配相同锚点选择。
- `OwnedSnapshotCodec` 追加 schema 4，读取 schema 1–3；显式私有 whitelist 投影保存 RouteStop、stayEvents、selectionLegs 与本地 estimate 的新 stage/stopId 字段。在线几何、steps、候选、供应商字段、查询信息和凭证不进入缓存。`SELECTION_ONLY` 只保留交通选择/端点引用与用户停留，交通时间和停留时间戳为空/待查询；已有 `LOCAL_ESTIMATE` 自有时刻继续保留。库外 attractionId 不写入 RouteStop 白名单，verified 固定 false。
- `TripCacheRepository` 真实写入、读取、恢复和 history 路径保持；新增 `TripCacheStore / RoomTripCacheStore` 将 I/O 边界显式化，实际 Context 构造仍使用原 AppDatabase 与 `db.withTransaction`。账号和服务器 scope 隔离及延迟刷新保护保留。

## 修改路径（均在 dev/askway-android）

生产：`app/src/main/java/com/askway/app/data/dto/{PlanningDto,JourneyDto,TripDto,RouteStopDto}.kt`；`data/local/{TripCacheRepository,RoomTripCacheStore}.kt`；`planning/{PlanningState,PlanningRepository,PlanningFragment,PlanningMapSpots}.kt`；`trip/{TripModels,TripRepository,OwnedSnapshotCodec,TripDetailFragment,TripCardAdapter}.kt`；`map/MapRouteGeometry.kt`。

测试：新增 `app/src/test/java/com/askway/app/trip/{RouteStopContractTest,RouteStopCacheRoundtripTest}.kt`，扩展 `app/src/test/java/com/askway/app/planning/PlanningRepositoryTest.kt`。原断言未删除、未 skip。独立 runner 收录所有新增生产源及测试，并添加仅 JVM 使用的 Room annotation / fail-fast store 编译替身和 README 范围说明。

## 实际执行证据

执行目录：`D:\AAA大三上\软件工程\问途立项\dev\askway-android`。下表时间均 +08:00。

JVM 命令（每行 RunName 如下表）：

```powershell
& 'C:\Users\wzc\.cache\codex-runtimes\codex-primary-runtime\dependencies\native\powershell\pwsh.exe' -NoProfile -File scripts/run-pure-jvm-tests.ps1 -ReadOnlyDependencyRoot 'D:\AAA大三上\软件工程\.agent_cache\askway-gradle\caches\modules-2\files-2.1' -JavaExecutable 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' -RunName <run>
```

| RunName | 起止时间 | 退出码 | 实际结果 |
|---|---|---:|---|
| route-stops-red | 19:24:02–19:24:38 | 1 | 168 tests / 3 failures：新增纯锚点保存、坐标/停留身份、codec 丢锚点行为按预期红灯 |
| route-stops-core | 19:28:03–19:28:22 | 0 | 168 tests / 0 failures |
| route-stops-cache-red | 19:35:00–19:35:13 | 1 | 新增测试括号拼写导致编译错误，0 tests；保留原日志 |
| route-stops-cache-red2 | 19:36:23–19:36:44 | 1 | 179 tests / 1 failure：旧方案不能复用新锚点条件的真实 guard 缺口 |
| route-stops-green | 19:38:16–19:38:31 | 1 | 新增测试 fake 作用域误解析 condition()，编译错误，0 tests；保留原日志 |
| route-stops-zero-red | 19:39:12–19:39:33 | 1 | 184 tests / 1 failure：显式 `(0,0)` 锚点漏画 |
| route-stops-green2 | 19:40:49–19:41:10 | 0 | 184 tests / 0 failures |
| route-stops-final | 19:49:26–19:49:48 | 0 | **184 tests / 0 failures**，Gradle 跨模块测试修正后的最终独立 JVM |

标准命令（两次）：

```powershell
& 'C:\Users\wzc\.cache\codex-runtimes\codex-primary-runtime\dependencies\native\powershell\pwsh.exe' -NoProfile -File ../scripts/build-android-workspace.ps1 -Task ':app:testDebugUnitTest' -RerunTasks
```

| 证据目录 | 起止时间 | 退出码 | 实际结果 |
|---|---|---:|---|
| route-stops-standard | 19:42:37–19:43:48 | 1 | 生产 Fragment/Room 编译成功，新增测试跨模块 smart-cast 编译失败；**本次执行 0 tests**。留下的旧 149 XML 已标 `countsAreStale=true`，不算本次通过 |
| route-stops-standard-green | 19:45:54–19:47:08 | 0 | **169 tests / 0 failures / 0 errors / 0 skipped**；17 XML 全部本轮生成，31 tasks 全执行 |

基线标准 149 → 169；独立 JVM 164 → 184。两组有重合，分别记录，不相加充作独立覆盖。最终新增共 20 个 @Test（RouteStopContract 10、CacheRoundtrip 6、PlanningRepository 4）。标准构建有现存 Fragment safe-call 警告及测试中 Java `user.dir` 平台类型警告，不影响编译或测试；独立最终编译无 Kotlin warning。没有设备测试、没有 APK 构建。

每个 run 原日志与 run.json 在 Android `.agent_tmp` 下；可审阅归档已复制至 `dev/docs/route-stops-2026-11-05/android/` 对应同名目录。标准完整 build.log 与 XML 在下一次 Gradle 覆写前已保存。`git diff --check` 无空白错误（仅既有 Windows LF/CRLF 提示）。

## 跨端入口与证据边界

`RouteStopCacheRoundtripTest.configuredBrowserExportMustExistAndTraversesTheActualProductionPipeline` 读取进程变量 `ASKWAY_ROUTE_STOPS_EXPORT`。支持 `{data: TripDetail}`、`{trip: TripDetail}` 或 TripDetail 顶层载荷；root 计划的 `{data: TripDetail, expectedRouteStops: saved.routeStops}` 可直接使用。设置变量时文件必须存在，必须有四个有序锚点，任何缺失/坏 JSON/字段不一致均失败，不允许跳过。逐点比较 stopId、name、role、source、system、verified、lat、lng、stayMinutes、note、attractionId，并断言 leg/stay 身份与账户隔离。流程确实执行 `TripLatestDto -> TripRepository -> TripSnapshot -> OwnedSnapshotCodec.encode/decode -> TripCacheRepository.cacheLatest/select/restore/history`。

本次变量尚未设置，因此最终日志明确输出 `shared fixture regression; browser export not configured`；**不宣称浏览器跨端已验收**。共享 `fixtures/route-stops.json` 已实际消费 0/1/5 途经点、同名异坐标两途经及停留、invalidCases、旧 JSON，并覆盖旧快照。root 后续设置变量运行标准与 JVM 最终回归即可。

HTTP 边界为完整 API fake；持久层为内存 TripCacheDao 和事务执行边界替身。生产 TripRepository、TripSnapshot、OwnedSnapshotCodec、TripCacheRepository 均运行，真实 Android Room adapter 已经标准编译；**没有声称实际 Android Room 磁盘、重启进程、真机地图 SDK 或讲解实机通过**。这些由后续设备验收补充。

## 20:23 独立复审后坐标解析修正与真实浏览器导出验证

复审复现了 `CoordinateDto` 的历史默认值在 RouteStop 上产生的缺口：`coord:{}`、只有一个分量、null 成员会通过 Gson 反射变成 0，从而把未解析草稿当作已确认坐标。修正没有改变 `CoordinateDto` 的构造默认值，也没有改变 schema 1–3 的旧起终点解析。

本次只修改 `RouteStopDto.kt`、`OwnedSnapshotCodec.kt` 和 `RouteStopContractTest.kt`（以及本报告/证据）：新增字段级 `RouteStopCoordinateAdapter`，仅挂在 `RouteStopDto.coord` 与白名单 `OwnStop.coord`。只有同时存在、为 JSON 数值、有限且范围合法的 lat/lng 才构造坐标；空对象、部分对象、null 成员、字符串数值返回 null。显式数值 `{lat:0,lng:0}` 保留，原有保存、地图和 codec 测试继续验证它合法。

schema 4 decode 对含未解析 RouteStop 坐标的整份缓存返回 null，防止坏缓存复活；encode 在落白名单前拒绝缺失/无效坐标。没有对旧快照新增同址端点等业务限制。所有原 169/184 断言保留，新增 4 个 @Test；共享 fixture 的四个坐标 invalidCases 由 root 追加，本代理只消费、不修改。

实际命令为上文相同 JVM/Gradle 命令；JVM RunName 分别 `route-stops-coordinate-red`、`route-stops-coordinate-green`，标准仍为 `:app:testDebugUnitTest -RerunTasks`。green JVM 与标准都通过进程级变量指定：

```powershell
$env:ASKWAY_ROUTE_STOPS_EXPORT = 'D:\AAA大三上\软件工程\问途立项\dev\docs\route-stops-2026-11-05\browser\attempt-1\cross-end.json'
```

该变量仅在测试子进程期间设置，结束后恢复原进程值；未改系统环境。起止时间均为 2026-11-05 +08:00：

| 运行 | 起止时间 | 时长 | 退出码 | 测试结果 |
|---|---|---:|---:|---|
| coordinate-red JVM | 20:18:45.762–20:19:11.539 | 25.776 秒 | 1 | **188 tests / 4 failures**：shared empty-coord、真实 Gson 误补零、schema4 decode 误接受、schema4 encode 可写未解析点；均为预期行为红灯 |
| coordinate-green JVM | 20:20:46.092–20:21:08.439 | 22.347 秒 | 0 | **188 tests / 0 failures**；真实浏览器 export 已消费 |
| coordinate-standard Gradle | 20:22:33.852–20:23:50.860 | 77.008 秒 | 0 | **173 tests / 0 failures / 0 errors / 0 skipped**；17 XML 均新生成，31 tasks 全执行；真实浏览器 export 已消费 |

两组日志/标准 XML 均实际包含 `ROUTE_STOP_CROSS_END: browser export -> TripLatestDto -> TripRepository -> OwnedSnapshotCodec -> TripCacheRepository -> restore; 4 ordered anchors checked`。这是实际 Web 保存结果进入 Android 生产 DTO/仓储/codec/cache 的自动化往返证据；HTTP 与 DAO I/O 仍为已说明的边界替身，不扩大为真机或真实 Room 磁盘验收。

证据已归档 `dev/docs/route-stops-2026-11-05/android/route-stops-coordinate-{red,green,standard}/`，含 run.json、完整日志，标准目录另含全部 XML。标准日志在下一次 Gradle 覆写前已复制。`git diff --check` 通过。构建占用已释放；没有提交、APK构建、依赖安装、工作区外写入或修改其他端文件。
