请在当前 AskWay G1–G4 成果上完成第五阶段 G5：Android 三档字号、全部界面与动态弹窗的可读性/深色/视觉收口、Web 新流程布局精修，以及 A1–A8 综合验收和整轮升级交付。按 G5 指南 T0–T7 连续推进，满足全部完成条件后再结束 Goal，不自行新增业务功能或发布阶段。

先阅读：

1. D:\AAA大三上\软件工程\问途立项\dev\docs\superpowers\plans\2026-11-10-askway-g5-plan.md
2. 同目录 2026-11-10-askway-g5-readiness.json、2026-11-05-askway-upgrade-original.md、2026-11-05-askway-next-upgrade.md、2026-11-09-askway-g4-plan.md。
3. dev/docs/waypoint-reminders-2026-11-09/contract.md、REPORT.md、acceptance.md、delivery/summary.json、delivery/goal-completion.json、delivery/source-delta.json、verification/final-close-audit-004/result.json。
4. G1 route-stops、G2 free-points-location、G3 along-route-poi 的契约与验收范围；dev/README.md、CONTRIBUTING.md，以及实际构建/验证脚本。

工作区 D:\AAA大三上\软件工程；Git 根是其下 问途立项；工程在 dev。2026-11-10 核查分支 feat/mobile-ui-0.4.1、HEAD fa29d3f6969dee739b122a0e6f45a87a3f1dc061，G1–G4成果仍有未提交修改。G4最终Goal已complete，remaining为空；185个交付清单文件、172个APK构建输入当前SHA全部匹配，两集合有重叠。实际G4包47,544,633字节，SHA e34b0d46eeb926dfdf914653a0a83618ee74b06de0cf0f4c7b1e352604548429。

G4归档回归为server431/rules72/Web335/Android标准414（45fresh suites）/独立JVM432；Android两套有重叠，分别计数。原browser13/19/23/8/17/17共97，加G4独立37组。G5开工重新运行基线，最终不得低于431/72/335/414/432且保留原断言；本规划只读核查没有新跑产品测试。

保留当前真实成果，不从旧HEAD覆盖，不reset/clean、切main重做或清原未跟踪资料。只备份G5需改文件的当前完整原件和新增路径状态；G4备份是pre-G4，不能用于撤销G5。先检查最新差异。当前verify-workspace临时路径只接受askway-g[34]，先安全扩展到G5，保留raw输入/containment/realpath/junction及删除前检查，不能覆盖旧证据或删除恢复目录。

当前展示层事实：9个XML布局、8个含硬编码sp；10个Kotlin文件直接设字号；无dimens.xml。主题仍为Material3.Light，基础values-night色表与白天相同，但G4 waypoint已有独立夜间色。RouteLegDetailsDialog写死文字色，SimpleMapView用原始px，AMap wrapper自绘编号/聚合数。MainActivity保留隐藏根页和G3首帧地图生命周期。按完整清单治理，不只改最初提示词的“9个布局”。

按指南实施：

- Android新增语义字号资源/TextAppearance和独立本地偏好。小/标准/大分别为正文13/14/15sp、辅助11/12/13sp、标题17/18/20sp、数字22/24/26sp；默认标准。正文/按钮/重要警告/路线步骤/轻提醒不能归辅助11sp；正文至少12sp、触摸区至少48dp。“标准小1sp”是当前正文15→14，不是所有字统一减1。
- XML是12个字号数值的唯一来源，Kotlin按tier+role映射资源。getDimension返回px后以COMPLEX_UNIT_PX应用，Canvas用同一值，不再乘density/fontScale，不用固定倍率或scaledDensity反算代替Android14+可能的非线性系统缩放。
- “我的→应用设置”提供小/标准/大和即时预览，只持久化text_scale枚举。缺失/损坏值回到标准；切账号不重置、不上传、不进入业务条件或Room；独立StateFlow不能推进sessionEpoch或修改G4提醒状态。
- 字号选择原地更新当前页、保留隐藏页、以后新建页、已显示/后来打开的AlertDialog、Spinner、Material标题/按钮/hint/error、RecyclerView复用项及动态建议/POI/步骤。创建/绑定时应用当前档，销毁解除订阅，不只遍历Activity而漏掉Dialog窗口。
- 禁止为应用字号调用Activity.recreate、Fragment replace、全局fontScale/Resources.updateConfiguration或重新登录/刷新业务。保留输入和光标、滚动/返回栈、比较/POI选择、相机/跟随、播放器、提醒已提示集合和六条额度。系统主题/字体改变的正常生命周期另外验证。
- 沿用品牌和导航，统一4/8/12/16/24间距、标题/正文层级和卡片层级。长说明归正文，保留完整事实；优先换行/增长高度/纵排按钮/滚动，不自动缩字或ellipsize隐藏关键内容。处理大字号工具栏、播放器、键盘adjustResize、建议/POI/路线详情弹窗和关闭/采用入口。
- 48dp检查实际可点击区域宽高与祖先裁剪，不拿图标尺寸替代；可用不重叠TouchDelegate或直接扩外层。实测地图与外滚动、返回和横排按钮，非点击装饰不伪造按钮。
- Android统一DayNight语义surface/onSurface/onBrand与状态色，不把white全局改黑。合并G4 waypoint夜间配色，替换RouteLegDetailsDialog等硬编码文字色。按指南量化普通字4.5:1、大字/有意义图标3:1；浅深弹窗/提醒/地图文字均检查。
- SimpleMapView信息文字和AMap应用自绘编号/聚合数随档位和系统字体更新，分类符号/箭头按图形登记。位图按字形扩容，缓存随字号/配置/主题失效，更新现有Marker图标；不重建MapView、不清主路线、不自动fit、不重新查询/恢复预算。高德底图字不归应用可控范围，列表仍完整显示重要站名。
- 首次加载用静态骨架和可访问文字，已有路线/列表刷新时保留，空/失败/超时明确区别。生成/保存/采用继续禁重复点击，进度可见。应用控制过渡≤200ms，不新增循环闪烁；处理Web1.2s busy pulse和Android默认回中动画，遵循系统减少动效。
- Web只精修G1–G4新流程的层级、换行、对比、键盘/焦点和320/390px及桌面、真实200%浏览器缩放；复用MUI浅色主题，不新增Web三档设置、账号同步或独立主题系统。不用CSS transform/仅改viewport冒充真实缩放；不重建地图、不恢复已忽略建议。

新测试覆盖字号映射/持久化/同值不重复写、当前/隐藏/新建/复用/弹窗绑定、状态不变、Canvas资源转换和完整角色审计，注册到实际Node/Web/Gradle/JVM入口。先有意义的失败测试，再实现和相关重测；纯JVM/stub与XML检查不冒充真实Android布局。

A7按指南视觉矩阵执行：四主页面三档×浅深fontScale1.0；动态弹窗各三档，最小/最大包括浅深；大档叠加真实系统2.0，另1.3检查复杂规划/现场；长中文/金额/日期/步骤/纯锚点/满5途经/播放器/提醒共存。2.0是测试输入，不是系统缩放上限。测实际textSize、布局/ellipsis、hitRect、溢出/重叠和对比，并目视新包真实截图；合成重绘图或旧G4截图不算新字号验收。API34+非线性缩放优先使用已有设备覆盖，未测如实注明，不安装新运行时或伪造平台结果。

综合链路在新包执行：自由设点排序→三模式/建议→预览采用撤销→保存→Web/Android读取→冷启动/断网→前台位置/POI→轻提醒→切字号后继续。独立对照实际用户事实、顺序、坐标/停留及未核验，保持五方式、proof/幂等、版本隔离、未知费用与只存用户事实。G4六条/十分钟后不重复/关闭有效位置零触发与返回不补额度不能因字号失效。

G4 MuMu实际App/Room/冷恢复与受控A6已通过，但物理GPS/instrumentation未执行，不能扩写范围。G5引用的总指南保留真机字号和综合验收要求：先完成主机/新包/获准MuMu实际UI准备；最终若缺物理手机，要补齐原真机范围，或由用户明确批准模拟器替代并记录具体项目/限制。不能把“继续”、旧安装许可或旧G4 A6范围自动解释为放宽G5。未经范围调整或补证，相关最终项保留未完成。

保留G3真实七站16点的历史证据，新G5包用同七站受控数据复验≥8有效点、过滤/配额、真实SDK图层及详情；around同生成≤6、实际在途≤3。字体/布局不能触发外呼或重置context。若不改供应商/过滤/预算逻辑，不为样式反复请求真实接口；受影响时再做必要真实复核，不偷降原A5门槛。

所有主机写入、缓存、DB/profile、日志、截图、证据、构建与完整原件仅在 D:\AAA大三上\软件工程，外部已有Node22/JDK/SDK/依赖只读，不安装下载，不写AppData/系统TEMP/注册表/全局配置/系统服务/计划任务。DB_PATH先于import/getDb，独立测试库，不在原业务库造数、不输出Key/Token/完整URL/真实轨迹。保留旧拒删目录。

G4指定MuMu/e34b授权不自动覆盖G5新包、物理手机、系统font_scale/ui_mode变化或宿主默认浏览器profile。先完成可审查的APK/哈希/主机验证/备份恢复计划，再按用户AGENTS.md第5条列具体命令、路径/目标、必要性、预计大小/时间和清理方式取得许可；已有当前明确授权不重复索取。无许可不执行依赖动作，继续独立工作并记录精确恢复入口。发现外部写入立即报告，不擅自删除补救。

持续更新 dev/docs/typography-polish-2026-11-10/ 下contract.md、ui-inventory.json、progress.md、REPORT.md、acceptance.md，以及baseline/verification/visual/browser/device/delivery证据。综合A1–A8矩阵分列历史与新包复验，更新dev/README.md。最终回归≥431/72/335/414/432、原browser97+G4的37和新套件分别记；标准XMLfresh，未执行instrumentation不算通过。

交付新的G5 debug APK于 dev/交付/AskWay-0.4.2-typography-polish/，核对实际SHA、原com.askway.app/签名/0.4.2/code7规则、权限、20音频/2SO、包体变化和源码/资源绑定；设备验收SHA与最终包一致。提供只撤G5的完整pre-G5原件/清单/只读恢复演练，保留G1–G4。默认顺序执行和自查，不擅自并行扩张、commit/push/merge/release或上线。

只有T0–T7、G5-01至14及按原要求或用户明确批准范围的A1–A8综合验收全部满足，实际字号/设备证据、新包/文档/恢复方案齐备，才将本Goal和整轮升级标完成。源码未变不为文档修改重复全量测试；预算不足或仅剩真实验收不能视为完成。最终提供可用交付、测试与真实范围，结束本轮升级，不自动发起新功能阶段。
