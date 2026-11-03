# Android 路线体验实施证据

日期：2026-11-01（Asia/Hong_Kong）。应用配置保持 0.4.2 / versionCode 7，minSdk 24；原高德 3dmap 10.0.600 依赖和签名配置未由本任务修改。

## 已落盘行为

- TripLeg/RouteAlternative/MapRoute DTO 与共享质量、分段、缺口、费用未知、转向字段匹配；末尾 nullable queryDepart 保留 BUS 原查询出发 UTC 元数据，copy/asResult/asAlternative 与内存几何替换均保留它。条件方式由集中 catalog 提供 WALK/BIKE/BUS/DRIVE/TAXI，多选说明提示停车和费用口径。
- MapRouteGeometry 只有明确 FULL/PARTIAL 且 source=amap 才允许有效几何片段实线；损坏片段全段拒绝，不过滤坏点或跨缺口合并。NONE/无质量使用待查询虚线。离线只显示站点，没有实线或两点示意连线。
- AmapViewWrapper 使用现有 Polyline API 分段绘制、缺口标记和自绘转向符号；未引用 DrivingRouteOverlay 或添加导航 SDK。步骤点击只高亮包含该 stepIndex 的真实片段。
- 规划和执行页均可按段打开原指令、道路名、距离、转向图标与剩余距离/耗时；规划页包括终点段候选的比较—采用—撤销入口。执行版候选只读，提示通过规划页比较采用。
- 二次补拉独立 3000ms 查询预算、Semaphore(3)、每段一次尝试；首次生成且没有人工调整时，源为 amap、经 renderer 验证具有 FULL/PARTIAL 有效片段的真实已查 quote IDs，通过既有 preview→adopt 自动批量采用一次，得到新 planReceipt 与服务端重算时间/费用/校验。原签名数字不在客户端直接修改；manual preview、人工调整/撤销意图、busy、pending、uncertain、review 优先。独立校验失败保留原计划及待查询/有效部分片段，采用不确定时沿用原 token 重试机制。
- repairGeneration 与 Refresher 由 PlanningRepository 在进程内持有；自动采用、自动撤销后的新 receipt 或 View 重建不重置 attempted seq，PARTIAL 不触发反复查询。重新生成、确认成功的手动采用/手动撤销开启新批次，同 seq 新端点或方式可补查一次；采用/撤销不确定重试保留原 token 与来源元数据，只在确认成功时调整围栏。保存按钮在补拉链路处理中暂缓，避免先保存旧凭证再自动更新草稿。
- TripLegDto 消费服务端 userSelected 标记（旧数据默认 false）。补查仅在未手动锁定或精确匹配原 routeId+mode 时纳入自动引用；受保护段不匹配新推荐时保留旧 source/geometry/time/fare，并将实际新候选供手动比较。在允许自动采用的阶段，混合批次过滤受保护的新推荐，其它未锁定估算段仍可自动修复。
- 人工采用或人工撤销后，Repository 私有 manualIntentFence 阻止补查自动 preview/adopt，保留本次人工 undoToken/previousPlan；查询仍按每段一次进行，数值相同的匹配几何仍可显示，新的时间/费用/候选交由手动比较采用。人工撤销恢复的版本不会马上被自动补查换掉；显式重新生成、条件失效或新旅行才清意图围栏。状态显示“已查询待比较”，没有永久 busy/pending，保存仍可操作。
- OwnedSnapshotCodec 白名单未增加几何、queryDepart 或 userSelected 字段。测试验证 segments/gaps/alternatives/原 polyline/查询时间元数据和新选择标记都不进入离线内容。
- 新增失败日志只包含 leg seq 和 reason code，不打印 Key、polyline、坐标串或异常原文。

## 可复现命令

工作目录：`D:\AAA大三上\软件工程\问途立项\dev\askway-android`。

```powershell
& .\scripts\run-pure-jvm-tests.ps1 -JavaExecutable 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' -RunName route-final-jvm
& ..\scripts\build-android-workspace.ps1 -Task ':app:testDebugUnitTest'
& ..\scripts\build-android-workspace.ps1 -Task ':app:assembleDebug'
```

这些既有安全脚本限定 JVM/Gradle/Android 用户目录和 TEMP/TMP 到工作区，复用已安装工具与依赖并使用 offline 构建。未使用旧 `_tools/gradle.sh`，未执行 adb 启动、安装或真机操作。

## 结果与证据

- 质量红测：129 tests / 5 failures，`quality-red.log`；修复后 129 / 0。
- 补拉红测：134 tests / 5 failures，`refresh-red.log`；修复后 134 / 0。
- 驾车/打车 URI 红测：140 tests / 1 failure，`car-link-red.log`。
- 独立 JVM 最新验证：164 tests / 0 failures，`android-jvm-tests.log`（旧基线124，新增加40）。
- 标准单测最新验证：149 tests / 0 failures/errors/skipped，`android-standard-tests.json` 和 `android-standard-tests.log`（旧基线109，新增加40）。
- 公共 fixture：`dev/fixtures/route-experience.json`，明确 synthetic=true。Android SharedRouteContractTest 实际读取并校验5段方式、耗时、来源、质量，4个有效形状片段与3个虚线缺口；两个 NONE 段没有实线。
- 同一 step 的坏点缺口不会被标成多个推断转向起点，已复现红测1失败并修复，见 `turn-gap-red.log`。
- 自动补拉已复现红测148/6失败后修复；新凭证/新 routeId/新出发时刻不能重置该段查询次数，已复现152/2失败后修复；共享6类legacy/malformed边界已实际消费。证据见 `automatic-repair-red.log`、`automatic-receipt-fence-red.log`、`quality-boundaries-red.log`。
- 手动采用/原 token 重试/撤销的新路线补查及 queryDepart 丢失已复现 158/4 红测并修复，见 `manual-adoption-fence-red.log`。新测试实际执行同 seq 新端点与新方式的请求，并验证每批只查一次；自动采用/自动撤销的不确定重试保持围栏。
- 补查推荐可能覆盖手动方案已复现 161/3 红测并修复，见 `user-selection-protection-red.log`。测试涵盖锁定方案2后推荐变为其它 ID、相同 ID 在 alternatives 中且耗时相同/变化、混合批次仍自动修复未锁定段。
- 人工调整撤销入口被自动补查覆盖、人工撤销恢复版本马上被自动替换，已复现 164/3 红测并修复，见 `manual-undo-intent-red.log`。测试实际查询其它缺几何段一次，确认不再发自动 recompute/adopt，原 manual undo 请求与 preview.before 保持；人工撤销后仍可查几何而不自动换版，显式重新生成重新允许首次自动补查。
- 人工撤销意图保护修复后最新 Debug APK 串行构建成功（11s），`android-debug-build.log`；47,295,486 bytes，SHA-256 `9F78EF67C2ACDF3D6D18ADA19014A71F7541789A3127186AE61DA6CE86FB1025`，完整路径与版本配置见 `android-apk.json`。此条替换此前 APK 证据。

## 验收限制

- 2026-11-01归档时用户无可用真机；2026-11-03用户补充确认Redmi Note 10 Pro / Android15 / 应用0.4.2真机核验通过，见[A7设备记录](A7-device-verification.md)。真机操作由用户完成，本轮工程师未枚举设备、启动adb、安装应用或生成替代真机截图。
- A5 公共合成 fixture 的 Android 消费校验已加入，待主任务汇总 server/Web 消费结果。
- 主任务已确认服务端按 step 分段，不合并不同 steps；客户端仅标可确定且没有该步缺口的首点，不猜转向位置。
- 主任务已确认 map/route 新查询方案允许 routeSelection 引用同账号、模式、端点的进程内已查询实际 option，沿用原比较采用机制；客户端不会在原签名计划上静默改时费或来源。
- 本次标准/JVM/Debug APK 均针对主任务确认稳定后的统一接口源码构建。真实高德与端到端三端验收由主任务报告，APK 构建本身不构成真机或真实道路渲染证据。
