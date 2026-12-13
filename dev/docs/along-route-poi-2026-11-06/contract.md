# G3 沿途 POI 契约

实施依据：已授权的 [G3 指南](../superpowers/plans/2026-11-06-askway-g3-plan.md)，继承 G1/G2 白名单、MANUAL、五方式与原 proof/幂等/归属/迁移/签名/版本规则。

在线响应外层可附 `alongRouteContext:{contextId,geometryRevision,expiresAt}`；不进入签名计划、条件、版本 JSON 或离线缓存。`POST /api/map/along-route-poi` 仅接受 `{contextId,geometryRevision}`，需认证及归属/revision/TTL 检查；不接受任意 URL、城市或客户端几何。服务端产生上下文；生成/采用/撤销/补拉/已保存版本显式在线刷新与其实际展示路线绑定。采用/撤销/合法补拉继承同次生成预算，路由变化仅使 revision 失效，不恢复预算。

结果 `{contextId,geometryRevision,status,items,coverage}`；status 为 READY/PARTIAL/UNAVAILABLE。POI 字段为会话内不透明 id、name、SCENIC/PARK/SHOPPING/FOOD category、typecode、GCJ02 coord、distanceToRouteMeters、positions（legSeq/segmentIndex/offsetMeters）、可选 rating/summary、amap/owned source，仅真实目录身份可有 attractionId。缺失评分/说明省略，普通文本显示供应商 tag，不补零或编造文案。

coverage 包含 complete、candidateSamples≤24、selectedSamples≤6、attemptedRequests≤6、succeededRequests、failedRequests、cacheHitSamples、incompleteLegSeqs、reasons。complete 仅指声明的采样策略得到结果，不代表枚举所有商家；缺口/限额/分页/失败/部分缓存如实标不完整。

唯一走廊是 source=amap、FULL/PARTIAL 合法 geometrySegments 的真实片段；NONE、estimate、离线、noMovement、非法 FULL、gaps 示意连接不能搜索。每片段按 0/400m/末端形成逻辑候选，每 leg 均匀最多8，全程最多24，再确定性均匀选最多6个实际点；零长边跳过，不跨片段插值，计算量有界。保守上限每片段4096点/全路线16384点。

`geometryRevision` 的工程编码为 `<正整数单调代次>:<SHA-256绑定摘要>`。同 context 的并行合法补拉只接受更高代次；服务端较高代次包含先前已经接受的片段修复，客户端拒绝较低代次的迟到结果，不改变补拉次数或 POI 累计预算。

固定供应商调用 `/v5/place/around`，radius=300、types=110000|110100|060000|061000|050000、sortrule=distance、page_size=10，可选 `show_fields=business` 用于供应商评分/tag，每点一次，无自动分页/重试。同一次生成累计最多6次真实调用，失败/重试计数、缓存不计数；同账号最多3个真实在途，超时/断连后 provider 未结束继续占槽。独立 POI 队列，不进入 withOperationLimit；建议单点3秒、批次7秒，不延长主规划 deadline。重复页/渲染/分类/重试 single-flight。

距离到真实线段≤100m，排除所有行程锚点与活动，同名或30m内稳定去重；细类优先，每类≤8，总≤20。缓存只在进程内 LRU（TTL10分钟/容量128），按实际几何摘要/全部类别/10分钟窗/算法版本存必要投影与 coverage；跨用户复用后重新排除各自行程点。过期/淘汰/重启的旧 ID 不重建预算。

三处页面在既有地图内增加独立 POI 集合、分类图标、低缩放聚合、列表互选、详情和来源/覆盖提示；不重建地图/清路线/自动 fit，不制造活动或讲解目标。位置复用 G2 流，仅客户端本地排序，不上传/新增订阅/轮询；无位置、粗略/过期、自交/缺口无法可靠判断时按路线顺序并说明，不用直线距离代替沿线距离。

导航复用既有高德 URI/回退。只有用户确认后将一项投影为 G2 PointCandidate，新增 stopId、选择途经插入位置/停留、显式应用一次条件更新并重新生成；amap 为 POI_SEARCH 且无 attractionId，owned 只有真实目录身份为 LIBRARY。现场/历史页先确认目标草稿，不改已保存执行版本或其他旅行。集合、context、供应商 ID/地址/电话/评分/tag/raw/几何不得进入 Preference/版本 JSON/Room/localStorage/日志；仅明确选择后的 name/coord 和 G1 白名单事实可保存。

A5 分层硬门槛：合成七站至少8个有效 POI且所有配额/过滤/UI断言通过；真实七站记录实际几何质量、返回/过滤后数量、请求/覆盖，实测≥8才关闭原目标。真实不足8保留未通过，替代口径必须由用户明确批准。受控 SDK/合成位置、真实 Web SDK、模拟器、物理手机分别记证，不用旧设备/旧 XML/未执行 instrumentation 替代本次。

现行展示上限name/typecode128、summary256；加入仍G1 name1–64，长名须用户短名确认，owned改名按G2降USER_TEXT。密集相邻边共享投影合并、保留局部最近的多次经过，全部有效positions再均匀最多64。缓存key额外包含有界当前geometry reasons/incompleteLegSeqs，防止短路线继承旧缺失段；不加入用户备注/凭据。规划与现场仅一条同view/revision、≤30s新鲜唯一previous（routePosition/时间/精度，无coord序列）；现场复用原progress回调同版本有界摘要，仅作冲突降级，不用手动完成或played合成物理位置/强选自交。隐藏/离线/变scope/失效清记录，0新增定位/collector/轮询/HTTP。

保存版本刷新意图补充：`POST /api/trips/:versionId/along-route-refresh-intent` 只收空对象，认证及版本归属校验后返回内存 `intentToken/expiresAt`，不调用供应商或原规划操作限流。显式在线刷新 GET 可携带该意图；普通读取只绑定仍存活的版本context，失效/淘汰/重启后不新建预算。意图10分钟、容量128，同owner/version并发未绑定意图共享事件；重放已绑定失效意图不重建。Web/Android仅明确刷新按钮prepare一次，失败重试保留同一意图；凭据不入持久化、异常文本或URL日志，服务端请求日志只记path。

客户端失败边界：在线刷新只有在owned选择校验、原Room白名单存储、同账号/版本/view fence及完整UI发布后ACK，拒收/缓存或发布失败保留同一操作/意图重试。现场点选转入冷草稿复用原operation，以LAZY先登记再启动，真实job正常完成后唯一post通过lease/view/repository/session/RESUMED/ready/目标与120秒检查再消费一次，不轮询或额外fit；新草稿只在同次明确创建成功且目标pref/journey吻合后显示插入。保存不自动采用新执行版；Room新版本验证通过正常UI明确选择，不直接改DB或使用缓存来改执行指针。

SDK证据口径：routeMarkers存turn/gap装饰，不能用其0证明路线锚点不存在或已逐个保留；主路线锚点应从MapScene base marker handle的SDK引用独立观察，未知结构/超限/超时保持unknown。源码/合成JDI代理自检与真实设备读取分别记录。供应商评分只接受正数且≤5，空值不补0；经严格完整坐标字符串解析后才投影。真实provider await fetch及JSON完成，独立POI lease绑定该promise结束，caller超时不提前归还。

历史历史第6轮执行状态为外部前置阻塞审计，不修改上述契约、A5原≥8门槛、G3-01–12或T7完成条件。恢复后先核对新载荷的直接许可和指定MuMu可用窗口，再执行封存入口；旧context ID在进程停止/重启后仍失败关闭，禁止通过恢复helper重置旧预算。


首帧接入不改变G3契约：沿途加载/分类/详情不得触发地图接入重建、fit、定位订阅、主流程讲解或重置路线/POI预算。根帧观察仅管理既有SDK初始化时机；API29 renderer commit与API24–28 window rendered按证据等级记录，UNSUPPORTED及未完成帧不是SDK成功。候选须经具体载荷设备验收后才可关闭T7。

## 当前G3验收范围

原G3验收通过，Goal工具最终标记待Root处理，Goal工具仍active/goalComplete=false。T0–T7与G3-01–12按原要求分scope，全部已验证。[最终独立审核](verification/final-g3-delivery-audit-001/audit-report.md) · [设备REPORT](device/mumu/fd-firstframe-001/REPORT.md) · [设备CLOSURE/16条链](device/mumu/fd-firstframe-001/CLOSURE.md) · [冷恢复独立compound](verification/review/native-cold-compound-evidence-001.md) · [自有host收尾](verification/final-own-host-cleanup-001/report.md)

Planning本批六点只有SHOPPING/FOOD，SCENIC/PARK为空时开关实测正确，不造数据；Tour Seven与Web七站四类12、真实BIKE16分别保留。没有统一三页TTL或每批四类均有数据的新门槛。

初首帧chronology INCOMPLETE、API29/24与UNSUPPORTED证据分层保留；实际HAS_DRAWN/focus/UI/SDK可用。caught TypedArray UOE1在main已caught/resume且后续UI/对象稳定，不写callbackException0，不猜产品patch。

WALK无高德app的回退成功；BACK/同ownStack未自动恢复焦点，之后human-assisted正常切回成功单列。定位已有FINE且实际timestamp无效，未宣新permission或物理GPS。

本轮fixture库活动0，POI操作audioidle、不增Spot/讲解/进度目标。原未改讲解/进度源码、protected/包字节与当前原回归支持G3非干扰，不泛化为旧库活动MANUAL全验收；G2用户完成声明与归档phone待同步分别保留。

V2完整冷事实由真实origin TCPrefused/新进程/正常缓存详情全五名称有序、真实scope Room全字段与生产decode路径及当前codec tests共同证明；没有冷JDI全部坐标字段测量，host Room分析自身decode=false仍保留。

原scope正常登录、历史V1确认已完成；Room010→011八owned行、exec_progress、其它四scope state和latest不变，执行有意2→1。未改App指针/注入认证，未复活旧ctx。

合同中的走廊/100m/30m/6与3/A5≥8/内存缓存/JSON排除/原proof与G2能力均未改变。空类别不会为验收造数；source同一generic图标路径和实际SDK图层行为共同证明分类能力。失败/旧窗口/旧包/G2归档pending均保留。

## 历史FD阶段状态（保留）

FD根HAS_DRAWN/focus/UI可用与实际Tour SDK已有证据，但初始初始化时序trace仍INCOMPLETE，只作证据限制，不把采齐该trace新增为原G3硬前置；源码公有帧门控契约和API证据分层不变。两次TTL隔开的明确用户onlineRefresh各6合法；render/分类/位置不生成新预算。Tour multi成功不代Planning无匹配route的POI/context，Seven12/Four8分scope。

POI持续信息层，不成为Spot/活动/音频或进度目标；时间无效fallback不称精准GPS，既有FINE不称新permission流程。导航返回为human-assisted，不据same-stack身份宣称automatic return。Room字节/形状检查与应用生产cold decode/restore分开；原V1需原normalizedOrigin/same stableUid正常历史选择，不从新scope直接改指针/复制旧Room。[当前checkpoint](verification/docs-fd-tour-four-001/current-scope.md)记录Four cancel002零写、CurrentDraft自然handoff及后续4→5/17min/一次field生成保存/两页lineage/冷恢复未达范围。
