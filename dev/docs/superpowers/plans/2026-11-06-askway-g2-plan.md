# AskWay G2 自由选点与前台定位实施指南（Implementation Plan）

> **For agentic workers:** 使用 `superpowers:executing-plans` 按任务执行；本计划不要求并行代理。2026-11-06 用户要求的是编写本计划和 Goal 文本，本轮没有实施 G2。

**Goal:** 用户在 Android 和 Web 上通过地图、搜索、我的位置设置起点/途经点/终点并排序；Android 规划页与现场页具有前台蓝点、精度圈、跟随和回中；选定事实沿 G1 原链路保存，实际手机可跨端读取并在重启、断网后恢复。

**Architecture:** 在 G1 RouteStop 契约上增加局部选点草稿及搜索/定位适配，应用草稿仍走现有条件更新与方案失效流程。地图实例、路线图层、候选图层和位置图层分别更新；位置提供者与自动讲解消费者分开，由可见页面生命周期管理。

**Tech Stack:** 现有 Kotlin/XML、RecyclerView 1.3.2、Room 2.6.1、高德 Android 地图 10.0.600、React/MUI、高德 JS API 2.0、Express/TypeScript；沿用 Node22、JDK21、Gradle8.5/AGP8.3.2/SDK34/min24，不安装新依赖。

**Spec:** [原始升级需求](2026-11-05-askway-upgrade-original.md)、[总指南](2026-11-05-askway-next-upgrade.md)的 G2、[G1 已实施契约](../../route-stops-2026-11-05/contract.md)。开始实施时使用[第二阶段 Goal 文本](2026-11-06-askway-goal-stage2.md)。

## 1. 当前基线与本阶段边界

2026-11-06 的只读核查确认：

- 工作区根为 `D:\AAA大三上\软件工程`，Git 根为其下 `问途立项`，三端在 `dev`。
- 分支仍为 `feat/mobile-ui-0.4.1`，HEAD 为 `fa29d3f6969dee739b122a0e6f45a87a3f1dc061`。**G1 完成成果尚未提交，存在大量 tracked 修改与新文件。当前 HEAD 本身不包含 G1。**
- 将 G1 `evidence/summary.json` 中的 `sourceHashes` 与当前文件逐一计算 SHA-256 比较，69/69 匹配，缺失/不匹配均为 0。该结果证明归档涉及的文件与当前内容一致，不等同于本轮重新执行测试，也不覆盖未列入该清单的文件。
- G1 新增路线点编辑、MANUAL、纯锚点路线、用户停留、库外保存、三端显示、codec/仓储恢复已通过其阶段自动化验收。
- 归档记录明确：真实 Android Room 磁盘、实际手机强停/覆盖安装、手机跨端与真实地图定位尚未验收。G2 需要补齐相关证据。
- 本轮没有运行测试、构建、真实搜索、ADB 或设备操作；设备是否在线与新功能实际效果仍须实施时核查。

### 1.1 新的回归地板

| 套件 | G1 2026-11-05 归档结果 | G2 要求 |
|---|---:|---|
| 服务端 | 337，通过 | ≥337，保留 G1 和更早断言 |
| 规则 | 72，通过 | ≥72 |
| Web | 166，通过 | ≥166；50状态+35UI+8地图+27路线+46 RouteStop |
| Android 标准 | 173，通过，17 suites | ≥173，0失败/错误；不得用 stale XML 计数 |
| 独立 JVM | 188，通过 | ≥188；与标准有重合，不相加 |
| G1 真实 Chromium | 13项，通过 | 保留现有流程并新增 G2 场景 |
| 原浏览器流程 | 19项，通过 | 保留既有规划/保存操作 |

证据见 [G1 报告](../../route-stops-2026-11-05/REPORT.md)、[G1 验收](../../route-stops-2026-11-05/acceptance.md)、[G1 统一结果](../../route-stops-2026-11-05/evidence/summary.json)。G2 不得只守旧版的 273/72/120/149/164 而漏掉 G1 新能力。

### 1.2 做什么与何时结束

本阶段覆盖原要求 R1 的用户交互、R3、A1，以及 A4 真实手机恢复和 A8 增量回归。MANUAL 保持唯一可用模式；POI **关键词搜索选点**属于 G2，**沿途 POI 聚合/标注**属于 G3。

AUTO/MIXED、沿途提醒、三档字号、全局视觉令牌仍在后续阶段。本次新增控件遵守当前风格、48dp 点击区和基本深浅色可读性，不借 G2 重做全应用界面。

完成必须有本阶段功能、自动化和真实设备证据。可分别记录“工程实现完成”和“设备验收待完成”，但设备项未满足时不能把整个 G2 Goal 标为 complete。若用户另行明确收窄完成标准，记录新的范围。

## 2. 代码核查发现与实现入口

以下路径以 Git 根为基准。行号仅用于 2026-11-06 定位，后续以符号为准。

| 当前事实 | 入口 | 对 G2 的影响 |
|---|---|---|
| Web 已有局部路线点草稿、库内选择、手工坐标、上下移动 | `dev/askway-web/src/features/condition/RouteStopEditor.tsx` | 扩展此编辑器；保留取消、失败留稿、应用提交与 scope 隔离 |
| Web 应用整组 RouteStop 已走原字段保存入口 | `ConditionCard.tsx:271`、`state/AppContext.tsx` | 新选点不能绕过条件更新、失效与重试状态 |
| Android 起终点按钮仍调用旧库内单选 | `planning/PlanningFragment.kt:479` | 编辑已有 G1 行程时应进入路线点编辑器；旧字段更新会清空锚点，不能继续直接调用旧路径 |
| Android 规划地图位于 plan_card，未生成时隐藏；空 plan 会 clear | `res/layout/fragment_planning.xml`、`PlanningFragment.kt:317` | 选点入口及地图应在未生成路线时可用，不能依赖 plan 非空 |
| Android 两页已有地图宿主和稳定路线投影 | `map/RouteMapHost.kt`、`MapScene.kt`、`planning/PlanningMapSpots.kt` | 扩展宿主，保留 G1 锚点与活动分离；不再造另一套路线展示 |
| 当前位置仅红色 marker，无精度圈和跟随 | `map/AmapViewWrapper.kt:162` | 单独维护蓝点、圈和相机控制，不能每次定位重绘路线 |
| 定位来自系统 GPS/NETWORK，3秒，已在唯一入口转GCJ02 | `location/LocationManager.kt` | 复用，禁止另开高德定位SDK或二次转换 |
| LocationFixGate 将精度>50米直接拒绝 | `location/LocationFixGate.kt`、`trip/TripDetailFragment.kt` | 需要分开“可显示粗略位置”和“允许精确设点/讲解”的门控 |
| 权限拒绝话术只谈自动讲解 | `location/PermissionHelper.kt` | 规划页需选点文案，不能显示与当前操作无关的讲解提示 |
| 隐藏页降为 STARTED，可见页为 RESUMED | `MainActivity.kt:53,72–75` | 在 onPause/可见性丢失时停止订阅；不要以 STARTED 作为持续定位条件 |
| Web AmapMap 的创建 effect 依赖 points/height/onFail | `features/map/AmapMap.tsx:177` | 拆分实例与图层更新，草稿/位置变动不能销毁地图或反复 fitView |
| 服务端已有认证关键词搜索及缓存，客户端尚无对应类型化入口 | server `map/routes.ts`、`provider.ts`、`amap.ts`；Web `api/endpoints.ts`；Android `data/AskWayApi.kt` | 复用 POST `/api/map/poi`，不为选点增加沿途检索或新 SDK |
| 搜索失败回退到库内结果，可能与正常空结果形状相同 | server `map/amap.ts:282`、`map/local.ts` | 补充可区分的降级状态，不能把在线失败展示为“此处没有地点” |
| G1 RoomTripCacheStore 是生产 Room adapter，但自动化 DAO 被替代 | `data/local/RoomTripCacheStore.kt` | 本阶段必须实际落盘/重启读取，不能重跑 fake DAO 就声明补齐 |

## 3. 固定交互与数据边界

### 3.1 一条统一的设点流程

推荐 Android 增加“路线点”编辑页/大尺寸对话框，Web 扩展现有编辑器：

1. 选择要修改的**稳定 stopId**，或新增一个途经点槽位。
2. 在地图、搜索、我的位置、库内/手动入口中取得候选。
3. 候选卡显示名称、目标角色、位置来源与未核验说明；用户确认候选后更新编辑草稿。
4. 点击“应用路线点”一次提交整组 routeStops，沿原条件链路使方案失效；重新确认/生成后才能保存。

地图点击/长按、搜索结果到达、位置更新都不调用条件 API。快捷“以我的位置为起点”是显式选点意图，截取当前合格位置填入起点草稿并清楚提示待应用；不持续把移动位置同步成起点。

- 编辑替换保留 stopId、role、停留和备注；增加时生成新的应用 stopId。重排只变数组顺序，不重新生成身份；删除只作用于所选途经点。
- 起终点不能拖入中间；中间最多5个。至少保留上下移动无障碍替代操作，拖拽用已有 RecyclerView/ItemTouchHelper 或 Web 原生能力。
- 取消编辑恢复打开前的条件和方案；应用失败保留草稿，已有“结果待确认”流程不能被覆盖或绕开。成功后继续原重新生成/保存路径。
- 编辑会话绑定 server/account/prefId；换账号、服务地址、新建旅行或关闭编辑后，旧响应不能写入新草稿。
- 地图底图未就绪/失败时保留库内、搜索或手工名称/坐标入口。示意图不能用任意像素当作真实地图长按坐标；该入口明确不可用。
- Android 地图长按为必测；Web 桌面在明确选点模式下点击取点，触屏支持长按。普通浏览路线的点击、缩放与移动不直接修改条件。

### 3.2 来源与持久化

| 取得方式 | 写入 RouteStop 的 source | 坐标处理 |
|---|---|---|
| 明确选择真实库内地点 | LIBRARY，真实 attractionId | 库内GCJ02，不转换 |
| 高德关键词搜索选中一条 | POI_SEARCH，无 attractionId | 服务端GCJ02，不转换 |
| 高德地图取点 | MAP_PICK，无 attractionId | SDK返回GCJ02，不转换 |
| 系统/浏览器定位，用户确认 | MY_LOCATION，无 attractionId | 系统WGS84仅转换一次 |
| 用户手工编辑坐标 | USER_TEXT，无 attractionId | 明确输入GCJ02，不猜坐标系 |

本地回退结果须验证其真实库内身份才映射 LIBRARY，不能凭供应商 id 或同名猜成库内点。搜索结果和已选择 RouteStop 使用不同类型：只有选中一项的名称、坐标及用户事实投影进入草稿，供应商 id/address/tel/rating/openTime 等留在临时搜索状态。

G1 白名单与长度规则保持：stopId/name≤64、note≤256、stayMinutes为0–1440整数，未解析坐标不补零，显式合法数值(0,0)不作为缺失值处理。用户所选 source 不得因排序、停留、备注编辑而改变。库内名称/坐标被手动修改时沿用 G1 降为 USER_TEXT 的规则；非库内候选仅编辑名称可保留取得来源，手改坐标则明确转为 USER_TEXT。

地理位置属于用户选择事实，不证明现场入口/开放/收费已经核验，库外仍 `verified=false`。不通过反查名称更新已保存坐标；地图选点可用“地图选点”作为可编辑默认名称，无须强制反向地理编码。

### 3.3 搜索与异步一致性

复用 POST `/api/map/poi`，传 keyword 与珠海范围 region；保留后端认证、速率/并发限制、文本长度约束和 LRU。新增客户端类型化函数，不让前端直接持有 Web Service Key。

- 默认防抖300ms，中文输入法 composition 期间不发查询；空关键词不发请求；用户明确搜索可立即提交。
- 新查询取消旧请求；同时以 `scope + prefId + editSessionId + targetStopId + requestSeq` 检查响应身份，不能只比较关键词或列表下标。
- 地点角色切换、重排、删除目标、弹窗关闭、新建旅行和换账号均使相关旧请求失效；同一个词先后搜索也必须区分序号。
- 显示正在搜索、正常空结果、网络失败、未配置、限流和库内回退。当前 provider 吞错后回退的事实必须保留到返回元数据，不能从 items 为空猜测失败。
- 建议在保持 `{total,items}` 兼容的前提下追加 `searchStatus: ONLINE|LOCAL|DEGRADED`、`reasonCode?`。必要时给 provider 加返回状态的适配方法，原 poiSearch 调用者仍兼容。非空在线结果和在线空结果都可为 ONLINE，由 total 决定展示；LOCAL 与 DEGRADED 不混用。
- 仅保留当前编辑会话内的必要搜索结果，离开清空；不把结果塞入 Preference、PlanningDraft、Room、localStorage或日志。

### 3.4 定位、相机与讲解解耦

**定位展示门控：** 合法有限坐标、有效正精度、单调且不晚于当前时间的采样、年龄≤30秒；不以50米为展示上限。粗略位置显示精度圈及“位置较粗略”提示。

**精确选点门控：** Android授予精确权限，并有年龄≤30秒、精度≤50米的有效采样，才启用“以我的位置设点”。Web以浏览器返回精度/时间验证；不声称浏览器提供Android式精确权限状态。位置不足时等新定位或使用手动选点，不把粗略/过期点冒充精确点。

**自动讲解门控：** 保留原 LocationFixGate 和精确权限要求。新增地图定位入口不应自动开启原景点讲解；讲解是否启用仍遵守用户的原操作。仅定位用图层、跟随与讲解消费者分开控制，共用一次页面定位订阅。

相机规则固定为：

| 事件 | 结果 |
|---|---|
| 打开页面 | 跟随默认关闭；有历史视野则保留 |
| 首次启动定位 | 更新蓝点/圈，提示状态；不默默改条件 |
| 点“回中” | 用新鲜有效位置移动一次相机，不开启持续跟随 |
| 开启跟随 | 有有效位置时回中并持续更新；位置不可用则提示等待 |
| 用户拖动/缩放/旋转地图 | 退出跟随；保留用户视野 |
| 程序回中、跟随动画、更新路线 | 不误判为用户手势 |
| 点“看全程”或进入地图选点模式 | 退出跟随，执行相应操作 |
| 切后台/隐藏页/退出账号 | 停订阅和相机更新；取消相关异步结果 |

页面返回可保留“曾请求定位”的会话意图并在可见时恢复；跟随复位为关闭，不能自动把视角抢走。过期位置不再驱动跟随或设点，显示状态直至新位置到达。系统朝向箭头是可选增强，本阶段不新增传感器/后台服务。

Android现有地图隐私同意与系统定位权限是两种独立条件，不能互相替代；未同意在线地图也保留其他合法手动入口。Web定位受安全上下文与浏览器许可限制，在不支持/拒绝/超时状态下保留手动操作。所有连续位置留在本地内存；只有用户主动应用选点时，选定事实随条件上传。

## 4. 文件职责与建议的新模块

下列“新增”是拟定位置，实施前检查是否已由其他工作创建。优先小模块，不继续把所有逻辑放进 PlanningFragment。

| 职责 | Android | Web / server |
|---|---|---|
| 有序草稿与候选应用 | 新 `planning/RouteStopEditState.kt` | 新 `features/condition/route-stop-selection.ts` |
| 编辑界面/拖拽 | 新 `planning/RouteStopEditorDialog.kt`、`RouteStopAdapter.kt`与对应layout | 扩展现有 RouteStopEditor.tsx |
| 搜索适配/状态 | 新 `planning/PlaceSearchRepository.kt`、DTO；AskWayApi | 新 `features/condition/PlaceSearch.tsx`；api/types/endpoints；server map模块 |
| 页面定位生命周期 | 新 `location/ForegroundLocationController.kt`；复用LocationManager | 新 `features/map/useForegroundLocation.ts` |
| 展示质量/跟随决策 | 新 `location/LocationDisplayGate.kt`、`map/MapFollowState.kt` | 新 `features/map/location-state.ts`，同语义fixture |
| 单次坐标转换 | 复用 CoordinateTransform | 新 `utils/coordinates.ts`，与Android共享转换样例 |
| 图层与地图生命周期 | RouteMapHost/AmapViewWrapper/MapScene | AmapMap/MapView，拆实例与图层effect |
| 现场定位消费者 | TripDetailFragment/PermissionHelper | 不新增Web现场页 |
| 真实持久化验证 | 新 androidTest 的 Room恢复测试；实际RoomTripCacheStore | 隔离后端与浏览器导出 |

共用合成验证数据建议放 `dev/fixtures/point-selection-location.json`，与原 route-stops.json 并存。字段涵盖选点角色、来源、稳定身份、位置采样与相机事件；不保存真实用户移动轨迹。

## 5. 逐任务执行清单

### T0 保护 G1 并建立 G2 新证据

**输入：** 当前未提交的 G1 工作区、G1 contract/summary。
**交付：** G2 baseline、before-image、任务清单；T0完成后继续实现，不能只交调研。

- [ ] 检查Git状态；核对G1的69个已归档哈希和后续变化，不因HEAD相同误判“没有G1”。
- [ ] 在工作区 `.agent_tmp/askway-g2/before/` 保存本阶段即将修改文件的完整原件及原先不存在的路径记录；记录G1改动/未跟踪清单，保证回退G2不丢G1。该目录属于恢复资料，不能随一般缓存清理。
- [ ] 仅读现有工具/依赖/Key是否存在，不输出密钥；记录设备及已有androidTest依赖是否可用，设备操作前确认当前连接与授权，不下载工具。
- [ ] 创建 `dev/docs/free-points-location-2026-11-06/`，先建立 contract、acceptance、progress；用新目录复测337/72/166/173/188，不能覆盖G1证据。
- [ ] 固定本指南第3节决策。缺设备不妨碍先实现纯逻辑和界面，但设备项持续标“待验收”。

### T1 草稿、身份与选择适配

**消费：** G1 RouteStop、来源白名单、整组字段提交API。
**产出：** 两端等价的编辑状态机及选点投影；候选和位置完全在条件状态之外。

- [ ] 先写行为测试：替换某stopId保留其他点/角色/停留；移动W2至W1前只改顺序；取消无API请求；删除目标后旧候选不可应用。
- [ ] 实现选中目标、候选确认、增删、上下移动、应用/取消；维持2–7点、0–5途经、G1重复/同址/坐标规则。
- [ ] Android起终点编辑与新增途经点统一打开该编辑器；不要对已有routeStops继续调用旧 `editField("origin", id)` 使整组锚点被清空。
- [ ] 已确认候选只拷贝明确白名单，搜索供应商id永不充当stopId；库内点手改规则保持G1兼容。
- [ ] 草稿应用复用 `PlanningRepository.editField("routeStops", …)` 和 Web `saveField('routeStops', …)`；遇到结果不确定/重试状态沿原流程处理，不自动覆盖服务器。
- [ ] 测试与用户同一动作重复点击、应用失败、切账号/服务/旅行的迟到响应，确认原已保存版本保持独立。

### T2 搜索选点

**消费：** T1候选接口、现有关键词搜索provider和认证。
**产出：** Android/Web对称的搜索入口与可见失败/回退状态。

- [ ] 先写失败用例：中文输入法未提交不搜索；较旧查询最后返回不覆盖最新；重排后结果只作用原stopId；关编辑器/换号后无写入。
- [ ] 为服务端返回与客户端DTO补状态元数据，保留原API `{total,items}` 兼容；覆盖正常空结果、无Key、断网、超时、限流和库内回退。
- [ ] 实现300ms防抖、取消、身份序号与加载/重试UI，默认珠海检索；不会因每次render重复查询。
- [ ] 选中结果后只生成RouteStop候选；只有显式确认/应用后进入条件。
- [ ] 受控测试覆盖所有分支，真实关键词请求另记实际次数/结果来源；不导出原始响应。

### T3 地图取点、路线点拖拽与视野保持

**消费：** T1稳定stopId草稿，现有地图宿主与图层。
**产出：** 无生成结果时也能使用的地图取点；两端途经点拖拽；地图状态稳定。

- [ ] 先写失败用例：空plan仍能打开选点；候选/定位更新不销毁SDK；手势结束不误选；重排不丢身份；取消选点不影响已选方案。
- [ ] Android调整布局和map configure/clear逻辑，让编辑入口和地图在生成前可见；保留原路线结果、来源提示和质量图例。
- [ ] Map宿主提供“当前取点目标/候选回调/用户手势回调”，实现前对照本机现有SDK接口；SDK实例只随真正生命周期销毁。
- [ ] Web拆分实例初始化、尺寸更新、路线层、候选层和当前位置层；动态回调使用最新引用。仅首次/用户点看全程时fitView，不把每次坐标变化当作新路线首帧。
- [ ] Android长按取GCJ02候选，Web选点模式点击/触屏长按取候选；区别路线marker点击和空白取点，避免一次操作触发两种行为。
- [ ] RecyclerView用已有ItemTouchHelper限定中间点拖拽；Web原生拖拽/Pointer能力同时提供上下按钮；重排只在本地草稿，应用后再重新生成。
- [ ] 测试地图拖动、双指缩放、旋转、列表拖拽和外层滚动；48dp控制区与键盘遮挡在实际布局中核查。

### T4 前台定位与质量分级

**消费：** 现有LocationManager、CoordinateTransform、PermissionHelper，T1当前目标。
**产出：** 单次转换的前台位置流、粗略展示、精确设点和清晰权限反馈。

- [ ] 先写门控用例：年龄30秒边界、倒序/重复/未来时间、NaN/Infinity、精度50米边界、粗略权限、已有GCJ02二次输入不偏移。
- [ ] 提取页面定位控制器，start/stop幂等；一次可见页只有一个订阅，3秒间隔保留；无需每次更新UI重新start。
- [ ] 展示门控与现有50米精确门控分开，粗略位置可画圈但不可默认为精确选点/自动讲解；陈旧位置明确等待更新。
- [ ] 按需请求精确+粗略权限，拒绝/永久拒绝/系统定位关闭均有当前操作适用的话术和手动入口；不会反复弹权限。
- [ ] “我的位置”支持当前编辑目标的三个角色；固定一次合格坐标，后续移动只更新蓝点，不变更已选草稿或条件。
- [ ] Web仅在用户请求后启动浏览器定位，处理安全上下文、拒绝、超时和不支持；隐藏document/卸载/换scope清理watch和迟到回调。
- [ ] 测试MainActivity hide/setMaxLifecycle引发的onPause、切主入口、进现场页、返回、旋转和退后台，订阅计数归零后无业务更新。

### T5 蓝点、精度圈、跟随与回中

**消费：** T4有效位置与T3地图手势回调。
**产出：** 两个Android页面一致的视野操作，Web规划页具备位置/回中并遵守相同状态规则。

- [ ] 先用纯状态测试锁定：默认关；回中只一次；开跟随持续更新；用户手势关；程序移动不关；看全程/选点模式关；后台无相机更新。
- [ ] Android把红色位置marker改为独立蓝点/米制精度圈；移动更新原覆盖物，不清路线、不参与默认路线fit bounds。
- [ ] 暴露各页面回中和跟随控件，失效/等待状态可见；有新鲜粗略位置时可按其精度预览，精确设点按钮仍使用T4严格门控。
- [ ] 现场页把地图位置消费与讲解触发消费分开。点击回中/跟随不能启动声音；用户原先启用的自动讲解保持原质量门槛、防误触与冷却。
- [ ] 页面重建/返回恢复合理视野，跟随关闭；因权限/定位失败关闭的状态不得无限自动重试或继续使用旧位置。
- [ ] 真机确认程序动画与真实手势区分、地图外层滚动、按钮位置及48dp触摸区；图片只证明界面，监听/位置门控由自动化或设备记录证明。

### T6 跨端、真实Room与手机恢复验收

**消费：** G1实际生产仓储/codec、T1–T5选择事实。
**产出：** A1、A4真实设备证据；补齐G1明确未做的恢复环节。

- [ ] 使用专门测试账号及工作区隔离后端库，通过Android三个入口创建2个库外端点/2个途经点（其中15分钟停留），拖拽交换顺序后应用、生成、保存。
- [ ] 同账号Web重新拉取，逐项比较stopId、role、source、system、coord、stayMinutes、note；Web改变顺序/停留后生成保存，Android加载新版本，旧版本保留。
- [ ] 在Android真实Room数据库落盘后关闭/重开数据库或进程，再从生产仓储恢复；测试范围必须包含磁盘I/O，而非fake DAO。优先新增 `app/src/androidTest/java/com/askway/app/trip/RouteStopRoomRecoveryTest.kt`，用已有AndroidJUnit/Espresso/Room依赖。
- [ ] 现有androidTest依赖只是已声明，先验证离线缓存是否齐全；缺少时不自动下载。可用实际手机操作及可核查的生产磁盘恢复证据替代测试框架，不能只以编译成功替代。
- [ ] 真机将已缓存版本在强停→断网→重新启动后打开，逐点确认坐标/角色/顺序/停留和“未核验”提示；现场页能继续手动执行，离线仅显示允许保存的点和自有估算，不假画高德几何。
- [ ] 以实际新debug包做兼容签名的覆盖安装，保留账号/缓存/版本；不先清应用数据来让恢复用例通过。包名版本号相同不能代替APK哈希识别。
- [ ] 实际同账号/异账号切换核对缓存隔离；定位/搜索迟到结果不能越scope。
- [ ] 设备证据使用测试地点，精确值在断言内比较，日志保存相等布尔/误差及字段缺失数；真实用户坐标和原业务库不批量导出。

### T7 回归、调试包与阶段文档

- [ ] 运行相关增量测试，之后全回归至少337/72/166/173/188；保留旧行为用例，新增测试加入实际runner，统计失败/跳过/stale XML。
- [ ] 运行G1浏览器原13项及旧流程19项；G2浏览器用例包含实际输入、取点/拖拽和权限状态，不只测试组件回调。
- [ ] 保留五种交通方式、真实候选、转向步骤、PARTIAL/NONE渲染、单次3秒/3并发补拉及人工采用/撤销。定位刷新不重置补拉预算。
- [ ] 构建debug APK，核对原签名/包名/版本规则、包体及内嵌资源；无新SDK，不创建release发布。记录本阶段实际APK哈希。
- [ ] 在新证据目录完成REPORT/contract/acceptance/progress和命令计时/退出码，更新dev/README.md能力表与真实未完成项。
- [ ] 以before-image和本阶段变更文件列表给出精确回退说明；不对G1文件整体git restore。阶段完成后只说明G3入口，不提前实现POI/推荐/字号。

## 6. 最小验收矩阵

| 编号 | 场景 | 通过标准 | 证据层 |
|---|---|---|---|
| G2-01 | 首次进入、无生成结果 | Android/Web能启动地图/搜索设点，未生成不是门槛 | 浏览器+真机 |
| G2-02 | 三种入口×三种角色 | 地图/搜索/我的位置均可设置起终点/途经点，来源正确、坐标只转换一次 | 共享fixture+真实UI |
| G2-03 | 候选/取消/应用 | 候选和位置更新零条件写入；取消无改变；应用整组更新并使旧方案失效 | API请求计数+状态断言 |
| G2-04 | 0/1/5途经、拖拽、增删 | 端点固定、身份稳定、5点上限、停留备注保留，非法重复不自动改顺序 | 纯逻辑+双端UI |
| G2-05 | 异步乱序与跨scope | 旧搜索/位置/权限/应用响应不污染当前旅行或账号 | 可控请求与生命周期测试 |
| G2-06 | 无权限/粗略/永久拒绝/定位关闭 | 提示正确、手动可用；粗略位置可预览，精确选点/讲解受限 | 状态测试+设备权限实测 |
| G2-07 | 定位切页/后台/返回 | 非可见页无订阅；位置无轨迹上传；恢复不抢视野 | 订阅/请求计数+设备观察 |
| G2-08 | 回中、跟随、手势 | 默认关、回中一次、跟随开启才移动；用户手势退出，程序动作不误退出 | 状态测试+真机SDK |
| G2-09 | 图层稳定/故障 | 候选和位置更新不重建地图/路线；失败提示且手动可用 | 生命周期测试+真实浏览器 |
| G2-10 | Android→Web→Android | 同账号保存/新版本读取全部字段一致，旧版本保留 | 真实两端+安全字段断言 |
| G2-11 | Room/强停/断网/覆盖安装 | 生产磁盘恢复成功，四锚点与停留一致，账号/版本隔离 | 实际Room测试+真机记录 |
| G2-12 | 旧路线/音频/回归/包 | 337/72/166/173/188地板、旧UI流程和原签名通过；原讲解未被地图按钮开启 | 自动化+APK+设备 |

将原A1映射G2-01–09，A4映射G2-10–11，A8映射G2-12。G2不宣称A2/A3的AUTO/MIXED、A5沿途POI、A6提醒、A7全局字号已完成。

## 7. 测试组织与可复现命令

实施时新增测试建议位置：

- server `tests/poi-search-status.test.mjs`：搜索状态与降级、原认证/限流兼容、无供应商持久化。
- Web `tests/point-selection.cjs`、`tests/location-state.cjs`，扩展 `tests/map-lifecycle.cjs`：实际状态/事件逻辑及SDK生命周期。
- Android `app/src/test/java/com/askway/app/planning/RouteStopEditStateTest.kt`、`location/LocationDisplayGateTest.kt`、`map/MapFollowStateTest.kt`；共享fixture另有消费断言。
- Android `app/src/androidTest/.../RouteStopRoomRecoveryTest.kt`：真实Room落盘/关闭/重开，不能混入纯JVM计数。
- 新 `dev/scripts/verify-free-points-browser.mjs`：从G1探针复用隔离与计时方式，新增G2真实UI流程。受控SDK/定位注入只证明交互逻辑；真实高德SDK与真机采样另列。

**以下命令仅供未来实施，本轮未运行。** 从 `D:\AAA大三上\软件工程\问途立项\dev` 执行，用现有Node22，先确认路径实际存在。

```powershell
$taskNode = 'C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe'
$taskJava = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe'
$taskTemporary = 'D:\AAA大三上\软件工程\.agent_tmp\askway-g2'
New-Item -ItemType Directory -Force -Path $taskTemporary | Out-Null
$env:TEMP = $taskTemporary
$env:TMP = $taskTemporary
$env:PSModuleAnalysisCachePath = Join-Path $taskTemporary 'ps-module-analysis.cache'
$env:NODE_DISABLE_COMPILE_CACHE = '1'
$env:ASKWAY_EVIDENCE_DIR = 'docs/free-points-location-2026-11-06/baseline/node'
& $taskNode scripts/verify-workspace.mjs
```

```powershell
$env:ASKWAY_ROUTE_STOPS_EXPORT = 'D:\AAA大三上\软件工程\问途立项\dev\docs\route-stops-2026-11-05\browser\final-2\cross-end.json'
pwsh -NoProfile -File scripts/build-android-workspace.ps1 -Task ':app:testDebugUnitTest' -RerunTasks
pwsh -NoProfile -File askway-android/scripts/run-pure-jvm-tests.ps1 -ReadOnlyDependencyRoot 'D:\AAA大三上\软件工程\.agent_cache\askway-gradle\caches\modules-2\files-2.1' -JavaExecutable $taskJava -RunName g2-baseline-20261106
```

基线先使用已有G1跨端导出保留其回归；G2最终将导出路径切换到本阶段实际保存后的fixture/安全测试数据。每条命令单独检查退出码、保存起止时间与本次日志，标准任务失败时原XML不得计数。构建脚本的固定build.log会被覆盖，须在下一命令前归档。

阶段末分别设置新的证据目录，运行现有 `verify-route-stops-browser.mjs`、`verify-browser-workflow.mjs` 与新增G2浏览器脚本，再执行 `:app:assembleDebug` 及 `verify-route-stops-apk.mjs`。现有APK检查器可复用，但输出必须放G2目录，原G1报告不改。

创建androidTest且既有离线依赖与授权设备就绪后，可通过工作区构建脚本运行 `:app:connectedDebugAndroidTest`；先审计其ADB路径、日志、Android用户目录和测试隔离，不能直接假定不会写工作区外。已有androidTest依赖声明不等于本机缓存已完整。本轮没有检查连接设备。

新runner注册到 `verify-workspace.mjs` 和 `run-pure-jvm-tests.ps1` 的显式列表；不能只创建测试文件就声称新用例已执行。不需要为本轮文档编写运行产品构建。

## 8. 文件系统、安全与连续推进约束

- 所有源码修改、缓存、临时目录、测试库、浏览器profile、日志、构建及证据文件在工作区内；外部已有JDK/SDK/依赖只读。不写AppData、系统TEMP、注册表、系统环境、服务或计划任务。
- 环境重定向只对子进程/当前命令生效；现有脚本内固定的工作区缓存可复用，不为强制全部改名而重做构建工具。
- 不安装依赖、下载浏览器/SDK/模拟器，不随意启动会在默认用户目录生成ADB密钥/日志的工具；无法保证外部零写入时，按用户AGENTS.md第5条说明命令、路径、理由、大小/时间、清理方式并等待明确许可。无法询问就不执行相应操作。
- 真实设备操作需使用已确认的测试设备与账号；不擅自清除应用数据、刷机、改系统位置或关掉无关进程。系统权限场景通过用户授权的正常设置操作验收。
- 所有造数在独立临时DB，DB_PATH必须在import/getDb前设置；不为方便让测试使用原业务库。
- 不输出密钥、完整坐标串或搜索原响应；截图和诊断使用测试地点。搜索列表不进入G1任何持久层。
- 保留G1新增迁移、白名单、签名proof、幂等、账号/版本和原签名；版本仍0.4.2/7、applicationId仍com.askway.app，除非用户明确另有版本指令。
- 本阶段在当前G1工作区上实现，不以fa29d3f重新开空工作树丢失未提交成果；不替用户commit/push/merge/release。无需反复询问是否进入本计划下一项。
- 旧报告记录的 `.agent_tmp/askway-route-stops` 清理曾被自动审查拒绝。本次不用G2名义重试删除或绕过该拒绝，保留原资料；新的临时文件仅在验证绝对路径与归属后清理，G1/G2恢复原件不当垃圾。

## 9. 交付清单和完成判定

工程师最终应交付：G2源码与新增测试、新debug APK及哈希/签名核对、真实浏览器证据、真实设备与Room恢复证据、逐项验收表，以及只撤销G2的回退资料。

`dev/docs/free-points-location-2026-11-06/` 建议包含：

```text
contract.md          # 第3节决策及接口兼容
REPORT.md            # 行为、根因、命令、结果、边界
acceptance.md        # G2-01至12，证据与待完成项
progress.md          # 当前代码状态、已过任务、下一步、阻塞
baseline/            # G1作为起点的新复测
verification/        # 新单测/集成/构建结果
browser/             # 真实浏览器及受控注入分开标识
device/              # 设备、系统、APK哈希、实际操作与结果
delivery/            # APK元数据、签名和包体检查
```

设备报告逐项记录：测试日期、设备/系统、安装APK哈希、操作步骤、预期/实际、截图与未做项目。相同版本号不允许复用G1/G0旧截图或旧真机确认。

**G2 Goal结束条件：** T0–T7完成，G2-01–12全部有合适证据，回归达新地板，真实手机与Room恢复已补齐，文档和新包可复核。若只剩设备/权限外部条件，先完成其余独立工作并写清恢复入口；如实报告待验收，不宣称G2或全量升级完成，Goal状态遵守实际工具规则。

G3接手时复用本阶段地图分层、选点适配及定位状态，另行实现沿途POI；本阶段不预先混入推荐/提醒/字号范围。
