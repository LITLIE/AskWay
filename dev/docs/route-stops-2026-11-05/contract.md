# RouteStop / MANUAL 契约（G0/G1）

本契约实施用户已批准的 2026-11-05 指南第 3 节；基线 `feat/mobile-ui-0.4.1 / fa29d3f`，Android `0.4.2 / 7`。只实现 MANUAL。AUTO/MIXED、POI、地图手势、实时定位、提醒和视觉属于后续阶段。

## 点与兼容

`RouteStop = {stopId, role, name, coord:{lat,lng}, system:'GCJ02', source, verified:false, attractionId?, stayMinutes:0, note?}`。

- role 为 ORIGIN / WAYPOINT / DESTINATION；数组第一项为唯一 ORIGIN，最后一项为唯一 DESTINATION，中间均为 WAYPOINT；2–7 项（0–5 个途经点）。数组是用户的权威访问顺序，不排序、不自动去重。
- stopId 为应用生成的稳定身份（1–64 字符）；name 去除首尾空格，1–64 字符；note 为用户填写的 0–256 字符。坐标为有限数字，纬度 [-90,90]、经度 [-180,180]。未解析文本是草稿，不能用 (0,0) 填充坐标。
- source 为 LIBRARY / POI_SEARCH / MAP_PICK / MY_LOCATION / USER_TEXT。LIBRARY 必须带真实库内 attractionId；其余来源禁止 attractionId。库外始终 verified=false；确认条件不提升资料真实性。
- stayMinutes 为整数 0–1440；省略视为 0。仅经过不算游览、不收费、不触发讲解；用户停留计入全程时间与日终。
- 新协议起终点坐标不得同址。坐标以每个分量差小于 0.000001 判定同址。相同坐标且相同停留/note 的重复点拒绝并说明，用户可显式删除；有不同明确停留或用户 note 的中间点保留，不自动改变顺序。名称相同但坐标不同是不同地点。
- Preference 增加可选 routeStops、waypointMode（默认 MANUAL）；Journey、Itinerary、TripDetail 也携带这些字段。原 origin/destination 字符串及 RoutePoint 投影保留。
- 新 routeStops 与同次提交的旧起终点名称冲突时拒绝整个更新。只改旧起终点（包含自然语言入口）时清除旧 routeStops，回到待解析草稿，必须重新确认；不会继续使用旧锚点。修改其他条件保留锚点。新起终点按 routeStops 投影到旧字段。
- G1 的坐标与稳定 stopId 只从用户明确的设点编辑提交；模型抽取 schema 保持旧标量条件范围，不让语言模型自行生成锚点坐标或身份。自然语言端点文字走前述草稿与兼容路径。
- 旧请求无新字段仍走原解析与保存语义；历史有坐标的快照原样读取，不应用新起终点同址限制；只有文字无可信坐标/身份的旧数据保持未解析 USER_TEXT 草稿，不猜库内身份。

## 区间、访问与停留

- n 个途经点定义 n+1 个相邻锚点区间。TripLeg.stageIndex 为 0 起的区间索引；leg.seq 为全程从 1 起的连续索引。区间内可含零个或多个库内活动及多条交通段。
- TripLeg 增加可选 fromStopId/toStopId，用于引用锚点；from/to 继续是 name/coord/真实 attractionId 投影（可含 stopId）。库内活动保持 PlannedActivity，不伪造成 WAYPOINT，新增 stageIndex 用于显示区间。
- Journey 的 stayEvents 为用户停留白名单数组：`{stopId,stageIndex,stayMinutes,plannedArrive,plannedLeave}`。时间为 UTC ISO8601（离线仅选择快照可为 null），stageIndex 为到达区间（起点为 0）。
- 同址库内游览和用户锚点在连续访问中合并一次游览，不重复收费或讲解；用户停留与库内停留取较大值。stayEvents 只记录超出该次库内停留的剩余分钟，无库内活动则记录完整用户停留。默认经过不自动转为游览。不同访问时段仍分别执行明确的用户停留。
- 全程共享同一时间/预算/步行余量、已安排景点集合和截止时间；只允许区间内排序景点。无库内活动但全部锚点可达的路线是合法结果。
- 独立 validator 从权威 Preference、真实库内事实、交通端点和访问时序重建锚点经过顺序；stageIndex 只是待校验字段。检查顺序、连续性、所有移动/等待/停留、全程预算、步行和当日日终。历史零移动段仍受原规则支持。

## 保存、安全与白名单

- 新字段进入原 conditionKey/proof、预览/采用/撤销、保存幂等及版本内容指纹。routeStops/stayEvents/活动/交通顺序敏感；mustVisit/avoidVisit/allowedModes 等集合保留原集合语义。坐标、顺序、停留或模式改变会使旧 proof 失效。
- 保存只采用已确认并绑定账号的坐标；不重新地理编码，不为库外地点建景点行或伪造 attractionId。保留原签名、权限、有效期、乐观锁、响应丢失重试和版本增长规则。
- 用户选择持久化白名单仅 stopId、role、name、coord、system、source、verified:false、真实库内 attractionId、stayMinutes、用户 note，以及必要的应用生成区间/停留投影。追加 SQLite 存储/快照版本，旧账号、条件、版本、快照保留。
- SQLite 采用有名追加迁移 `route-stops-2026-11-05-v1`，增加 route_stops/waypoint_mode，不改变既有 user_version=4 兼容断言。服务端 journey_snapshot 新增 schema=2；Android OwnedSnapshotCodec 新增 schema=4，保留 schema1–3。新增 selectionLegModes/区间引用仅存用户已接受的交通方式顺序，不存在线 routeId 或供应商数据。
- 供应商 POI ID、地址、电话、评分、图片、tag、原响应、路线几何、steps 原文不得进入业务库、Android 缓存、证据原文或 Git；合成哨兵可用于测试。用户明确选中的名称和坐标是用户事实，不能批量转换供应商资料。
- Android codec 显式白名单、追加 schema 并兼容旧 schema；离线保留所有用户锚点及停留。原自有本地估算可保留；在线数据无几何离线显示，费用未知保持未知。标准/JVM 两组分别计数。

## G1 最小入口与证据

Web 允许手动输入合法 GCJ02 名称/坐标或选择库内点，设置起点、最多五个途经点、终点；增删、上移/下移、用户停留编辑；能确认、生成、保存、重新打开。地图/时间轴使用 stopId 展示全部锚点，区分经过/停留，库外提示“未核验”“该地点由你选定，位置可能变化”。

共用 `dev/fixtures/route-stops.json` 为合成数据；测试数据库隔离在数据库模块 import 之前生效。真实 Chromium UI 与 Android 生产 codec/仓储自动化往返分别留证；此阶段不宣称真机通过。G2 入口为 RouteStop 编辑器与 Android PlanningFragment/RouteMapHost 的地图、搜索、位置确认流程。
