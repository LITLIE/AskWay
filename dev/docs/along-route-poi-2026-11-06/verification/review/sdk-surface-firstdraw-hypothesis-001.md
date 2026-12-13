# SDK Surface 与首帧：因果假设及候选接线评估

本次 GPT-6.1 Sol 独立只读评估采用 systematic-debugging 的“先定位组件边界、再单一变量验证”方法。没有修改产品、执行构建、签名新包、操作设备/宿主窗口、调用目标方法或强制绘制，也未启用global debug。09a83安装及新runtime身份由root/sole operator核验；本审查仅使用root转交的公开脱敏元数据和当前源码。新增本报告，既有entry/firstdraw报告保留。

**判断：SDK Surface firstdraw等待假设现在获得明显更强支持；当前接线确实可在根窗口首帧提交前引入SDK Surface child。尚未完成“那一个pending draw-report就是此SDK的redraw completion”因果绑定，不能据假设直接改码或宣称产品根因已确定。** 新APK修复范围与具体载荷授权由root另行决定，本报告不是修改/构建许可。

## 已证事实与仍缺的因果连接

root提供的新09、同display3状态：APPLICATION_STARTING SplashScreen/AskWay system窗口HAS_DRAWN且shown；Main app窗口DRAW_PENDING、hasSurface=true、shown=false；Main RESUMED、binding/布局可见且attached、renderer初始化/enabled、main空闲；ViewRoot drawsNeededToReport=1、reportNextDraw=false。完整两个pre-draw listener类别为SurfaceView synthetic lambda和Editor PositionListener；10秒自然traversals/draw/reportDrawFinished/pendingDrawFinished/WindowSession.finishDrawing观察为0。

这些事实把调查从“Activity没有创建/布局未attach/主线程正同步卡住”进一步收窄到首帧完成链。drawsNeededToReport=1与没有新traversal、main空闲相容于一个已登记的异步draw-report等待completion；SDK运行时确有SurfaceView参与者。但listener类别存在不证明其返回false，也不能只由drawsNeeded=1推断哪个child持有未完成callback。

10秒观察的0只证明该观察窗口内没有捕获相应事件；若观察器晚于最初的draw注册，它不证明初始化时从未draw/从未请求redraw。必须区分“已注册并等待一个异步completion”和“自然pre-draw不断取消且重排traversal”两种路径。后一种通常需要自然取消/调度结果证据；当前没有这样的返回值或反复traversal证据。

sole operator正在只读SurfaceView/GLThread pending状态。本报告等待以下最小因果连接：具体SDK Surface child属于当前app root/window；其未完成redraw-request/completion计数或状态与ViewRoot outstanding 1相符；自然callback是否已登记、未调用/未完成；GL thread处于waiting-for-surface、paused、render-request或实际draw-completion哪一种类别。不可人工invoke callback或目标draw方法来制造“已完成”。

## 当前源码确有首帧前SDK接入窗口

当前app主源码没有 `CommonMapView` / `enableOnline` 符号；实际对应入口为 `RouteMapHost.configure` → `AmapViewWrapper.init`。若后续runtime使用不同类名，须先映射到已核验09的实际dex/source，不能改一个当前不存在的模块。

Planning `onResume:194–196` 先ensureSession；ensureSession调用render。已有登录且地图consent为true时，render `:365–366` 可以在首次root frame提交之前直接configure。调用顺序如下：

1. MainActivity inflate/setContentView并同步创建/恢复Planning root；没有已提交根frame屏障。
2. RouteMapHost.configure `:45–58` 清除旧child/示意层，add在线wrapper。
3. AmapViewWrapper.init `:67–75` privacy设置 → SDK MapView构造 → addView → SDK onCreate → getMap。
4. host已有resumed则 `:74` 立即SDK onResume；Planning外层onResume随后也调用host.onResume，wrapper内 `:272–279` 调SDK onResume并启动局部gate。

这些都是root首个frame提交前可达的同步接线；目前没有先让根普通业务布局/示意child完成一帧，再接入SDK Surface的保障。TripDetail.initialize/setupMap也同样configure SDK，再继续controls/progress与mapResume，但本次starting窗口场景具体在哪个页面须以新09元数据绑定。

MapLoadGate不是根firstdraw gate；其READY/measure/resume仅控制scene flush，不能代替根frame已提交。即使ViewRoot outstanding来自SDK子Surface，不能靠等MapLoaded去完成初始业务帧：这可能把等待再次绕回同一SDK第一帧。

## 候选设计：仅在假设验证后评估实施

“先绘root及原schematic，首次root committed frame之后才单次初始化/attach已有SDK”是合理的单一变量接线候选；它应作为SDK接入时机调整，而非换SDK/硬改渲染模式/重写地图。它是否消除现象必须通过真实native反例与后续回归验证，当前不声称已修复。

候选必须满足以下约束：

- 初始root/RouteMapHost始终有可绘的既有SimpleMapView或业务布局，不能先removeAllViews再等待SDK；等待条件是该根窗口真实已提交一帧，不是onLayout、onPreDraw发生、post执行或SDK loaded。
- commit等待应可取消并绑定当前view/host generation、session/scope、resumed/visible及consent；detach/destroy/换账号/新host拒绝迟到初始化。hidden时保留需要在线地图的短期请求，恢复可见再单次处理，不开启timer轮询。
- 一次有效host只启动一次SDK attachment；category、POI、位置、route geometry变化仍在原host/SDK对象内更新，不重建地图、不重新fit。初始接入允许按现有初始viewport规则处理，但不能把POI更新变成fit或相机跟随切换。
- delay期间保留原layers/satellite/traffic、map-only saved state、最新spots/legs/geometry revision、candidate/POI选择和follow请求；激活时重放最新有效状态，不使用过期fix或旧scope候选。保持G2按需权限/隐私同意，不能为了绘制新增定位订阅或替用户同意。
- 所有路线/沿途状态继续原内存适配；没有新增HTTP、生成/保存、预算refund、geometry repair重置、Room字段或provider落盘。主route deadline与独立POI6/3不变；延期初始化不能阻止保存/编辑基本UI。
- callback API必须兼容min24。API29+硬件加速的frame-commit观察能力可以作为候选，但必须SDK版本/硬件能力guard；API24的onDraw+post不等于“真实committed frame”，不能用旧API替代语义而又声称保证同一条件。较低API如何定义安全退化需明确，不增加dependency或更改minSdk。
- 如果真实root始终无法提交第一帧，保持示意/普通UI与可见失败说明，不死锁等待SDK，不用global debug/invalidate强绘。若示意路径也无法首帧，假设被反驳，应先找上游窗口/renderer问题。

这不是已获准的实现清单。root应先基于pending callback绑定结果决定最小修复范围和验收口径，再由产品作者实施、构建具体可审新包；09a83的安装批准不能自动涵盖未来新payload。

## 有意义的行为回归与真实native反例

若root决定实现候选，测试应覆盖可观察行为，不写源码顺序镜像：

| 层次 | 必测行为 | 能证明/不能证明 |
| --- | --- | --- |
| 真正新增的schedule/attachment控制器 | 未commit时SDK创建0、业务/示意可绘；有效commit后SDK创建1；重复commit不重复；pause/scope/destroy/new generation迟到取消 | 可证明产品调度契约；fake frame不能证明系统native问题解决 |
| 状态保持 | delay期间更新route/revision/layers/候选/POI/follow，激活只用最新有效状态；位置仍G2一个订阅、权限仍按需；保存/proof/预算不受影响 | 可证明未退化地图接线与业务；不能以对象计数代替真实Surface完成 |
| API24兼容 | guarded API、无新SDK/min/依赖；旧系统与无硬件commit回调的退化行为可用 | 防API崩溃；不能把post称作frame commit |
| 实际native单变量对照 | 旧即时SDK接入保留DRAW_PENDING/outstanding状态；候选先schematic的根窗口先HAS_DRAWN/业务UI可见且focused，再单次接入同SDK | 才能支持该时机调整解除starting等待；必须新包身份/相同流程/范围配对 |
| Native反例 | 没有SDK Surface的业务根仍DRAW_PENDING；或候选已经根commit后仍同样停starting；或outstanding 1属于其它Surface | 反驳当前假设，不得继续在SDK模式上叠加补丁 |
| SDK接入后实际G3 | loaded/GL/真实地图Polyline、POI四类、多成员互选、category窗口对象/fit稳定、生命周期/离线/字段白名单 | UI能先显示不等于SDK/A5全部通过；SDK若仍不ready须保留未达 |

不得为native对照直接清用户Room/偏好、改系统display、强行调用redraw completion、换SDK或伪造HAS_DRAWN。只在root批准的具体测试/载荷和sole operator正常目标范围采集新数据；主机JVM/标准tests passing不能关闭native首帧项。

## 当前报告边界与内容绑定

当前未确认产品P1/P2因果，未源改/构建/新签名/新设备动作。已核实当前SDK接入早于rootcommit的源码风险窗口，候选为条件性设计审查，非已根治声明。

关键源码SHA与前一首帧报告相同：PlanningFragment `aaee0bb38bcc177aa15d9ee33a2c98f87da22bb5eda7808a2bd0bdac3617ff24`；RouteMapHost `95697fad00a33bdd57741d2100adfa27ae234e4fc78f651b48f58845846e4953`；AmapViewWrapper `7abc6829d21b90e023e13ba3255fff9750a36d4d49adee68dca7c5818f42d73e`；MapLoadGate `6c8cb9507928269fab49d490db42792030b1cf2b62ec83191d3398f89af83de1`。本次开始/收尾实际重算保持一致。

审查中只读时钟返回2026-11-07 01:11:05 UTC，不声称完整起止时间。Goal当前active，首帧和剩余设备验收没有因为本次候选评估而完成。
