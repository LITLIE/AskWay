请在当前 AskWay G1–G3 成果上完成第四阶段 G4：AUTO/MIXED 可解释途经点推荐及显式预览—采用—撤销—保存闭环，和 Android 现场页前台沿途轻提醒。按指南 T0–T7 持续推进至 G4 验收与交付完成；本 Goal 不扩展到 G5 全局字号和视觉改造。

先阅读：

1. D:\AAA大三上\软件工程\问途立项\dev\docs\superpowers\plans\2026-11-09-askway-g4-plan.md
2. 同目录 2026-11-09-askway-g4-readiness.json、2026-11-05-askway-upgrade-original.md、2026-11-05-askway-next-upgrade.md。
3. dev/docs/route-stops-2026-11-05/contract.md、dev/docs/free-points-location-2026-11-06/contract.md，以及 dev/docs/along-route-poi-2026-11-06/contract.md、REPORT.md、acceptance.md、delivery/summary.json、delivery/source-delta.json、verification/final-g3-delivery-audit-001/audit-report.md。
4. dev/README.md、CONTRIBUTING.md、现有构建/验证脚本与实际相关源码。

工作区 D:\AAA大三上\软件工程；Git 根为其下 问途立项；工程在 dev。2026-11-09 只读核查分支 feat/mobile-ui-0.4.1、HEAD fa29d3f6969dee739b122a0e6f45a87a3f1dc061，G1/G2/G3 成果均包含未提交工作区修改。G3 88 个清单文件、16 个受保护文件、9 个包绑定源码 SHA 全匹配；9/16 与主清单有重叠，分别记录。G3 交付 APK 47,365,338 字节，SHA fd955dbe08acc5e214f26837641508591025b9add3bcf4accd94daabbbc25a69。

G3 summary 最终 goalComplete=true、goalStatus=complete、goalCompletion.toolConfirmed=true；旧报告“active/待标记”是历史描述，不能因此重做 G3。G3 归档回归为 server406/rules72/Web288/Android标准317（37 fresh suites）/独立JVM335，两 Android 套件重叠分别计数。本次规划没有新跑这些测试；执行开头重新跑基线，最后以不低于 406/72/288/317/335 为回归地板。

G3 合成七站12、真实v5七站16，真实6请求/最多3在途、5成功1超时、PARTIAL覆盖。已有 MuMu Android12/实际SDK/加入保存/Room/生产冷恢复/原V1恢复证据；物理手机/GPS未执行。Web官方SDK的route/POI/location为受控数据和软件WebGL。保留证据范围，不能混作实地GPS；旧G2待同步记录不自动改通过，也不新增为本G4完成前置。

按 T0 冻结当前真实成果、记录最新差异，保存仅 G4 将改文件的完整原件与新增路径清单。禁止从旧 HEAD 覆盖、reset/clean、切 main 重做、删除原未跟踪材料或既有恢复原件。当前 verify-workspace.mjs 自定义临时目录只允许 askway-g3；先按指南扩展为严格安全的 G3/G4 verification 子目录，保留 containment/realpath/junction 和删除前验证，不能覆盖旧证据。外部现有 Node22/JDK/SDK/依赖只读，不安装或下载。

先完成 G4-A 推荐闭环，再完成 G4-B 轻提醒，最后统一交付：

- 三端 WaypointMode 扩展 MANUAL/AUTO/MIXED，旧缺字段仍 MANUAL；同步 server schema/receipt/order/rebuild/validator、Web类型编辑、Android RouteStops.valid/DTO/保存恢复，未知模式显式拒绝。现有数据库 waypoint_mode 是 TEXT 默认 MANUAL，没有必要为枚举重建库。只有升级后三端对新模式提供保证，不宣称旧APK已支持。
- 所有已确认 routeStops 均为硬锚点。AUTO 不删除已有手动点；MIXED 明确显示建议插入的相邻区间；两者都不能重排用户顺序。途经默认不停留，不等于必去。用户点和已接受建议合计≤5；必去优先，冲突则舍弃建议并说明，不能降低时间/预算/步行约束或重复计停留。
- 首版建议来自真实自有目录，返回0–3条，有理由、插入区间、完整试排的预计时间增量和估算/未知提示。不拿G3有限POI采样当完整推荐库，不增加around检索或持久化供应商内容。最多12个粗筛候选/3个完整试排，共用单次5秒截止时间；直线增量只作粗筛，不冒充道路时间。候选不足、额度已满、冲突和超时如实返回0或部分，不凑数。
- 新增 /api/plan/waypoint-suggestions，建议会话绑定账号、conditionKey、basePlanKey、原凭证剩余有效期；只接收basePlanReceipt，不信客户端候选事实。主路线先可用，查看建议走独立有界任务、重复合并、不占原共享操作锁堵住保存；过期/淘汰/重启旧ID失效。
- 建议集合独立于确认条件和主方案。选择单项进入既有 /recompute 预览，新waypointSuggestion意图与其他修改意图互斥；只构造nextPreference并通过独立校验。/adopt 与 /undo 沿用原签名、事务、幂等/replay和归属校验，安全扩展commitSelectionPreference白名单到routeStops/mode及首尾兼容投影。预览不写条件；采用丢响应重试恢复同stopId与结果，不绕开proof保存。
- 暂不做“全部采用”；独立可行的建议不保证组合可行。逐项采用后旧建议集失效。未接受的一键忽略/移除清理列表与比较预览、取消旧请求并提升请求代次，主条件/路线/保存指纹不变；普通重绘/返回不复活。已接受的移除走G2编辑/确认/重算或正式撤销，不只隐藏卡片。
- Web与Android具备三模式入口、零/多建议、理由/增量/区间、预览采用/撤销/移除/忽略和忙碌状态；晚到结果、换账号/旅行、条件变化受原fence保护。首版不额外画全部未接受建议线路。地图沿用当前实例。
- 保存只保留mode和最终已选RouteStop的G1白名单，建议ID/候选集/理由、POI/context/原响应/几何、提醒状态不进入版本JSON/Room/localStorage/日志。三模式与已接受点须经保存、换端、实际Room/冷恢复核对。
- 新 Android AlongRouteReminderEngine/Session/Motion 与旧 TriggerEngine 分离，复用已有前台位置流、G3有效POI/真实连续片段/当前view与进度。规划页不弹提醒，不新增定位订阅、后台服务、系统通知权限或语音。
- 仅当前可见现场页、定位≤30秒/精度≤50米、方向可靠、严格前方、直线距离≤150米且圆周方位差<60°时触发。G3 AHEAD列表含身后30米夹零宽容，不能直接用它触发。用至多上一条有效位置进行内存运动判断；静止/未知方向/倒退/跳点/自交歧义/gap/过期/粗略/旧view只保留列表，不猜方位、不上传轨迹或二次坐标转换。
- 同次游览同地点仅一次，10分钟冷却为附加保护，整次上限6条、单次定位最多一条。owner+journeyId内存会话跨Fragment/后台返回保留；同旅行切版本/刷新context只失效当前位置和候选，不重置额度；切其他旅行再回来也不补额度。POI换ID仍按规范名或30米内去重。账号/服务器隔离，强停结束会话，不持久化POI名单。
- “我的”新增沿途轻提醒开关，按指南默认开但不主动请求权限或开启定位；只持久化布尔偏好。关闭立即清掉待展示和当前提示、后续零触发；重开保留当次已提醒与额度。使用不遮挡导航信息的可关闭页内提示；旧音频忙时抑制且不占额，不能抢音频或改变执行进度/跟随。

保持G3 around同生成累计≤6、同账号实际在途≤3；建议/预览/采用/撤销/几何变化继承lineage，不恢复预算或重算主路线只为取POI。保持五交通方式、真实几何质量、前方列表/分类/详情/导航、地图首帧和原语音进度能力。

新测试注册到实际server/Web/Gradle/JVM入口，覆盖G4-01至G4-14与A2/A3/A6；不能只写未被执行的文件。保留原回归断言及浏览器13/19/23/8/17/17各自范围，新G4套件单列。标准XML须本次fresh；未执行instrumentation不记通过。先失败测试→实现→相关重测，最终全回归一次；源码不变后不为改报告反复全量重跑。

A6按原要求用模拟移动验证：在获准模拟器/设备的真实App中通过生产前台适配器和现场UI展示，证明阈值、同点一次、10分钟、六条、关闭零触发、页面返回不重置；引擎单测不能替代全部UI证据。物理GPS可追加观察，不新设为A6硬门槛。新增控件保持48dp与深色可读；全局字号和界面精修留G5。

所有主机写入、缓存、临时DB/profile、日志、证据、构建及恢复原件仅在 D:\AAA大三上\软件工程；不写AppData/系统TEMP/注册表/全局配置/系统服务/计划任务。DB_PATH先于import/getDb设置，使用隔离测试库，不在原业务库造数；不输出Key/Token/完整URL/轨迹/供应商原响应。既有拒删目录保留。

G3旧fd955/指定MuMu授权不自动覆盖G4新载荷。先完成可审查的新APK、SHA、包身份检查、原件与工作区测试，再对必要的工作区外写入/设备操作，按用户AGENTS.md第5条列具体命令、路径、原因、预计大小/时长和清理方法并取得明确许可；已授权的同一操作不重复询问。无许可不执行依赖动作，继续独立工作并记录精确恢复入口，不能用旧包/mock/API冒充新UI验收。发现外部写入立即报告，不擅自清理。

持续更新 dev/docs/waypoint-reminders-2026-11-09/ 下contract.md、progress.md、REPORT.md、acceptance.md及baseline/verification/browser/device/delivery证据，更新dev/README.md。交付新的G4 debug APK，核对实际SHA、原包名/签名/版本规则、权限、音频20/so2及包体变化；最终源码清单和只撤G4回退必须保留G1–G3成果。默认本任务顺序执行、自查，不因任务清单建议自动扩张大量并行代理；不擅自commit/push/merge/release。

只有T0–T7、G4-01至14、A2/A3/A6全部满足，三端新模式/保存恢复及现场UI模拟提醒有真实证据，回归/新包/文档/恢复方案可审查后，才将本Goal标记完成。阶段内不反复询问是否继续，不以预算不足、剩设备项或只完成推荐半阶段为完成理由。结束给出G4成果和G5字号/视觉接手入口，不自动开始G5。
