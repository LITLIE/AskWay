# G3 设备验证准备入口（未执行）

本标题与prepared-checks.json是最初准备范围。第2个Goal轮已在工作区独立执行本机API自检：seven的生产认证/生成/保存/并发POI链5项通过（12有效/6受控调用/3在途），controlled7四点与真实UI独立期望逐字段一致。证据在../local-backend-checks/的local-seven-turn2-001和local-facts-turn2-001；两个自身进程均已停止。尚未执行ADB/AndroidSDK/设备Room。初版Room检查helper有scope/指针/逐层白名单缺口，修复及合成SQLite自检在独立audit-turn2记录，不用原NoExecution或本机种子作为设备通过。

仅验证helpers；不修改产品源码，不影响已冻结f05包/272标准/290JVM。prepared1 的 `prepared-checks.json` 保留原始“只做Node --check、未启动后端/创建DB/操作设备”记录；audit-turn2 新 attempt 另验证 helper 的工作区合成 SQLite 正反例，见下方独立证据。这些合成磁盘文件不来自设备，没有运行 Android Gson decode 或 restore。设备写授权由根任务单独等待；设备捕获命令只供批准后复核与运行。

全部新目录必须在工作区，解析路径和已有父目录realpath双重校验。原G1/G2恢复材料、拒清目录、系统Auth与外部JDK/SDK均不碰。

## 后端入口

从工作区根使用已有PowerShell `-NoProfile`、`login:false` 执行；所有环境变量仅当前进程：

```powershell
$taskTemporary = 'D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device'
$env:TEMP = $taskTemporary
$env:TMP = $taskTemporary
$env:PSModuleAnalysisCachePath = Join-Path $taskTemporary 'ps-module-analysis.cache'
$env:NODE_DISABLE_COMPILE_CACHE = '1'
$taskNode = 'C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe'
& $taskNode '.agent_tmp/askway-g3/device/device-backend.mjs' '--run=device-seven-001' '--port=0' '--seed=seven'
```

`port=0`由系统选择空闲loopback端口，安全输出只给数值端口；根任务获授权后用该端口构造应用测试地址/定向reverse，不向日志输出完整URL。脚本是前台长运行Node；若根任务需后台，沿用现有`Diagnostics.ProcessStartInfo`的`CreateNoWindow=true`和工作区日志捕获，不新写系统服务/计划任务。

输出新 `.agent_tmp/askway-g3/device/backend/device-seven-001/`，存在就拒绝，不能覆盖旧attempt。

- DB_PATH先于任何生产module import，必须精确等于该run内`isolated.db`；原business DB从不打开。
- 运行真实已编译生产API、auth、condition确认、规划proof、保存与SQLite链；只在该隔离进程替换供应商I/O。
- `seven`使用共享七站fixture，受控source=amap/FULL合成道路与300米内每点最多10条around。Provider计数仅存route/around数量、每context≤6、每account≤3的布尔与最大值；生产scheduler负责真实约束。不是实际高德道路/供应商结果。
- 外部fetch显式禁止，其他地图方法来自local provider，LLM/真实地图key均在import前清空；不安装/下载依赖。
- `credentials.private.json`仅新合成账号/密码/userId，不含token，不打印；`seed.private.json`仅该测试版本身份。两文件留本机工作区不提交。Token只在内存，用于真实认证API。
- `ready.json`/`counts.json`/`stopped.json`只记录状态/计数，不记录URL、原响应、几何或位置轨迹。用Ctrl-C停止这个自身Node，保留本次隔离资料。

若目的是把独立Web选择事实交给Android落真实Room，而非七站数量样例，用另一个fresh run替换最后参数为`--seed=controlled7`。它通过同一生产确认/生成/保存链播入`controlled-7.expectedRouteStops`，不复制旧账号/数据库。该seed与`seven`独立记录，不拿它证明实际Android创建了选择。

## 工作区Room副本检查

根任务只在明确设备授权后按既有G2方式强停目标应用并复制真实`askway_progress.db`、`-wal`、`-shm`到指定工作区folder，并保留每条捕获命令/exit/设备类型/APK hash证据。此helper完全不调用ADB，不向app或设备写。

```powershell
& $taskNode '.agent_tmp/askway-g3/device/inspect-room-copy.mjs' `
  '--run=room-check-001' `
  '--copy=D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\room-copies\capture-001' `
  '--expected=D:\AAA大三上\软件工程\问途立项\dev\docs\along-route-poi-2026-11-06\browser\controlled-7\cross-end.json' `
  '--backend-run=D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\backend\device-controlled7-001' `
  '--identity=D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\actual-app-identity.private.json' `
  '--mode=latest'
```

audit-turn2 强制可信 owner/version/scope 身份。private identity 文件可含本次实际应用连接的 `origin`，由 backend-run 从 credentials/seed 两文件取得 userId/versionId；也可独立提供 userId/versionId 及 origin 或 scopeHash。origin 不输出到结果；默认端口、主机大小写与末尾斜线按生产 SessionScope 规则处理，并以规范化 origin、NUL、userId 的 UTF-8 数据计算 SHA-256。可用 `--scope-hash=可信实际应用scope摘要` 配合 backend-run；相互冲突或缺失的身份立即 FAIL。可加 `--version`，但不能与 private identity/seed 的版本冲突，不能拿旧Web版本身份替代新测试账号。

`--mode=history` 检查同 scope 下可读取的匹配行；默认 `latest` 另要求同 scope 的 trip_state.latestVersionId 指向它；`execution` 另要求 executionVersionId 指向它。三个布尔单独输出。检查新 latest 不要求旧 execution 改成新版本；旧执行版本保持由独立旧版本身份检查。所有模式均核对 row.versionId、payload.versionId、payload.userId 和 scopeKey。

源copy必须位于`device/room-copies/<capture>`，不会打开app/business DB。检查另造`device/room-analysis/<run>`分析副本，以`readonly:true`/`query_only`读取；SQLite WAL读取可能使用分析副本SHM，源DB/WAL/SHM前后hash不变。新结果在`dev/docs/along-route-poi-2026-11-06/device/room-checks/<run>/result.json`，存在就拒绝。

期望来自应用前全部真实UI行的`controlled-7.expectedRouteStops`：逐项检查name/coord/role/source/stopId/stay/note/attractionId等；不匹配如实FAIL，不能用服务端响应反推expected。按当前真实 OwnedSnapshotCodec 的 Owned/OwnSpot/OwnStop/OwnStay/OwnLegSelection/OwnEstimate/OwnLeg 及 SummaryDto/RoutePointDto/CoordinateDto 各层白名单扫描全部 payload 未知字段，匹配的当前测试行另强制 schema4/必要字段/类型/坐标范围与来源。合法 LOCAL_ESTIMATE summary/legs 保留，不能全树禁止 summary/legs。原禁止字段集合额外保留并加入 transitLines/queriedAt。只输出计数/布尔/错误码/摘要，不输出payload或坐标。

该检查读取 SQLite 磁盘文件，没有fake DAO；但设备来源必须由根任务配对捕获证据，不能仅凭“文件存在”声明物理手机/SDK/磁盘持久化已通过。结果 PASS 的 scope 仅为 `SCHEMA4_WHITELIST_FACTS_AND_DATABASE_POINTER_ONLY`，固定 `productionDecodeExecuted=false`、`productionRestoreExecuted=false`、`deviceRoomProven=false`；生产 Android 解码与强停重启仍需本次真实执行证据。之前290JVM内存DAO测试、此次合成 SQLite 和以后实际设备磁盘检查分别记证。

## audit-turn2 helper 自检（合成文件，非设备）

使用已有 Node22 从工作区运行 `helper-selfcheck.mjs --run=全新名称 --phase=green`。只创建工作区合成 Room schema SQLite、DB/WAL/SHM capture 副本和分析副本，调用真实检查脚本，无后端或 ADB。结果存 `device/helper-checks/<run>/result.json`，每例只留计数/布尔/文件摘要和退出码。已运行 prepared1 red 17 例（11 个验收断言暴露缺口）；最终 audit-room-green-004 的 33 例全部断言通过，源 DB/WAL/SHM 全部保持不变。中间 green-003 有一例测试夹具把合法另一 origin 的 trip_state 仍写在默认 origin scope，helper 正确拒绝错误指针；修正夹具后另存 green-004，不覆盖失败记录。

prepared1 完整原脚本保存在工作区 `device/before-audit` 和 capture-before 的 repo reproduction before image。`prepared-checks.json` 的未执行原记录不改；新检查记录与新 manifest 单独表明本次 helper 源码状态，不将历史语法检查冒充新代码的检查。

## SDK只读观察建议

获批并由根任务建立既有调试连接后，可用原JDB方式读实际`AmapViewWrapper`的`aMap`对象identity（只输出数值hash）、`poiMarkers.size()`、`routeMarkers.size()`、`lines.size()`、`scene.hasViewport`及mapView非空布尔，在分类/第二成员/位置更新前后比较；禁止dump集合/Polyline/CameraPosition/SessionContext，否则可能输出几何/轨迹/凭据。未增加生产debug计数器或注入SDK组件。`hasViewport`本身不是fit次数证明，实际fit需根任务沿用原方法调用观察证据，不能由该布尔推断。

`prepared-checks.json`仅证明helpers语法/静态边界；`backendExecuted=false`、`adbExecuted=false`、`deviceOperated=false`。没有任何设备验收被提前标通过。
