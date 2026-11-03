# AskWay 地图与路线升级验收报告

2026-11-01 已完成服务端、Web、Android 的实现、电脑端验收及源码回滚包核验；2026-11-03 用户补充确认 **Redmi Note 10 Pro / Android 15 / 应用0.4.2 的真机流程通过**，并授权提交当前结果。A7记录见 [真机验收记录](android/A7-device-verification.md)。本文区分工程师自动验证与用户完成的真机核验，不以构建或地图显示证明道路完整。

用户批准按当前工作区代码推进，保留任务前已有的 0.4.2 UI/地图修改。A3 分别验证 NONE 全段无实线及 PARTIAL 只有真实有效片段为实线。

## 实际行为与契约

- 集中方式注册表新增 DRIVE/TAXI，旧 WALK/BIKE/BUS 及旧默认值保留。条件卡可多选，显示适用场景与停车提示。服务端、SQLite 字符串验证、模型、planner、validator、两端 DTO 与图例同步。
- DRIVE/TAXI 请求 `/v5/direction/driving`，`show_fields=cost,polyline,navi,tmcs`。TAXI 几何与耗时使用驾车结果，费用仅来自实际 `route.taxi_cost`，`scope=PER_GROUP`；缺值标 UNKNOWN，不补 0。DRIVE 油费与停车费未知。旧 BUS 估算日票仍 20 元/人。
- 几何保留原坐标的连续有效片段与步骤索引，非法点和不连续边界形成 gaps。FULL/PARTIAL/NONE 明确下发；不删除坏点后连线、不补造坐标、不桥接缺口。估算、非法 FULL 和旧快照便利 polyline 都不能变成实线。
- PARTIAL 只绘制可信片段的实线，缺口虚线并显示原因；NONE 虚线及“路线待查询”。离线保存白名单仍不保存几何，显示“离线无路线几何”，地图仅展示站点。
- 每段最多三条真实候选（包含当前推荐），只有一条或接口不支持多条时 `alternatives=[]`。主要道路、时距与费用来自真实候选。步行/骑行实测均只有一条，未造方案。
- steps 保留高德原 instruction，补充 maneuver/roadName/distanceMeters/durationSeconds；未知动作标 UNKNOWN。Android 段详情、自绘转向点、剩余距离/时间；Web 时间轴步骤联动、hover 对应片段加粗均已接入。
- 切方案复用原 recompute→比较→采用→撤销。服务端只接受签名计划或当前账号/端点/方式/时日匹配的进程报价标识，重算该段及后续到达时间并独立校验。人工撤销票据不会被其它段后台补拉覆盖；公交查询时刻过时会增加校验不确定项。
- 非 FULL 移动段每会话最多补拉一次，单段 3 秒、同屏并发最多 3，使用独立预算。相同身份几何可内存替换展示；改变时距/费用的报价经原采用链路。人工选择与撤销后的变化报价保留供人工比较。
- 缓存键含 mode/strategy，公交包含请求日时；成功 FULL 缓存及限额/TTL 报价只在进程内。日志只记录事件、方式、原因码；API `no-store`。路线 Web Service Key 仅服务端，地图显示沿用已有 SDK 配置身份，未增加 SDK 或依赖。

关键实现入口：server `shared/types.ts`、`modules/map/route-geometry.ts`、`route-parser.ts`、`route-query.ts`、`modules/planner/route-selection.ts`；Web `features/map/types.ts`、`route-repair.ts`、`useRouteGeometry.ts`、`state/AppContext.tsx`；Android `map/MapRouteGeometry.kt`、`RouteGeometryRefresher.kt`、`planning/PlanningRepository.kt`、`trip/RouteLegDetailsDialog.kt`。

## A1：珠海七站、五方式真实生成

实际报告：[五方式接口结果](live/route-live-2026-10-31T20-08-06-203Z-d73ba2ff.json)。每次均为 7 个活动、8 段；首尾与景点同址的 2 个零移动段另行标记。以下分布以 6 个移动段为分母。

| 方式 | 主链路毫秒 | FULL | PARTIAL | NONE | amap / estimate | amap 占比 |
|---|---:|---:|---:|---:|---:|---:|
| WALK | 2495 | 0 | 6 | 0 | 6 / 0 | 100% |
| BIKE | 1708 | 0 | 6 | 0 | 6 / 0 | 100% |
| BUS | 2389 | 0 | 5 | 1 | 5 / 1 | 83.33% |
| DRIVE | 1794 | 0 | 6 | 0 | 6 / 0 | 100% |
| TAXI | 1725 | 0 | 6 | 0 | 6 / 0 | 100% |

每段 seq/mode/seconds/source/quality/片段数/缺口原因/步骤数/候选数可在报告 `main[].legs[]` 复核。真实 PARTIAL 的缺口原因为 DISCONNECTED_STEPS；请求端点与道路端点、相邻步骤边界不能证明连续时保留缺口。BUS 的 NONE 为 NO_RESULT。**没有宣称这些真实行程全部拥有 FULL 几何。** 首次 BUS 5023ms 无候选的失败运行保留在旧 live JSON；预算与完整回退修复后的上述运行全部小于 2.5 秒。

## A2–A7 与证据范围

| 验收 | 实际结果 | 状态 |
|---|---|---|
| A2 三段原指令 | 接口独立样本 WALK14/BIKE18/DRIVE9 条逐项相等；浏览器另三段 WALK6/BIKE5/DRIVE4 条 WS→解析→API→DOM 相等，真实 SDK 加载。两批不是同一段。 | 通过（Web 与接口） |
| A3 人工缺口 | 真实 SDK 的合成 fixture：NONE0实6虚、PARTIAL2实6虚、非法FULL0实6虚；待查询文案存在。 | 按批准口径通过 |
| A4 故障原因 | 临时后端 WS fetch 注入 TypeError，6移动段均 NONE；API/地图补查各6个 NETWORK_ERROR，真实 SDK0实6虚，网络失败与待查询文案存在；系统网络及原 Key 未修改。 | 受控网络故障 GUI 通过 |
| A5 三端一致 | 同一 synthetic fixture 5段，模式 WALK/BIKE/BUS/DRIVE/TAXI，秒数120/240/780/360/420，质量 FULL/PARTIAL/NONE/FULL/NONE；服务端重建、Web生产函数、Android Gson/地图转换实际断言相同。 | 通过（共享契约） |
| A6 回归与构建 | 服务端273、规则72、Web120、Android标准149、独立JVM164全部通过；server/Web typecheck/build 与 Android APK 构建通过。 | 通过 |
| A7 真机流程 | 2026-11-03用户确认Redmi Note 10 Pro、Android15、应用0.4.2的“生成—看路线—切方案—进段详情—返回”通过。工程师未在本轮重演设备操作。 | **用户确认通过** |

[最终浏览器结果](browser-live/result.json) 于 UTC 2026-10-31 21:03:25→21:03:36 实际运行，`passed=true/exitCode=0`。本次只重跑必要 DRIVE 方案流程和 A4，A2/A3 保留原运行时间。实际方案2采用后 routeId/秒数/后续时刻/校验同步；11条原步骤逐项相等；补拉后保持人工选择；撤销恢复本次真实 `preview.before`；展开详情再关闭通过。历史失败 attempt 保留。

实际截图：[方案步骤](browser-live/drive-scheme-2-steps.png)、[撤销后](browser-live/drive-scheme-2-undone.png)、[受控故障](browser-live/a4-controlled-network-failure.png)。截图证明交互与线型，路线来源及原指令一致性由 API/WS 比较断言证明。合成截图不充当真实高德道路证据。

## 可复现命令与最终输出

从 `dev` 执行，脚本将临时目录与缓存限定在工作区，使用现有依赖。真实接口与浏览器脚本消耗高德请求配额、读取现有配置；证据仅存数量、布尔值与安全元数据。

```powershell
$env:NODE_DISABLE_COMPILE_CACHE='1'
$env:ASKWAY_EVIDENCE_DIR='docs/route-upgrade-2026-10-31/final-verification'
node scripts/verify-workspace.mjs
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/build-android-workspace.ps1 -Task ':app:testDebugUnitTest'
pwsh -NoProfile -ExecutionPolicy Bypass -File askway-android/scripts/run-pure-jvm-tests.ps1
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts/build-android-workspace.ps1 -Task ':app:assembleDebug'
node scripts/verify-route-live.mjs
node scripts/verify-route-browser.mjs --resume
```

[最终统一结果](final-verification/verification.json) 的10项 exitCode均为0。服务端273/273、规则72/72；Web状态50、UI35、地图8、路线27，合计120/120。三秒非合作 provider 定时返回实测3012ms（事件循环调度开销），槽位直到实际请求结束才释放，最大并发3。Web生产包619.33kB、gzip199.82kB；保留原Vite大于500kB提示，未引入依赖。

Android [报告](android/android-report.md)、[标准结果](android/android-standard-tests.json)、[APK信息](android/android-apk.json)：149标准测试、15 suites、0失败/错误/跳过；独立JVM164/164。标准与JVM有重合，不相加。基线221/109/124全部保留且超出门槛。

最新 APK：[路线升级调试包](../../交付/AskWay-0.4.2-route-upgrade/AskWay-0.4.2-route-upgrade-debug.apk)，47295486字节，SHA-256 `9F78EF67C2ACDF3D6D18ADA19014A71F7541789A3127186AE61DA6CE86FB1025`，0.4.2/versionCode7/minSdk24。复制件与构建产物哈希一致。相较此前0.4.2调试包增加193572字节（0.41%），未新增SDK。[实际签名与内嵌身份核验](android/debug-signature.json) exit0，证书SHA256与此前调试包相同，applicationId仍com.askway.app。真机通过状态来自2026-11-03用户确认，本地文件哈希与手机安装文件哈希不混为同一项。

## 保存、安全与测试隔离事实

未修改保存 proof、幂等、账号归属、迁移及签名身份语义。OwnedSnapshotCodec 几何排除白名单保持；在线路线只在进程/内存展示。最大双方案序列化估计229044字节，低于原786432字节限额，未调大签名限制。证据正文不存真实坐标串、WS Key、原 instruction、receipt 或 provider 原载荷。

本轮曾发生工作区内测试隔离事故：planner 的 LocalMapProvider 运行时导入提前读取 DB 配置，一组测试写入业务 `data/askway.db`。已拆纯 estimate.ts，并在测试首次 getDb 前强制确认临时 DB 路径。仅删除具有本轮精确标记的5测试账号、3合成景点与关联行，0保存版本；非测试行计数不变。可恢复备份及核查保留在工作区根 `.agent_tmp/route-audit/`，不清理该备份。此项为工作区内写入；未发现工作区外写入。

签名核验的两个工作区临时目录清理命令被自动审批规则拒绝，工具仅返回 blocked by policy、未给出具体原因，因此保留 `.agent_tmp/route-upgrade-signature/` 与 `askway-android/app/build/outputs/.agent_tmp/route-upgrade-signature/`。签名日志已归档。未转用其它工具绕过该拒绝，也未删除恢复备份。

## 分阶段回滚与验收范围

本轮开始前工作区已有未提交0.4.2 UI/地图变更，git HEAD 为更早版本，不能用整目录 restore/reset/clean 回滚。[回滚包](rollback/README.md) 覆盖88个已验证文件，四阶段分别34/25/20/9文件，提供总及四阶段正逆共10份补丁。副本 `git apply --check/apply` 全部exit0、88路径存在性/内容不匹配0；每阶段逆向后其它阶段文件哈希不变，再正向恢复当前内容。比较按LF归一化，不声称原始换行字节完全一致；真实工作区仅执行 `--check`，未实际回滚。阶段契约和测试输入依赖在manifest中明确列出。

独立JVM脚本曾误用45行读取前缀作为完整before-image，原前缀依据的88结论已撤回并保留反证。当前完整脚本来自[4成功补丁与2明确字面写入的混合链](rollback/runpure-mixed-mutation-verification.json)，按真实时间顺序正反重放，2次字面替换各匹配1次，能够完整重现当前源码；恢复文件8994字节/121物理行，含完整编译/JUnit/环境恢复/退出逻辑。正确来源标为MIXED_PATCH_AND_LITERAL_MUTATION_CHAIN，当前manifest完整覆盖为true；没有把旧前缀重新标为全文。

[回滚源码编译结果](rollback-builds/verification.json) 为服务端tsc、Web类型检查/Vite构建exit0；[Android派生执行脚本的回滚核心编译](rollback-builds/android-independent-rollback-jvm.json) 实际exit0、124/124，恢复19份旧源码/测试并排除7个本轮新源码。随后使用恢复出的完整原JVM脚本，重新编译同一旧源码并执行[原脚本回滚验证](rollback-builds/android-original-script-rollback.json)，实际exit0、124/124。两个运行分别保留，不将派生脚本成功代替原脚本证明。这些结果不等于完整Android SDK/UI/AGP/APK或每个回滚状态的全回归，相关范围未执行。当前生产源码、149/164测试记录与最新APK均未改变。

A7已由用户完成并确认通过，设备/系统/应用版本及日期已记录。2026-11-01待设备的历史快照和原运行数据保持原样；本轮提交前重新执行的自动回归见 `pre-commit-2026-11-03/`。回滚后的完整AGP/SDK UI及每个回滚状态的全部功能回归仍不是本报告已执行的验证范围。
