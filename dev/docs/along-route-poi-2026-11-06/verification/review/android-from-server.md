# Android G3 独立代码评审（服务端代理）

依据 G3 plan/contract、当前真实 G1/G2 工作树 before/android.json 的28路径（初次26，追加2个实际上下文/跨端回归类），以及相关未改动的 OwnedSnapshotCodec/TripCacheRepository/MapRouteGeometry/定位与进度边界进行只读评审。没有修改 Android 源码、执行 Gradle/JVM/ADB 或设备操作。本报告只评价代码及已执行证据；SDK编译不等于实际Android SDK、物理GPS/触摸/权限通过。

## 当前评审状态

以下四项发现、位置stop清理及随后超限/聚合微改均经服务端代理逐项只读复核，代码缺陷保持closed。最终目标文本核查发现的T5已有进度/上次projection输入遗漏随后也已最小范围实际接线、独立复核关闭，详见contract-final-from-server.md。最新进度/previous版本JVM290、标准272/34 suites、fail/error/skip/stale0已核对，当前28源码hash不匹配0，实际APK SHA f05fe3a8a18f216e7d8c35cc06808eee654af2b99db60edc0c8af6ef08624ec6匹配。当前代码/契约评审范围无剩余P1/P2；实际Android SDK/设备验收仍不由主机测试代替。

| 优先级 | 位置与具体条件 | 问题与修复要求 | 当前状态 |
|---|---|---|---|
| P2 | `map/AlongRoutePoiState.kt`，`AlongRoutePoiItem.from` 接受 server合法65–128字name | 原误用G1 RouteStop64字上限，合法沿途点查看/导航消失。展示现name/typecode128、summary256；加入确认提供1–64字名称输入，用户缩改owned名称降USER_TEXT并去identity。 | 已关闭：80字保留、显式短名、G1上限/来源回归及源码复核通过。 |
| P2 | `map/AlongRoutePoiController.kt`，原Store Entry为Deferred wire DTO | 原非法optional JsonElement/transport cause会留在Deferred。现缓存AlongRoutePoiBatch必要domain投影，丢optional数组/对象并使用安全无cause异常；内部Supervisor保护父scope。 | 已关闭：实际store无optional大JSON/原transport message/cause，源码复核通过。 |
| P1 | `planning/PlanningFragment.kt`，prepareGeometry内原提前更新ref回调 | 原全局ref早于G2几何发布且缺完整generation fence。现query只返回成功DTO；RouteGeometryRefresher只在原同quote纯合法替换时回调，pendingContext局部收集，全plan/geometryBase/generation/session门控后统一发布几何及ref；repo geometryContextPublisher绑定plan/gen。 | 已关闭：迟到旧plan/generation publisher不能推进新方案ref；改价不回调metadata，预算不重置。TripDetail同样per-refresh局部收集+snapshot门控。 |
| P2 | `map/AlongRoutePoiGeometry.kt`，原trustedSegments复用points匹配 | 原重复4096点第五片段匹配旧road而越过16384容量。现匹配后消费该真实rendered road occurrence，每road只能映射一次。 | 已关闭：5×4096 PARTIAL只4段、segment4 position拒绝，源码复核通过。 |

## 已核对的核心边界

- 规划页 controller 的owner包括服务/账号scope与session epoch，binding为当前prefId；现场页绑定实际selected versionId、alongRouteContext、displayLegs与offline。账号/服务epoch变化、暂停、销毁时关闭/取消旧controller并清POI层；迟到结果还需当前身份及generation/revision一致。
- `AlongRoutePoiStore` 为纯进程内存、可见消费者租赁的single-flight；分类、选中、位置变化调用本地order，不新增HTTP轮询或定位订阅。两页只将G2已有有效位置回调附给POI排序。失败/重试仍由服务端context累计预算保护，不在客户端创建满額budget。
- `AlongRoutePoiGeometry` 使用当前renderer认可的真实片段，线段米制进度；粗略/陈旧/缺口/自交/离路不可靠时退回路线顺序并解释。每个rendered road occurrence只映射一次，不复用已接受片段为容量外片段背书。
- `RouteMapHost.setAlongRoutePois` 与 `AmapViewWrapper.setPois/flushPois` 只操作独立poiItems/poiMarkers/poiGroups/poiIcons；不会执行map.clear、scene路线清理、fit、recenter或follow变更。CameraChangeFinish仅重算POI聚合；新增POI MarkerClick返回true，非POI返回false，保留原路标InfoWindow行为。实际AndroidSDK监听/覆盖物行为仍需设备验证。
- 规划页加入检查busy/uncertain/5途经上限/重复坐标；先选择插入位置及0–1440停留、用户确认后进入已有G2 RouteStopEditState与Editor。PointCandidate只携带name/coord/source/真实catalog id，新UUID stopId，明确应用整组一次条件更新，成功后沿原Repository确认/生成链路。库外无attractionId，真实owned要求当前catalog名称/GCJ02坐标/identity匹配。
- 现场/历史加入先读取并确认当前或新草稿，单点inbox只有scope/epoch/prefId/journeyId/最小PointCandidate/TTL；规划页消费再次核对scope/epoch/prefId与有效期。已保存执行版本与其他旅行不被直接修改。新草稿仍须用户补齐/确认端点和条件。
- `PlanningRepository` 使用外层context与原receipt独立字段；生成赋新引用、采用/撤销携旧contextId并赋实际返回的外层引用。比较不绑定after预览的沿途层。补拉引用与接受的几何在完整plan/generation门控后统一发布，旧publisher不能推进新方案引用。
- `TripRepository` 外层ref映射到内存TripSnapshot；displayLegs来自经过选择一致性校验的liveJourney，offline优先。TripCacheRepository.write通过既有OwnedSnapshotCodec落库，正常更新返回原在线snapshot，不因编码而丢内存ref。Owned schema/OwnLeg/OwnStop显式投影没有POI集合、context、供应商rating/tag/raw或几何。
- 新test已使用共享七站fixture，覆盖真实Gson→OwnedCodec大JSON哨兵、来源身份、单点加入/一次apply/新stopId、取消与scope失效；没有为POI创建Spot/PlannedActivity/自动讲解目标。原进度与自动讲解对象仍来自既有执行spots。

## 原件与证据

已读取 before/android.json 当前28路径，并实际对照 before中的 AmapViewWrapper、RouteStopEditorDialog、TripModels；未以HEAD替代未提交G1/G2基底。28个源码/测试哈希先存 `android-from-server-source.json`，最后显式位置stop的UI清理复核后另存 `android-from-server-source-final.json`，保留前一次review哈希。再次逐一核对 G2 source-delta.json 的16个 protectedUnchanged 文件，当前SHA256全部匹配，不匹配0，包含Room schema/迁移/进度/cache、LocationFixGate，以及server DB/receipt/保存业务。该结果只证明列出的保护文件未变，不代表运行时行为或全仓库完整性。

已读取修复前 `verification/android-standard-1/run.json`：2026-11-06 09:16:38–09:17:55 UTC，248 tests、32 suites、failures/errors/skipped/staleXml均0、exit0；deviceAccepted=false、instrumentationExecuted=false。后续本报告发现所需源码修复应使用新的标准/JVM证据，不沿用这个XML作为新源码通过。

本次修复的红证据 `android-review-red-2/run.json`：278 tests、5 failures、exit1；新的 `android-review-green/run.json`：2026-11-06 10:20:45–10:21:08 UTC，独立JVM281 tests/0 failures/0 skipped/exit0、23.247s，Android标准有重合，不相加。该轮实际消费根任务本次controlled-6安全Web cross-end.json，G3导出SHA `dfb9d3b69f492b5e3810f3407e9eac38f64409f6b7cbc7816d9e271888094fc4`；原G2导出SHA仍为 `a660ccae9f7659a20026d3b59c81f4621bdc5f8d912787e4b35c368b87817729`。新标准单测与实际APK编译/身份另由实现代理归档；本子任务没有运行这些工具。

随后 `android-standard-final/run.json` 实际263 tests/34 suites、failures/errors/skipped/staleXml均0、exit0，2026-11-06 10:25:04–10:26:19 UTC，75.256s。10:33:16 UTC PlanningFragment/TripDetailFragment又补了主动位置stop的本地POI位置清理，因此上述standard-final是此前版本证据，最新2个UI文件需新standard-location-clear-final验证，不能沿用该旧XML证明末改。

最后UI清理的代码已独立只读复核：关闭规划位置预览、现场preview且无tracking、stopTracking且无preview、showFallback时显式`poiController.updateLocation(null,elapsed)`，避免ForegroundLocationController.stop不emitUnavailable而无限保留旧AHEAD排序。已有guide/preview仍合法需要位置时不清，不新增订阅/轮询/HTTP，不改路线/相机/follow。Foreground.visible(true)会先expireIfNeeded并发布Unavailable，所以长时间后台返回的过期fix也先清。未发现最后此微改的P1/P2，设备范围保持未验。

最新对应末改的 `android-standard-location-clear-final/run.json` 已核对：2026-11-06 10:38:07–10:39:24 UTC、76.704s、263 tests/34 suites、failures/errors/skipped/staleXml均0、exit0；其xml-index也逐项汇总34个XML/263 tests/失败错误跳过0/非fresh0。仍实际使用同一G2和G3安全导出hash，deviceAccepted=false、instrumentationExecuted=false。`android-from-server-source-final.json` 当前28路径hash再次现场比对，不匹配0。本次最终独立评审与自动验证记录已同步，标准与JVM有重合，分别计数。

之后新增超4096惰性片段匹配前拒绝、聚合popup view identity及第二成员选择门控，最后3模块/2测试也已只读复核。对应最终`android-final-bound-cluster-green`为283 JVM；`android-final-bound-cluster-standard`为265/34、所有XMLfresh且fail/error/skip/stale0；`android-final-bound-cluster-apk`assemble exit0，实际APK47,332,570 bytes/SHA1c4b66bd44d63a5734a362f2b88272fd49a6b1b4c6bfa2403290ccd3c49785aa已现场核对。Rootcontrolled-7导出及独立完整UI expected作为这轮跨端输入，旧G2fixture保留。最新28hash另存`android-from-server-source-bound-cluster.json`，保留前期audit文件作为其当时源码记录；更早263/281等运行不当作最后3模块的通过证据。

最后补齐已有行程进度及上一次可信投影后，新的`android-progress-previous-final-jvm`290/290、`android-progress-previous-final-standard`272/34全fresh无失败错误跳过、以及`android-progress-previous-final-apk`exit0均已只读核对。实际新包SHA f05fe3a8a18f216e7d8c35cc06808eee654af2b99db60edc0c8af6ef08624ec6，当前28源hash及包记录在`contract-final-progress-source.json`。上述旧1c4/265/283包/测试/audit保留历史范围，不替代最后4模块/State测试的最新证据；进度输入P2关闭，未新增定位/collector/轮询/提醒、未将manual进度作物理定位、未改保护的Progress/Guide/Room。

## 服务端缓存白名单微改的独立复核

根任务授权Web代理修复后，服务端代理进行了独立只读评审，现场计算最终源码SHA：

- `along-route-service.ts`：`60ba705fdc33fe706f28e1837c52360bdc4704ca12705f6195d42e0911d55d8b`。
- `along-route-pois.test.mjs`：`ad5f1422218c75af4bc93222344efd69203915aeffe53c1ae2cd0f9980555a72`。

与 `server-cache-green-2/run.json` 的sourceFiles一致。projectCandidate显式枚举必要DTO键，coord仅lat/lng，amap剥除attractionId，rating/summary有界；正常cache/local/fallback候选入口全部投影。原全60候选数量语义和旧断言恢复，新增2.1MB合成raw/嵌套coord.raw/address/tel/context哨兵直接检查真实cache候选白名单。该微改未发现剩余P1/P2，独立peerreview通过。

394/394、failure/cancel/skip0、typecheckExit0是Web代理实际执行的 `server-cache-green-2/run.json` 证据；本评审没有重跑heavy runner。四组浏览器13/19/23/真实SDK8的本次实际执行另见 `browser/regression-report.md`，其Web SDK/合成位置范围不能替代Android设备验收。
