# G3 最终证据缺口独立审计 001

本轮只读重读原 Goal、G3 实施计划、原始 R4/R9/A5 与总指南、当前 contract/REPORT/acceptance/progress/summary，以及最新公开 Native、Room、主机回归、浏览器、真实 A5 和恢复证据。审查者未操作设备、接口或数据库，未构建、运行测试、修改产品/测试/主文档。仅新增本报告。没有发现新的可操作产品 P1/P2；剩余实际 case 和最终文档/回退冻结尚未齐备，Goal 不能标 complete。

核查开始时主文首仍是 Four 尚未 Apply 的旧 checkpoint。Root 在核查中已更新至 summary `2026-11-07T04:37:54.455Z`：实际一次 field/confirm/generate/save(created V2)，原始列/API/实际 device-scope Room 五事实匹配，真实冷断连及新进程本机修订 2 可见。最新状态仍明确 `fullColdFactsVerified=false`、`originalV1Restored=false`、`sourceInventoryCurrentFreezePending=true`。本报告使用这一最新已落地状态，不将较早滞后继续写为尚未 Apply。

## 1. 现在真正剩下的完成门槛

1. **Planning 当前载荷的完整实际 SDK 展示**：在合法新的普通 Generate event 中补齐该页四类开关、实际多成员聚合、两个不同成员的互选/详情，以及同地图、原锚点/Polyline、对象/fit/path 稳定。旧 gen2 的六个有效 POI 和错过的窗口保留，不算完整通过；共享地图源码或 Tour 已通过也不替代该页。
2. **当前 V2 的完整生产冷恢复**：已真实断开仅当前 Four 的映射并证明 guest 连接拒绝，host 服务保活；已 force-stop、正常 launcher、新 PID 和本机 V2 列表。还需正常 cached continue 到完整 TripDetail，把实际生产 decode/restore、当前实际 App session/execution V2、全部五事实与原 a078 UI expected 绑定，证明离线 POI/context 不恢复、原自有执行内容可继续。仅列表标题、Room 文件复制或目录叫 restored 不足。
3. **原 scope 的 V1 正常 UI 恢复**：[strict 当前只读恢复入口](../old-v1-resume-current-001/report.md) 已具备，7 组 host 正常读/认证/门控及 14 个拒绝用例通过。还需唯一设备操作者在原 normalizedOrigin/同 stableUid 正常登录，从真实历史 UI 明确选择原保存安排 1，使原执行 2→1，并记录正确事实/执行来源。原 helper READY、只读 API 或当前 Four 的 V1 都不能替代原 scope 的设备恢复。
4. **最终交付文档与精确回退冻结**：前三项结果落地后，将主六文档、每条 G3-01–12、T0–T7、设备范围及 summary 统一到同一最新 checkpoint；生成当前 source-delta/inventory，执行只读 rollback preflight 不 Apply，记录实际路径/原件数量、SHA、退出码和保留材料。当前 sourceInventoryPending 是诚实的阶段状态，不能借旧 exit0 宣称最新文档冻结已完成。

这些是原范围的恢复入口。没有新增“三处 SDK 必须同一 TTL 窗口”、物理手机/GPS、首帧初始化完整 chronology 或必须先有整个 V1 的 before-row-hash 等门槛。下面单列已经足够的自动化范围和仍较弱的设备证据，避免把缺某种证据格式误判成必须重做全部工作。

## 2. T0–T7 与原需求的严格映射

| 原任务 | 已落地证据与适配范围 | 当前结论/仍需事项 |
| --- | --- | --- |
| T0 基线、契约、保护与隔离 | 当前未提交 G1/G2 成果为起点；原 80 路径/16 保护基线、before 完整原件/新增不存在记录；353/72/231/225/243 新执行基线；共享边界 fixture 与 contract | 实现准备范围具备。没有从 HEAD 覆盖工作区，原件/被拒清理目录继续保留；最终仅 G3 rollback 冻结另属 T7。 |
| T1 几何、采样、过滤 | 当前 geometry/API 测试覆盖 FULL/PARTIAL/NONE、非法 FULL、estimate/offline/noMovement、gap 不连接、99.9/100/100.1m、29.9/30.1m、全行程锚点排除、400m/每 leg8/全24/均匀6、稳定异步顺序及有界字段/列表 | 算法范围具备。真实 A5 14 候选→6 查询进一步支持计数，不能把 24 候选写成 24 请求。 |
| T2 v5 适配 | 最小真实 v5 probe 与可选 business 字段；当前 provider/schema/安全错误测试；独立真实七站结果 | 适配与真实能力范围具备。关键词 v3、SDK 瓦片与合成 provider 不替代真实 around；所有失败尝试保持原 scope。 |
| T3 上下文、队列、LRU、预算 | 当前 406 API/生产服务测试；fresh fixed003 Seven6/Four7 host 检查；真实 HTTP singleflight；pending promise actual-end 并发；当前 Android 双 consumer 和 Web17；真实 vendor A5 6/3 | 原 T3 要求有可指认的当前源码/实际 HTTP/组件证据，见第 4 节。无需新增 native 并发取消实验或三页同 TTL 门槛。Native 每页 UI 不额外请求仍在该页实际 SDK范围核对。 |
| T4 Web 展示/详情/排序 | 当前 Web288、13/19/23/8/17/17 各自范围；新 official visual attempt003 17/17，真实 basemap、桌面/390px 路线与四类 POI，map1/destroy0/六线/extraFit0 | Web 当前源码展示范围具备。路线/POI/location 合成、软件 GPU 与官方 SDK真实瓦片分别标注；新 visual17 补充原组，不另加为总数114。 |
| T5 Android 双页 | 当前317标准/37fresh与335JVM分别通过；scope/revision/离线/迟到/DTO/排序/两 consumer；FD Tour 七锚点六线、四类、两个实际聚合成员和对象稳定；真实位置无效时间保守降级 | 未全完成：Planning 完整当前实际 SDK case 待。旧 f05 Planning12 是该旧载荷的历史证据，不自动充当 fd955 全页通过。离线正确展示还须完整 V2 cold case。 |
| T6 导航/加入/保存排除 | Native真实 Cancel002 零写；preApply a078完整五事实/3WP/17→实际 field1、confirm1、generate1、save1(created V2)；原始三个 JSON/API 与 device-scope Room五事实；URI五方式主机与实际WALK回退 | 加入与保存事实范围已完成，不能仍写为尚未 Apply。完整 production cold 与原 V1 normalUI 恢复待；它们不能由只读 SQL/Room shape 代替。 |
| T7 A5、回归、实际集成、交付 | 合成七站12与实际七站16；当前406/72/288/317/335；新debug APK fd955 实际装包/正常UI/SDK；签名、资源、九源/16保护；历史88/41/40只读rollback exit0 | 未全完成：剩余 Native case、精确旧scope恢复、最终矩阵/清单冻结与收尾。没有新的包/源码变化时，不因文档更新要求重复全部构建或回归。 |

原 Goal 中“保持 G1/G2”与用户“G2 已完成”的声明继续保留。旧 G2 归档的 physicalPhone/定位/权限 pending 是待同步历史范围，不因本 G3 猜测通过，也不能自动加成 G3 新的物理 GPS 必选门槛。

## 3. G3-01–12 当前证据强弱与缺口

| 条目 | 可接受的当前证据 | 缺口或禁止的泛化 |
| --- | --- | --- |
| G3-01 真实片段资格 | 当前真实生产几何逻辑测试和 API 对 NONE/estimate/offline/noMovement/gap0外呼；合法 PARTIAL 只搜索连续片段 | 已具备算法/API范围；不能从示意折线、数字锚点或 SDK 画线反推走廊资格。 |
| G3-02 400m/8/24/6 | 精确边界与确定性覆盖测试；真实 A5 14→6 | 已具备；不能只看最终 POI 数或把 requestCount 与 candidateCount 混同。 |
| G3-03 单事件6/账号3 | 第 4 节当前 API、fixed003、Android共享store与Web证据；真实A5及FD独立event6/max3 | 服务端/组件和既有UI零外呼范围具备。FD两个TTL分隔刷新总12是两个event，不是同ctx重复证明；新Planning仅按本次独立event计数。 |
| G3-04 非阻断/失败 | 独立POI队列与原operation lock可用；批次时限、失败/超时占额测试；Web局部错误；Native实际Save成功、expiry留主路线与cold网络失败保留本机列表 | 原主流程及错误逻辑具备。完整cold详情继续待，不将列表成功泛化为全部原执行内容已恢复。 |
| G3-05 距离/去重/排除/配额 | 100m和30m边界、全部锚点/活动排除、细类/稳定顺序、每类8/总20；真实16的4/2/5/5分布 | 已具备；不得为新Planning较少结果扩走廊或降低原 A5 ≥8。 |
| G3-06 LRU/owner/revision | 当前profile/geometry/time-window隔离、跨账号重新排除、部分缓存仍PARTIAL、换revision/过期/重启不复活；实际TTL隐藏POI而主线保留；真实原始JSON/Room无context | 缓存与失效逻辑具备；实际production cold结果仍待，不能把Room文件存在当恢复测试。 |
| G3-07 同fixture合成七站≥8 | 同一七站fixture贯穿真实API、生产DTO、Web显示12；当前FD Seven Tour真实12；Four独立pool8与生成后六有效是其他范围 | 七站数量/过滤/DTO/UI范围具备。Four六点不充当七站≥8；Planning完整SDK行为待，不要求每个合法新生成都必须凑8。 |
| G3-08 真实v5/七站 | 原真实BIKE：实际PARTIAL真实片段、6around/max3，50候选→16有效，5成功1超时；覆盖仍PARTIAL；probe单列 | 原真实数量目标满足且阈值未降。FD/Web合成请求、SDK瓦片不代vendor；跨4次生成累计12不能解释为一生成12。 |
| G3-09 三处实际SDK | 新official Web桌面/390真实可视；FD Tour四类开关完整快照、两个不同真实聚合成员选择/详情、map/anchors/六线/fit-path0 | **主要未完成项：Planning当前完整SDK**。以其自身实际地图/线数量建立基线，不借Seven7/6套Four；没有三页统一TTL门槛。 |
| G3-10 本地前方 | 当前生产排序/previous/progress逻辑测试覆盖无位置、粗略/过期、自交/gap、行进/已过、跳点/反向/冲突；Native真实invalidtimestamp callback按路线顺序，开关位置preview0新query/followoff/audioidle | 逻辑分支与真实降级范围具备。有效物理GPS沿线未实测应标范围，不能因此添加原计划外手机/GPS硬门槛或宣称精准native距离实测。 |
| G3-11 导航/加入/保存 | 实际WALK导航fallback键形状/target存在；返回为human-assisted；Cancel002零写；a078五事实全字段→真实V2三个原始JSON/API/Room，UUID构造与无attraction身份 | 保存事实已完成。旧执行事实保持的合成证据见第5节；production cold及原scope正常恢复待。音频idle证明POI不自动触发，不宣称新POI成为活动或讲解目标。 |
| G3-12 回归/包/文档 | 406/72/288，标准317/37fresh，独立JVM335；浏览器各组；fd955签名/包名/version7/min24/资源18check；当前九源、16保护匹配 | 回归与包范围具备，最后文档/最新inventory/只读rollback及剩余设备case待。helper7/13不是Android tests；317和335重合不相加。 |

## 4. 同 context、取消及 lineage 的证据不是只靠绿计数

已经逐项指认当前 [fixed003 Seven检查](../resume-fixed-backend-003/selfcheck-seven.json) 与 [Four检查](../resume-fixed-backend-003/selfcheck-four.json)：

- 普通回读不 prepare，继承原 generation context。
- 真实 HTTP 重复同 context singleflight，Seven返回12，真实 starts6/max in-flight3；Four同组返回8。它们是当前隔离服务的真实 HTTP 和受控 provider，不是真实 vendor，也不是设备操作。
- owned 空 body prepare、同 intent permission重试、auth拒绝、意图不可用不损坏主路线。
- 生产服务只替换组件 clock，模拟10min到期后 starts6→6，旧ID不复活。此组不是实际等待10min的设备事件。
- pending promise在组件短 caller-timeout后 active仍3，actual end后0；生产默认时限未改。此组证明真实占槽生命周期，不把调用者超时当provider结束。
- 普通读/query/intent不改变已有执行行；Four另有实际 Android POST字段形状→新建版本/五事实校验。Four selfcheck是别的host账号，不借其V1完整哈希证明DEVICE V1。

当前 [server406/rules72执行](../server-version-budget-green-2/run.json) 中实际注册的 `along-route-pois.test.mjs` 覆盖真实认证HTTP generate/query/preview/adopt/undo/save，把引用放在proof外，检查真实provider starts、部分失败不退款、并发取消及旧版本预算。Android `AlongRoutePoiStateTest.twoPageConsumersShareOneInFlightRequestAndCompletedMemory` 用真实production controller/store，两不同binding共享同owner/context/geometry，一次query；隐藏首消费者后第二取得12，分类/选中/位置/复开仍query1。该组已进入当前317/335 runner，属于组件证据，不能写成设备SDK双页操作。

Web当前17组及visual17包含普通打开不prepare、显式refresh的同intent重试/迟到和旧server局部降级、分类/详情/位置不外呼。FD Tour实际分类/成员/详情0额外query则是当前Native页的直接补强。上述证据足够适配原T3/G3-03的服务端与client逻辑要求，不能因为缺一个设备并发图就另立完成门槛。

仍应在新Planning SDK记录中列清该页自身的 before/after query/calls，避免“源码相同所以设备页面已通过”。这属于该页未完成的实际case，可随SDK断言一起补齐。两个独立明确用户refresh各6不冒充同context；不同绑定也不能仅以相同五点或图形相似判同context。原created=true Save注册lineage与随后错过SDK窗口分别保留，新的created=false Save不能强制转绑，详见 [合法续验入口独立报告](android-planning-sdk-resume-entry-independent-001.md)。

## 5. 旧事实保持、JSON与Room的证据边界

本审查者的 [实际五事实独立核对](../native-four-ui-facts-independent-001/report.md) 以 Apply前原a078五事实为权威，没有从实现重造expected。实际V2 raw confirmedPref/raw journey/API pref/API stops四处均完整顺序及十字段5/5；当前V1原四事实四处4/4。三个真实持久JSON均无supplier/context/geometry禁用字段，journey根/leg/point/stop whitelist未知0，库活动0。新索引1是WAYPOINT/POI_SEARCH/stay17/verifiedfalse/无attraction身份，本地UUIDv4，不声称直接比较了raw supplier ID。

原 V1 before完整服务器行hash不是原Goal指定的唯一证据形式。原四事实在Apply前真实UI中存在、与当前V1逐字段相同；当前被冻结保存代码仅INSERT新TRIP_VERSION并返回幂等既有版本，读/在线刷新不更新原snapshot；beforeJoin真实Room三件原件保存；当前V1/V2在独立核对期间行hash不变。这些互相独立的范围可支持“原已保存用户事实保持/新选择追加版本”的要求。仍明确没有whole-server-V1-beforeApply-row-hash，不能虚构该直接测量或借另账号selfcheck补它。正常旧scope执行恢复是另一个实际用户流程，本轮尚未完成，不能由上述保持证据自动关闭。

最新 [device-scope Room002](../../device/room-checks/fd-four-v2-execution-device-scope-002/result.json) 直接来自真实Room磁盘三文件，按实际device owner/version/scope过滤，5anchors/3WP与原a078全字段匹配，schema4/DBversion3，forbidden/unknown/type errors均0，history可达、execution/required pointer匹配。latest pointer不匹配不等于当前execution错误；本case需求是显式选定execution V2。之前host origin和trailing-slash失败结果仍保留，不能改expected或反推身份造PASS。

该Room结果仍明确productionDecodeExecuted/productionRestoreExecuted为false，它证明真实文件与原始payload的分析范围。其字段deviceRoomProven=false不能被解释成没有来自设备文件，也不能反过来因为passed=true就宣称生产decoder执行过。冷前Room007/008哈希一致和真实断连/正常cold launch是更强的链路前提，当前UI060直接显示本机V2列表；cached continue进入详情/音频提示与新Room009结果按Root提供正在追加，但还没有可指认的完整生产运行五事实绑定报告。因此fullColdFactsVerified仍false合理。

所需最少 cold结果是：既有断连/新进程证据→正常cache详情入口→实际currentSession/execution/source→完整五事实/role/source/stopId/coord/顺序/17及原执行点→生产codec/restore真实执行→POI/context缺失/无新外呼。所有值只RAM，公开计数/布尔/hash/时间/exit。无需为补该结果再强停、重建数据或重启已经保活的服务；由唯一操作者完成当前已进入的正常UI即可。

## 6. 不应再次列成阻塞的范围

- **真实A5数量**已16≥8，所有过滤/配额仍原值。不要用“数据受限替代标准”降低它，也不要将Four新六点误判成原七站A5失败。
- **物理GPS/physicalPhone**没有本G3新增必选门槛。有效位置逻辑由当前生产排序测试支持，当前MuMu实际invalidtimestamp必须如实fallback；不把已有FINE说成新权限流程。
- **导航返回**是human-assisted，BACK/ownStack未自动恢复焦点的原失败保留。原Goal未要求新增自动拉回第三方导航能力，不因人工正常切回就擅自产品fix；也不把它写成automatic return。
- **音频与进度**原资源20/字节和旧Trigger/progress测试保持；POI操作实际audioidle、不增加库活动/完成目标。G3没有新语音功能，不能借库活动0证明原讲解已播放，也无需另加“所有20音频实际播放”才能完成G3。
- **首帧完整chronology**仍INCOMPLETE，FD实际HAS_DRAWN/focus/业务UI/真实SDK形成具体可用反例。可保留根因因果链未完整隔离，不新增完整首帧trace为原G3硬条件。
- **API24实机**未执行，必须保留API24公共API/guard与minSdk24的源码/编译证据边界。包与主机兼容检查不写成API24物理设备运行，但原计划没有另加该实机门槛。

## 7. 最终Docs与交付必须精确写到什么

主文首已同步真实Add/保存/Room/cold前提；当前acceptance各行仍含旧“加入生成保存字段待”“尚未Apply/4→5待”和“Planning无匹配generated route”的阶段文字。最终更新时应按每一具体证据替换为最新范围，原窗口/失败转入历史，不把整行一律勾通过。REPORT/progress/summary/fullCold/originalV1/goalComplete应与矩阵一致。

最终主文档至少链接：原a078捕获时间/先于Apply证明、field/confirm/gen/save各1的真实receipt、raw三个JSON/API独立核对、device-scope Room分析、完整production cold报告、Planning独立SDK/零额外query报告、原scopeV1normalUI报告、Web五张可视scope、当前各套件run/标准freshXML、实际安装fd955及18包检查。所有记录只输出允许公开的counts/booleans/hash/commands/time/exit，不复制私密事实或完整地址。

本轮只读复核实际交付APK为 `fd955dbe08acc5e214f26837641508591025b9add3bcf4accd94daabbbc25a69`、47,365,338字节；包审查的九个来源当前SHA均匹配，16protected当前匹配；新official可视八源匹配。旧09/f05的安装或失败范围与FD实际安装分开，不能重用旧包名义写新Runtime通过。新文件canonical=false、Main实际preG3原件/既有originals保留，不从旧HEAD恢复。

当前 source-delta SHA 为 `9b1559af8cb337b950bca10ba86d96736f2eac494c5d6911fb1a872ce5843483`，旧已审88exact/41full originals595874bytes/40direct仍为历史有效范围；主Docs新变化后summary明确inventoryPending。最后应由Root既有finalizer更新实际inventory，再只读rollback检查，不Apply、不删before和拒绝清理目录，不将generated证据纳入产品恢复路径。Owned测试服务/精确reverse/JDI等收尾按既有授权和owner范围记录，原恢复材料保留，未commit/push/merge/release。

以下是收尾观察时主Docs哈希，表明报告所适配的checkpoint，不声称工作区全冻结：summary `8172af2a7c9e4391dd804354c94c6877dce941d1524271a72b7f9aaae34ff372`，acceptance `67643db795fbbbca8db445bdd8fc593c276247f2dceb45c9353e0ef032d0bfa1`，progress `9e1f09a97c95e2d545ec971e50a04980f73e28726bc85d133eee287b1ff236ad`，REPORT `398a4b007509e570e243db04a933f8359147ca71332900f6891cd9c06c497073`。主Docs由Root继续更新，之后版本需要新的finalizer/readonlyrollback证据，本报告不覆盖后续状态。

收尾再次按当前文件计算SHA，server版本预算审查6源、Android包9源、16protected均为0不匹配；主Docs四件仍与上述checkpoint哈希相同。本轮未重新执行这些产品测试，不把readonly SHA复核写成新的回归或设备运行。

完成上述原范围后才可关闭T5/T6/T7与Goal，并提供[总指南中的G4推荐/轻提醒接手入口](../../../superpowers/plans/2026-11-05-askway-next-upgrade.md)，保留G3短期POI/预算/本地排序作为依赖，不在本轮实现G4。当前无新可操作产品缺陷，缺口是仍在执行的实际验收和最后证据统一。
