# Task 1 独立评审

评审对象：`task-1-brief.md`、`task-1-report.md`、`task-1-review-package.txt` 中的首轮手机 UI 改造，以及相关现有 Fragment、Repository、DTO、进度、刷新和服务端字段编辑/校验上下文。评审分支为 `feat/mobile-ui-0.4.1`。本轮只读取源码和证据、生成本报告，没有修改产品代码、安装依赖、请求网络或运行测试/构建。

## 两项独立 verdict

| 评审维度 | Verdict | 依据 |
| --- | --- | --- |
| 规格符合性 | **NEEDS_CHANGES** | 一般布局层级、日期时间选择器、时间轴、提示分类、历史修订及现场主操作已落实，但直接使用条件编辑器的有效路径没有进入“核对条件”阶段。见 P2-1。 |
| 代码质量 | **NEEDS_CHANGES** | 未发现账号隔离、保存/修订、离线恢复、坐标/触发或音频生命周期的新增回归；唯一要求修复的问题是新增阶段判定错误依赖对话消息，而该依赖不覆盖已有的字段编辑输入路径。见 P2-1。 |

以上结论没有以缺少新包真机证据作为代码失败依据。修复 P2-1 后，应对改动范围做限定复核。

## 要求修复的问题

### P2-1 — 条件卡直接输入没有进入核对条件阶段

位置：`dev/askway-android/app/src/main/java/com/askway/app/planning/PlanningFragment.kt:162-165`；相关文案位于同文件 `172-183`。

新阶段计算只在 `state.condition != null && draft.messages` 非空时选择阶段 2。新旅行的草稿可以没有任何对话；用户展开条件卡，使用本轮新增的日期/时间选择器以及预算、地点等编辑器补齐条件，是现有有效流程。`PlanningRepository.edit` 在字段提交成功后读取新的草稿（同目录 `PlanningRepository.kt:128-142`），但服务端 `applyFieldEdit` 只返回字段更新结果，不调用对话消息持久化（`dev/askway-server/src/modules/dialog/service.ts:197-208`）；因此该路径的 `draft.messages` 仍为空。

结果是在条件已经修改、甚至全部补齐而可以生成路线时，页面仍高亮“1 · 说说想法”，并显示“从下方输入想法，问途会帮你整理旅行条件”。用户实际在核对条件，阶段显示却仍要求输入想法，违反 brief 的“Stages must reflect state”。

建议让阶段计算覆盖直接编辑条件以及恢复已有条件的路径，保留全新未填写草稿的初始阶段；无需改后端或 Repository 语义。验收应包含：空消息的新草稿 → 日期/时间或其他条件编辑成功 → 阶段 2；条件齐全但消息仍为空 → 阶段 2；生成完成 → 阶段 3；新建旅行与账号切换不继承上一旅行的阶段。

## 重点检查结论

- **日期/时间：** `PlanningFragment.kt:343-365` 从现有严格 ISO 本地日期和 `HH:mm` 初始化，月份索引正确，提交使用 `Locale.ROOT` 与固定两位格式。取消没有提交 listener。统一 `Dialog` 管理，session 改变与 `onDestroyView` 关闭；提交继续检查 captured Repository 身份和 `prefs.isCurrent`，随后仍由 `perform` 与 Repository 拦截并发/无效会话（`95-129`、`345`、`483`）。
- **提示分类：** `PlanningFragment.kt:257-273` 将路线不完整、validation violations、校验未通过、无可保存候选和未匹配端点放在独立可见文本；失败时的 adjustments 也保持可见。一般 notices 才折叠。服务端 validator 的 `passed` 由 violations 是否为空决定，uncertainties 导致 ESTIMATED（`dev/askway-server/src/modules/validator/service.ts:146-148`），因此没有将估算错误当作硬阻断。比较和保存复核仍显示完整提醒。保存和生成继续使用既有 guards。
- **站点编辑菜单：** `PlanningFragment.kt:406-448` 在 UI 不允许修改时只显示原因；菜单回调再次检查 captured Repository 和当前 session。移除和替换继续走 preview，再采用；`perform` 拦截 active operation，`PlanningRepository.preview` 继续拦截 busy、uncertain、needsRegeneration 并核对当前条件（`PlanningRepository.kt:169-180`）。未发现旧菜单状态可以绕过现有业务保护的有效路径。
- **真实路线数据：** 新时间轴使用 seq、plannedArrive/plannedLeave、stayDurationMin、waitMinutes 与 DTO 的 leg 时间/来源；未提供时刻显示待定，未使用示例时间或图片。卡片的日期、修订、缓存数量仍来自已有 JourneyCard/Revision/Snapshot，修订选择事件没有更换。
- **现场进度与讲解：** 新进度条按当前执行版本的 activityId 与真实 completed 集合交集计算（`TripDetailFragment.kt:252-260`），不将地图端点计入活动数。预览、全文和播放沿用相同的 `currentSpot ?: primarySpot ?: firstOrNull` 选择规则（`320-325`、`421-424`、`477-479`）；播放前更新预览，同版本内容刷新经 `ExecutionRefresh` 更新已选站再调用 `updatePrimary`，预览跟随真实新内容（`554-562`、`761-789`）。
- **控件与固定区域：** 新条件编辑及规划/列表主要操作采用纵向、全宽、wrap_content；新交互入口有至少 48dp 高度，文本使用 sp。规划输入和现场播放器是滚动区外的兄弟节点，没有覆盖滚动内容的叠层。现场权限/定位失败文本在折叠区之外，失败还会展开兜底控制（`fragment_trip_detail.xml:46-69`、`TripDetailFragment.kt:658-669`）；手动选择/到达、权限/系统设置、完整步骤/撤销、警示和在线参考刷新均保留。

## 验证证据与限制

实施报告记录 XML 27 份通过结构检查，以及 `git diff --check` 成功。控制代理另提供 `:app:testDebugUnitTest` 已实际编译并运行、`BUILD SUCCESSFUL` 的结果；测试总数由控制代理提取并记录，本报告不推测数量。评审未重跑这些命令。

静态结构检查能验证 binding/节点组织和保留入口，不能证明 Android 实际排版。新包仍应检查小屏、大字体、键盘、原生选择器确认/取消、折叠提醒和站点比较流程。播放器的 `tv_audio_source` 现在完整换行且没有最大行数（`fragment_trip_detail.xml:92-93`）；固定栏可能随字体和状态文字增高，应在小屏和大字体验收时确认滚动区仍有可用高度、播放/停止仍可触达。这是待设备核验的边界，当前没有实际裁切证据，未将其列为源码缺陷。

本报告以阶段判定问题作为唯一要求修复的发现；未发现其他可确认的新增业务或交互缺陷。
