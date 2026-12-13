# RouteStop / MANUAL 第一阶段报告

G0/G1 T0–T4 已通过本次自动化验收。工作保留在 feat/mobile-ui-0.4.1，HEAD 仍为 fa29d3f6969dee739b122a0e6f45a87a3f1dc061；没有提交、推送、合并或发布。Android 保持 0.4.2 / versionCode 7 / com.askway.app；server/Web 保持原0.4.0。原未跟踪材料和恢复备份保留。

通过结论来自2026-11-05新执行，没有使用2026-11-03旧结果代替回归。口径见[contract.md](contract.md)，逐项核验见[acceptance.md](acceptance.md)，统一结果见[evidence/summary.json](evidence/summary.json)。

## 交付行为

三端新增RouteStop、默认MANUAL、有序锚点和稳定stopId。起点→0–5途经点→终点按用户顺序访问；校验角色、坐标、数量、重复身份、来源、停留及库外伪造attractionId。新旧端点冲突拒绝整次更新；仅改旧端点或自然语言端点文字时清除旧锚点，回到待确认草稿。缺失坐标不会补成(0,0)，用户明确选择的数值(0,0)保持合法。

规划器在相邻锚点区间安排库内游览，区间可以有多个活动和交通段；所有区间共享全程截止时间、预算、步行余量和已选集合。默认只经过，库内途经点也不自动产生游览、门票或讲解。用户停留计时；同址必去与用户停留取较大值，事件记录超出分钟。无库内活动的纯锚点路线合法。

独立validator从权威Preference、真实库内事实、交通端点和访问时序重建顺序，检查stageIndex、引用、连续性、等待/停留、全程预算、步行及日终。折返提示并保持用户顺序。新字段进入原条件/proof、计划指纹、比较/采用/撤销、保存幂等和版本指纹；有序数组不当集合排序。保留账号、有效期、乐观锁和响应丢失重试。

保存使用已确认坐标，不重新地理编码。SQLite追加route_stops/waypoint_mode和有名迁移route-stops-2026-11-05-v1，保留user_version=4兼容断言。服务端快照schema2；Android codec schema4，兼容schema1–3。库外点保存为用户事实，不造景点或假ID；供应商字段、几何、steps、候选、routeId、凭证不进入业务库/离线快照。原自有本地估算可保留，未知费用仍标未知。

Web条件卡“设置路线点”支持库内选择、手动GCJ02名称/坐标、增删、上下排序、停留和备注；应用、确认、生成、保存和重新打开。地图/时间轴显示全部锚点并区分经过与停留。Android canSave、DTO、规划/行程展示、TripRepository、codec、TripCacheRepository同步接通。

## 本次实际回归、构建与时间

以下时刻均为2026-11-05 UTC+8。每个子检查的UTC起止、耗时、退出码与数量在JSON中完整保留。

| 执行 | 实际起止 UTC+8 | 耗时 | exit | 结果 |
|---|---|---:|---:|---|
| Node统一11项 | 20:53:54–20:54:17 | 23.801秒 | 0 | server337/337，rules72/72，Web166/166；0失败/跳过；server/Web类型检查与构建通过 |
| Android标准testDebugUnitTest -RerunTasks | 21:24:13–21:27:37 | 203.450秒 | 0 | 173，0失败/错误/跳过，17 suites，stale XML=0；31 tasks全执行 |
| 独立JVM，最新Web V2导出 | 21:50:06–21:50:26 | 19.799秒 | 0 | 188，0失败/跳过 |
| G1真实Chromium交互 | 21:21:23–21:21:36 | 13.430秒 | 0 | 13项，0失败/跳过/pageErrors |
| 原浏览器流程回归 | 21:11:38–21:11:49 | 11.387秒 | 0 | 19项通过，0 pageErrors |
| Android assembleDebug | 21:58:21–21:58:35 | 13.389秒 | 0 | 42 tasks：6执行、36 up-to-date |
| APK签名/内嵌身份/资源核验 | 22:03:05–22:03:06 | 1.536秒 | 0 | signature/badging exit0，身份和资源断言通过 |

证据：[Node](final-node/verification.json)、[Node总计时](final-node/node-run.json)、[标准](final-android/standard/run.json)、[JVM](final-android/jvm/run.json)、[G1浏览器](browser/final-2/result.json)、[旧浏览器](legacy-browser/current/result.json)、[旧浏览器计时](legacy-browser/run.json)、[APK构建](final-android/apk-build/run.json)、[APK核验](final-android/apk/result.json)。

Web166=原状态50+UI35+地图8+路线27+新RouteStop46；server较原273增加64；Android标准较149增加24，JVM较164增加24。**两组Android有重合，分别记录，不相加充当独立覆盖。** 原断言保留：Web旧runner仅导出harness，Android旧fake仅增加可选响应；全局独立评审核对未删除或放宽旧断言。

升级前复测也为本日新执行：[baseline](baseline/verification.json) server273/rules72/Web120，Node整组30.415秒；标准149、88.336秒；独立JVM164、17.604秒。baseline目录未被后续结果覆盖。

## 真实Web、跨端与离线恢复

实际Chromium使用已有运行时、local规则/地图估算、隔离SQLite。界面创建2库外端点和2同名不同坐标途经点，其中一个停留15分钟；库内选择后手动改点、增删/上下排序、非法/缺失坐标拦截、确认/生成/保存/刷新页面/历史重新打开均有逐字段断言。

V1有4锚点、2库内活动、5交通段、3区间；随后通过真实比较/采用移除两处游览，保留全部锚点和停留。纯锚点V2有0活动、3段，实际保存后刷新历史仍可恢复。数据库JSON列先解析再递归扫描，防止JSON大字段绕过白名单。

截图：[编辑](browser/final-2/editor-two-waypoints.png)、[V1保存](browser/final-2/generated-saved.png)、[V2保存](browser/final-2/pure-anchors-saved.png)、[V2重新打开](browser/final-2/pure-anchors-reopened.png)、[390px历史页](browser/final-2/history-narrow.png)。截图为合成用户选择/本地估算的浏览器证据，不是高德道路或手机现场证据。

[cross-end.json](browser/final-2/cross-end.json)来自上述真实Web V2版本GET；标准/JVM均设置ASKWAY_ROUTE_STOPS_EXPORT指向它，实际执行：

`TripLatestDto → TripRepository → TripSnapshot → OwnedSnapshotCodec.encode/decode → TripCacheRepository.cacheLatest/select/restore/history`。

逐点核对stopId/name/role/source/system/verified/精确lat/lng/stayMinutes/note/attractionId，全部leg/stay区间引用及账号/服务器scope隔离。标准XML和JVM tests.log均有四锚点实际往返标记。HTTP/DAO I/O为替身；生产仓储、codec和选择模型实际运行，真实Room adapter经标准编译。

**未执行真机、实际Android Room磁盘、手机强停/覆盖安装、真实手机跨端、实际地图定位验收。** 不把自动化或2026-11-03旧真机确认当作这些新功能通过。

## 失败与修复

T1初始red24失败中10项来自测试注册工厂错误，修正async/参数后重新运行；没有把工厂错误算生产缺口。14个实际契约缺口、后续对话/模型边界red、最终全回归分别留证。zod默认值类型推断编译错误已修正。

服务端评审5项已修复：库内waypoint自动收费游览、活动重算模式错位、同址容差不一致、walkComplete旧公式、刷新漏库内waypoint事实；另补纯锚点折返、自然语言清旧点、模型不生成坐标身份。模式测试最初fixture对象身份错误已记录，真实缺陷由独立纯模块探针复现。

Android真实Gson/codec red复现空/部分/null坐标变零；严格字段adapter同时覆盖网络RouteStop及schema4 OwnStop，未解析坐标拒绝写入/恢复，显式(0,0)仍合法。新增测试曾smart-cast编译失败，该次执行0项，旧149 XML标为stale，未算通过。

browser attempt-2因Tooltip定位及未监听Promise失败/未完整记时，日志保留。browser/final鼠标步骤等待超时：exit1、24.233秒，截图/记录保留。最终探针等待界面状态、真实键盘激活并记录安全API路径，final-2共13项通过；没有降低业务校验迁就探针。下拉标签重叠已修正。

独立评审：[server及定向复核](evidence/reviews/server-review.md)、[Android及坐标复核](evidence/reviews/android-review.md)、[全局](evidence/reviews/final-review.md)，spec compliance/code quality均通过，未解决P1/P2=0。详细red/green：[Android](evidence/reviews/android-implementation.md)、[Web](evidence/reviews/web-implementation.md)。

## 可复现命令与写入边界

在dev目录使用PowerShell7及已有Node22，先把TEMP/TMP、PSModuleAnalysisCachePath和证据目录指向工作区：

```powershell
$taskNode='C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe'
$env:NODE_DISABLE_COMPILE_CACHE='1'
$env:ASKWAY_EVIDENCE_DIR='docs/route-stops-2026-11-05/recheck'
& $taskNode scripts/verify-workspace.mjs
& $taskNode scripts/verify-route-stops-browser.mjs
$env:ASKWAY_ROUTE_STOPS_EXPORT='D:\AAA大三上\软件工程\问途立项\dev\docs\route-stops-2026-11-05\browser\final-2\cross-end.json'
./scripts/build-android-workspace.ps1 -Task ':app:testDebugUnitTest' -RerunTasks
./askway-android/scripts/run-pure-jvm-tests.ps1 -ReadOnlyDependencyRoot 'D:\AAA大三上\软件工程\.agent_cache\askway-gradle\caches\modules-2\files-2.1' -JavaExecutable 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' -RunName route-stops-recheck
./scripts/build-android-workspace.ps1 -Task ':app:assembleDebug'
& $taskNode scripts/verify-route-stops-apk.mjs
```

DB_PATH在数据库import前设置并断言；所有测试用工作区独立SQLite。临时、profile、JVM/Gradle/Android用户目录均在D:\AAA大三上\软件工程；外部JDK/SDK/依赖只读。未安装/下载依赖、未改注册表/全局配置/服务/计划任务，未发现工作区外写入。默认PowerShell cache仅读元数据且旧修改日期不在本任务内，后续显式重定向。只清本任务临时目录，原route-audit恢复备份保留。

新APK：[app-debug.apk](../../askway-android/app/build/outputs/apk/debug/app-debug.apk)，47,315,312字节；较原47,295,486增加19,826（约0.04%）。SHA256 `fb14455cc3ddca0e20504abf905f6ea302699fe5fab54e85d664e329ae53e911`；证书SHA256 `57cbc3ce1650a8a3f99f7e3c3f70c7d97e05bdb744d62bf6fbf19874305cbcd1`，与基线一致。min24/target34、ARM64及20音频实际核验。未新建release包或覆盖历史交付。

G2入口为Web RouteStopEditor/地图宿主、Android PlanningFragment/PlanningMapSpots/RouteMapHost，接地图长按、搜索、拖拽、当前位置确认和双页前台定位，复用LocationManager/LocationFixGate。补真实手机选点→保存→换端→重启/断网。POI、AUTO/MIXED、提醒、视觉精修未实施。

最终临时目录清理命令被自动审批审查拒绝，只返回 `blocked by policy`，没有具体理由，命令未执行。正常测试已清理各自隔离库和profile；本任务 `.agent_tmp/askway-route-stops` 中残留目录及控制/编译证据保留在工作区，没有换工具绕过拒绝。此项是清理限制，不作为功能或测试通过证据；原route-audit备份仍保留。
