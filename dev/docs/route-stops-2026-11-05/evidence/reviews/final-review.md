# G1 全局收口评审

**Spec compliance：通过（本轮 G0/G1 T0–T4 实现审查范围）。Code quality：通过。没有发现新的必须修复项，未解决的 P1/P2 发现为 0。** 本结论依据当前源码、指定 diff package、各端修正复审与归档执行证据；不把静态审查称为新增测试执行，也不把仍由主代理进行的最终构建、视觉复验和交付文档收口提前称为完成。

评审基线为 `fa29d3f`，范围是 `contract.md` 的 MANUAL 路线点及跨端保存/恢复。已先读 `final-review-brief.md`、契约、`progress.md`、三端报告/复审；随后读取 `final-review-package.txt`、`android-fix-review-package.txt`、新增生产文件、四组服务端测试、Web RouteStop 测试、Android 两组 RouteStop 测试、共享 fixture 与实际浏览器脚本，并沿相关现有调用点核查。本轮没有执行全量测试、导入数据库模块、启动服务、构建 Android、安装依赖、创建代理或提交代码。

## 契约与跨模块核查

| 范围 | 结论与依据 |
|---|---|
| 新字段与草稿边界 | 三端 Preference/Itinerary/Journey/TripDetail 投影包含有序 routeStops、MANUAL 和停留事件；角色、2–7 点、稳定身份、坐标范围、来源/真实库内 ID、0–1440 整数停留、同址及重复语义有边界检查。服务端 normalizeRouteStops 丢弃未知属性，并用真实目录核对 LIBRARY 身份/坐标。自然语言仍只抽旧标量，旧端点编辑清除锚点并回到草稿，其他条件编辑保留锚点。 |
| 顺序与全程校验 | visitTargets 只分配库内活动所在区间，用户锚点数组不排序、不自动去重。order 在一条完整访问链中共享时间、费用、步行与截止时间；纯锚点可成为合法结果。validator 不依赖 planner 分区中间态，从权威 Preference、真实活动事实及逐段端点重新消费锚点与活动；检查 stage、稳定引用、连续时间、用户停留、活动时段与当日日终。 |
| 经过、停留、游览 | 未选为 mustVisit 的锚点同址库内候选不会被自动加为游览。库内活动仍是独立 PlannedActivity，停留取较大值，stayEvents 只保留剩余分钟；没有活动时保留完整用户停留。同址判定在构建、重新选择与 validator 中使用相同容差。 |
| proof、比较、采用、撤销 | 新字段进入条件键、planKey、条件快照相等性与恢复比较；有序数组保持顺序。现有签名、用途、账号、有效期、当前条件再核对、已提交采用/撤销响应丢失恢复没有被绕过。普通活动重算使用完整访问目标和稳定端点映射交通方式，已变更与未变更的锚点段不会再因活动下标错位。 |
| 保存、幂等、版本 | 保存只从已确认 routeStops 投影起终点，不重新地理编码、不新增假景点。新内容指纹保留 routeStops 与完整交通方式顺序，集合字段仍按原集合语义规范化；同内容新 proof 不增版本，顺序/坐标/停留变化产生新版本。原账号检查、事务内条件检查、乐观锁与同 proof 丢响应重试路径保留。 |
| 服务端白名单与历史 | 有名追加迁移添加两列并保留 user_version=4 兼容路径，旧 snapshot 不应用新同址端点规则。schema 2 显式落库 RoutePoint/RouteStop/交通/停留选择，供应商几何、steps、routeId、原始响应与凭证不进入这些投影。库内仅经过锚点也进入保存/在线刷新两侧相同的 ownedFacts 身份集合。 |
| Web 最小入口 | RouteStopEditor 从 ConditionCard 的真实入口使用原 field transaction；支持手动 GCJ02、真实库内选择、增删/上下移、停留与备注，空坐标保留草稿；修改库内名称/坐标会移除库内身份。Timeline、地图、比较、已保存详情均传递所有锚点和停留，使用 stopId 区分同名地点；纯锚点保留原确认/proof/validation/重试保存门槛。 |
| Android 生产恢复 | 生产 DTO → TripRepository → TripSnapshot → OwnedSnapshotCodec schema 4 → TripCacheRepository 的新字段保持顺序与身份。严格坐标 adapter 同时用于网络 RouteStop 与私有 codec OwnStop，缺字段/null/字符串不能补零，显式数值 (0,0) 仍有效。schema 1–3 历史坐标路径保留。Room Context 构造仍使用真实 RoomTripCacheStore 与 withTransaction；内存替身只位于测试 I/O 边界。 |
| Android 白名单与离线 | 私有 OwnStop/OwnStay/OwnLegSelection 只保存应用选择字段；库外 ID 被剥离、verified 固定 false。SELECTION_ONLY 不恢复供应商几何或路线/停留时刻，原 LOCAL_ESTIMATE 自有估算继续保留。同版本相等性纳入锚点、活动区间、交通端点/方式与停留身份，账号/server scope 及较晚响应保护保留。锚点地图身份与活动分开，未混入讲解和进度目标。 |

## 旧断言保留

已直接核对基线 diff，未发现通过删测试、删断言、跳过或放宽旧门槛来取得通过的改动：

- Web 原 `state-regressions.cjs` 与 `ui-regressions.cjs` 仅增加 harness 导出与 `require.main` 执行保护，原 cases 和断言保持；原四组 50/35/8/27 共 120 项仍单独运行。
- Android 原 `PlanningRepositoryTest.kt` 只为 fake 增加可选响应覆盖，缺省仍返回原数据，并新增四个独立测试；原断言没有删除。新增 RouteStop 两组测试及 JVM Room 注解/构造替身未替换既有测试。
- 服务端原测试未被本次 tracked diff 修改。追加迁移测试实际以基线 DDL 建库后再导入当前模块，检查老账号、条件、版本原值和历史同址快照。

## 执行证据与限制

已读取 `../final/verification.json` 及服务端摘要日志：服务端 **337/337**、规则 **72/72**、Web **166/166（50+35+8+27+46）**，退出码均 0；服务端失败/取消/跳过均 0。类型检查与 Web/server 构建记录退出码为 0。这些是主代理归档的执行结果，本评审没有重复运行。

已读取 Android coordinate-green 的 run.json/tests.log 以及 coordinate-standard 的 run.json 和 RouteStop XML：标准 **173**、独立 JVM **188** 均通过，标准 17 份 XML 被标记为本轮生成，失败/错误/跳过均 0；两组不相加。日志明确显示实际读取 `browser/attempt-1/cross-end.json` 并经过生产 DTO/仓储/codec/cache 恢复。

已读取 `../browser/attempt-3/result.json` 与完整浏览器脚本，并查看 `pure-anchors-reopened.png`：实际 Chromium **13 项通过**，无 page error。脚本通过 UI 创建四个库外锚点、两个同名异坐标途经点和 15 分钟停留；V1 有 2 个库内活动/5 段交通，之后通过真实比较和采用移除全部游览，保存 V2 的 0 活动/3 段纯锚点，并刷新页面、选择历史版本再读取。截图可见全部四个锚点、三段交通、15 分钟停留和未核验提示。数据库 JSON 白名单检查在隔离数据库上执行，浏览器外部请求被阻断。该脚本没有用直接构造结果代替这些 UI 操作。

**发布材料需以主代理随后完成的最新一轮证据为准**：本轮读取时 `progress.md`、`REPORT.md`、`acceptance.md` 仍有早期占位/等待文字，brief 已明确它们正由主代理收口；本报告不据此重复登记实现缺陷。最终 V2 浏览器导出在 Android 的再次验证、标签修正后的最新视觉/完整回归及 APK 产物，不在上述旧归档结果中预先声称已完成。

本结论不覆盖 G2–G5 的 POI 搜索、地图设点手势、定位、AUTO/MIXED、推荐、提醒与后续视觉实现，也不代表真机、真实 Room 磁盘、Android 进程重启、地图 SDK 或讲解实机通过。HTTP 与 DAO/事务 I/O 替身的边界在报告中已准确声明。

## 评审处置

服务端先前 5 项发现及 Android 缺失坐标补零 1 项均有生产修正与定向复审，本轮交叉核查未发现它们仍有未修复调用点，也未发现本次修正引入的具体 G1 阻断问题。无需新增代码修改即可继续主代理的最终验证与交付收口。

本轮唯一写入为本文件；没有工作区外写入。

