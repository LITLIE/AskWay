# 路线升级需求与证据审计

本次更新只读取当前源码、实施计划、测试正文和已落盘证据，更新状态文档；未运行构建、测试、网络请求、安装或真机工具。项目为 `D:\AAA大三上\软件工程\问途立项\dev`。R1–R7 编号按主任务提供的原始需求对应，A1–A7 按实施计划验收对应。最终回归依据 `final-verification/verification.json`（2026-10-31T21:11:30.310Z），最新浏览器依据 `browser-live/result.json`（21:03:25.447Z至21:03:36.557Z）；原失败attempt和旧Android构建保留为历史，不能混作最新结果。

“证据充分”限定为表内所述行为，必须有实际字段、执行断言或真实渲染元数据；不以测试名称、注释、源码关键词、构建成功代替真实运行。合成 fixture 证明契约与呈现规则，不能证明高德实际道路或真机行为。

## R1–R7

| 编号与需求 | 当前实际实现与证据 | 判定与未决项 |
|---|---|---|
| R1 五种方式、allowedModes、SQLite/模型/validator/planner/DTO/条件选择 | server `shared/types.ts` 的集中注册表为 WALK/BIKE/BUS/DRIVE/TAXI，旧默认三种保留；validation 使用该枚举，schema SQLite仍存字符串并保留旧默认；model adapter列出五种意义。planner真实候选排序及允许列表过滤包含DRIVE/TAXI。validator实际断言TAXI全组三人仍计36元、未知TAXI不补0、DRIVE费用未知成为uncertainty，BUS本地日票20元/人只计一次。Android TravelModes与Web方式注册表/条件选择覆盖五项和场景。真实A1全部五mode生成且各腿方式匹配。 | 指定方式/费用/允许列表行为证据充分。SQLite注释本身不构成枚举验证证据，枚举校验来自实际schema/model/validator执行链；不宣称重新设计迁移或更改旧默认。 |
| R2 连续有效几何、FULL/PARTIAL/NONE、gaps、估算不实线、非FULL每段一次补拉 | server `route-geometry.ts` 遇非法token先flush原连续run，再记录gap；分段保留原stepIndex。首尾/断开两端是请求端点或已有原坐标；只有FULL且原边界字面相同才有兼容polyline。Web `types.ts` 与Android `MapRouteGeometry.kt` 拒绝伪FULL、估算实线和旧polyline隐式确认。补拉Web session记seq、Androidattempted集合；FULL/零移动/离线不耗额度。实际A3 SDK：NONE0实6虚，PARTIAL2实6虚，非法FULL0实6虚。 | 几何/一次补拉契约及指定A3呈现证据充分。PARTIAL含非法整段时客户端可以丢弃该非法片段，但不会删除坏点后重新连线；有效provider片段保留。A3输入明确为人工fixture。 |
| R3 最多三条真实候选、默认推荐、道路/时距费、步骑能力空数组、切换重算并比较采用撤销 | `route-parser.ts` 只解析实际paths，withRouteChoices截断1–3并去嵌套alternatives；第一条推荐、多条含推荐、单条空数组。公交先真实transits排序；planner可依全程约束选择软件推荐并保留原时距数据。server route selection只能选择已签名计划或同账号/端点/方式/出发日时进程quote，客户端不提交时距费；重建全部腿/活动时刻后独立validate。HTTP singular/batch/refresh正文已转发。`route-selection.ts` 已从replacement拆除alternatives后构造命中候选，`route-selection.test.mjs` 断言每项没有嵌套alternatives。Web/Android保留人工意图围栏，不让自动补查覆盖人工撤销；真实GUI方案2时距/校验/11原步骤/补拉后选中保持及撤销恢复本次preview.before均通过。 | 指定候选、重算和Web实际比较采用撤销有证据；之前候选嵌套与人工undo问题已修且有断言/最新实际GUI结果。Android真实交互仍属A7待验。 |
| R4 steps字段/原指令、Android段详情/图标/剩余公里分钟/转向点、WebTimeline与步骤联动及步骤hover地图片段加粗 | 道路parser按v3/v4 instruction/road/distance/duration和v5 instruction/road_name/step_distance/cost.duration/navi读取；未知动作UNKNOWN，不从instruction推断。Android详情实际逐条展示原instruction、道路/米/分钟，整段剩余公里分钟；MapRouteGeometry在可确定且该步无gap的原首点生成turnPoints，自绘符号不引入DrivingRouteOverlay。WebTimeline使用steps原文，步骤hover传入对应stepIndex使AmapMap片段加粗，CanvasMap也消费hoveredStep绘制高亮。A2真实WS→API→DOM一致。 | 用户要求的步骤联动与步骤hover片段加粗有源码/测试证据；Android实际SDK交互属于A7待验。Canvas地图反向hover未列入用户原R4要求，不列缺项。 |
| R5 共享契约先行、三端DTO与同一fixture的段数/mode/seconds/quality一致 | fixture `fixtures/route-experience.json` 明示synthetic=true，5段；mode `[WALK,BIKE,BUS,DRIVE,TAXI]`，seconds `[120,240,780,360,420]`，quality `[FULL,PARTIAL,NONE,FULL,NONE]`。server测试实际fixture provider→rebuildJourney→JSON序列化/反序列化断言5段及seq/mode/seconds/quality/source；Android实际Gson每腿转TripLegDto→MapRouteGeometry并断言5段、各mode/秒/quality和4实3虚；Web实际JSON.parse比同5段mode/秒/quality/source，再buildPoints得到6点、质量数组一致、routeLines得到4实3虚。 | 用户指定共同fixture的段数、方式、耗时、质量证据充分，不扩展成三端所有DTO/所有畸形输入或真机行为已验证。阶段源文件基线与回滚证据另见下文。 |
| R6 降级原因码与UI文案、ESTIMATED/CONFIRMED旧含义 | provider明确UNCONFIGURED/TIMEOUT/NO_RESULT/GEOMETRY_GAP/PARSE_FAILED/NETWORK_ERROR/INVALID_KEY；非FULL字段保留原因，降级清polyline/steps/实线片段。Web/Android根据quality/source展示路线待查询、认证/网络/超时等原因，旧快照按NONE。validator对未知交通费用和估算保留ESTIMATED，对公交出发改变给TRANSIT_QUERY_TIME_CHANGED；保存仍用独立校验与原CONFIRMED版本机制。实际provider、renderer和validator断言覆盖；A4临时后端受控网络失败的真实API/高德SDK页面显示NETWORK_ERROR与路线待查询。 | 原因码和状态语义有程序证据，指定受控网络故障GUI已通过；不扩大声称OS断网或真实Key失效已验。 |
| R7 主流程≤5s、补拉≤3s、并发≤3、mode+strategy缓存、私钥与原数据不持久化 | generate固定5000ms上限、RouteCache传绝对deadline并在末段保留本地恢复窗口；补拉queryRouteWithBudget固定3000ms，账户最多3槽且非合作provider未结束不提前释放；客户端各3worker/Semaphore(3)且逐段3s。实际非合作provider断言<3300ms，最终回归日志实测3012ms；真实A1五次全部<2.5s，WS最大并发3。AMap缓存键含mode/strategy/时日/候选数，cache仅Map/Lru且默认需显式TTL启用；HTTP map route设置no-store；日志只event/reasonCode/mode。quote仅进程Map限额/TTL。Web几何仅React/module内存，AndroidRefresher仅内存；真实路线保存前重建自有估算或selection-only，数据库白名单不保存在线几何/steps/receipt。浏览器最终安全元数据不落URL查询、坐标串、原指令、原WS JSON、密钥、receipt、HAR或DOM HTML。 | 指定预算与存储/日志路径有源码和执行证据；不能把一次现场<2.5s宣称所有网络条件永远<5s，超时由有界返回/降级处理。实际浏览器证据范围依据README，未把元数据视为高德原响应持久化。 |

## A1–A7

| 验收 | 已落盘实际证据与范围 | 判定 |
|---|---|---|
| A1 珠海七站五方式真实生成 | `live/route-live-2026-10-31T20-08-06-203Z-d73ba2ff.json` main五项全部OK、7活动/8腿，2腿零移动，elapsedMs WALK2495/BIKE1708/BUS2389/DRIVE1794/TAXI1725。移动段WALK/BIKE/DRIVE/TAXI各6个amap PARTIAL、FULL=0；BUS5个amap PARTIAL+1个estimate NONE（83.33%真实）。主流程全部活动覆盖和mode一致。 | 指定真实生成通过。不能宣称五mode全部完整几何或BUS六移动段完全高德可用。真实分布须原样保留。 |
| A2 三段原WS指令与界面一致 | live接口逐条原文比较WALK14/BIKE18/DRIVE9。另 `browser-live/result.json` A2实际同运行WS→解析→API→DOM，各WALK6/BIKE5/DRIVE4条，rawToParsed/rawToApi/apiToUi和routeIdMatched均true，SDK实际加载渲染；runStartedAt保留各原运行时间。 | 指定Web三段文字验收通过；接口核对与界面核对是不同样本，不能混为同条。不是Android真机证据。 |
| A3 NONE无实线、PARTIAL仅有效实线、缺口虚线 | browser-live实际SDK的三个scene是明确人工fixture；NONE0实6虚，PARTIAL2实6虚，INVALID_FULL0实6虚，pendingLabelPresent=true。截图和report源标synthetic，不是高德原路线。 | 按用户确认口径通过。 |
| A4 Key失效/断网原因与降级GUI | 最新browser-live/result.json的独立A4为CONTROLLED_NETWORK_FAILURE，仅在临时后端WS fetch注入失败，经真实Provider/API在实际高德SDK页面验收。6移动段全部NONE，API与地图补查各6个NETWORK_ERROR；网络失败和待查询文案存在，SDK加载/渲染为true，fallbackCanvas=false，0实线/6虚线；受控失败12次、额外真实WS HTTP请求0次，a4.passed=true。 | 指定受控后端网络失败的真实GUI降级通过；OS断网、实际高德停机或真实Key失效未实施，不能扩大已验范围。 |
| A5 三端共享fixture | 三端实际消费同一5腿JSON及字段断言详见R5。source/quality/线数也实际比对；Android `SharedRouteContractTest.kt` 使用Gson，server测试运行planner，Web运行point/line生产函数。 | 指定字段契约通过；未声明真实provider或手机运行。 |
| A6 全回归、Android标准/JVM/APK证据 | final-verification/verification.json于21:11:30.310Z的10项检查均exit0；server-regressions273/273，规则72/72；Web50state+35UI+8map+27route=120，typecheck/build通过。Android最新149标准（15 suites、failures/errors/skipped全0）、164独立JVM；APK0.4.2/code7/minSdk24、47,295,486 bytes、SHA256 9F78EF67C2ACDF3D6D18ADA19014A71F7541789A3127186AE61DA6CE86FB1025，证据位于android/。最新人工意图保护源码已包含在该APK。旧146/161/037473证据移至android/history，仅作历史。 | 最终已落盘回归达到≥221/≥109/≥124基线；两组Android有重合，不能相加。构建成功不能替代真机A7。 |
| A7 真机生成→看路线→切方案→详情→返回 | 2026-11-03用户确认真机核验通过，设备Redmi Note 10 Pro、Android15、应用0.4.2，日期明确记为2026-11-03。记录见android/A7-device-verification.md；工程师未在本轮操作adb或重演设备流程。 | 用户确认通过；真机来源与自动回归分别记录，不以APK/JVM/浏览器替代。 |

最新读取的 `browser-live/result.json` startedAt=2026-10-31T21:03:25.447Z、finishedAt=21:03:36.557Z，passed=true/exitCode=0。方案流程routeSelectionEqual/secondsEqual/adoptedSelected/userSelectedProtected/selectionPreservedAfterRepair/scheduleFieldsEqual/validationEqual/timesVisible/11条原步骤/stepsClosed均true，restored=true、restoredRoute=true：撤销恢复本次人工比较的实际preview.before。此次仅复测必要DRIVE及独立A4场景，A2/A3结果保留各自原运行时间；旧失败attempt未被改为true。A4为临时后端受控失败，不是OS断网或真实Key失效。

## 四阶段变更归属与安全回滚

任务开始时已有大量0.4.2未提交UI/地图更改；旧git HEAD不等于用户批准的本轮工作区基线。已有baseline/verification.json是验证结果，不是源文件快照，不能从“新增/未跟踪”推断整个文件属于本轮。当前已通过成功修改历史、完整修改前读取和受约束的初始clean HEAD重构本轮开始时源内容，保留此前未提交内容。rollback/manifest.json明确四阶段为最终实施分组，并非伪造历史阶段快照；源码按LF/UTF-8规范化，不宣称原始字节/换行身份完全相同。

| 阶段 | 当前源码归属（用于梳理，不是可直接逆操作白名单） | 可安全回滚边界 |
|---|---|---|
| 1 共享/服务端 | server shared/types、validation、db/schema；model/adapter、dialog/service；map/provider、amap、local、estimate、transit、route-parser、route-geometry、route-query、routes；planner/order、service、route-selection、receipt、routes；validator/service；tripplan/service/routes。对应server测试。 | stage-1-server-shared正逆patch在副本逐文件验证通过，其他阶段哈希不变；独立旧服务端源码副本编译exit0。客户端阶段2/3消费阶段1契约，部署回滚通常按4→3→2→1；不把源码验证扩大成全部回滚状态的功能回归。数据迁移/保存proof/票据/幂等/归属不参与源回滚。 |
| 2 Android | dto/PlanningDto、TripDto、TravelModes、MapApi/ApiClient；map/MapRouteGeometry、RouteGeometryRefresher、RouteMapHost、MapScene、AmapViewWrapper、SimpleMapView；planning/PlanningRepository、PlanningFragment；trip/RouteDetails、RouteLegDetailsDialog、TripModels、TripDetailFragment及详情入口/Adapter/布局。相关test。 | stage-2-android正逆patch在副本验证通过。旧Android核心源/测试副本由完整原runpure脚本实际编译、运行124/124，exit0；45个Kotlin输入在副本内，279类。完整AGP/SDK UI和所有阶段撤回组合回归未执行。生产源码、149/164与APK9F78、签名/SDK/版本身份保持。 |
| 3 Web | api/types/endpoints；condition/ConditionCard；map/types、AmapMap、CanvasMap、MapView、RouteLegend、route-repair、useRouteGeometry；itinerary/Timeline、ItineraryPanel；AppContext、labels、TripsPage。对应state/UI/map/route tests。 | stage-3-web正逆patch在副本验证通过；独立旧Web源副本typecheck/build exit0。Web route-experience测试读取阶段4合成fixture，单独撤阶段4会移走其输入；未声称每个剩余测试在这种组合下都可运行。保留用户旧改动，不整目录checkout。 |
| 4 fixture/验收/报告 | fixtures/route-experience.json；shared fixture测试；scripts/verify-route-live、verify-route-browser、safe-test-reporter与既有verify/build安全脚本增量；本目录live/browser/android/integration/baseline报告和截图。 | stage-4-acceptance正逆patch验证通过。完整原runpure来自新的混合6事件链，不使用已撤回的45行前缀逆patch。Android共享fixture测试消费阶段2 DTO，撤阶段2但保留该测试需另查编译依赖。几何补查源在阶段1/2/3按实现归属，未整文件误分到阶段4。历史失败与真实分布证据保留，归档报告不改变生产行为。 |

当前源码回滚结论已更新：rollback/manifest.json的completeTaskSourceRollbackVerified=true，88份记录的正确来源为80份成功patch链、1份初始clean HEAD约束、3份完整修改前读取、1份混合6事件链、3份本轮成功Add。混合链按timestamp重构4次成功Update及2次明确SetContent literal写入，完整原runpure候选为8994 bytes/121行，SHA-256 28695F589A9AB3C18F40046B63A71697CE26BBAB3F18EF81C28ECA44E9B34531。旧prefix-based88完整结论及对应错误逆patch已撤回，45行/3552-byte前缀反证保留；当前88依据新的混合事件正向重放和全新正逆核验，不是把旧前缀重新标为完整。

rollback/patch-verification.json的sourceFiles=88、passed=true：完整源patch和四阶段分组在工作区副本检查/应用正逆patch，逐文件SHA核验相符，其他阶段哈希不变；currentProductionReverseCheck.exitCode=0、patchApplied=false，生产没有应用回滚。四个阶段case的buildOrRuntimeTestsExecuted=false，表示该正逆核验本身只证明源码，不证明所有回滚状态的完整运行回归。独立回滚编译另见rollback-builds/verification.json（服务端编译、Web typecheck/build均exit0）和android-original-script-rollback.json（完整原脚本、旧核心124/124、exit0）。此前派生harness运行及错误前缀证据保留为历史，最新原脚本执行结果单独记录；当前APP生产149/164与APK9F78未变。

执行未来部署回滚前仍需校验文件等于manifest的after哈希；有后续用户改动时不能自动覆盖，应在副本合并并复核该阶段diff。源码分组存在跨阶段契约/fixture依赖，建议4→3→2→1；完整AGP/SDK UI与每个回滚状态的全部功能回归未执行，范围不能扩大。所有副本、patch与元数据均在工作区，未复制.env、keystore/private或高德原响应；不得用git reset/restore全目录、git clean、整体目录替换或提交全部现有改动替代选择性操作。

## 必须保留的运行事实

本轮曾因planner导入LocalMapProvider提前加载DB配置，一组测试误用工作区业务data/askway.db。主任务已拆纯estimate并在getDb前assert resolveDbPath指向临时路径。工作区根 `.agent_tmp/route-audit/cleanup.json` 实际记录删5个精确测试账户、3个合成景点、nonTestRowCountsUnchanged=true、retainedRecoverableBackup=true；备份与审计脚本仍在工作区，勿清理备份。这个事故与恢复不能从最终报告省略；不是工作区外写入。

A7的设备阻塞已由2026-11-03用户确认的Redmi Note 10 Pro / Android15 / 应用0.4.2核验解除；本轮已获准提交Git。源码回滚、原完整runpure的旧核心124回归、候选去嵌套、真实人工撤销、受控故障GUI和当前149/164/APK仍分别保留证据；提交前自动回归另存pre-commit-2026-11-03/。所有回滚状态的完整运行回归不在已执行范围。Canvas地图反向hover不属于原R4要求；OS断网与真实Key失效不在本次已实施故障范围。用户真机确认与工程师自动执行保持来源区分。
