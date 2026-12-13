# G3 最终契约核查（服务端代理，只读）

本轮只读核查现有源码、目标文本、Android最新主机运行及APK；未修改生产代码，未运行Gradle/JVM/ADB或设备操作。

## 前方列表与已有行程进度

**初次最终核查发现已有进度与上次projection输入遗漏，随后已由根任务安排修复。当前进度/previous最后源码已独立只读复核，此P2关闭；没有将手动完成状态当作确定物理位置。** 下文保留初次发现依据和当时链路，最终接线与新证据见后续“进度输入修复及最终复核”节。

明确依据：

- `2026-11-06-askway-goal-stage3.md:26`：前方列表复用G2现有有效位置与行程进度；无法可靠判断时按路线顺序说明。
- `2026-11-06-askway-g3-plan.md:209`：复用已有有效位置及行程完成进度；按legSeq/segmentIndex/offsetMeters选择前方POI。
- 同指南`:211`：粗略、自交、跳点、反向、缺口附近参考当前活动/区间与上一次匹配，不能激进删除身后条目。
- `contract.md:19`：位置不上传、不新增订阅/轮询；无法可靠判断时路线顺序回退，不把直线距离当沿线距离。

修复前实际链路（历史发现，不是当前实现）：

- `TripDetailFragment.observeProgress`（约302行）读取ProgressRepository并collect已有进度，只更新活动列表/到达完成计数/进度条及updatePrimary；没有送给POI controller。
- 现场有效位置回调（约682行）调用`poiController.updateLocation(fix, elapsed)`；绑定提供的是owner/epoch、version/context/revision、displayLegs、offline。
- `AlongRoutePoiController`（约80/97行）调用`AlongRoutePoiGeometry.order(items,legs,fix,elapsed)`。仅保存当前fix及最后传入的elapsed，没有lastProjection/活动进度输入。
- `AlongRoutePoiGeometry.order`（约50–68行）每次独立投影当前位置，取最近沿线offset；无位置/粗略/过期/缺口/离路/多分支歧义时ROUTE_ORDER。唯一可靠投影时选其前方位置，未使用已有完成进度或上次匹配来核查跳变/明显反向。

当时判断为具体T5输入口径遗漏（P2），并反馈根任务。自交/缺口等回退本身符合已批准策略，不能自动抵消Goal26/plan209与211的显式复用要求。不能把即时GPS推算的“路线offset”写成已接入“已有行程完成进度”。现在该项已按下面的最小范围实际接线并复核关闭。

初次最小只读建议：在现有`observeProgress`回调中传入同version的有界活动进度摘要，并在POI controller只保留同view/context/revision的新鲜且唯一上次projection；这些信号仅做一致性/冲突降级。现有ProgressEntity的arrived/completed/played可由用户手动改变，没有可靠物理offset或来源证明，**不能把played/completed当作确定物理位置，更不能强行用它选择自交分支**。映射不唯一、进度与位置不一致、明显跳变/反向、过期或gap继续按路线顺序并解释，不激进过滤身后点。复用既有collector，不新订阅定位/进度、不加轮询/外呼/提醒/G4、不改Room或原执行进度/讲解。

## 进度输入修复及最终复核

当前已现场读取4个生产文件与State回归，并逐项核对实际调用：

- `TripDetailFragment`在原`observeProgress` load/value/collect和原`syncAlongRoutePois`绑定中，实际调用`poiProgress/updatePoiProgress`，没有新collector。只接受同scope/version的既有arrived/completed活动ID；played不用于定位。通过实际displaySpots的stage与incoming legs构造有界摘要，未知/重复目标标不一致，异scope/version数据不复用。
- `AlongRouteTourProgress`最多128个passedLegSeqs，与整个view identity及version绑定；它是用户活动进度的一致性约束，不能生成坐标或可靠物理offset。
- `Geometry.order`仍先对无位置/粗略/过期/gap/多分支歧义回退；进度只在与唯一有效定位冲突时返回PROGRESS_CONFLICT/ROUTE_ORDER，保留列表且不显示伪前方米数。没有用手动完成强选自交分支或跳到完成leg。
- Controller只保存一个`AlongRouteTrustedProjection`，包括view、leg/segment、globalOffset、sampleElapsed、accuracy；没有coord或轨迹历史。只有唯一、新鲜、同view匹配才记入；30秒、hidden、view/context/revision变化清除，旧fix不重种历史。明显向后或超过保守前跳容差时PREVIOUS_CONFLICT回退，保持上次可信记录直到失效，不激进隐藏身后点。
- `updateTourProgress/updateLocation`只执行本地order/publish；没有HTTP、定位订阅/轮询、guide/trigger、route/fit/follow、条件写入或Room/schema新增。原Progress/Guide/Room保护文件再次匹配，未改。

因此Goal26/plan209–211的输入复用缺口已实际关闭；保守回退仍符合已批准口径，未伪造不确定活动进度的物理可靠性。此修复及先前4项/片段/聚合微改的当前评审范围未发现剩余P1/P2。

## 最后片段边界与聚合弹窗

已只读复核最后3模块及对应2测试，先前已签的4项缺陷和主动stop位置清理保持closed：

- `trustedSegments`在map匹配之前先检查points.size为2..4096，超限惰性List不会被遍历；匹配后消费真实rendered road occurrence，5段重复4096点仍只4段。对应超限段在合法段前的惰性get抛错回归已由实现代理先红后绿。
- `AlongRoutePoiViewIdentity`涵盖owner/binding/context/revision/geometry；`clusterMembers`和`selectClusterMember`只允许当前可见、当前scope及匹配view的成员。第二成员可选；不重查、不改变order/geometry。
- 两页原map.onPoiSelected均把完整group.ids送同一Dialog。Dialog捕获viewIdentity，按全部成员创建≥48dp列表按钮；scope/pref/version/context/revision/geometry改变或offline/hidden/expired时关闭旧popup，旧成员意图被拒绝。
- 没有新增地图实例、route.clear、fit/recenter/follow动作或定位订阅；实际Android SDK popup/触摸行为仍须设备证据。

上述最后微改未发现剩余P1/P2；“已有进度输入”是单独的契约遗漏，不重新打开先前4项已修代码缺陷。

## 最新主机与包核对

- `android-final-bound-cluster-standard/run.json`：265 tests/34 suites，failures/errors/skipped/staleXml均0，exit0，2026-11-06 11:27:20–11:28:36 UTC，76.368s。现场汇总xml-index：34 XML/265 tests，失败错误跳过0，非fresh0。
- `android-final-bound-cluster-green/run.json`：独立JVM283/283，failure/skipped0、exit0，24.176s。两组有重合，分别计数。
- 两组均实际使用controlled-7完整UI独立expected导出，G3 SHA `ecf54ca368aa27a8f10cf5ac078857b5c0dd3d409b6886fae275cb42089a58ee`；G2旧导出SHA继续保留。
- `android-source-delta.json`当前列出的28源码/测试文件已逐一现场计算SHA，不匹配0。
- `android-final-bound-cluster-apk/run.json`：assembleDebug exit0，55.721s。已只读核对workspace中实际APK，47,332,570 bytes、SHA `1c4b66bd44d63a5734a362f2b88272fd49a6b1b4c6bfa2403290ccd3c49785aa`，与Androidsource-delta记录匹配。签名/包身份/资源核验由根任务记录，本核查不代替它。

以上265/283与1c4包属于进度输入修复前的bound-cluster版本，保留为历史阶段证据，不作为新增进度源码的通过证明。设备边界不变，没有实际Android SDK画面、ADB安装、instrumentation、物理定位或Room磁盘验收。

最终进度/previous版本的新证据已读取并核对：

- `android-progress-previous-final-jvm/run.json`：290/290，failed/skipped0，exit0，23.812s。
- `android-progress-previous-final-standard/run.json`：272 tests/34 suites，failed/errors/skipped/stale0，exit0，79.127s；现场汇总xml-index为34 XML/272tests，全部fresh、失败错误跳过0。
- `android-progress-previous-final-apk/run.json`：assembleDebug exit0，58.080s。实际workspace APK47,332,570 bytes、SHA `f05fe3a8a18f216e7d8c35cc06808eee654af2b99db60edc0c8af6ef08624ec6`现场计算匹配android-source-delta。
- 最新28源码/测试hash逐一现场匹配，不匹配0；snapshot与包记录在`contract-final-progress-source.json`。同一controlled-7完整独立UI期望和旧G2跨端fixture继续使用；标准/JVM有重合，分别计数。

前期bound-cluster及location-clear等audit/运行/包哈希均保留各自范围，不拿旧XML或旧包证明本次末改。该进度修复的主机/源码证据已同步通过；整个Goal的实际Android SDK/设备验收仍须根任务对应真实证据，不能由本只读审查代替。

## 服务端coverage缓存修复的最后独立复核

当前server缓存key在真实geometry.digest后加入builder已有的有界、排序后的geometry.reasons/incompleteLegSeqs profile，避免旧FULL+NONE的缺leg2覆盖串到同真实digest的新单FULL leg；没有加入user/name/note/credential。Cached供应商失败理由仍保留，部分缓存不冒充complete，原60候选白名单、跨用户重排除、累计6/账号3真实槽均未改。

原test末仅增加合法DI用例，分别验证旧2legs的[2]/NO_GEOMETRY、新1leg的READY/[]/fresh-query、第三用户同profile缓存命中、旧profile再次查询仍PARTIAL/[2]；旧353与既有41G3断言保留。当前service SHA `ce6a46588461fddec64bc2dc5198063c517e38f0ad1d54be22ab3d5cadf75dbc`、test SHA `6e991ac3539ad3af83545c56952d9bdfe1fe86740c1efb45dd2a409556f140ac`已现场读取，与`server-coverage-green-1`一致。该微改独立peerreview通过，无剩余P1/P2；395/395、typecheck0为Web代理实际运行证据，本核查未重跑heavy套件。
