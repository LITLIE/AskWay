# AskWay G5 字号、视觉与综合交付实施指南（Implementation Plan）

> **For agentic workers:** 使用 `superpowers:executing-plans` 按 T0–T7 顺序执行，以复选框追踪。用户本轮要求延续阶段规划，本轮仅写文档，不实施、不创建 Goal；执行时默认在当前任务内推进，不要求并行子代理。

**Goal:** 在 G1–G4 当前成果上完成 Android 小/标准/大三档即时字号、全部应用界面与弹窗的可读性和深色适配、Web 新流程的布局精修，并以新包完成 A1–A8 综合验收与整轮升级交付。

**Architecture:** 用语义字号资源和独立本地偏好驱动文字原地更新，覆盖静态布局、动态弹窗、列表及应用自绘地图文字；字号切换不重建 Activity/地图，不改变账号、行程或提醒状态。复用现有布局、Material 组件、地图宿主与验证脚本，保留所有业务规则，仅增加展示层和其验证。

**Tech Stack:** Android Kotlin/XML、Material 1.12.0、AppCompat 1.7.0、现有 StateFlow/Room/高德 SDK；React 18/MUI/Vite；现有 Node22、JDK21、Gradle8.5、compile/targetSdk34、minSdk24。使用现有依赖，不安装字体包、截图库或新 SDK。

**Spec:** [原始需求 R5、A7/A8 与整体验收](2026-11-05-askway-upgrade-original.md)、[总指南第 3.4、9、10 节](2026-11-05-askway-next-upgrade.md)、[G4 指南接手章节](2026-11-09-askway-g4-plan.md#8-g4-完成后的-g5-接手)、[G4 最终报告](../../waypoint-reminders-2026-11-09/REPORT.md)。执行入口：[第五阶段 Goal 文本](2026-11-10-askway-goal-stage5.md)。

## Global Constraints

- 工作区 `D:\AAA大三上\软件工程`；Git 根为其下 `问途立项`；工程位于 `dev`。下文 `android`、`web`、`server` 分别指 `dev/askway-android`、`dev/askway-web`、`dev/askway-server`，代码路径相对 Git 根。
- G1–G4 成果在当前未提交工作区。保留其他变更、原件与历史证据；不能从旧 HEAD 覆盖、reset/clean、切 main 重做，不能使用工作区外 worktree 绕过写入约束。
- 三档默认“标准”；正文 13/14/15sp、次要 11/12/13sp、标题 17/18/20sp、数字强调 22/24/26sp。正文下限 12sp、点击区域至少 48dp，系统 fontScale 继续生效。
- 应用字号变化只改变展示与本地字号枚举。保持账号 sessionEpoch、条件、proof、幂等、保存版本、Room 行程与进度、G4 提醒额度和开关语义。
- 保持 MANUAL/AUTO/MIXED、用户锚点顺序/最多5途经、前台定位、真实几何分级、G3 POI、G4 建议/提醒、五交通方式和原语音能力。
- G3 around 同生成累计≤6、同账号实际在途≤3；字体/主题/布局更新不能触发查询、改变 geometryRevision、刷新上下文或恢复预算。
- 不新增后台定位、语音播报、前台服务类型、偏航重算、离线地图、跨城市多日、社交或分享。
- 高德原始字段、几何、供应商 POI 集合和实时轨迹不进入业务库、日志原文或 Git；只保存既有用户选择白名单。新字号偏好不上传、不加到行程版本。
- 所有主机写入、缓存、临时 DB/profile、日志、构建、截图、证据和恢复原件仅在工作区；工作区外默认只读。不能保证时按用户 AGENTS.md 第5条取得具体许可，未获许可不执行。
- 保持原 applicationId、签名和版本规则；不安装依赖、不改全局配置、不擅自 commit/push/merge/release。当前交付仍是 debug 包，完整验收不等于商店发布。

## 1. 2026-11-10 接手核查

### 1.1 G4 已完成，G5 尚未开始

G4 `delivery/summary.json` 的 `goalComplete=true`、`goalStatus=complete`、`stageComplete=true`，`remaining=[]`；`delivery/goal-completion.json` 也记录工具状态 complete，与用户声明一致。本轮不重开 G4。

本轮实际 SHA-256 核对：G4 最终清单 **185/185 个文件**、APK **172/172 个构建输入**全部匹配；两集合有重叠，不能相加为独立文件总数。实际 G4 APK **47,544,633 字节**，SHA-256 `e34b0d46eeb926dfdf914653a0a83618ee74b06de0cf0f4c7b1e352604548429`，与交付清单一致。原件42份和回退结果是 G4 归档范围，本轮没有执行回退脚本。

当前分支 `feat/mobile-ui-0.4.1`，HEAD `fa29d3f6969dee739b122a0e6f45a87a3f1dc061`。完整核查见 [G5 readiness.json](2026-11-10-askway-g5-readiness.json)。本轮只读取代码、文档、归档结果和一张 G4 历史截图，没有构建、运行产品测试、浏览器/设备操作或供应商调用。

| 套件 | G4 归档通过结果 / G5 最低回归地板 |
| --- | ---: |
| 服务端 | 431 / 431 |
| 规则 | 72 / 72 |
| Web | 335 / 335 |
| Android 标准 | 414，45 fresh suites，fail/error/skip/stale 均0 |
| 独立 JVM | 432，fail/skip 为0，与标准重叠、分别计数 |
| 原浏览器六组 | 13/19/23/8/17/17，共97 |
| G4 浏览器 | 37，18来源绑定；与上述97分组记录 |

G4 已在获准 MuMu Android12 的真实已安装 App 中验证三模式、推荐采用/撤销、实际 Room/冷恢复，以及同次游览六条、十分钟后不重复和关闭零触发。道路/位置为受控合成；物理 GPS 和 instrumentation 未执行。忙音频、地图对象与完整数值边界等项目的证据在注册回归层，不能扩写成全部实地测试。

### 1.2 当前实际展示层

| 当前事实 | G5 对应工作 |
| --- | --- |
| `res/layout` 共9个文件，8个含硬编码 sp；尚无 `values/dimens.xml` | 扫描全部9个布局、主题和继承样式，不能只做字符串替换 |
| 10个 Kotlin 文件直接设置 textSize/Paint 字号 | 动态创建、复用项、地图文字必须同时治理，具体清单在第4节 |
| `Theme.AskWay` 继承 `Theme.Material3.Light.NoActionBar` | 处理真正的 DayNight 语义，不能只声称已存在 values-night 就支持深色 |
| 基础 `values-night/colors.xml` 与白天逐字节相同 | 增加一致的夜间 surface/文字/边框/状态配色 |
| G4 `waypoint_suggestions.xml` 已有不同的夜间配色 | 合并到统一语义，防止“浅色卡片 + 夜间浅字”的混搭 |
| `RouteLegDetailsDialog.kt` 写死文字色 `#123B52` | 路段步骤、费用/未知信息和标题统一使用主题文字资源 |
| `SimpleMapView` 的26/24/30是 Paint 原始 px；高德 wrapper 自绘编号/聚合数 | 正确进行 sp→px，区分信息文字与装饰图形，并刷新自有位图缓存 |
| `MainActivity` 保留隐藏的根 Fragment；G3 有首帧/地图生命周期保护 | 应用字号切换原地更新现有/隐藏/新建 View，不 recreate 触发业务重载 |
| `AppPrefs` 已有独立 StateFlow 提醒偏好 | 新字号偏好复用模式，独立通知，不触碰账号代次或提醒会话 |
| Web 为浅色 MUI，MainLayout 有1.2s忙碌 pulse，未发现骨架组件 | 精修新流程的窄屏/缩放/加载状态；不新增账号字号同步或独立Web主题系统 |
| verify-workspace 临时白名单为 `askway-g[34]/verification-*` | 开工先扩展到 G5，证据不可复用或覆盖 G4 目录 |

已查看的 G4 历史现场截图中，纯锚点说明和起终点长文本整体采用大标题，轻提醒和播放器均可见。它用于确定文字层级改善方向，不是 G5 字号、遮挡或深色验收证据；不能凭这一帧推断所有状态都有布局缺陷。

## 2. G5 的工作范围与设计决策

G5 分为“统一字号 → Android 展示精修 → Web 新流程可读性 → A7 与 A1–A8 综合验收 → 新包交付”。它是既定整轮升级的最后一阶段，不再追加新的业务功能。

### 2.1 语义字号与单一资源来源

| 文字角色 | 小 | 标准 | 大 | 使用范围 |
| --- | ---: | ---: | ---: | --- |
| BODY 正文 | 13sp | 14sp | 15sp | 正文、表单输入、按钮、重要警告、建议理由、路线步骤、轻提醒 |
| SECONDARY 辅助 | 11sp | 12sp | 13sp | 非关键元信息、装饰性标签；不得用来降低重要操作/正文尺寸 |
| TITLE 标题 | 17sp | 18sp | 20sp | 页面/卡片/弹窗标题，短当前站点名 |
| EMPHASIS 数字强调 | 22sp | 24sp | 26sp | 有限的关键数字或日期，不用于整段说明 |

“标准比现状正文小1sp”依据当前15sp正文基准→14sp解释，不把全部12–28sp控件统一减1。长说明放 BODY，标题只承载短标题；路线事实、未知信息、按钮文字和联系方式不能删掉来掩盖拥挤。

新增12个 `sp` 资源，以 XML 为数值来源；Kotlin 只将 tier+role 映射到对应资源 ID，不能再维护一份随意倍率表。新增 TextAppearance 定义字体/颜色/行距等语义，XML 默认指向标准档，创建后立即应用用户保存档位。

```xml
<resources>
    <dimen name="text_body_small">13sp</dimen>
    <dimen name="text_body_standard">14sp</dimen>
    <dimen name="text_body_large">15sp</dimen>
    <dimen name="text_secondary_small">11sp</dimen>
    <dimen name="text_secondary_standard">12sp</dimen>
    <dimen name="text_secondary_large">13sp</dimen>
    <dimen name="text_title_small">17sp</dimen>
    <dimen name="text_title_standard">18sp</dimen>
    <dimen name="text_title_large">20sp</dimen>
    <dimen name="text_emphasis_small">22sp</dimen>
    <dimen name="text_emphasis_standard">24sp</dimen>
    <dimen name="text_emphasis_large">26sp</dimen>
    <dimen name="space_4">4dp</dimen>
    <dimen name="space_8">8dp</dimen>
    <dimen name="space_12">12dp</dimen>
    <dimen name="space_16">16dp</dimen>
    <dimen name="space_24">24dp</dimen>
    <dimen name="touch_target_min">48dp</dimen>
</resources>
```

`getDimension()` 已返回随当前系统配置转换后的 px，用 `setTextSize(COMPLEX_UNIT_PX, px)` 应用；禁止把它再次当 sp，或手动再乘 density/fontScale。Canvas/Paint 直接使用同一 px。不要用 `scaledDensity` 除回 sp 再乘固定比例，Android14+ 可能使用非线性字体缩放。以平台的资源/TypedValue 转换为准；新配置到来后重新获取资源，不长期缓存旧配置的 px。

### 2.2 即时切换与状态隔离

“我的→应用设置”增加“字号：小 / 标准 / 大”和一段短预览；选择立即生效，无需重启、退出登录或重新进入页面。只持久化 `text_scale=SMALL|STANDARD|LARGE`；缺失/损坏值使用 STANDARD。它是本机应用偏好，切账号不重置，也不写入 Preference、TripVersion、Room 或服务器。

建议新增下列接口，均为拟定的 G5 接口：

```kotlin
enum class TextScale {
    SMALL, STANDARD, LARGE;
    companion object {
        fun parse(raw: String?): TextScale = entries.firstOrNull { it.name == raw } ?: STANDARD
    }
}
enum class TextRole { BODY, SECONDARY, TITLE, EMPHASIS }

class TextScalePreference(initial: TextScale, private val persist: (TextScale) -> Unit) {
    private val state = kotlinx.coroutines.flow.MutableStateFlow(initial)
    val changes: kotlinx.coroutines.flow.StateFlow<TextScale> = state
    val current: TextScale get() = state.value
    fun select(next: TextScale) {
        if (next == current) return
        persist(next)
        state.value = next
    }
}
```

Android 适配层 `AppTypography` 提供：`dimensionId(scale, role): Int`、`apply(textView, role, scale)`、`applyTree(root, scale)`。给应用拥有的文字 View 标注 `R.id.askway_text_role`；XML 无 id 的文字也可以使用 `<tag android:id="@id/askway_text_role" android:value="BODY"/>`，动态 View 创建时设置对应 role。角色解析/资源映射集中在一个模块。

- 主 Activity/各 Fragment 的 viewLifecycleOwner 订阅独立字号流，采用生命周期取消，不持有销毁 View 的强引用。隐藏但保留的根页恢复可见时先应用最新值，不依赖再次网络读取。
- 新建弹窗、系统风格 AlertDialog 的应用标题/正文/按钮、Spinner 项、复用 RecyclerView 项、动态建议/POI列表都应用当前档；已显示弹窗需同步应用到自己的窗口 root，不能只遍历 Activity 的 View 树。
- Material 工具栏/底部导航使用公开文字样式接口和适配资源，不反射私有字段；底部“问途/行程/我的”三个目的地与路由不变。
- 字号变化只做必要的 textAppearance/textSize、requestLayout/invalidate、应用自绘图标更新；不调用 repository.reload/generate/confirm/save，也不重新绑定点击处理器造成多次调用。
- 不使用 `Activity.recreate()`、全局 Configuration.fontScale 覆写、Resources.updateConfiguration 或 Fragment replace 实现应用档位。系统字体/主题改变引起的正常 Android 生命周期另行验证，不通过伪造系统字号代替应用设置。
- 输入框光标/选区、未提交文本、滚动位置、当前 tab/返回栈、比较候选、POI分类/选中、地图相机与跟随、播放器和提醒计数保持。

### 2.3 层级、布局、触摸与加载

继续使用现有海蓝品牌和页面结构。主要调整标题/正文角色、4/8/12/16/24间距、卡片嵌套和长文换行；不要为了“精修”引入全新导航或多套界面框架。

- 外层页面边距通常16dp，卡片内边距16dp，分组间距16/24dp，文字与操作之间8/12dp；不是把所有几何尺寸都强行量化。地图高度、图标、描边、48dp触摸区有独立用途，可保留合理尺寸并登记。
- 标题和正文 `wrap_content`，必要时增长高度；优先换行/纵向按钮和可滚动容器，不用自动缩字、固定一行或 ellipsize 隐藏关键内容。
- 工具栏当前固定56dp要结合最大字体实测，必要时用 `wrap_content + minHeight`；弹窗最大高度受可用窗口约束，内容滚动但关闭/采用/取消可达。
- 现场页当前播放器已与滚动内容分占空间，不应改为遮挡式浮层。大字号时调整它的内部行高/按钮换行与可用内容空间；保留正文阅读区和所有播放/停止操作。现有 `tv_now_playing` 两行省略需提供完整文本呈现，不因 G5 继续截断当前讲解标题。
- 纯锚点“无库内活动”说明改用 BODY，与短状态标题区分；仍完整展示起终点、停留/仅经过事实，不改变 ExecutionStops 的业务判断。
- 48dp 指实际可点击区域宽和高，不是图形大小。测量 view/hitRect 与祖先裁剪，横排按钮不能互相覆盖；必要时用不重叠的 TouchDelegate 或直接增加外层尺寸。非点击序号图形不需伪造48dp按钮。
- 首次等待内容时显示静态骨架 + 可访问的“正在加载…”提示；已有路线/旧列表在后台刷新时保留，用局部状态提示。空数据、失败、超时分别有真实文案和恢复入口，骨架不能永久代替错误。
- 生成/保存/采用仍按现有状态禁用重复操作并显示进度。骨架不占可点击/无障碍焦点，不把已有 disabled 判断替换为仅 CSS 灰色。
- 初版使用静态骨架，避免新增循环闪烁；应用控制的过渡≤200ms，尊重系统减少动效/关闭动画。检查 Web 1.2s busy pulse 和 Android 地图回中默认动画；支持时用明确≤200ms相机过渡，否则直接回中，保留手势与跟随语义。

### 2.4 深色与地图文字

Android 使用既有 Material DayNight 能力及语义颜色；建议将应用主题改为 `Theme.Material3.DayNight.NoActionBar` 并提供正确的 surface/onSurface/variant/onVariant、文字、边框和状态栏资源。G4 waypoint 夜间配色一并对齐。不要把名为 `white` 的资源全局改黑：品牌按钮白字与页面 surface 必须分开。

文字色与背景组合要检查正常、选中、错误、禁用、弹窗及 G4 提醒状态。建议采用可测标准：普通文字对比度≥4.5:1，大文字和有意义图标≥3:1；纯装饰边框/禁用项单独登记，不以降低所有颜色标准处理个别项。该比例是本指南对“无低对比”的量化方案。

地图只改应用拥有的文字和装饰，不承诺控制高德底图的路名字体。`SimpleMapView` 的站名/空状态/编号、AMap wrapper 的编号/聚合数遵循语义字体和当前系统缩放；分类符号/转向箭头作为图形登记，不能把重要文字标成图形逃避下限。

应用位图缓存键包含字号档/字体配置与主题，或在样式变化时安全清理并刷新现有 Marker 的 icon；不能重建 MapView、清主路线/锚点、重新fit、重查POI或改变 cluster 对应成员。位图尺寸按字形宽高与内边距计算，不把放大的字硬塞回旧40dp图框。重要站点名称与详情在列表完整可访问；地图拥挤时可省略非选中装饰标签，但不得把它作为正文截断的替代方案。

### 2.5 Web 范围

Web 处理 G1–G4 新增路线点编辑器、三模式与建议、比较/保存、POI 列表/详情及行程列表的层级、换行、对比和缩放；使用 MUI theme/组件与当前浅色设计。此次不新增 Web 三档设置、账号偏好同步或独立深色切换系统。

在桌面、390px与320px有效布局宽度验证；浏览器真实200%缩放要另测，不能以改 viewport 或CSS transform冒充。键盘可进入并退出对话框，按钮有名称与可见焦点，长名称/金额/日期可换行，关键操作不被横向挤出屏幕。保留 API 状态和 G3/G4 请求代次，不因样式变化重建地图或恢复已忽略建议。

## 3. 验收证据与完成口径

### 3.1 A7 视觉矩阵

以下矩阵是 G5 的新包验收范围，不使用旧 G4 截图代替。固定合成内容和当前行程状态，先跑自动测量，再目视实际 UI；每个证据附包 SHA、设备/API、实际字体档、系统 fontScale、主题、窗口尺寸和数据来源。

| 范围 | 必测组合 | 观察点 |
| --- | --- | --- |
| 四个主页面：规划、行程列表、我的、现场 | 三档×浅/深，fontScale=1.0 | 档位、文字层级、实际点击区域、主壳/返回栈 |
| 选点/停留编辑、建议、比较/保存确认、POI列表/详情、路段/警告、账号/服务/帮助弹窗 | 三档均覆盖，最小/最大分别包含浅深状态 | 系统标题/按钮、动态行、滚动和关闭入口，不只检查静态XML |
| 所有主页面及上述关键弹窗 | 大档×系统2.0；浅深各覆盖；另在1.3核查复杂规划与现场页 | 长中文/日期/金额/步骤/播放器/轻提醒不截断、重叠或挡住操作 |
| 列表复用与跨页面 | 小→大→标准、返回隐藏页、新建弹窗、滚动创建新item | 无旧字号残留；无草稿/选择/光标/进度丢失 |
| 在线/示意地图 | 至少小和大档，最大档叠加系统放大，浅深状态 | 自有编号/聚合数/站名，原map与路线保持，无新查询 |
| 设置恢复 | 冷启动、重开页面、切账号、损坏本地值 | 档位持久、缺失/损坏→标准，账号与提醒状态独立 |

2.0/1.3是本指南选择的验收输入，不是应用对系统 fontScale 的上限；不得 clamp 到2.0。若设备不支持某档，用真实支持的最大值并明确差异，不能称已测2.0。API34+非线性缩放优先使用现有可用设备覆盖，未取得时如实列平台覆盖范围，不擅自安装新模拟器/SDK，也不把手算线性倍率当真机验证。

自动布局数据至少记录：View 实际 textSize(px)、映射资源值、可见/可滚动内容范围、文字行数/ellipsis、实际可点击区域(dp)、相邻操作重叠、异常横向溢出。像素除 density 是尺寸转dp；文字与平台 sp 转换结果对比，不能用同一换算套两次制造“通过”。测量不是目视的替代，SDK地图图标点击与复杂弹窗要实际操作。

### 3.2 A1–A8 综合链路与设备范围

执行一条同账号、同受控旅行的完整用户链路：**自由设点/排序 → 三模式与建议 → 预览采用/撤销 → 保存 → Web/Android读取 → 冷启动/离线恢复 → 前台定位与POI → 轻提醒 → 改字号后继续操作**。结果与独立的预期用户事实逐项比对，不能只看“按钮可点击”。

G5 引用的总指南第9节保留真机字号和综合验收要求。执行时先完成代码、主机回归、新 APK 和获准 MuMu 的真实 App 矩阵；若最终仍没有物理手机证据，不自行将模拟器重命名为真机。要么补齐原真机范围，要么由用户明确批准以实际模拟器 UI 替代该项，并把变更后的范围写入 acceptance/summary。此前 G4 的受控 A6 完成不等于这一 G5 范围已被改写。

这不要求现在为规划取得设备许可。执行 Goal 到需要设备时，应已准备好具体新包和审查结果再提出最后的明确请求；旧 G2 待同步记录保持原样。若用户批准新的最终设备范围，就按该范围完成，不再反复要求同一许可。

G3 真实 A5 七站16点、6请求/并发3的证据仍是历史真实结果；G5 新包以同七站受控夹具验证地图/列表≥8点和规则不回退。如未修改供应商/几何/过滤/预算逻辑，不因配色换行重新刷真实接口；若这些逻辑受到改动，则追加必要真实复核并继续要求如实达到原门槛或明确批准后的口径。

## 4. 文件责任与扫描范围

**新增建议文件：**

- Android `app/src/main/java/com/askway/app/ui/typography/{TextScale.kt,TextScalePreference.kt,AppTypography.kt}`：枚举/角色、独立偏好、Android资源与View适配三种责任。
- Android `app/src/main/res/values/{dimens.xml,typography.xml,ids.xml}`；文件若执行时已存在则合并，不覆盖原资源。深色语义放现有 `values-night/colors.xml`，必要主题覆盖新增 `values-night/themes.xml`。
- `dev/fixtures/typography.json`：12字号期望与合成压力文本/页面清单。
- `dev/scripts/verify-typography-resources.mjs`：资源/角色覆盖/残余硬编码审计；`verify-typography-browser.mjs`：新Web可读性/缩放流程，复用安全浏览器harness。
- Android `app/src/test/java/com/askway/app/ui/typography/` 下偏好、映射/适配边界测试；Web `tests/typography-layout.cjs`（有意义的布局/状态不变断言，非字符串镜像）。

**9个现有布局均进入清单：** `activity_main.xml`、`dialog_edit_text.xml`、`fragment_account.xml`、`fragment_planning.xml`、`fragment_trip_detail.xml`、`fragment_trip_list.xml`、`item_activity.xml`、`item_planning_stop.xml`、`item_trip_card.xml`。

**10个当前直接设置字号的 Kotlin 文件：** `map/{AlongRoutePoiDialog.kt,AmapViewWrapper.kt,SimpleMapView.kt}`、`planning/{PlanningFragment.kt,RouteStopEditorDialog.kt,WaypointSuggestionDialog.kt}`、`trip/{RouteLegDetailsDialog.kt,TripCardAdapter.kt,WarningsDialog.kt,TripDetailFragment.kt}`。

还要检查**未显式设置但继承默认文字样式**的 `MainActivity.kt`、`account/AccountFragment.kt`、`trip/TripListFragment.kt`、`trip/ActivityAdapter.kt`、登录/帮助/日期选择/列表修订弹窗、Material TextInput 的 hint/error/helper、Checkbox/Switch/Spinner/Toolbar/底部导航。扫描结果决定完整清单，不把上述直接赋值搜索当作全部覆盖。

Web 主要入口：`src/styles/{theme.ts,index.css}`、`components/MainLayout.tsx`、`features/condition/{ConditionCard.tsx,RouteStopEditor.tsx}`、`features/plan/{PlanPage.tsx,WaypointSuggestionPanel.tsx}`、`features/itinerary/{PlanComparison.tsx,ItineraryPanel.tsx,Timeline.tsx}`、`features/map/{AlongRoutePoiPanel.tsx,AmapMap.tsx,CanvasMap.tsx}`、`features/trips/TripsPage.tsx`。仅在确需修正自有地图装饰样式时触及地图组件。

## 5. 分步实施

### T0：冻结 G4、清点样式与安全验证入口

**Files:** 本指南和G4最终清单；修改 `dev/scripts/verify-workspace.mjs` 的严格目录白名单；新增阶段目录 `dev/docs/typography-polish-2026-11-10/` 与工作区 `.agent_tmp/askway-g5/before/`。

**接口：** 输出 `contract.md`、`ui-inventory.json`、新的基线证据，以及 G5 实际将改文件的完整原件/原不存在登记。

- [ ] 重新核对当前HEAD、分支、全部未提交/未跟踪变化、185清单和172构建输入。差异先解释，不把它们自动当作可覆盖文件。
- [ ] 备份拟修改文件当前完整字节和已存在状态；G4回退原件是pre-G4，不可用来撤销G5。记录实际G5开始状态。
- [ ] 扫描9布局、全部values/values-night/themes/drawable、10个直接字号文件及动态默认样式；将每个应用文字归到四角色或有理由的装饰项。
- [ ] 扩展 `askway-g[34]` 为严格 `askway-g[345]/verification-[a-z0-9-]+`，保留raw输入、containment、realpath、symlink/junction与删除前检查；拒绝before/恢复目录/根目录/上跳路径，不实际删除历史目录作测试。
- [ ] 读取现有build/JVM/browser脚本，固定工作区TEMP/TMP/profile/DB及新evidence路径。只读确认Node22/JDK/SDK/离线依赖，缺少时不下载安装。
- [ ] 新执行431/72/335/414/432基线，保存开始/结束/退出码/计数与fresh XML，失败先定位。按本指南固定contract和设备验收范围，未确定的设备许可留到具体新包就绪。

目录规则修正后，在Git根使用已确认的Node22执行，当前进程环境运行后恢复：

```powershell
$env:ASKWAY_VERIFICATION_TMP = '.agent_tmp/askway-g5/verification-baseline-001'
$env:ASKWAY_EVIDENCE_DIR = 'docs/typography-polish-2026-11-10/baseline/workspace-001'
node dev/scripts/verify-workspace.mjs
& dev/scripts/build-android-workspace.ps1 -Task ':app:testDebugUnitTest' -RerunTasks
& dev/askway-android/scripts/run-pure-jvm-tests.ps1 -RunName 'g5-baseline-001'
```

若系统 `node --version` 不是22，只读定位已有Node22，不能运行包管理器补装。所有直接导入数据库的测试先设置独立工作区 `DB_PATH`。标准XML须在下一次运行前归档并核验时间，未执行instrumentation不得计通过。

### T1：字号资源、独立偏好与映射验证

**Files:** 新增第4节 typography 三文件/资源/fixture；修改 `data/AppPrefs.kt`；新增 `TextScalePreferenceTest.kt`、资源验证脚本，并注册 `run-pure-jvm-tests.ps1`、`verify-workspace.mjs`。

**接口：** 第2.2节 TextScale/TextRole/TextScalePreference；AppPrefs 暴露 `textScaleChanges: StateFlow<TextScale>`、`textScale: TextScale`，仅写本地枚举，不触发sessionEpoch。

- [ ] 先写缺失/损坏值→标准、选档持久回调、同值不重复写、重新创建偏好恢复、无会话变更的失败测试。
- [ ] 建立12个sp资源和四类TextAppearance，独立fixture校验全部期望值、sp单位及正文最小值；不要只测枚举字符串。
- [ ] 实现偏好与资源ID映射，所有动态大小来自资源，不以“当前像素×倍率”累计放大。
- [ ] 实现 `AppTypography.apply` 与带角色的View树适配，只更改文字展示；明确dispose/lifecycle，不接入业务repository。
- [ ] 运行新增纯逻辑/资源检查及原AppPrefs/会话相关回归，确认新测试在Gradle与独立JVM入口真正执行。

偏好测试示例（JUnit4，补入实际包/import）：

```kotlin
@Test fun localScaleRestoresWithoutDuplicateWrites() {
    val writes = mutableListOf<TextScale>()
    val pref = TextScalePreference(TextScale.parse(null)) { writes.add(it) }
    assertEquals(TextScale.STANDARD, pref.current)
    pref.select(TextScale.LARGE)
    pref.select(TextScale.LARGE)
    assertEquals(listOf(TextScale.LARGE), writes)
    val restored = TextScalePreference(TextScale.parse(writes.last().name)) { writes.add(it) }
    assertEquals(TextScale.LARGE, restored.current)
    assertEquals(TextScale.STANDARD, TextScale.parse("corrupted-value"))
}
```

资源检查脚本输出每role/tier的原始sp值，独立比较期望 `[13,14,15] / [11,12,13] / [17,18,20] / [22,24,26]`；实际View平台px转换和布局必须在T5补证，主机stub不冒充Android渲染。

### T2：设置入口与全界面即时应用

**Files:** 修改 `account/AccountFragment.kt`、`data/AppPrefs.kt`、`MainActivity.kt`、9个布局、主题文字样式与第4节动态文件；新 `TypographyBindingTest.kt` 和覆盖清单。

**输入/输出：** 订阅独立字号StateFlow；当前/隐藏/新建页面及弹窗应用同一档。记录AppPrefs sessionEpoch、草稿/计划/版本、提醒计数、查询计数切换前后不变。

- [ ] 先构造当前输入框、保留隐藏页、已显示/后打开对话框、列表复用的失败用例；断言字号变化与状态保持，不能只检索文件是否引用token。
- [ ] 在“我的”添加小/标准/大入口和实时预览，分组与G4提醒开关清楚；使用48dp点击区域，默认标准，重复选当前档无多余通知。
- [ ] 对全部静态文字明确role，BUTTON/INPUT/重要warning统一BODY；Toolbar与底部导航走公开样式入口。
- [ ] 对动态弹窗、自建标题/按钮、建议/POI render新增View、TripCard日期/缺日期分支等统一应用；不能onBind又用旧23f/15f覆盖当前设置。
- [ ] 为活跃/隐藏/新建View绑定当前档，销毁解除订阅；已显示Dialog独立应用。保留isSaveEnabled=false、原请求代次和安全反序列化边界。
- [ ] 核对切档不调用recreate/重新生成/重新认证，不清建议/比较或重置提醒；完成主机行为测试和可用Android UI冒烟。

适配层的关键单位写法：

```kotlin
fun apply(textView: android.widget.TextView, role: TextRole, scale: TextScale) {
    val dimension = dimensionId(scale, role) // AppTypography中定义的12项资源映射
    val px = textView.resources.getDimension(dimension)
    textView.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, px)
}
```

`dimensionId` 实现是 TextScale×TextRole 到 `R.dimen.text_<role>_<tier>` 的穷举映射，不生成任意资源名、不接收供应商字段。只读tokens审计配合实际UI验证，防止两端都写错却互相“通过”。

### T3：Android 层级、深色、地图文字与可达操作

**Files:** `res/values/{themes.xml,colors.xml,dimens.xml}`、`values-night`、现有card/drawable/color资源、9布局；`map/{SimpleMapView.kt,AmapViewWrapper.kt,RouteMapHost.kt}`仅必要展示接线；路段/警告/选点/建议/POI弹窗。

**接口：** 语义颜色和字体配置只驱动本地样式更新，map/marker/Polyline引用、相机与业务输入保持。图形例外逐项登记在 ui-inventory。

- [ ] 先记录长标题/当前说明/播放器/弹窗/深色各问题的基线截图或受控布局测量，建立具体复验项。
- [ ] 统一间距层级和DayNight配色，替换硬编码文字色；修正surface与onBrand混用，保留原品牌与状态提示含义。
- [ ] 将长说明放正文，短标题放标题；取消关键内容截断，设置适当wrap/scroll，处理键盘adjustResize、最大字体播放器和弹窗按钮布局。
- [ ] 以实际hitRect保证启用操作48dp，处理横排按钮换行/纵排；地图与外层滚动不抢手势，工具栏/返回与导航保持。
- [ ] 给SimpleMapView与应用Marker文字用平台字体转换；按字形扩容位图/刷新图标缓存，不能清map或重新fit。分类图形/转向箭头与正文分开登记。
- [ ] 添加静态骨架、局部加载/失败提示和可访问状态；应用过渡≤200ms，地图回中默认动画按可用SDK接口设显式时间或直接回中。
- [ ] 检查浅深对比/焦点/禁用、字号切换无新外呼、原G3/G4地图/提醒/音频不变测试；只复验实际影响范围。

### T4：Web 新流程精修与缩放

**Files:** 第4节Web入口；新增 `web/tests/typography-layout.cjs`、`dev/scripts/verify-typography-browser.mjs`，注册现有验证脚本。

**接口：** 保留原AppContext状态、业务请求与地图实例。新增只读样式/布局断言和受控browser场景，不新建用户设置API。

- [ ] 先建立320/390px、桌面与200%实际缩放下的溢出/按钮可达/键盘焦点检查；压力文本使用合成名称和既有合法fixture。
- [ ] 统一MUI文字层级、卡片间距和按钮排列，长路线名/停留/时间/警告可换行；既有grid列数在窄屏合理降为单列。
- [ ] POI/建议/行程首次加载使用现有MUI Skeleton且 `animation={false}` 与可读状态；保留已载数据与原忙碌/失败语义，替换MainLayout无明确意义的1.2s pulse。
- [ ] 对Dialog/Drawer/比较页验证键盘进入/退出、可见焦点、可访问名称与关闭入口；浏览器缩放不被viewport设置禁止。
- [ ] 跑新套件与原335 Web回归，受控browser验证地图未重建、忽略建议未复活、查询预算无变化，记录数据来源与真实缩放方法。

### T5：新包 A7 逐项视觉验收

**Files:** `dev/docs/typography-polish-2026-11-10/{visual,device,verification}`；完整 `ui-inventory.json`、`visual-matrix.json`、文字/触摸/对比测量与截图记录；使用既有安全构建和设备观察方法。

**输入/输出：** 第3.1节矩阵的每项链接到具体新包、实际UI截图和测量。状态为pass/fail/not-run，不能用有文件名等同通过。

- [ ] 构建当前G5候选包，绑定源码/资源/实际SHA；先完成主机检查，再就必需的具体设备安装和设置变化取得许可。
- [ ] 保存目标设备当前字号/主题等设置并计划精确恢复；工作区外写入和ADB/模拟器行为按授权范围，不能改全局配置后忘记还原。
- [ ] 执行三档×浅深主页面矩阵与动态弹窗，最大档叠加实际系统放大，记录测量和完整滚动内容；测试纯锚点、5途经、长步骤/缺失费用、G4提醒同时出现。
- [ ] 交叉执行“改字号时有未提交文本/比较/POI选择、返回隐藏页、复用新item、已开Dialog、冷启动/切账号”场景，核对没有业务状态/权限/网络副作用。
- [ ] 逐项目视真实截图、检查文字与hitRect，针对发现问题修复后只补相应矩阵；合成图或重绘截图不得作为真实App证据。
- [ ] 完成实际物理手机范围或记录用户明确批准的替代范围；无对应证据的API/物理GPS/触屏场景保持not-run，不编造设备信息。

### T6：A1–A8 综合回归与数据保护

**Files:** 复用现有G1–G4测试和browser/device夹具；新增阶段综合 `acceptance.md`、`verification/integrated-flow.json`，不要复制几套相同业务测试重造工具链。

**接口：** 一个新包和确定的源码冻结点；既有合法业务预期、当前来源hash和G5视觉矩阵共同证明结果。

- [ ] 新执行完整server/rules/Web/Android标准/JVM，最低431/72/335/414/432；保留原断言与fresh XML，新的字体用例另外计数，Android重叠仍分列。
- [ ] 原browser六组97及G4的37全部保留并执行，G5新增组单列；不把旧结果当本次运行，也不以新小套件替换历史范围。
- [ ] 按第3.2节串行跑一条新包完整链路，同时覆盖MANUAL零活动、AUTO无建议/有建议、MIXED锁定、满5途经、同点停留和跨端事实一致。
- [ ] 回归原过期proof/丢响应幂等、账号切换旧回调、离线/权限拒绝、PARTIAL/NONE、POI失败不阻断主路线；字体切换与这些状态交错仍不越权或丢数据。
- [ ] 回归G4同点一次/六条/关闭有效位置零提醒、返回不补额度；与大字体播放器、轻提示和地图共存。受控移动与真实GPS证据范围分别写。
- [ ] 确认只有字号枚举新增到本地设置；业务库/版本/Room无字体、候选、POI或轨迹字段，原签名/proof/迁移/数据白名单保持。
- [ ] 更新A1–A8总矩阵，给出“原阶段证据”和“G5本次复验证据”两列。未解决的原真机范围不得被报告中的总通过覆盖。

### T7：最终包、报告与整轮升级收口

**Files:** 阶段 `REPORT.md`、`contract.md`、`progress.md`、`acceptance.md`、`delivery/{summary.json,source-delta.json,rollback.md}`；`dev/交付/AskWay-0.4.2-typography-polish/`；更新 `dev/README.md` 当前能力和总验收入口。

**输出：** 可审查的新G5 debug包、源/资源绑定与SHA、A1–A8证据、已知限制、只撤G5的恢复材料。历史G1–G4包和完整原件保持。

- [ ] 产品源码冻结后构建最终APK，核对实际SHA、applicationId/原签名/versionName0.4.2/code7规则、min/targetSDK、原权限、20音频、2SO；记录对G4包的实际字节变化，不声称未测压缩收益。
- [ ] 候选之后若产品又改动，补相应回归与新包绑定；设备验收的包SHA必须对应交付包，不能以旧包安装记录证明新包。
- [ ] 给出最终185基线→G5实际变更的清单和完整pre-G5原件；只读演练恢复前置检查，不直接执行恢复、不误用pre-G4原件。
- [ ] 检查所有新文档链接和状态一致，summary分开记录implementation、automated、visual、device与fullUpgrade；只有本阶段与获准范围的整轮验收都完成才写Goal complete。
- [ ] 停止本次登记的自身进程，精确恢复获准临时设备设置/reverse/forward；工作区缓存尽量清理，但原件、未完成证据和旧拒删资料保留。
- [ ] 最终答复提供包、哈希、报告、测试结果、实际设备范围与剩余限制；整轮完成后给使用/交付说明，不再自行新增G6、发布、合并或新业务Goal。

最终验证沿用T0命令，使用新的 `verification-final-001`、独立evidence和 `g5-final-001` RunName；构建为 `& dev/scripts/build-android-workspace.ps1 -Task ':app:assembleDebug'`。最终产品结果通过且源码未变后，文档调整只需完整性/链接校验，不重复全量测试刷计数。

## 6. G5 完成矩阵

| 编号 | 必须满足的结果 | 任务/原验收 |
| --- | --- | --- |
| G5-01 | G4接手状态/完整pre-G5原件、安全目录与新基线可追溯 | T0 |
| G5-02 | 三档12字号映射准确，正文≥12sp，辅助11sp不承载重要正文/操作 | T1/A7 |
| G5-03 | 本地枚举默认/损坏回退/持久化正确，当前页即时、重启和切账号保持 | T1/T2/A7 |
| G5-04 | 应用切档不重建Activity/地图、不改变session/草稿/选择/版本/提醒/请求计数 | T2/A1–A6关联 |
| G5-05 | 全9布局、默认样式、动态弹窗、隐藏页/新建页/复用项完整覆盖 | T2/T5/A7 |
| G5-06 | 自有Canvas/Marker文字使用系统字体转换；图标缓存更新且map/路线/预算保持 | T3/T5 |
| G5-07 | Android浅深语义一致，弹窗/提醒/地图文字无硬编码低对比组合 | T3/T5/R5 |
| G5-08 | 最大档×系统放大下长中文、日期/金额/步骤、播放器/键盘/弹窗无关键截断重叠 | T3/T5/A7 |
| G5-09 | 实际可点击区域宽高≥48dp，祖先裁剪/横排重叠/地图手势与返回实测正确 | T3/T5/A7 |
| G5-10 | 层级与间距合理，骨架/加载/失败不混淆，忙碌重复操作禁用，应用过渡≤200ms | T3/T4/R5 |
| G5-11 | Web桌面/320/390及真实200%缩放可用，键盘/焦点/长文/关闭入口正常 | T4 |
| G5-12 | 新包A1–A8综合链路通过，旧数据、保存幂等、三模式、POI与提醒无回退 | T6 |
| G5-13 | 新回归≥431/72/335/414/432，原browser97+G4的37保留，新字体用例确实执行 | T6/A8 |
| G5-14 | 新APK身份/来源/设备证据一致，原真机或获准替代范围满足，文档/恢复完整 | T7/最终交付 |

G5包括最终整轮验收。只完成字号实现或只有主机测试不能关闭全部矩阵；也不能因为预算不足而改写未执行项。必要许可/设备未就绪时继续可独立工作并记录准确恢复入口，保持真实进展。

## 7. 许可与资料保护

本规划新增文件和修改总指南入口均在工作区；不运行产品、安装工具或操作设备。实际执行时，工作区内已授权的可逆实现和验证连续推进，不逐步问“是否继续”。

G4 的指定 MuMu/e34b 载荷许可不自动覆盖 G5 新 APK、物理手机、系统 font_scale/ui_mode 修改或宿主浏览器用户profile。必须先准备可审查的新包、哈希、备份及恢复计划，再按用户AGENTS.md第5条就必要外部写入列明命令、具体路径/目标、原因、预计大小/时长和清理方式并取得许可。已有当前明确授权则复用，不重复索取。

不凭截图像素猜设备密度/系统字体；读取实际配置时保护账号/密钥/定位信息。测试图片使用合成用户事实，截图和日志脱敏，不为自动测量关闭原安全保护。发现工作区外非预期写入立即报告，不自行删除修复。

最终scope若需替代真机，明确写入用户原话、适用项目与保留限制；不能把“继续”或允许某次安装解释为降低验收标准。未经批准不扩大任务到正式发布、商店签名、系统配置或生产数据操作。
