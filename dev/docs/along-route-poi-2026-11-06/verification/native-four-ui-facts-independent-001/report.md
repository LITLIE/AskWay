# Four 实际保存事实独立核对

本报告核对已经由唯一设备操作者完成的一次正常保存结果。审查者没有操作设备、构建 APK、修改产品或测试源码、修改数据库业务行，也没有触发条件更新、确认、生成、保存、在线意图或周边查询。真实数据检查发生于 `2026-11-07T04:24:03.021Z` 至 `04:24:03.106Z`，当前隔离 Four 服务中存在 V1、V2 两个归属版本，当前版本为 V2。仅此 saved-facts 范围没有新可操作 P1/P2；G3 整体验收仍未完成。

权威 expected 是设备在 Apply 前独立捕获的五个站点事实，原文件 SHA-256 为 `a078c23cc5339b2509e016fe551d20763376087f9b18edb59abc25bbb4d200b9`，检查前后相同。核对没有根据产品实现重新构造 expected，没有删改 expected，没有将五个站点缩为新增点或摘要。原文件中唯一五事实数组的所有字段都参与比较；未知 expected 字段为 0。所有私密事实、身份、坐标、认证材料和响应仅在检查进程内存中使用。公开结果仅包含计数、布尔值和哈希。

## 已实际核对的范围

| 数据入口 | 实际事实数 | 每个 expected 字段匹配 | 非白名单站点字段 |
| --- | ---: | --- | ---: |
| V2 原始 `confirmed_pref_snapshot.routeStops` | 5 | 全部 | 0 |
| V2 原始 `journey_snapshot.routeStops` | 5 | 全部 | 0 |
| V2 普通详情 `confirmedPrefSnapshot.routeStops` | 5 | 全部 | 0 |
| V2 普通详情 `routeStops` | 5 | 全部 | 0 |

每一入口均比较完整数组顺序，以及五个站点各自的 `stopId`、`role`、`name`、完整 `coord`、`system`、`source`、`verified`、`attractionId`、`stayMinutes`、`note`。各字段每处均为 5/5 匹配。两个可空字段按该 DTO 的缺省规则将未出现与 null 视为相同，其余值严格比较，坐标未采用容差或重新计算。原四点去掉新增索引 1 后，在当前 V1 的上述四个入口也全部为 4/4 匹配，顺序未变化。

实际新增站点位于索引 1，角色为 WAYPOINT，来源为 POI_SEARCH，停留 17 分钟，verified 为 false，attractionId 为空；其本地 stopId 是 UUID v4，且与原四点身份不同。真实持久活动表、journey activities 和 ownedFacts 的库身份数量均为 0。当前 RouteStop 实际字段集没有 `needsVisit`，expected 也没有该字段；本报告不新增该键，不把 WAYPOINT 等价为库内景点活动。

UUID 判断只证明实际新身份形状和与旧身份不同。其未由供应商 ID 构造的进一步依据是当前 `RouteStopEditState.insertWaypoint` 的独立 `UUID.randomUUID()` 创建，以及 `PointCandidate` 到 RouteStop 的白名单字段投影。本报告没有读取或比较原供应商 POI ID，因此不声称做过 rawPoiId 的直接数值比较。

## 原始持久 JSON 与字段排除

检查通过获准的当前隔离测试库执行 `DatabaseSync({readOnly:true})`、`PRAGMA query_only=ON`，在只读 BEGIN/ROLLBACK 快照内 SELECT 真实 `TRIP_VERSION` 的 `summary`、`confirmed_pref_snapshot`、`journey_snapshot`，以及关联 `TRIP_ACTIVITY`。DB 路径先绑定，未导入产品 `getDb`。没有 SQL DML、COMMIT 或业务表更新。没有将普通 DTO 截面当作完整 journey JSON。

三个真实原始 JSON 均递归扫描字段名和嵌入 JSON 字符串。供应商 ID、地址、电话、评分、标签、raw response/provider payload、结构化路线 geometry/polyline/gaps/steps/instructions、context/intent/token/expiry/revision 等禁用字段计数均为 0；`source: amap` 计数为 0；超过 100 项的数组和嵌入 JSON 对象字符串计数均为 0。此检查保留用户明确选择的 POI 名称和坐标，未将它们误判成禁止持久化的供应商附加属性。

实际 journey 根、leg、point、routeStop 均按当前自有保存投影检查，未知字段各为 0，全部存储 leg 的来源为 estimate。该检查包含完整 raw journey，不以 API 投影替代。API summary、confirmedPreference、routeStops 和当前归属版本标识分别与原始行一致。详情接口没有返回完整 raw journey 的限制在本轮由授权只读 SQL 补足。

## V1 保持的证据边界

当前 V1 原四个站点事实与 Apply 前 UI expected 中原四点全部一致。审查读事务后再次读取原 V1、V2，两行在审查期间的哈希均不变：

- V1 当前完整行哈希：`24327c2fe57c6f1ba11b3706bb66e9af2b204adff87725b32db516f16f5ce3dc`。
- V2 当前完整行哈希：`199db176d7021766f69a7e7c36153647fbefe74b08f0b9d87b95feaa671f37cd`。

目前没有可指认的 DEVICE V1 保存前完整服务器行哈希。原 seed 只提供归属/版本身份，另一 selfcheck 账号的基线不能借用。因此本报告确认原四个用户事实保持，并确认本轮审查期间行内容不变，仍将“整个 V1 服务器行自 Apply 前一直未改变”标为未完整证明。哈希计算包含当前完整 TRIP_VERSION 行，键名排序后序列化；这些哈希不是原 SQLite 文件字节哈希。

设备侧 [before-join Room 原记录](../../device/mumu/fd-four-before-join-room-005/result.json) 保留三个真实 Room 文件的捕获证据，且明确 `productionDecodeExecuted=false`、`productionRestoreExecuted=false`。本轮没有读取其私有数据库副本，没有把 Room 捕获或服务器对比当作实际 production codec/cold restore 通过。SQLite WAL/SHM 的 reader 锁元数据可能随只读读取变化，本报告不声称库及两个伴随文件的字节完全未变化。

## 外部只读调用与预算

正常认证材料从当前隔离服务已有私有文件读入内存，完成一次正常 login；token 仅内存使用。随后仅普通 latest、V2 detail、V1 detail 三次归属 GET，所有 GET 均不带 refresh/intent 或其他 query。没有调用在线上下文入口。

服务 helper 的 phase 固定为 DEVICE，未实现 HOST_CHECK header 覆盖。本报告的外部检查范围标为 HOST_CHECK，仅表示检查者身份，不声称服务账本分期发生变化。实际前后 ledger 差值是 `versionOwnedRead +3`、`other +1`；其中后者为正常 login。条件更新/merge、confirm、generate、save、newDraft、intentPrepare、alongQuery、versionReadIntent、versionReadPassive、draftRead 均为 0。真实 aroundStarts、routeStarts、vendorRequests 和 blockedExternalFetch 差值均为 0。交付设备写调用计数时应扣除本次明确三次 owned read 和一次 login，不改账本或重置预算。

## 私有交接与未完成范围

已生成仅含 origin、scopeHash、userId、versionId 的最小 V2 身份文件，无 token 和站点事实。Root 与唯一设备操作者已获文件路径，用于后续实际 Room/cold case。该文件内容不在公开报告复制，其 SHA-256 为 `d3122c8e68d1d5088b5334b171177359870c9a9cd1884127e5f354a5b6fa7728`。

身份文件中的 origin 根据 service ready 端口构造本轮 host loopback 读取地址，scopeHash 按该 normalizedOrigin 与 userId 计算。它证明本次读取归属，未独立核验与 App currentSession 的 normalizedOrigin 一致。设备 Room case 必须使用真实 App session 的 scope；若 origin 不同，不应把 host scopeHash 当作实际 cache key 验收通过。此边界不影响实际用户归属版本和五事实 SQL 比较。

本轮仅关闭实际 preApply 五事实到当前 SavedV2 的保持与原始供应商字段排除范围。两页同 generation/save 的实际 SDK 状态、生产 Room codec、断网/冷恢复、旧 V1 的正常 UI 恢复及 G3 全部 T5/T6/T7，仍需要各自的实际 case。没有以当前服务器读取替代这些要求，没有修改原 MANUAL 表、设备通过表、主文档或 Goal 完成状态。

复查材料为 [逐字段计数与布尔结果](result.json)、[执行记录](run.json)、[来源哈希起点](source-audit-start.json)、[来源哈希终点](source-audit-end.json)。来源哈希起点采集在实际数据检查后、报告组成前，因此不伪称它是 SQL 检查开始前的 source freeze。完整执行命令和受检查 SELECT 逻辑保留于工作区专用 helper，未创建镜像产品测试、未触发构建或额外回归。
