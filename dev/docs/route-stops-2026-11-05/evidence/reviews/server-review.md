# 服务端 T1–T3 独立评审

评审基线：`fa29d3f`，针对 2026-11-05 当前未提交服务端实现。依据 `../contract.md` 与规划指南第 5 节 T1–T3。仅审查服务端；Web、Android 由主代理及其他评审负责。

**Spec compliance：需修改。** 新契约、显式坐标保存、顺序绑定和纯锚点路线主链路已实现，但以下 5 项仍影响要求中的默认经过、停留合并、原交通选择保持、完整性摘要或保存后刷新。

**Code quality：Request changes。** 没有发现此次改动移除账号/proof/有效期/响应丢失重试保护，或把路线供应商字段写入新锚点白名单的证据。主要问题是新的访问模型没有覆盖所有既有调用点，以及同址判断在构建与验证之间不一致。修正并补下述定向回归后应再次评审。

## 重要发现

### 1. [P1] 仅经过的库内途经点会自动变成收费游览

- 位置：`dev/askway-server/src/modules/planner/order.ts:316`，`order` 的 `optional` 筛选。
- 触发：MANUAL 路线 `O → W → D`，W 为真实 `LIBRARY` 点，`stayMinutes=0`，`mustVisit=[]`，库内 W 有 20 分钟游览、10 元门票，预算/时间足够。
- 当前行为：可选景点仅排除起终点身份，没有排除用户设置为仅经过的锚点。W 随后进入 `attempt`，生成一次 `PlannedActivity`，占用 20 分钟并计算 10 元门票，且独立校验通过。
- 实际纯模块探针：`validationPassed=true, mustVisit=[], userStay=0, activities=[{id:"LIB",stay:20,fee:10}], totalFee=10`。
- 违反契约：“仅经过不算游览、不收费、不触发讲解”“默认经过不自动转为游览”。锚点仍在数组中并不消除此问题，同址 activity 已改变用户语义。
- 建议：候选自动补充时排除未显式选择游览的锚点对应地点；按契约的同址语义处理坐标，不仅判断 `attractionId`，以覆盖库外锚点恰好位于库内景点的情况。显式 `mustVisit` 仍允许合并一次正常游览。增加库内 waypoint + 0 停留 + 无 mustVisit 的回归，检查活动数、费用和停留。

### 2. [P2] 活动调整重建仍按活动下标传递交通方式，MANUAL 路段会错位

- 位置：`dev/askway-server/src/modules/planner/service.ts:89`–91，`rebuildSelection`；调用入口 `:347`。
- 触发：原路线为 `O → W(BIKE) → A(WALK) → D(TAXI)`，A 是库内活动；在普通重算分支调整必去/不去或替换活动。即使选择内容没有变化，当前入口也只传 `activities.map(legMode)` 再追加终点方式。
- 当前行为：传给 `rebuildJourney` 的模式数组是 `[WALK,TAXI]`，但构建器按完整访问目标序列 `[W,A,D]` 的下标取方式。因此原 O→W 的 BIKE 丢失，A 的 WALK 被用于 O→W，终点 TAXI 被用于 W→A，最终段重新自动选择。
- 实际纯模块边界探针：原模式 `BIKE/WALK/TAXI`，按此调用点实际构造的数组重建后为 `WALK/TAXI/TAXI`；前后独立校验均通过。没有调用需导入 DB 的 `recomputeItinerary`，入口传参链通过静态检查确认。
- 建议：把完整原 legs 或以稳定端点身份为键的交通选择传入重建；保留未改变相邻访问节点之间的模式，仅为发生增删/替换的相邻段重新选择。不能把活动模式数组当作含锚点的完整路段模式数组。增加混合交通、活动位于第二区间的重算/采用/撤销测试。

### 3. [P2] 合法同址容差内的活动和锚点因停留计算不一致而被拒绝

- 位置：`dev/askway-server/src/modules/planner/order.ts:133` 的精确坐标比较，与 `:245` 的 `sameStopCoord` 停留吸收；独立校验对应 `dev/askway-server/src/modules/validator/service.ts:63`。
- 触发：W 与必去库内活动坐标仅有纬度 `0.0000005` 差异；用户停留 35 分钟，库内游览 20 分钟。坐标合法，按契约每个分量差 `<0.000001` 判同址。
- 当前行为：`chooseLegs` 使用 `===`，没有产生 `noMovement`；构建器按 `sameStopCoord` 认为同址，把用户停留减为 15 分钟。校验器要求 `leg.noMovement` 才吸收库内停留，因此按完整 35 分钟重建，报 `USER_STAY_INVALID` 和后续 `ROUTE_TIME_INVALID`。
- 实际纯模块探针产生上述两条错误；所产 `stayEvents` 为 15 分钟，库内点→W 的 leg 没有 `noMovement`。
- 建议：新协议构建、路线重新计算和独立校验统一使用契约同址定义；同址零移动段不应发供应商路线请求。补容差内正例与容差外负例，并覆盖重新选择路线后合并结果一致。

### 4. [P2] 任何含途经点的完整路线都误报步行信息不完整

- 位置：`dev/askway-server/src/modules/planner/explain.ts:161`，`buildSummary`。该文件本次没有修改，但它是新的生成、重算、路线选择、保存与刷新公共依赖。
- 触发：任意有至少一个 waypoint 的完整 MANUAL 路线，全部为 WALK 且所有步行指标已知。
- 当前行为：仍以 `legs.length === activities.length + 1` 判断 `walkComplete`。新模型应有 `activities.length + routeStops.length - 1` 段，所以含 waypoint 时必定为 false；这个错误也写入保存版本摘要。
- 实际纯模块探针：`O → W → D`，0 活动、2 段，`validate.passed=true`，步行 200 米，`summary.walkComplete=false`。
- 建议：让摘要接收并检查完整访问链/routeStops 或已验证的路线完整性，再结合接驳步行是否未知判断。不要使用旧活动数量公式，也不要把预算等无关约束失败混作步行数据缺失。增加带 waypoint 的生成、保存摘要断言。

### 5. [P2] 保存后刷新漏传 routeStops，库内仅经过锚点被误判资料变化

- 位置：`dev/askway-server/src/modules/tripplan/service.ts:514`，`refreshTripRoutes` 调用 `ownedFactsFor`。
- 触发：真实库内 W 是 waypoint，且不产生活动（例如 W 同时在 `avoidVisit`，表示只经过不游览）；正常保存后重新查询在线交通。
- 当前行为：保存路径 `ownedFactsFor(journey, allAttractions)` 在 `:209`–212 把全部锚点的库内身份纳入 `ownedFacts`。刷新路径却只传 `{activities,origin,destination}`，遗漏 `snapshot.routeStops`，因此当前事实集合少了 W。`ownedFactsMatch` 的规范化数组比较不等，刷新在调用 provider 前即错误返回 `onlineStatus:'unavailable'` 和“地点资料已变化”。
- 验证方式：保存端、刷新端与事实比较函数的静态调用链对照；按照只读评审约束，没有导入 DB 模块重跑集成测试。
- 建议：刷新时传入 `routeStops:snapshot.routeStops`，使用与保存相同的身份集合；补“库内 waypoint 仅经过、库内活动为空、保存后在线刷新成功”的回归，并保留该 waypoint 的真实事实改变时刷新被拦截的负例。

## 覆盖与证据说明

- 已核对 tracked diff、新增 `route-stops.ts`、`waypoint-stages.ts`、三组新增测试，并沿 condition/dialog/planning、receipt、recompute/adopt/undo、save/read/refresh、公共摘要函数检查生产引用。
- 已读取 `../evidence/server-full-first.log`，其归档结果为 `321/321`，失败/取消/跳过均为 0。该结果由主代理执行，本评审没有重复执行全套测试。
- 补充执行 4 个有针对性的纯模块探针（3 个独立行为探针加 1 个模式映射边界探针），只导入无 DB 依赖的现有 `dist/modules/planner/order.js`、`validator/service.js`、`planner/explain.js`；使用内存合成数据和内存 provider，禁用 Node compile cache，不产生任何文件、网络请求或业务数据库写入。观察结果已在对应发现中完整记录。
- 新增测试对纯锚点、精确同址合并、单段报价切换、账号/proof/幂等及供应商哨兵有有效覆盖；以上失败组合未被覆盖。特别是现有保存测试普遍使用库外锚点并把全部库内景点置于 avoidVisit，因此没有覆盖库内仅经过锚点的保存后刷新。
- 本评审唯一写入文件是本报告；未启动服务、安装依赖、导入 DB 模块、创建子代理或提交代码。结论针对修正上述发现前的服务端状态，不覆盖后续并发修改。

## 定向复核追加（2026-11-05）

复核输入：`server-fix-review-package.txt`、当前对应生产实现与新增六项边界测试，以及 `../evidence/review-red.log` / `../evidence/review-green.log`。本轮范围仅为上述五项及其修正可能直接引入的问题；前面的 Request changes 为修正前结论，以下为本轮最新状态。

**Spec compliance（本轮五项范围）：通过，5/5 已处理。Code quality（本轮修正范围）：通过，未发现修正引入的具体阻断问题。** 不将此定向结论扩张为三端或全部验收通过。

| 原发现 | 状态 | 复核依据 |
|---|---|---|
| 1. 仅经过的库内 waypoint 自动收费游览 | Addressed | `order.ts:316`–318 在 optional 筛选中排除全部锚点身份及契约同址坐标，mandatory 分支仍保留显式 mustVisit。新增库内 waypoint 用例通过；独立纯模块复核 LIBRARY 和 USER_TEXT 两种同址锚点均为 0 活动、0 元、2 分钟，validator 通过。 |
| 2. 活动重算方式下标错位 | Addressed | `planner/service.ts:73`–101 接收 `baseLegs`，按实际 `visitTargets` 序列为完整链映射方式；对未变段优先匹配稳定 from/to 身份，锚点到达段回退也从其原段读取。`:361` 的普通重算入口已传 `before.legs`。新增真实 `recomputeItinerary` 集成用例断言 O→W→A→D 的 `BIKE/WALK/TAXI` 保持不变，已在 green 记录中通过。 |
| 3. 同址容差停留不一致 | Addressed | `order.ts:133` 改为 `sameStopCoord`，与分段、停留吸收及 validator 使用同一阈值。独立复核容差内差值 `0.0000005`：1 个零移动段、仅 2 次 provider 调用、用户剩余停留 15、全程 37 分钟、validator 通过；路线选择重新排时后仍保留 15 分钟且通过。容差外差值 `0.000002`：无零移动段、3 次调用、完整用户停留 35、全程 58 分钟，重新排时亦通过。 |
| 4. MANUAL 步行完整性摘要错误 | Addressed | `explain.ts:150`–163 新增 routeStops 参数，用 `activities.length + routeStops.length - 1` 判断新链长度；全 src 调用点核对显示生成、普通重算、路线选择、在线视图及保存摘要均已传入锚点。无完整路线的超时分支仍返回 false。新增生成回归及本轮独立纯模块四个边界结果均为正确的 `walkComplete=true`。 |
| 5. 保存后刷新漏传库内 waypoint | Addressed | `tripplan/service.ts:514` 已向 `ownedFactsFor` 传 `snapshot.routeStops`，与保存路径事实身份集合一致，原事实变更比较没有被弱化。新增集成用例保留库内 waypoint 在 avoidVisit 中、活动不含该点，保存后实际调用 provider，断言 `onlineStatus=available` 且 onlineJourney 的锚点逐项一致，green 记录通过。 |

证据说明：

- 已读取最终 green 归档：`57/57`，失败、取消、跳过均为 0。本轮没有重跑该测试集或全部服务端回归，也未导入 DB 模块。
- red 归档为 `30 tests / 24 passed / 6 failed`。主代理明确说明其中模式回归最初存在“按对象身份过滤事实”的 fixture 错误，最终已改为 attractionId 比较；源码核对确认修正。故不把该条原始 red 当作生产缺陷的独立失败证明。原评审已记录的纯模块 `BIKE/WALK/TAXI → WALK/TAXI/TAXI` 仍独立证明原下标错误，修正后集成用例验证了真实入口。
- 本轮另执行上述四种纯模块边界场景，使用内存合成数据、内存 provider、无 DB 依赖的现有 dist 模块并禁用 Node compile cache，未创建文件或发出网络请求。
- 额外折返提醒仅追加 warnings，没有改动用户锚点或排序；检查此次修正未削弱校验、账号绑定或存储白名单。未发现可具体复现的修正引入问题。
- 本轮唯一写入仍为本报告的追加内容；五项均无未处理项。
