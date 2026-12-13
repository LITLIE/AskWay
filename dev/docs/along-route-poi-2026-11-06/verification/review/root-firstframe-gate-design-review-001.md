# Root firstframe gate：独立设计审查

本次 GPT-6.1 Sol 只读评估producer给出的候选设计，没有生产代码实现供本轮验收；未源改、构建、设备操作、global debug或外部写入。当前SDK Surface pending假设及原09 native首帧失败仍未由候选新APK反例闭环，不能提前称修复/Goal完成。新增本报告，既有诊断保留。

**结论：API29+硬件VTO commit、API24+ Window frame metrics加自然focus的分层设计在API可用性和窗口归属上可成立；必须补两个P2级设计闭环条件，才能避免永久示意或永久等下一帧。** 这些是候选设计条件，不是声称当前生产已有相同代码缺陷。

## API与证据语义

本轮实际只读本机现有SDK `platforms/android-34/data/api-versions.xml`：FrameMetrics、TOTAL_DURATION/FIRST_DRAW_FRAME、Window add/remove OnFrameMetricsAvailableListener自API24存在；VTO register/unregisterFrameCommitCallback自29；add/removeOnWindowFocusChangeListener自18。没有安装或下载source包；本地android-34 Window/VTO/FrameMetrics源码文件不存在，不据API索引假装已检查framework内部实现。

API29 hardware commit callback观察renderer完成并提交该frame，不能把它直接命名为显示器present或WM已HAS_DRAWN。API24–28 metrics观察同Window的renderer frame，TOTAL_DURATION必须是有效值；该证据只能标rendered-frame，不能叫compositor commit。自然windowFocus=true增加业务app窗口已获焦点的佐证，仍应由native实验确认starting窗口移除和主UI可用。

FrameMetrics的callback参数带Window，可用reference identity验证事件来源确为captured Activity.Window；registerFrameCommitCallback则绑定captured decor/root的alive VTO。producer应在post回Main后的实际消费时再核对当前Activity.Window、decor/root身份、attach generation、owner/session/view/current，不能只信callback已闭包捕获某个window。frame metrics读必要scalar或复制后再post；不要将可能复用的FrameMetrics对象留待另一次callback后才读取。

## [P2设计条件] 已绘窗口和事件丢失不能永久等待

这两个API都只通知注册之后的未来frame，不回放已经绘制的frame。如果gate只在某次map.configure或后入TripDetail时注册，而该根Window已经drawn且随后idle，可能没有下一帧事件。另一个可达顺序是：真实frame事件先到，但此刻focus/resumed/consent暂不满足；若因此直接丢弃该唯一事件，恢复focus之后同样可能永远等下一帧。

需要明确持久于**同一window/decor attach代次**的短期帧证据：在该Window首次帧之前早注册；自然frame到达后先记录COMMITTED或RENDERED，而将SDK启动资格current/focus/visibility/resumed/consent独立评估。frame早于focus和focus早于frame都应最终只初始化一次。已经记录ready时，后入host/configure/resume/focus不等待新frame即可检查并启动。detach/destroy/替换Window或root才使对应证据失效，不能以其它旧Window的ready初始化新Window。

如果候选坚持“全部条件在frame callback那一瞬同时true才记录”，或没有already-ready查询/早期window监听，以上永久等待仍是未闭环设计P2。不能用onLayout/onDraw/post或人为invalidate补出一个所谓committed证据；post只能转发已经发生的真实事件。

## [P2设计条件/明确限制] 无硬件帧不能承诺metrics fallback

FrameMetrics是renderer/HWUI帧观察，不能因API24方法存在就承诺真正software/no-HWUI路径会提供事件。API29+的commit callback同样依硬件渲染。producer的“无hardcommit fallback”必须区分“低API但仍有硬件renderer”与“根Window无硬件帧观察来源”，不能把后者静默当作可以成功等待metrics。

若无可用frame事件而按安全策略永久保留schematic，这应明确为unsupported/未验证的SDK范围和可理解的局部失败状态；不能把永远示意称作API24实际SDK/G3目标通过，也不能代替原SDK多成员/路线/导航要求。如果设计承诺所有API24+、包括software窗口均恢复原SDK能力，则该承诺当前无证据，属于尚需解决的P2可用性缺口。

当前09已观察HWUI initialized/enabled，故该software限制不是已证明的09失败根因；但候选不能通过修09而静默减少原min24支持范围。API24真实硬件路径需单独native验证；本轮不调用未guard的29方法、不更改min/依赖或强行换renderer。

## Focus + rendered是否破除当前循环

候选先保留可绘root和原SimpleMapView，证据前完全不构造/attach SDK MapView，这能从初始root draw-report集合中排除SDK child。若当前outstanding=1确来自其未完成surface redraw callback，普通root可先完成自然帧并取得focus，再attach SDK，具有合理因果依据。

它不保证任何Window一定获得focus或完成render，也不解决其它root/Surface/renderer的等待；focus=false时不应初始化SDK，但不能销毁可用普通UI。Focus条件本身不是一个触发绘制的动作。不得在仍含SDK Surface的根上等待focus/render而声称已切断循环；必须先由候选的初始布局证明SDKchild尚未引入。

目前没有候选新native APK的证据：root HAS_DRAWN、自然focus、随后单次SDK接入和GL callback是否结束须新采集。若无SDKchild的初始root仍DRAW_PENDING，或frame证据发生后SDK接入仍留下相同starting窗，该实验反驳或不足以支持当前假设，不能继续叠加渲染模式补丁。

## 生命周期、事件归属与单次初始化

建议producer在实现前明确一个window证据状态与一个host attachment请求状态，分别表达：窗口帧是否发生；SDK是否已请求/初始化。当前owner/session/attached/shown/resumed/consent/focus仅决定激活，不应抹掉属于同RootWindow的真实帧历史。

- metrics listener必须从注册的同Window移除，VTO commit callback从对应alive observer取消；focus listener从对应observer移除。Window/observer代次替换、detach/destroy、已启动或终止请求后都应有明确释放路径，不能留下强引用旧Activity/host的listener。
- 使用已有Main Handler dispatch必要scalar，不创建常驻采样线程，不保留任意FrameMetrics历史或新增timer轮询。一个UI frame/focus gate不等于定位订阅；不得新增G2 location/progress collector或SDK多实例。
- frame callback、focus callback、resume和configure可能各触发同一检查，single initialize必须原子地先占本host代次的初始化状态，避免两事件并发/重入构造两个MapView。旧scope异步dispatch不能清或启动新scope请求。
- hidden/paused未启动请求可以留在当前owner短期内；恢复时利用已有frame证据重新检查。新host/window不借旧证据。已初始化SDK仍走原onPause/onResume/onDestroy，不因焦点短暂丢失重新configure。
- 根窗口已经drawn但无可用历史证据时必须有诚实的未验证/不可激活结果，不能默认true，也不能默默无限loading而在验收里算通过。

## G2/G3状态保持与coalesce规则

现有RouteMapHost是稳定host，SDK attachment延期只改变它首次online child接入时机。config latest coalesce应保留当前route/legs/revision、POI/选择、candidate/pickMode、layers、地图保存状态、fresh fix、follow意图和highlight；业务状态、签名、生成/保存、geometry repair、6/3预算不新增或重置。

需要特别明确非普通“last value wins”的字段：现有wrapper `setRoute:160` 用 `fitRequested = fitRequested || refit`，显式overview/refit是单次请求，后续route update的false不能擦掉此前true；POI/category/position本身不得制造fit。map-only saved bundle的后续“未提供null”不能无意擦掉先前待恢复bundle；highlight在最新geometry不存在时应拒旧定位，正常用户选择/取消要保持语义。fresh fix在激活时重查质量/期限，不重放过期位置。

delay期间地点选择和保存编辑仍可用，地图隐私/系统权限仍按需，跟随默认和用户手势退出规则保持。UI不得暴露实现细节为用户决策；沿途DTO/context/token和新gate元数据只在内存，不进Preference/版本/Room/localStorage/日志，不变原证书/applicationId/版本和SDK依赖。

## 实施前需要的有意义测试

| 场景 | 必须观察的结果 |
| --- | --- |
| 真实frame发生在focus前，focus后来true | 记录frame证据不丢，焦点到达后初始化1次；不等第三事件 |
| focus先true、frame后到 | frame前SDK创建0；frame后单次1 |
| configure在窗口已记录frame且idle之后 | 不依赖下一帧即可处理请求；仍检查当前host/session/lifecycle |
| 暂停/隐藏/换scope/换Window/detach后旧事件post | 新请求不被旧event启动或清空；listener释放、无旧Activity保留 |
| config重复和frame/focus/reentrant事件同时到 | 同hostSDK构造1；最新route/POI/layers/保存状态生效 |
| pending true refit后最新route refit=false | 保留一次明确fit，POI更新仍fit0；相机/跟随不被无关状态重放改变 |
| API24有效硬件metrics、无效TOTAL_DURATION、其它Window事件 | 仅同Window有效事件可用于RENDERED_FOCUSED；不标COMMITTED；未guard API29调用为0 |
| 真正没有可用HWUI/commit/metrics事件 | 明确limitation、普通UI可用、未称实际SDK通过；不无限loading冒充成功 |
| 新native单变量旧/候选对照 | 初始候选SDKchild0、root自然draw/WM/focus闭环，再SDKchild1；最终真实SDK绘制/多成员等仍需通过 |

纯JVM callback替身只能证明调度和资源生命周期，不能证明framework Surface callback/root firstdraw已恢复。native候选包必须保留旧09诊断反例、实际包/源/签名身份，遵守新payload授权，不操作hostTab/global debug或人工finishDrawing来制造结果。

## 审查绑定及最终边界

当前生产尚未加入此候选gate；RouteMapHost SHA `95697fad00a33bdd57741d2100adfa27ae234e4fc78f651b48f58845846e4953`、AmapViewWrapper `7abc6829d21b90e023e13ba3255fff9750a36d4d49adee68dca7c5818f42d73e`、PlanningFragment `aaee0bb38bcc177aa15d9ee33a2c98f87da22bb5eda7808a2bd0bdac3617ff24` 本轮读取/收尾未变。只读时钟返回2026-11-07 01:26:34 UTC，不称完整起止。

本报告只审设计API/语义/时序，没有承诺新的APK修复或native通过。SDK Surface假设及两个设计条件未补完整实证之前，不能先完成Goal；API24永久schematic要明确限制，不能替代SDK G3目标。
