# Android G2 R3 最终独立复审

日期：2026-11-06。

## 结论

- **规范符合性：PASS，限本次 Android 工程源码与已有自动化证据的审查范围。** 初审 F1–F5，以及 R1 留下的 F2 定位恢复标签问题均已关闭。
- **代码质量：PASS。** 当前复审范围内未发现残留或新增的可操作 P1／P2 缺陷；P1 = 0，P2 = 0。
- **R3 POI 评分修复：PASS。** `rating: String?` 与服务端字符串契约相符；真实 Gson 解码修复没有扩大候选或持久化事实的字段范围。
- 该结论不代替真实 SDK、IME、物理手机或 Room instrumentation 验收，也不单独声明整个 G2 Goal 已完成。设备及实际生产 Room 磁盘证据由 root 单独完成与归档。

## 审查范围与基线

读取了初审／R1 复审记录、实现报告的 R2/R3 部分、`android-final-r3-package.txt` 和 `android-final-r3-files.json`。差异基线为实际 T0 保存的 G1 before-image，不以尚未包含未提交 G1 的旧 HEAD 代替。

对最终清单中的 **47 个 Android 文件**逐一计算 SHA-256，结果 **47/47 匹配、0 不匹配**。与已审查的 R1 清单比较，只有报告声明的七个路径发生后续变化：评分 DTO、状态归属类、编辑器、现场页、状态恢复测试、搜索测试及显式 JVM runner。其他 F1/F3/F4/F5 修复源文件保持已复审内容。

以下文件位置均相对仓库根 `D:\AAA大三上\软件工程\问途立项`，Android 主源码根为 `dev/askway-android/app/src/main/java/com/askway/app/`。

## 原问题关闭情况

| 问题 | 最终状态 | 源码依据与判断 |
|---|---|---|
| F1：拒绝样本／定位失败未清零自动讲解观察 | **已关闭** | `location/ForegroundLocationController.kt:23–31,57–67` 独立发送 REJECTED／FAILED／EXPIRED，并在新样本到来前检查静默过期。`guide/GuideLocationConsumer.kt:12–21` 保留原 `LocationFixGate` 与精确权限检查，并重置观察。`trip/TripDetailFragment.kt:166–178,657–674` 仍将这些生产组件连接起来，并将 FAILED 送回原失败兜底。粗略样本可以显示，但不会绕过自动讲解门控。 |
| F2：静默超过 30 秒仍显示新鲜定位 | **已关闭** | `location/ForegroundLocationController.kt:33–43,45–67` 在样本时间 + 30,001 ms 调度过期，保留 30,000 ms 的包含边界；同时检查订阅代次、过期序号、当前样本、可见性、请求意图和 scope。替换、暂停、停止与失败取消旧计时器。两页实际使用 `ViewCallbackScheduler`，过期会清除蓝点／精度圈及跟随，且打断自动讲解连续观察。 |
| R1 剩余 F2：新定位恢复后标签仍说“已过期” | **已关闭** | `location/LocationStatusOwner.kt:4–8` 明确区分定位消息和其他操作消息。`planning/RouteStopEditorDialog.kt:193–201` 在接受新样本时恢复定位拥有的提示，分别说明缺少精确权限、精度较粗和可选点状态；`trip/TripDetailFragment.kt:662–667` 同样恢复现场跟踪标签，并保留讲解关闭／权限不足／精度不足分支。搜索、应用失败、手动编辑与空闲提示通过 `other()` 转移归属，因此后来的定位恢复不会覆盖这些当前提示。已检查两个共享标签没有绕开归属类的直接写入。 |
| F3：双击缩放不退出跟随 | **已关闭** | `map/RouteMapHost.kt:26–28,149–161` 从实际 MotionEvent 读取动作、坐标、时间和指针数，交给使用 Android ViewConfiguration 参数的 `MapTouchGestures`。`map/MapTouchGestures.kt:20–42` 覆盖静止双击、拖动和双指操作；程序相机更新不进入触摸识别路径，取消／暂停／清理重置触摸历史。此为生产接线审查，不声称本次进行了 SDK 设备手势操作。 |
| F4：旧延迟搜索使新选点失效 | **已关闭** | `planning/RouteStopInputController.kt:10–28` 在替代选点前同时取消 UI 延迟任务和网络会话，并以代次拒绝已经出队的旧回调。`planning/RouteStopEditorDialog.kt:91–103,116–127,152–176` 的定位、地图、库内、手动和停留编辑均使用该入口；暂停、关闭、应用和重读也取消输入。既有 stopId／scope／pref／session／sequence 防护保持。 |
| F5：API 24–26 测试误用目标应用数据库 | **源码问题已关闭** | `app/src/androidTest/java/com/askway/app/trip/IsolatedRoomTestContext.kt:13–39` 在创建／打开前限制规范化目录和唯一数据库名，覆盖两个 `openOrCreateDatabase` 重载并直接打开隔离路径，再检查返回路径；删除也走同一路径。`RouteStopRoomRecoveryTest.kt:39–43,49–50` 在写入选点数据前及重开后验证实际 writable database 路径。生产 AppDatabase、schema、迁移和 singleton API 均未因修复而增加后门。 |

## R3 评分字段与事实白名单

`data/dto/PlaceSearchDto.kt:8` 将评分从 `Double?` 改为 `String?`。已核对服务端 `dev/askway-server/src/modules/map/provider.ts:77` 的 `rating: string` 声明。空字符串和非数值供应商评分不应导致整条合法搜索响应解码失败；新类型解决的是传输格式匹配，不参与地点评价、身份推断或路线事实。

事实投影仍由 `planning/PlaceSearchRepository.kt:30–39` 明确创建：

- 本地 estimate 结果必须匹配下载目录的真实 attractionId、名称、GCJ02 坐标，才生成 LIBRARY 候选。
- amap 结果仅生成名称、坐标及 POI_SEARCH 来源，不把供应商 ID 或评分当作 stopId／attractionId。
- `PointCandidate` 在 `RouteStopEditState.kt:6` 仍只有名称、坐标、来源和可选真实目录身份；确认逻辑在 `RouteStopEditState.kt:40–46` 仅更新既有白名单。评分、电话、地址、营业时间与供应商 ID 没有进入此类型。
- 搜索结果仍保存在 `PlaceSearchState` 的内存列表中。当前 R3 没有修改 Room、OwnedSnapshotCodec、条件请求入口、日志或任何持久化 schema。已保存 RouteStop 的 OwnStop 投影仍在 `trip/OwnedSnapshotCodec.kt:71` 明确列出用户事实字段。

`app/src/test/java/com/askway/app/planning/PlaceSearchRepositoryTest.kt:13–54` 新增的三个回归使用完整合成 JSON 响应，经过 **真实 Gson 泛型反序列化 → 生产 PlaceSearchRepository → PointCandidate → RouteStopEditState 显式确认**：

| 输入 | 预期与已检查断言 |
|---|---|
| 本地评分空串 | 保持 LOCAL；经目录匹配后成为 LIBRARY；真实目录 ID 才被保留。 |
| 在线评分字符串 `4.7` | 保持 ONLINE；成为 POI_SEARCH；无 attractionId。 |
| 在线非数值合成评分 | 仍可选择；评分哨兵及供应商元数据不进入用户草稿。 |

测试检查精确候选字段集合、坐标／来源、稳定应用 stopId／role、确认之前草稿不变，以及确认后数组中没有评分／地址／电话／营业时间／供应商 ID 字段或合成哨兵。该测试没有把原始真实供应商响应写成证据。R3 改动没有发现事实污染路径。

## 已有验证证据与限制

- 已阅读 R3 标准套件归档：**225 tests / 28 suites / 0 failures / 0 errors / 0 stale XML**，UTC `2026-11-06T01:58:32.0880508Z` 至 `01:59:50.2425952Z`。
- 已阅读 R3 JVM 归档：**243 tests 通过**，包含四个有序锚点的真实导出 → DTO → repository → codec → cache → restore 标记。两套测试有重合，不能相加。
- 已阅读评分红灯记录：243 tests 中两项预期失败，分别为空评分和非数值评分变成 FAILURE；绿灯记录为 243 tests、0 failures。数值字符串原本可用的情况仍保留为回归。
- 已阅读状态恢复红灯记录及当前生产测试源码；测试覆盖静默过期后精确／粗略新样本恢复、失败后显式重新启动、定位恢复期间插入搜索／应用／手动错误、以及未归定位所有的空闲提示。当前最终套件包含该测试，显式 JVM source/class 列表也已登记。
- F1 的生产 controller／guide consumer／TriggerEngine 集成、F2 失效计时器、F3 触摸序列、F4 取消与非协作迟到网络返回等既有 R1 回归仍在最终源码与套件中。本次未重跑这些已完成的测试。
- 最终测试仍消费报告指定的 G2 导出 SHA256 `a660ccae9f7659a20026d3b59c81f4621bdc5f8d912787e4b35c368b87817729`；该导出是受控合成 Web 输入的证据，不是物理 GPS 证据。
- Room instrumentation **没有编译／执行**。三个 JVM 数据库路径路由测试使用明确标注的路径 stand-in，不创建或查询 SQLite，不能称为实际 Room 恢复。root 的独立实际生产 Room／MuMu 磁盘记录另行归档，不由本审查替代。
- 本次仅做源码、差异、哈希和已有证据的只读审查。未调用 ADB、构建、浏览器或设备工具，未读取 `local.properties`、`.env` 或密钥文件，未创建其他代理，未修改生产／测试代码。唯一写入是本工作区内指定的复审报告。
