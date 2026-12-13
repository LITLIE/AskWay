# Native V2 冷恢复组合证据独立复核

本报告只读当前生产源码、实际设备操作留下的公开元数据、真实Room分析结果及当前执行的codec测试。审查者未操作设备、接口或数据库，未构建/运行测试，未修改产品、主文档、原expected或旧审查报告。仅新增本报告。私有selected事实仅在RAM中核对，未输出名称、坐标、身份、凭据、完整地址或原始JSON。

**结论：当前组合证据已足够覆盖原G3要求的实际V2完整用户事实冷恢复。** 该结论来自真实断连/新进程、真实scope的Room完整五事实、正常缓存选择和生产codec到实际详情UI的可达路径，以及当前生产codec无损测试。没有要求界面逐项显示坐标或新增JDI全字段检查。可以关闭先前“cold只有修订2徽标/列表，完整五事实未绑定”的具体缺口；不能宣称直接采到了冷进程JDI的全部坐标/role/source/stay字段。

没有新可操作P1/P2。原scope正常V1恢复和最终交付冻结仍是独立门槛，本报告不提前标Goal完成。

## 1. 这次比只看标题更强的真实证据

| 证据 | 已核对的事实 | 所证明的范围 |
| --- | --- | --- |
| cold-origin-before-disconnect-001 | actualDeviceNormalizedOriginMatches=true、actualDeviceUserScopeMatches=true；原连接成功 | 探针绑定真实App配置与当前用户scope，未根据host读取地址猜测设备scope。 |
| cold-origin-after-disconnect-002 | 同一真实origin/scope仍匹配；connectionSucceeded=false、connectionRefused=true、probe exit1；非timeout/unsupported | 当前配置的后端在guest实际不可达。仅host服务保活或只remove reverse命令exit0，单独都不足；此处有明确TCP拒绝补强。 |
| 正常force-stop/launcher | force-stop exit0；普通MAIN/LAUNCHER启动exit0，标志仅NEW_TASK；实际新进程12180 | 旧TripSession/沿途memory不会跨force-stop继续成为输入；没有CLEAR_TASK/MULTIPLE_TASK或重新注入快照。 |
| Room009→after-production-cold-003 | 真实Room三文件；owner/version/actualScope过滤；执行V2/requiredPointer匹配；5anchors、3WP、全部选定字段相等；schema4/DB3；forbidden/unknown/type/malformed均0 | 真实磁盘仍有原a078全部用户事实，且正常执行指针绑定该V2。最新指针不匹配不否定本次显式execution V2。 |
| offline UI063 | 正常实际TripDetail的`tv_current_stop`单节点含全部五个选定名称，5/5完整名称边界匹配且顺序一致；有“用户选定锚点”来源文案；UI exit0 | 已经进入实际详情并消费完整五点routeStops，包含新选点；不只是列表版本标题。 |
| UI063/Room分析/恢复网络的时间顺序 | UI063 capture 04:38:25.812Z→04:38:28.290Z；Room003分析04:38:28.603Z→.626Z；restore-only52926在04:38:28.685Z才开始 | 五名称详情与完整磁盘分析发生在恢复网络之前，不能归因于后续成功网络下载。 |

UI063的名称核对由本审查者重新在RAM中执行：原expected SHA `a078c23cc5339b2509e016fe551d20763376087f9b18edb59abc25bbb4d200b9`，检查前后相同；唯一五事实数组全部参与，未更改expected。核对使用源码实际输出的完整名称后接全角括号边界，避免仅因名称前缀重叠命中；顺序也匹配。原UI JSON未复制到本报告。

首轮检查仅限定`tv_detail_summary`，该视图此屏没有节点，计数0只是该限定未命中，不能写成产品事实缺失。随后按实际当前执行区节点定位，唯一`tv_current_stop`中5/5匹配。UI063未直接显示“离线无路线几何”这段header文案，也未直接显示每个坐标；本报告不把这些未直接观察的文字或字段补成UI实测。

## 2. 为什么这条实际UI必须走生产缓存/decoder

当前`TripCacheRepository.kt:38–44`的history和restore从真实Room DAO按scope读取；history逐条调用`OwnedSnapshotCodec.decode`并校验userId/versionId，restore经私有read同样decode。`RoomTripCacheStore`绑定实际`AppDatabase`/Room事务，没有运行时替身DAO。

`TripListFragment.kt:103–111`先restore/history，再把解码snapshot送入TripSession并显示本机历史。当前新进程的远程列表失败保留这个history，不把错误响应当新行程。`prepareSelection`在revision.snapshot已有时直接使用它；没有该snapshot时才尝试网络读取。其后校验当前session及归属版本，`selectAndEnter`经真实cache.select→TripSession.select→showTripDetail。

`TripDetailFragment.kt:166–175`从当前scope的TripSession.execution取选中snapshot，缺失时再从Room restore.execution取；当前session fence通过才initialize。initialize将选中对象赋给fragment.snapshot，调用setupHeader/setupSteps/setupMap并启动原进度观测。实际UI063的`tv_current_stop`对应`:391–392`的无库内活动支路：从**selected.routeStops全数组**按顺序joinToString，并从每个RouteStop自身生成visitLabel。没有从一个独立名字列表、expected、网络字符串或规划页Context重建这段UI。

这组已发生的网络不可达、新进程、真实Room execution V2、详情完整五名称，排除了“仅沿用旧内存UI”“只加载列表badge”“后来网络恢复后再读出五点”的替代解释。源码还对session/版本不一致、decode失败设拒绝/局部失败路径；这些路径不能产生当前同scope完整五点详情。

## 3. 名称以外的全部用户字段如何被证明保持

当前`OwnedSnapshotCodec`的OwnStop显式包含stopId/role/name/coord/system/source/verified/attractionId/stayMinutes/note。schema4解码前检查合法坐标，坐标使用真实CoordinateAdapter；实际Room分析已证明该输入shape/type合法。decode逐字段直接映射回RouteStopDto，不做重新地理编码、不排序、不根据名称猜attraction身份，不把停留改为派生交通时间。

该编码边界将verified明确设false，并对非LIBRARY attractionId保留空值；本case的原用户事实正是unverified、POI_SEARCH无attraction身份，故没有改变其语义。source/role/system/id/coord/stay/note均来自已匹配a078的真实Room输入。TripSession.freshest只接受sameSelectionAs的同版本更新；`TripSnapshot.sameSelectionAs`比较有序RouteStop全对象以及相关leg/stay身份。新进程且后端不可达时，没有新网络snapshot能替换这些值。

因此，坐标/role/source/stopId/停留等并非“因为五个名称相同就猜测相同”。它们有真实同scope磁盘全字段比较、生产解码的无损字段投影、当前真实选择/详情数据流与实际全五点发布作为相互独立的支持。原要求是恢复完整事实，而非每个事实都必须在UI中显示一次，故不需要新增坐标UI或对每字段再做JDI取值。

当前标准fresh XML中`RouteStopCacheRoundtripTest`6项与`AlongRouteCrossEndTest`1项均fail/error/skip0，timestamp为2026-11-07T02:05:51；它们已包含在317标准与335JVM各自范围，不另相加。测试真正执行当前DTO→TripRepository→OwnedSnapshotCodec→TripCacheRepository.restore，核对完整有序字段、leg/stay身份、同版本变更拒绝、owned-only离线、无context，以及旧G2/G3独立导出。只有HTTP/DAO I/O为替身。它们单独不能代实际Room；本case的实际Room/冷UI正补足该I/O边界。

## 4. 在线POI/几何及未观测字段的边界

OwnedSnapshotCodec的owned形状没有alongRouteContext、供应商POI集合或在线geometry字段；decode返回offline=true，context缺省null。实际Room009分析forbidden/unknown/type均0。`TripDetailFragment.prepareGeometry`首先拒绝offline snapshot；沿途controller按selected.offline绑定，OFFLINE不能start查询，初始POI memory随新进程为空。用户选定的五个RouteStop可以正常恢复，但不是五个在线供应商POI或五个库活动。

这一证据足够支持本次production cached restore保持完整用户事实并排除在线ctx/geometry持久化。它不表示在冷进程中直接测量了每个Kotlin成员，也不表示UI063本身逐项显示了全部坐标、停留与角色；公开Room分析中`productionDecodeExecuted=false`/`productionRestoreExecuted=false`保持不改，准确描述的是**该host SQLite分析没有调用Kotlin生产方法**。新增真实App正常冷路径证明是本报告独立组合的范围，不能把旧host分析标志改成直接instrumentation PASS。

Room003的WAL/SHM哈希与冷前可能不同，正常cache.select/Room事务可写本机执行状态；本报告没有要求三个文件byte-for-byte都不变。判据是正确scope/version/完整事实与持久化排除，均已有相应比较。

## 5. 结论对当前剩余工作的影响

原冷恢复缺口可按“actual device cold UI + actual device-scope Room + production cached dataflow + current codec tests”的组合证据关闭。报告范围应写清，不能写成“已JDI读取冷进程全部五facts”或“UI逐坐标核验”；也不再因缺这种额外测量而把fullColdFactsVerified维持为未达。

Root另提供当前Planning独立新Generate SDK范围：保持原五事实/17分钟，只有本次gen1、field/confirm/save0；SCENIC/PARK本批为空，SHOP/FOOD开关3→6，实际双成员选择/详情和对象稳定、原五锚点四线保留。该批分类控件可正确处理空类别，不应造两类数据或称该批四类都有条目，也不能把它当七站A5≥8。它与原Tour Seven四类12、Web七站12的SDK范围分别记录，不冒同generation/context。其整体最终矩阵由Root结合已有完整SDK证据更新，本报告未再次逐帧审这些新SDK原件。

**原scope正常历史V1恢复目前仍未设备通过**，当前V2的cold证明不替代它。待normalUI原origin/同stableUid登录、历史选择V1、execution2→1及实际scope/body确认后，再完成最终文档与inventory/readonlyrollback。当前无新产品缺陷，本报告不提前Goal complete。

## 6. 来源绑定

| 当前受审源 | SHA-256 |
| --- | --- |
| data/local/TripCacheRepository.kt | 8bf92a88f3780d09e3de2f60a679d4fb4f9caf2b709c7db487653ce7ac980497 |
| data/local/RoomTripCacheStore.kt | 31c987304827f3dd658675296ad12007ebe06000089b0a02c5de7de77e1736bd |
| data/SessionScope.kt | 27e0fc39b7debb36d7a90f351670cd0070540a572bf183064f2b8d69877774eb |
| trip/TripSession.kt | 5c242f0e1f9386af73af58ded3ee3d26b186f51cc22c3e2a4adc8fbce791c593 |
| trip/TripListFragment.kt | 03b67ccff7a00d35c15b7dbf677fe8790df0e5cfa956c5b2269a27b21e340770 |
| trip/TripDetailFragment.kt | ece5e6a558a0304ba92cc1bb6ce86b9d24bb8535574d4db5a7cf6b1bc05ca542 |
| trip/OwnedSnapshotCodec.kt | 4aa34b786d13a82255b32a53d327712aa67cf057bd5c1a9c5a0d80ac6643bd95 |
| trip/TripModels.kt | 0d7fdbaa1a13ad2d9c2bada79b52c34fa3fc1bd9dd8fdaaf390bb9a050cfa27b |
| map/AlongRoutePoiController.kt | a598228e31012332d355ddaf9d82940689e5326ff7b0df59ca7e39ab3e983770 |

UI063 safe metadata SHA `01b0deea043429ab398c03974c014038a8fb0fc29dc5096e628a479c78c9fe62`，run SHA `626b89a969360f398abdc325dbb767559628fd0bac9a7add681e8f77ab875a6c`。Room003 result SHA `07af47ff99dd3f7fe5825a0bfae9266b0fd683297c038bdd05b3cd6a4f61ed4a`。before-origin/after-origin safe result SHA分别为`fd4f4b84c60261a59d2ee89bdb7a1ee47455f2df8f7ae43aface4953548b31b0`、`3d04be72b58715519ccff6bb0caf8812c6455d15b0dc4f8811ee8975fd26abe2`。所有私密值仅RAM读取，没有新增私有expected/响应副本。

参照：[实际cold UI063](../../device/mumu/fd-four-cold-v2-detail-production-ui-063/run.json)、[cold后Room003](../../device/room-checks/fd-four-v2-after-production-cold-003/result.json)、[原五事实独立审查](../native-four-ui-facts-independent-001/report.md)、[此前缺口审计](final-g3-evidence-gap-audit-001.md)。此前审计在UI063之前将cold列待是当时的真实范围，本报告以新增证据关闭该具体项，旧报告保留。

报告组成前后复核上述9源SHA，0变化；UI063/Room003原件SHA仍相同，实际FD APK重新计算与冻结fd955相同。没有以此readonly复核冒充新回归、直接JDI字段读取或新设备操作。
