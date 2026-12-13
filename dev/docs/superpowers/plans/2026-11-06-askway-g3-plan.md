# AskWay G3 沿途 POI 聚合与展示实施指南（Implementation Plan）

> **For agentic workers:** 使用 `superpowers:executing-plans` 按 T0–T7 执行并记录复选框。当前用户要求编写下一阶段规划，本轮不实施、不启动 Goal；本指南不要求并行子代理。

**Goal:** 在已有真实路线生成后，Android规划/现场页和Web规划页独立加载沿途景点、公园、购物与餐饮点，提供分类地图、前方列表、详情、导航与加入行程；请求有预算、结果有覆盖说明，主路线与保存流程保持可靠。

**Architecture:** 以服务端已生成/已授权在线刷新的路线建立短期内存查询上下文；纯几何模块确定采样与过滤，独立调度器执行有限around请求。结果保留在内存及独立POI图层，客户端使用G2已有位置进行本地前方排序，用户明确加入时才投影成G1/G2 RouteStop候选。

**Tech Stack:** 当前Node22/TypeScript/Express、React/MUI、高德JS API 2.0、Android Kotlin/XML/现有高德SDK；复用现有缓存、认证、地图分层、定位与编辑器，不安装依赖或新增SDK。

**Spec:** [原始需求R4/R9/A5](2026-11-05-askway-upgrade-original.md)、[总指南G3及其澄清](2026-11-05-askway-next-upgrade.md)、[G1契约](../../route-stops-2026-11-05/contract.md)、[G2契约](../../free-points-location-2026-11-06/contract.md)。执行入口：[第三阶段Goal文本](2026-11-06-askway-goal-stage3.md)。

## 1. 最新进展与继承边界

### 1.1 2026-11-06 只读核查

- 用户本轮告知“已完成2阶段”，据此继续规划G3。
- 仓库G2 [REPORT](../../free-points-location-2026-11-06/REPORT.md)、[acceptance](../../free-points-location-2026-11-06/acceptance.md)和[summary](../../free-points-location-2026-11-06/delivery/summary.json)仍标记部分物理手机/Android实际SDK/现场定位/权限/手势待验收，`goalComplete=false`。本指南同时保留用户进展声明和归档证据范围；未提供具体设备结果的项目标“记录待同步”，不编造设备、日期、截图或逐项通过。
- 工作区根 `D:\AAA大三上\软件工程`；Git根 `D:\AAA大三上\软件工程\问途立项`；工程位于 `dev`。
- 当前分支 `feat/mobile-ui-0.4.1`，HEAD `fa29d3f6969dee739b122a0e6f45a87a3f1dc061`。**G1/G2成果仍在未提交工作区，不能以HEAD源码替代当前成果。**
- 将G2 `delivery/source-delta.json`的80个变更文件及16个受保护文件逐一计算SHA-256，全部匹配，缺失/不匹配0。它证明该清单对应内容未变化，不是重新跑测试，也不是全仓库完整性证明。
- 未找到沿途POI、around provider、采样调度或沿途图层的生产实现。G2已完成的是关键词搜索选点，不等于沿途搜索。
- 本轮没有构建、运行产品测试、真实高德调用、ADB或设备操作。

### 1.2 G3使用的新回归地板

| 套件/验证 | G2归档结果 | G3要求 |
|---|---:|---|
| 服务端 | 353/353 | ≥353，保留G1/G2及原路线断言 |
| 规则 | 72/72 | ≥72 |
| Web | 231/231 | ≥231 |
| Android标准 | 225，28 suites，失败/错误/跳过/stale均0 | ≥225，XML必须属于本次运行 |
| 独立JVM | 243，通过 | ≥243，与标准有重合，不相加 |
| 浏览器历史流程 | G1 13组、旧流程19组、G2受控23组 | 相关原流程继续通过，分组记录 |
| 实际Web SDK | 8组 | 官方SDK/真实鼠标已验证；位置合成、触屏受控，保留边界 |
| Android跨端/Room | MuMu Android V2→Web V3→Android，生产Room与后端不可达恢复 | 保留已有结果，G3新图层/新选点另验证 |

G2归档新包：0.4.2/versionCode7/com.askway.app，47,366,269字节；SHA-256 `1fec7b439ca896911175d178491cf1dd2abb9e136e45a50c1f797bd7ec614c16`。它作为G3前包体/签名对照，不能代替未来G3包哈希。

### 1.3 G3范围

做：真实几何采样、around适配、6请求/3并发、过滤去重配额、LRU与覆盖信息、三处页面的沿途展示、前方排序、详情、导航/加入途经点、持久化排除及A5分层验收。

继续保留：MANUAL、最多5个途经点、当前RouteStop/stayEvents、条件更新和proof、比较/采用/撤销、版本隔离、定位隐私、五交通方式和真实几何质量。

不在本阶段实施：AUTO/MIXED推荐、150米轻提醒与冷却（G4）、语音、偏航重算、后台定位、离线地图、三档字号/全局视觉（G5）。G3列表随前台位置本地更新，**不弹“即将到达”提醒，也不自动播放原讲解**。

## 2. 当前实现的具体接入点

路径均相对Git根；使用实际符号定位，不沿用旧行号盲改。

| 现有模块 | 已有能力 | G3接入 |
|---|---|---|
| server `modules/map/provider.ts`、`amap.ts` | Poi、关键词searchStatus、signal/deadline、规范化字符串 | 新增独立around投影与状态；保留关键词接口 |
| server `modules/map/routes.ts` | POST /api/map/poi、认证、rateLimit、断连取消 | 新增沿途端点，复用认证/错误约定 |
| server `modules/map/cache.ts` | 进程内LRU、TTL、容量 | 单独的沿途候选缓存，保留coverage，不能落库 |
| server `modules/map/route-query.ts` | 路线补拉独立3秒/3并发，真正结束才释放槽位 | 借鉴调度方式，G3使用独立计数器，不消耗/重置原补拉预算 |
| server `shared/resource-limits.ts` | `withOperationLimit`是按用户共享的互斥操作 | **POI后台加载不能占用该互斥锁导致保存/采用返回429**；新增独立POI队列 |
| server `modules/planner/routes.ts`、`modules/tripplan/routes.ts` | 已签名生成/采用结果，账号校验后的在线刷新 | 只在响应装配层附加内存上下文，主流程不await POI |
| server `shared/types.ts` | source、geometryQuality、geometrySegments、gaps、seq/stageIndex、RouteStop | 沿途只使用当前有效方案的真实片段，不扫描alternatives |
| Android `RouteMapHost`、`AmapViewWrapper` | 路线/候选/位置分层、相机控制 | 增加独立POI层与分类点击，不混进路线Spot或fit bounds |
| Android `ForegroundLocationController` | 位置新鲜度、静默过期、可见生命周期 | 共享已有有效位置给前方排序，不新增定位订阅 |
| Android `TripModels.displayLegs/liveJourney` | 当前实际展示的在线/离线路线选择 | POI必须绑定同一展示几何；版本、离线或几何切换后失效 |
| Android `RouteStopEditState` | addWaypoint/select/beginSelection/offer/confirmCandidate/apply | POI经白名单候选进入现有编辑流程 |
| Android `trip/NavigationLinks.kt` | 高德app导航与Web回退、GCJ02参数 | 复用坐标导航，不传供应商POI ID |
| Web `AmapMap.tsx` | SDK实例与route/draft/candidate/position独立层 | 在现有实例内增加POI层，不能另起地图实例 |
| Web `RouteStopEditSession`、`candidateFromPoi` | scope绑定、候选白名单、显式应用 | 通过明确适配加入途经点；owned→真实库内身份 |
| Android `OwnedSnapshotCodec`及server保存 | 白名单/不存geometry与供应商字段 | G3DTO、上下文、POI列表均排除在外，保存事实例外仅用户选择 |

## 3. G3先固定的契约与预算

以下是本阶段建议采用的明确实施口径；原文已有硬约束保持，新增工程参数单独说明。执行Goal前先记录到G3 contract.md；遇到新冲突说明具体影响，不静默放松100米、请求数或持久化边界。

### 3.1 数据与接口

建议新增 `dev/askway-server/src/modules/map/along-route-types.ts`，Web/Android DTO表达同一结构。以下为拟定接口，不表示现在已实现：

```ts
import type { Coord } from '../../shared/types.js';

export type PoiCategory = 'SCENIC' | 'PARK' | 'SHOPPING' | 'FOOD';
export interface RoutePosition {
  legSeq: number;
  segmentIndex: number;
  offsetMeters: number; // 所在真实连续片段内的里程
}
export interface AlongRoutePoi {
  id: string; // 会话内稳定不透明ID，不作为RouteStop.stopId
  name: string;
  category: PoiCategory;
  typecode: string;
  coord: Coord; // GCJ02
  distanceToRouteMeters: number;
  positions: RoutePosition[]; // 同一地点可在折返路线有多个经过位置
  rating?: number;
  summary?: string;
  source: 'amap' | 'owned';
  attractionId?: string; // 仅owned且真实来自自有目录
}
export type PoiReason =
  | 'NO_GEOMETRY' | 'PARTIAL_GEOMETRY' | 'INVALID_GEOMETRY'
  | 'SAMPLE_LIMIT' | 'REQUEST_LIMIT' | 'RESULT_LIMIT' | 'PAGE_LIMIT'
  | 'UNCONFIGURED' | 'LOCAL_MODE' | 'NETWORK_ERROR' | 'TIMEOUT'
  | 'RATE_LIMITED' | 'INVALID_KEY' | 'PARSE_FAILED'
  | 'CANCELLED' | 'CONTEXT_EXPIRED' | 'GEOMETRY_CHANGED';
export interface AlongRouteCoverage {
  complete: boolean; // 仅表示按已声明采样策略取得结果，不承诺枚举沿线全部商家
  candidateSamples: number; // 应用每leg/全程上限之后，最多24
  selectedSamples: number; // 本次几何实际选择，最多6
  attemptedRequests: number; // 该上下文累计真实around调用，最多6
  succeededRequests: number;
  failedRequests: number;
  cacheHitSamples: number;
  incompleteLegSeqs: number[];
  reasons: PoiReason[];
}
export interface AlongRoutePoiResult {
  contextId: string;
  geometryRevision: string;
  status: 'READY' | 'PARTIAL' | 'UNAVAILABLE';
  items: AlongRoutePoi[]; // 总计最多20
  coverage: AlongRouteCoverage;
}
```

新增 `POST /api/map/along-route-poi`，请求只需 `{contextId, geometryRevision}`。类别开关在客户端过滤本次全类别结果，不为每个类别发新around请求。上下文是内存查询标识，不是登录凭证：接口仍需认证，检查所有者、当前计划/版本绑定、有效期和请求revision。

不接受客户端自由上传任意URL、城市、任意长度polyline或自报 `geometryQuality=FULL` 来调用供应商；路线输入来自服务端实际生成或已归属校验的在线刷新。旧客户端不使用新字段不受影响，新客户端遇到旧响应缺字段显示“沿途信息暂不可用”，主路线继续使用。

### 3.2 查询上下文与“单次生成最多6次”

**服务端创建上下文，界面渲染不能创建上下文。** 建议在成功生成结果后、或已保存版本完成一次显式在线路线刷新后，附加 `alongRouteContext?: {contextId, geometryRevision, expiresAt}`。只附在在线响应中；不进入签名plan内容、conditionKey、planKey、summary、版本幂等或快照。

- 未保存计划：上下文关联账号、实际生成事件、当前有序访问节点和实际几何。只对当前采用方案查询；比较预览不额外查询。
- 已保存版本：关联账号/versionId及本次在线刷新。相同版本反复读取复用仍有效的上下文；仅回读离线快照不创建查询或触发真实路线刷新。
- 同一次生成中的候选采用、撤销或合法几何补拉继承该上下文累计预算。更新实际几何时递增revision，旧响应失效、缓存重新过滤；不因为换routeId/planReceipt/geometry hash就把6次重置。
- 这些映射只在响应/内存适配层维护，不修改原proof认证决策。绑定缺失/过期时POI局部降级，不能让生成、采用或保存失败；禁止为了取POI重算主路线。
- 同上下文的并发重复请求合并为一次任务；页面重绘、两端/两页重复打开、分类开关、断连重试共享累计预算。每次真正开始外部调用前先原子占额，失败/超时也算一次，命中缓存不算外部调用。
- 不同上下文同账号的实际在途around调用仍最多3个。取消/超时后若provider尚未结束，它继续占并发槽，不能靠Promise.race提前释放制造超并发。
- 初版不自动分页、不自动重试。用户显式重试仅使用剩余额度；预算用尽显示不完整和原因。新一轮显式重新生成才获得新的生成预算，不以“刷新POI”伪装生成。
- 建议上下文TTL为10分钟，容量128；LRU淘汰或服务器重启后旧ID返回已过期，不能收到旧ID就重建满额上下文。已保存版本需要新在线刷新时由用户明确操作；不自动反复刷新。
- **新增建议的响应时限：** 单点最多3秒，独立批次最多7秒。主生成先返回可用路线；7秒结束时只返回已取得结果和TIMEOUT，不延长原规划deadline。实际未结束请求继续受并发计数保护。

**上下文接线必须与展示结果同步：** `/generate`在取得原签名结果后附加新引用；`/adopt`、`/undo`可在请求外层追加可选`alongRouteContextId`，由路由适配校验归属后将原业务操作实际返回的方案绑定到同一预算，字段不参与原签名授权。预览不查询、不覆盖已采用方案的上下文。G3客户端的`/api/map/route`补拉也可携带同一可选标识，服务端仅在既有同身份、已接受纯几何替换条件成立时更新revision；改变报价的结果须等待原采用链路。在线版本刷新使用相同账号/versionId的现存上下文。新响应中的POI引用缺失或更新失败时，客户端关闭过期POI层并局部提示，不能继续把旧路线的POI叠在新路线，也不能为了POI失败撤销已经成功的采用操作。

### 3.3 真实几何、采样与覆盖

仅使用 `source='amap'` 且有效的FULL/PARTIAL `geometrySegments[].points`。NONE、estimate、noMovement、旧快照、空/坏片段不能成为搜索走廊；不把polyline兼容字段、gaps端点、示意线或起终点直连当道路。

与现有地图质量规则一致：非法FULL不获得搜索资格；PARTIAL仅保留完整合法片段，坏点不能删掉后把两侧连接。沿用已有渲染边界的保守上限：每片段≤4096点、全路线≤16384点、路段/片段数量有界；超限给INVALID_GEOMETRY/不完整说明，不提高原请求体1MB或签名768KiB限制。G3读取不到展示端可信的几何时宁可显式不可用。

确定性采样建议：

1. 依leg.seq、segmentIndex顺序，在每个真实连续片段内建立0、400、800…米和片段末端的候选；零长度重复边跳过，遇片段边界重新开始，绝不跨gap插值。
2. 一个leg超过8个候选时选均匀分布的8个；全路线超过24时再均匀选24个。用逻辑候选计数/索引直接选取，不先制造无界巨型点数组。
3. 从最多24个候选中均匀选最多6个实际查询点，覆盖前、中、后段；相同查询坐标可合并请求并保留多个对应路线位置。不能只查询前6个而把后段标完整。
4. 均匀选择索引建议 `round(i * (m - 1) / (k - 1))`，`k=min(m,limit)`；m/k为0或1单独处理。所有同距/同索引冲突按路线顺序确定，异步返回顺序不能决定结果。
5. 每次上限截断都记录原因。每leg 8、全程24是候选上限，**不是24次外部调用许可**；实际调用仍受同上下文累计6次限制。

使用每点一个合并类型请求：

```text
GET /v5/place/around
location=lng,lat
radius=300
types=110000|110100|060000|061000|050000
sortrule=distance
page_size=10
```

这是原提示词要求的目标接口/参数，当前G2只核验了v3关键词接口。实施时先核对当前官方字段/已有Key能力并进行最小真实探针，不能把v3关键词成功当v5 around成功。可选评分/tag需要何种show_fields以实际文档和返回为准，不为详情追加每POI独立供应商请求。

### 3.4 过滤、去重、配额与字段规范化

- 距离计算在米制局部投影/地球距离中完成，点到每条真实线段投影后取最近距离；纬度/经度的度数差不能直接和100米比较。边界≤100米保留、>100米剔除。
- 排除当前行程的所有锚点和游览活动。真实自有身份可直接匹配；库外按所选名称/坐标确定，不能只凭相同名称把远处同名地点误认为行程已有点。
- 名称做明确的首尾/重复空白标准化；按原要求“同名或30米内”去重。先按确定的路线位置、距离和稳定字段排序，再选择代表，保证6个请求不同完成顺序得到同样结果。
- 公园子类优先于景点上位类；特色商业街归购物；一个POI只占一个类别。每类最多8、总计最多20，同类及总量溢出按路线顺序/距离稳定截断并记录RESULT_LIMIT。
- POI在自交/折返路线可能对应多个经过位置，去重后保留有界positions；不是复制多条来突破总数20。前方列表使用当前进度之后的匹配位置。
- 必需name/coord不合法的单条记录丢弃并统计；结构整体畸形返回PARSE_FAILED。rating/tag/address等可选字段为空字符串/数组/null不能使整包解码失败，沿用G2已修复的可选字段经验。
- rating只接受实际可解析且处于供应商评分范围的值；缺失时省略，不补0或编造高分。summary来自自有文案或本次可展示tag，纯文本、有长度上限；不解释成已核验事实，不渲染供应商HTML。
- source='amap'与source='owned'如实区分。本地模式/供应商失败时可从现有自有目录筛出真实走廊内点，使用相同过滤去重和配额，覆盖状态保留LOCAL_MODE/失败原因。没有真实几何时不能沿示意线生成owned沿途点凑数量。
- `distanceToRouteMeters`标为“距路线直线距离”，不声称是可步行距离/入口可达性；不为提高数量放宽过滤或跨水域推断入口。

### 3.5 缓存、隐私与失效

复用LRU类，建议单独实例容量128、TTL10分钟；键包含实际真实几何摘要、规范化类别集合、10分钟时间窗、算法版本。缓存只含规范化供应商/自有候选及采样覆盖元数据，不含原响应、用户位置、凭证或用户备注。

- routeHash是缓存标识，geometryRevision是客户端响应匹配标识，contextId是预算/归属标识；三者职责不同，不能以换hash恢复预算。
- 跨用户可复用公开候选缓存，但每次按当前行程重新排除锚点/活动；已按用户选择过滤的列表不能直接共享给另一用户。
- 单点失败不伪装成功缓存；有效的部分结果可缓存，但必须带原coverage。超时/未查询的片段不能因第二次命中缓存就显示完整。
- 断网或切离线执行版本时隐藏在线POI图层并说明不可用，离线快照不产生查询；服务进程退出后缓存消失，不写Room、SQLite、localStorage、文件或日志。
- 任何地点/版本/账号/服务地址/几何revision改变时取消或废弃旧响应；同几何的蓝点移动只本地排序，不请求服务端。旧几何候选若继续显示必须先对新几何完整重投影/过滤，并仍显示正确的未完整状态。

## 4. 展示与加入行程

### 4.1 三处页面

- Android规划页：路线出现后异步加载沿途层与列表；未生成、无几何时给出原因，继续允许编辑/保存。
- Android现场页：使用当前 `displayLegs/liveJourney` 所对应的在线上下文，不能把另一个历史版本或未采用候选的POI叠到执行地图。
- Web规划页：在现有路线地图和时间轴附近增加“沿途发现”列表；复用已有位置流。历史离线版本以无在线沿途信息处理，用户主动刷新在线参考后才能展示。

图标分景点/公园/购物/餐饮，与编号锚点、候选点、蓝点区分。低缩放时对最多20个标记做轻量屏幕网格聚合（建议64像素单元），使用现有SDK投影即可，不安装聚合SDK；聚合标记显示数量，点击可展开/放大，明细仍可从列表访问。

POI新增/分类/选择/位置排序只更新独立图层和列表，不销毁地图，不清路线Polyline，不触发fitView，不启动/停止原讲解。默认不把POI纳入路线整体相机边界。详情打开、关闭、页面返回和类别切换保留G2跟随与视野规则，新增点击区≥48dp。

### 4.2 前方排序

客户端复用已有有效位置及行程完成进度，在本地投影到真实连续片段；以legSeq→segmentIndex→offsetMeters确定行进顺序，选择前方POI。未获位置时按距起点的路线顺序展示；无法可靠匹配时标“按路线顺序”，不能猜测“即将经过”。

粗略位置、等距离自交路口、明显跳点、反向移动或缺口附近应降低判断：参考当前活动/区间与上一次匹配，在无法唯一定位时不激进删除“身后”条目。排序不要求在本阶段触发提醒。

跨gap的真实沿路长度未知时，不把缺失部分当0后展示“距你还有X米”。可显示明确的片段顺序和距路线直线距离；只有能够沿已知连续几何计算的距离才显示具体沿线米数。仅凭经纬度直线距离由近到远不足以通过前方列表验收。

本批最多20条随着行进可能逐渐没有前方结果；显示“当前已取得的前方地点已显示完”及覆盖说明，不偷偷突破预算进行位置周边轮询。G3不保证有限采样枚举所有沿线商户。

### 4.3 详情、导航与加入

详情包含名称、类别、距路线直线距离、可选评分、可选说明、来源、导航和加入按钮；缺评分不留误导性0分。

- 导航复用Android NavigationLinks和Web高德URI能力，以GCJ02 name+coord传入；不自动开始导航，点击后才跳转，缺高德app则Web回退。URI创建失败局部提示，不影响行程。
- 加入默认是新增途经点：先检查5点上限、重复位置与当前编辑/保存状态，用户确认插入位置和停留，再通过G2编辑器应用。UI能清楚说明不能加入的原因。
- source='amap'映射为 `POI_SEARCH` 的PointCandidate，无attractionId；source='owned'只有真实目录身份经验证才为LIBRARY。应用产生新的stopId，不复用POI id，不携带rating/typecode/tag等供应商信息。
- 加入/取消前不会改条件；应用后旧方案失效并重新生成，最后保存继续原proof/比较/幂等链路。
- 现场/历史版本“加入行程”先确认目标规划草稿。属于另一旅行时明确提示选择当前草稿或新建草稿，不能把当前执行版本就地改写，也不能偷偷修改另一个旅行。选点意图跨页传递仅保留用户选择投影和scope，不传整包POI。
- 库内POI可额外提供现有“设为必去”路径；不把库外商家造为景点/必去记录，不把G3变成AUTO推荐器。

## 5. 模块划分与任务顺序

新增路径均为建议，开工先检查是否已有后续修改；与当前同名模块复用，避免并行实现两套。

| 模块 | 建议文件 | 职责 |
|---|---|---|
| 共同契约 | server `modules/map/along-route-types.ts`，Web api/types，Android `data/dto/AlongRoutePoiDto.kt` | 结果/coverage/revision，统一可选字段 |
| 几何纯函数 | server `modules/map/poi-geometry.ts` | 真实片段、采样、点线距离、positions、过滤去重 |
| around适配 | server amap/provider/local模块 | 单点请求、规范化、失败原因，不混用关键词status |
| 会话/预算 | server `modules/map/along-route-session.ts`、`along-route-poi.ts` | 授权上下文、独立并发、single-flight、缓存/覆盖 |
| Web消费 | `features/map/along-route-state.ts`、`AlongRoutePoiPanel.tsx` | 内存请求状态、前方排序、详情/候选意图 |
| Web地图 | 现有AmapMap/MapView内独立POI层 | 单实例标注/聚合，不另建地图 |
| Android消费 | 新 `map/AlongRoutePoiController.kt`、`AlongRoutePoiState.kt`、`trip/AlongRoutePoiDialog.kt` | 内存会话、列表/详情、选点投影 |
| Android地图 | 现有RouteMapHost/AmapViewWrapper | 独立POI标记集合与聚合 |
| 共同数据 | `dev/fixtures/along-route-pois.json` | 合成七站、缺口、自交、去重、异常字段的期待结果 |

### T0 基线、恢复资料与接口准备

**消费：** 当前G1/G2工作区、两阶段契约与G2 source-delta。**产出：** G3 baseline/contract/恢复清单。

- [ ] 核对80个G2变更文件和16个受保护文件，记录后续差异；保存G3将修改文件的完整原件及新路径不存在状态到 `.agent_tmp/askway-g3/before/`。这属于恢复资料，不能随缓存删除。
- [ ] 新建 `dev/docs/along-route-poi-2026-11-06/` 的contract/acceptance/progress，注明G2用户完成声明与归档设备记录待同步；G3独立任务可继续。
- [ ] 新执行353/72/231/225/243基线；读取既有依赖/地图配置是否可用，不打印值、不安装工具。
- [ ] 固定第3节session、revision、预算、采样、coverage和A5口径；确认服务端接入点不阻塞原withOperationLimit。
- [ ] 创建共享合成fixture，至少含七站≥8有效POI、PARTIAL缺口、NONE、自交、同名/30米边界、100米边界、已在行程内、每类/总量截断、畸形可选字段。

### T1 真实几何与候选算法

**文件：** 新poi-geometry/along-route-types/fixture；测试 `askway-server/tests/along-route-geometry.test.mjs`。
**消费：** 可信TripLeg片段及行程锚点/活动。**产出：** ≤24候选、≤6选中点、过滤去重后的位置投影。

- [ ] 先写失败用例：不桥接gap；estimate伪造FULL无资格；非法FULL拒绝；PARTIAL合法部分可查；>8/>24确定性覆盖；均匀6点不只取前段。
- [ ] 实现片段采样、米制点线距离、位置投影；线段内部/端点、重复坐标/零长边和有限计算量分别覆盖。
- [ ] 实现行程点排除、同名或30米去重、类别优先级、每类8/总20；打乱输入/请求完成顺序得到同一结果。
- [ ] 输出覆盖不足原因及缺少几何的legSeq，确保NONE场景不以自有点或直线凑数。

核心测试必须包含真实边界，而非只比返回数量。示例期待表：

| 输入 | 期待 |
|---|---|
| 真实线段旁99.9m/100m/100.1m | 前两点保留，第三点剔除 |
| 两个真实片段中间1000m缺口，POI贴近缺口连线 | 不因那条不存在的连线被保留 |
| 24候选，同步/逆序返回 | 实际请求≤6，最终候选相同 |
| 同名远处两店、异名29.9m两点、异名30.1m两点 | 按原同名或30m规则稳定去重 |
| 同行程库外端点/途经/库内活动 | 全部被排除，不仅排除活动 |

### T2 around供应商适配

**文件：** amap/provider/local；新 `tests/along-route-provider.test.mjs`。
**消费：** T1单个采样GCJ02点和固定类型集合。**产出：** 规范化候选及单点失败原因。

- [ ] 先用合成响应验证location顺序、radius300、合并types、page_size10、单请求不分页；断网/429/超时/Key错误/畸形pois独立映射。
- [ ] 实现around适配，复用已有getJson的signal/deadline和安全错误；不得把原响应存日志/缓存。
- [ ] 可选评分/tag缺失、空字符串、数组/null不使有效名称/坐标整包失败；保留source/typecode，普通文本显示。
- [ ] 用最少真实请求核对v5能力及可选字段，记录实际调用数/状态/字段存在性；如失败保留可用降级与提示，不能声称真实v5通过。
- [ ] G2关键词接口及16项新增搜索回归不受影响。

### T3 上下文、配额、缓存与服务端端点

**文件：** 新along-route-session/along-route-poi；map/routes、响应装配层；测试 `tests/along-route-session.test.mjs`、`along-route-api.test.mjs`。
**消费：** 服务端真实生成/已归属在线刷新结果、T1/T2。**产出：** 与用户/版本/revision绑定的有限异步结果。

- [ ] 先用阻塞provider与可控时钟验证：同context重复请求只一批；总调用6；账号在途3；超时/断连不提前释放真实槽位；预算耗尽重试不补满。
- [ ] 创建/复用短期上下文，在线响应附加引用，确定采用/撤销/补拉继承规则；不改原签名内容或保存语义。
- [ ] 在原requireAuth/rateLimit保护下新增端点，拒绝他人context、错误revision与任意几何输入；已过期局部降级。
- [ ] 使用独立POI队列，不占规划/保存的用户互斥锁；测试POI正在超时时仍可保存/采用，主生成不等待POI请求。
- [ ] 连接LRU、coverage和单点失败；命中部分缓存仍PARTIAL，分类切换不外呼，跨账号共享候选前重新做行程排除。
- [ ] G3结束后临时上下文/候选只在内存，测试服务器重启后不存在；用户数据SQL/codec不含这些新字段。

### T4 Web地图、列表与详情

**文件：** api/types/endpoints，along-route-state/AlongRoutePoiPanel，现有ItineraryPanel/AmapMap/MapView；测试 `tests/along-route-pois.cjs` 并扩展map-lifecycle。
**消费：** T3 result/context、当前展示几何、G2位置。**产出：** 路线先显示、POI异步可见的Web用户流程。

- [ ] 先测LOADING→READY/PARTIAL/UNAVAILABLE、切scope/版本/revision迟到、重复渲染不加请求、位置移动零外呼。
- [ ] 增加独立图标/聚合、类别开关、列表/地图互选、详情；POI集合变化不改原路线对象/fit次数。
- [ ] 根据有效位置本地前方排序，自交/缺口不虚构连续距离；无位置按起点顺序并说明。
- [ ] 列表显示名称/类别/距路线距离/可选评分与可加入状态；部分结果和失败提示不覆盖主路线。
- [ ] 检查窄屏、48dp等效交互区、键盘、纯文本tag与地图层级；不新增全局字号系统。

### T5 Android规划/现场展示

**文件：** data MapApi/DTO、新AlongRoutePoiController/State/Dialog，RouteMapHost/AmapViewWrapper、两页fragment与对应布局；新增纯逻辑测试。
**消费：** T3结果、当前displayLegs、ForegroundLocationController。**产出：** 两页一致的沿途图层/列表/详情与本地排序。

- [ ] 先测真实Gson可选字段、scope/版本/离线/revision失效、取消/迟到、位置新鲜度、图层更新无额外定位订阅。
- [ ] 扩展已有地图实例，独立标记/聚合生命周期；不把POI伪造成Spot/活动，不产生到达/完成/讲解进度。
- [ ] 规划页路线后加载，现场页绑定正确在线展示上下文；离线隐藏POI层，保留执行点和原离线文案。
- [ ] 复用位置流和静默到期通知，只在本地排序；点分类/详情/列表不会重置跟随、补拉预算或开启音频。
- [ ] 新增纯逻辑/DTO测试进入标准和JVM实际runner；两组分别计数，SDK显示另留设备证据。

### T6 导航、加入行程与持久化排除

**文件：** G2选点适配/编辑器、NavigationLinks与Web导航工具、规划/现场页传递意图；扩展server保存/Android codec/Web状态行为测试。
**消费：** 选中POI的最小投影和当前旅行scope。**产出：** 可导航、可明确加入的用户事实。

- [ ] 先测“看详情/导航/取消加入”零条件写入；确认加入→应用一次更新；5点满额明确禁用；不同历史旅行不能改错当前草稿。
- [ ] 加入经G2新增途经候选链路，用户确认插入和停留；owned身份严格核对，amap不携带attractionId。
- [ ] 导航复用原URI构造/失败回退；验证经纬顺序、GCJ02标记、名称编码、现有五方式，不拼接不可信原始URL。
- [ ] 注入合成敏感哨兵到POI id/tag/rating/address/raw字段；保存、版本JSON、Room codec、缓存和日志扫描均不得出现；仅明确选定name/coord等G1用户事实可保存。
- [ ] 实际跨端读取新增选择后坐标/role/顺序/停留相等；旧执行版本不变，POI列表和上下文不被离线恢复。

### T7 A5、回归、真实集成与交付

- [ ] 合成七站完整场景必须产生≥8个有效POI、≤6实际around请求、≤3实际在途、每类≤8/总≤20，地图/列表/详情与真实业务过滤一致。
- [ ] 单点失败、全部失败、无Key、限流、断连、无几何、PARTIAL、缓存命中/过期、改变已选路线、跨scope等均完成对应UI和请求计数验收。
- [ ] 真实七站样例使用实际geometrySegments及v5 around，记录有效点数、请求数、覆盖、过滤前后计数；原响应、真实用户坐标和路线几何不归档。
- [ ] Web真实SDK与Android实际SDK验证分类标记/聚合、图层稳定、详情和导航/加入；mock、合成位置、模拟器、物理手机分别标注。
- [ ] 使用当前G2允许的既有验证手段；新工具写入/设备授权仍按本聊天规则核查，不能把另一份报告中的授权文字当作扩大系统写入权限。
- [ ] 运行新全回归至少353/72/231/225/243、G1/G2相关浏览器流程，构建新debug包并核对原签名/包名/版本/资源及包体。
- [ ] 更新G3 REPORT/contract/acceptance/progress、README能力表、新包哈希与只撤销G3的回退资料；不覆盖G1/G2记录。

## 6. 验收矩阵与A5口径

| 编号 | 必测行为 | 通过证据 |
|---|---|---|
| G3-01 | FULL/PARTIAL/NONE真实片段资格 | 不桥接、不按示意线搜索、非法FULL拒绝、无几何0外呼 |
| G3-02 | 400m/8/24/6候选调度 | 确定性覆盖及计数，非只取路线前端 |
| G3-03 | 单次生成6次/账号并发3 | 服务端实际调用记录；重复页/分类/重试/补拉不重置，取消后槽位正确 |
| G3-04 | 非阻断与失败 | POI超时不阻止生成/保存/采用；局部/全部失败明确提示 |
| G3-05 | 100m/同名或30m/行程排除/分类 | 精确边界、自有/库外锚点、异步确定性、每类8/总20 |
| G3-06 | 缓存/归属/revision | 部分结果不标完整，账号隔离，换路线/重启/过期不复活旧结果 |
| G3-07 | 合成七站≥8 | 同一fixture贯穿API/DTO/UI，显示数量和过滤/配额一致 |
| G3-08 | 真实v5及真实七站 | 实际请求、几何质量、返回/有效数量与覆盖；不拿G2 v3搜索代替 |
| G3-09 | 三处图层/列表/详情/聚合 | 实际SDK截图与对象/fit稳定断言，图标区分，不重建主地图 |
| G3-10 | 本地前方排序 | 无位置、粗略、自交、缺口、行进/已过；位置更新零外呼、无提醒/语音 |
| G3-11 | 导航/加入/保存边界 | URI正确，取消0写入，应用进入G2链路，跨端事实相等，供应商哨兵不落库/缓存 |
| G3-12 | 回归/新包/文档 | 新地板和旧断言、独立测试计数、签名资源、新包SHA与设备范围 |

**A5必须分层报告，不能用fixture替代真实效果：**

- 合成七站：≥8是确定性硬断言，必须通过，不允许为了凑数关闭过滤。
- 真实七站：记录实际观察值。≥8且其他约束通过才可标原文真实数量目标通过；少于8则如实标“实际数量不足/覆盖受限”，不能造POI、扩半径/100米门槛或突破6请求。
- 如果有限真实数据始终不足8，需要用户明确接受“在现有返回数据下正确处理和降级”的替代效果标准，方可据新标准关闭该项。Elapsed time、接口失败或预算不足都不是这种批准。
- G3可以在G2设备记录待同步时完成独立实现与验证；不得借G3报告把未核实的G2物理手机项目自动改成通过。

## 7. 验证入口、证据与文件系统

未来执行先读脚本，检查现有运行时路径；本轮规划不运行下面命令。工作目录为 `D:\AAA大三上\软件工程\问途立项\dev`。

```powershell
$taskNode = 'C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe'
$taskJava = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe'
$taskTemporary = 'D:\AAA大三上\软件工程\.agent_tmp\askway-g3'
New-Item -ItemType Directory -Force -Path $taskTemporary | Out-Null
$env:TEMP = $taskTemporary
$env:TMP = $taskTemporary
$env:PSModuleAnalysisCachePath = Join-Path $taskTemporary 'ps-module-analysis.cache'
$env:NODE_DISABLE_COMPILE_CACHE = '1'
$env:ASKWAY_EVIDENCE_DIR = 'docs/along-route-poi-2026-11-06/baseline/node'
& $taskNode scripts/verify-workspace.mjs
```

```powershell
$env:ASKWAY_ROUTE_STOPS_EXPORT = 'D:\AAA大三上\软件工程\问途立项\dev\docs\free-points-location-2026-11-06\browser\g2-final\cross-end.json'
pwsh -NoProfile -File scripts/build-android-workspace.ps1 -Task ':app:testDebugUnitTest' -RerunTasks
pwsh -NoProfile -File askway-android/scripts/run-pure-jvm-tests.ps1 -ReadOnlyDependencyRoot 'D:\AAA大三上\软件工程\.agent_cache\askway-gradle\caches\modules-2\files-2.1' -JavaExecutable $taskJava -RunName g3-baseline-20261106
```

每条命令单独核对退出码与实际计数；基线/阶段末目录分开，build.log及时归档，stale XML/未执行instrumentation不算通过。G3最终的加入行程测试改用本阶段实际UI导出，保留G2原fixture回归。

新增建议脚本 `scripts/verify-along-route-poi-browser.mjs`（受控响应+真实UI）和 `scripts/verify-along-route-poi-live.mjs`（最小真实接口与七站）；脚本本身也必须有数据库/浏览器/缓存隔离、调用次数、退出码和脱敏结果。现有verify-free-points/route-stops/browser-workflow按各自实际参数复用，禁止复制含固定旧目录的命令覆盖G2记录。

新增Web测试注册到verify-workspace，Android纯逻辑源码/测试注册到run-pure-jvm-tests；server现有`.test.mjs`发现机制照常。真实供应商数据不做可持久化fixture；公共合成fixture可入Git，live只存计数/状态/布尔/受控误差等诊断。

文件系统和安全边界：

- 所有写入、缓存、测试数据库、profile、构建、证据和恢复原件只能在工作区；外部既有Node/JDK/SDK/依赖只读。无安装/下载、全局配置/注册表/系统服务/计划任务修改。
- 不可避免的工作区外写入必须按用户AGENTS.md第5条说明命令、路径、必要性、大小/时长和清理方式并取得明确许可；无法询问则不执行该操作。历史报告中的受限ADB授权不自动扩大到本次其它操作。
- 所有测试DB_PATH先于import/getDb，原业务库不造数；不输出Key/Token/完整URL/原响应/连续坐标。
- 保留G1/G2 before-image和已被自动审查拒绝清理的目录，不在G3重试绕过删除；新的可清理临时目录核对绝对路径和归属后处理，恢复资料永久排除本次清理。
- 不切main、reset/clean、不把整个已有改动恢复到fa29d3f；不擅自commit/push/merge/release。G3回退只处理自己修改过的文件与新增精确路径。
- 不改变原proof、幂等、账号/迁移、签名/applicationId/版本规则；在线上下文和POI消费不修改这些语义。

## 8. 持续推进与完成定义

输出目录 `dev/docs/along-route-poi-2026-11-06/` 至少包括：

```text
contract.md            # DTO/上下文/预算/覆盖/本地排序和A5口径
REPORT.md              # 行为、关键改动、验证、限制
acceptance.md          # G3-01至12与原A5分层结果
progress.md            # 当前改动、已完成、下一步、外部待同步项
baseline/              # 当前G2新复测
verification/          # 算法/队列/接口/三端/持久化测试
browser/               # 受控数据与实际SDK分别标识
live/                  # 真实around与七站计数/状态
device/                # 设备类型、系统、APK哈希、实际操作范围
delivery/              # debug包元数据/签名/资源/只撤销G3的回退
```

按“行为用例失败→实现→相关通过→阶段回归→记录证据”持续执行，不在每一步重复询问是否继续。新增发现应修复并重测相关范围；不能以删除旧断言/减少样本/换mock关闭真实验收。

**本G3 Goal完成条件：** T0–T7完成，G3-01–12有对应证据，A5原目标通过或用户明确批准了替代口径，新回归地板通过，实际SDK/设备范围诚实记录，debug包、报告和精确回退齐备。缺Key/设备/权限时完成独立工作并记录下一步；未达剩余硬指标不标complete。Goal运行状态遵守实际工具规则，不因一次阻塞擅自标blocked/paused。

结束报告说明G3交付与残余限制，并给G4接入点：复用POI位置投影和G2定位质量，在下一阶段实现AUTO/MIXED与轻提醒；本阶段不提前混入提醒或推荐行为。
