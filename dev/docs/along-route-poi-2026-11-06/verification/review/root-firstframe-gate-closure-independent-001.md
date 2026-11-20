# Root firstframe gate：冻结实现独立复核

本次 GPT-6.1 Sol 只读审查当前冻结的8个变更路径、9个phase路径（含未改AmapViewWrapper）及关联调用，未源改、构建、设备/SDK操作、调用目标方法或外部写入。只新增本报告，旧09 runtime/诊断/设计报告保留。当前是候选源码，不是已安装09包；没有把候选observer/gate的对象或主机scope混称为旧09运行对象。

**结论：两个原设计P2的主要逻辑已实现，但发现一个新增可操作P2，当前实现不宜据本报告视为完全闭环。** 标准314/37 fresh与JVM332通过是真实归档主机范围；不能覆盖下面未测试的同步SDK回退状态，更不能证明native首帧根因已关闭。

## [P2] 初始化期间同步SDK失败会被成功返回覆盖

位置：`RouteMapHost.kt:96–101` 和 `RootFirstFrameGate.kt:52–53`；冻结SHA分别为 `8f85f18dd17ba96786641b9cec4b9c1f71217f3407d49206c4e360f1fcc80e1e` / `84b8fcb769a50c3573b74c47265d3d239f3263f30ce7b8a90686cc28c0caf56f`。

真实可达顺序：

1. gate.evaluate将state置INITIALIZING并调用attachOnline。
2. attachOnline在wrapper.init成功之后调用wrapper.onResume（96行）。
3. 既有AmapViewWrapper.onResume的SDK `mapView.onResume()` 或flush同步异常时，其内部catch调用fail并返回Unit（wrapper 275–280行）。Host状态回调在86行调用firstFrame.sdkFailed，state变FAILED，随后showSchematic销毁/清online。
4. attachOnline没有再检查 `online===wrapper` / wrapper仍available，而在101行返回true。
5. gate.evaluate的53行把该true无条件写成INITIALIZED，覆盖刚收到的FAILED。此时online已null，attempted仍true；正常request不再初始化，显式retry也只处理FAILED（43行），因此用户重试按钮不能恢复SDK，永久停示意。

这不是“候选SDK没loaded”的native推测，而是源码内同步错误回调与状态赋值的确定控制流。已有第15项测试是在initialize返回成功之后另行sdkFailed，未覆盖“initialize内部sdkFailed、然后返回true”的情况。

最小修复要求：gate完成initialize后仅在该次初始化仍处于INITIALIZING、请求/owner/current代次未变且未被FAILED/DESTROYED/cancel取代时接受成功；初始化期间的失败/销毁/失效不能被返回值覆盖。Host返回成功前还应重新确认online为该wrapper、wrapper仍available且当前owner/生命周期仍有效，不能把已同步回退的SDK视为成功。

有意义的定向断言：initializer内部先触发实际失败通知并移除online，再模拟其外层仍返回true；预期gate保持FAILED，latched root不丢，普通request不自动重建，明确retry只再创建一次并可成功。另验证初始化期间destroy/cancel/current变化不会被写回INITIALIZED。产品作者修复并更新相应回归后再决定candidate构建；本审查不改源或写镜像测试。

## 原两个设计条件已核实的实现

MainActivity在super.onCreate之后、inflate/setContentView之前建立RootWindowFrameObserver并start（27行）。observer绑定其Window和decor，attach时注册native事件，detach注销并newRoot。RootFrameLatch的真实frame证据独立于地图consent/focus/隐藏状态；subscribe立即返回当前state，所以frame先到focus后到、hidden时frame到和late host订阅idle已绘root均不会丢掉唯一事件。SDK gate只在当前、attach/foreground/shown/focus与frame evidence全部满足后尝试一次。

API29+hardware走guarded Api29.register/unregisterFrameCommitCallback，回调post到Main后检查closed、同decor、attached与generation；API24–28hardware走同Window frame metrics、有效TOTAL_DURATION。两分支分别记录RENDERER_COMMIT / WINDOW_RENDERED，不使用LAYOUT/UI_POST/SDK_LOADED满足根屏障；不把renderer commit称作present/WM HAS_DRAWN，也不把API24 rendered称compositor commit。

decor无硬件加速或native监听注册失败时显式UNSUPPORTED，Host报告基础界面不能确认、SDK未接入，保留schematic。这个状态不是SDK成功，更不能关闭API24实际SDK/G3目标；实际no-HWUI支持限制仍需诚实记录。API29方法隔离在受版本guard的helper内，未改min/dependency；本次没有API24 native执行声明。

## 监听器、代次和窗口范围

observer的native监听器在有效真实事件后注销，detach/close也注销；queued API29回调重查decor/generation，旧代次不能complete新Root。API24事件检查reported Window reference identity且指定Main Handler，必要metric在callback中读取，不延后读复用FrameMetrics对象。Main onDestroy关闭observer；host在detach/destroy移除latch subscription，reattach可重新订阅。

RootMapHost通过ContextWrapper有界向上查当前RootFrameOwner；没有owner时UNSUPPORTED。host gate的激活闭包再次校验current/consent/resumed/attached/shown/focus。frame回调、focus、resume和config可能各触发evaluate，但attempted在实际调用前占位，避免重复初始化。这里的初始化后状态保护缺口是上面的P2，不能因先占位正确而忽略它。

这些是有限UI事件监听，没有新定位、progress collector、timer轮询、人工draw/invalidate/finishDrawing或全局debug。一次root真实帧证据仍不是native首帧修复结果；后续新candidate需要具体新包身份和同窗口反例验证。

## 地图和G2/G3状态保持

Host在等待期间先保留/建立schematic，实际attachOnline成功前不移除它；随后只替换该host的child，不销毁主Activity或另建地图宿主。route/legs、POI/选中项、candidate/pickMode、layers、map-only saved state、highlight、fresh fix与follow/recenter意图均由Host内存保存并在SDK激活时重放。POI更新仍只setPois，未产生fit；DeferredMapRefit按OR保留true，consume一次，显式fit在SDK未接入时成为pending请求。

fix激活时经freshFix检查，legacy current限30秒；clear/pause/scope变更清相应当前状态。pending saved SDK bundle复制并在等待状态的saveMapState保留，没有扩展Room/Preference或供应商持久化。SDK失败仍回示意且不自动重建，显式按钮传retry=true走同latched root；上面同步错误覆盖P2正是该重试承诺尚未闭环的一支。

原AmapViewWrapper完整SHA未改，仍保留原MapLoadGate、几何渲染、分类/聚合、位置/候选层和初始viewport规则。没有新route/POI HTTP、几何repair预算重置、重新生成/保存或旧context复活；原proof/版本/账号和音频/进度能力未扩大。

非阻断scope观察：Planning主要初始化366行及enable入口已调用configurePlanningMap，绑定当前repository/session/map identity；但390行仍保留直接 `planningMap.configure(consent,savedState)` 的默认owner/current路径。正常loggedIn前置通常已使mapConfigured=true，未据此报告新P1；建议产品作者统一此残留调用，以免后续路径变化借默认“host/current=true”绕过实际身份。

## 测试与证据实际范围

静读15项新增gate/latch/refit行为断言，包含frame前0创建、focus前后的latch、hidden、late configure、wrong owner/cancel、非真实signal拒绝、API24区别、software unsupported、旧decor、detach/destroy、初始化抛异常、OR refit、移除subscriber和迟到SDK failure显式retry。测试进入标准与独立JVM runner；JVM只编译纯gate而不执行Android Window native observer，标准编译真实host/observer，不能据测试总数声称framework callback或SDK Surface已实测。

只读run记录：原eager语义的可编译behavior control为332/9fail、exit1；恢复真实源码firstframe-green-3为332/0fail/0skip、exit0；标准firstframe-standard-green-3为314/37 suites、fail/error/skip/stale0、exit0。两Android范围重合不相加，失败/旧scope保留。它们没有覆盖本报告初始化内同步sdkFailed返回true这支，也没有candidate APK native结果。

## 哈希、原件与完成边界

本轮起始实际重算android-firstframe-source-audit：9/9路径SHA/bytes匹配，8changed/1未改；16/16 protected匹配。phase manifest引用6份已有原件，6/6 hash匹配；新增3路径按不存在状态登记。Main authoritative before的真实4818字节原件SHA仍为 `ea5dc0634bd3ac1c048cb6a50ac5f80799ac9ade8d24c78d3a24811e27307cf0`，与前次独立entry/firstdraw读取的未改Main一致；这份来源链支持真实pre-G3原件补登记，没有以旧HEAD覆盖实际G1/G2。

起始主要末稿SHA：Main `27f6bb808ff3b49233c8233e91940240f3a1856d63b182f014bc83c42ae8f079`；Host见P2；Gate见P2；Observer `75219387fdcab8f23208005f5362e704867513bb3b20165c068d6c9897e3c1ff`；Planning `76b1262cfe3bed56c28c4f2e03619429300ce6f075cacafe33c6d8bea1ecb8a4`；Trip `ece5e6a558a0304ba92cc1bb6ce86b9d24bb8535574d4db5a7cf6b1bc05ca542`；test `8a6924b8daabe64d8973b25a18d46c490f220c2600c0e5fb4a430a727177958e`；runner `880d412f4bbfa5f2a457029a0570737124ee0ad519fd4c46d61214c23a05768b`。

报告收尾时作者已在修订test：其当前SHA为 `5313b18e7f057200f72de36fdc4f16900b409b8749931fb3c715ab3a0ae6dee4`，故收尾只有8/9路径仍匹配原audit。Host/Gate等生产内容此时仍上述SHA，本报告P2绑定该未修控制流。没有把新test内容算作旧332/314归档运行覆盖，也不把该9路径集合继续称作审查全程冻结。后续产品修复/新test须另有新哈希、红绿与复核。

审查中只读时钟返回2026-11-07 01:56:11 UTC，不称完整起止。当前nativeRootCauseClosed=false/newDevicePayloadInstalled=false为诚实范围；本报告不执行build或提前宣布firstdraw/Goal完成。
