# Task 1 实施报告

实施范围：用户已批准的问途首轮手机界面改造。Android UI 源码在 `feat/mobile-ui-0.4.1`，本任务未改版本、后端、Repository、构建脚本、签名配置或其他成员文件，未提交、推送或安装依赖。

## 具体变化

- 共用背景改为暖白 `#FAF8F3`，配合海蓝、深墨色文字及较清晰的次级文字。日间与夜间资源提供相同完整颜色集合，符合当前 `Theme.Material3.Light.NoActionBar` 的实际使用方式。
- 规划页一直显示“说想法—核对条件—看路线”三个阶段，当前阶段由草稿、消息、路线及重新生成状态确定；比较、保存前复核、结果待确认、已保存各有对应提示。对话历史与必要提示保持可见。
- 条件编辑按“出行时间与地点”“预算与交通”“偏好与同行要求”分组。各编辑入口纵向全宽显示字段和现值，适应较窄屏幕和文字换行。
- 出行日期使用原生 `DatePickerDialog`，从现有严格 ISO 本地日期初始化；出发时间使用原生 `TimePickerDialog`，从现有 `HH:mm` 初始化，使用 24 小时制与固定两位格式。取消没有提交回调。所有提交继续检查 captured Repository 身份和当前 session，所有弹窗统一由 `Dialog` 成员管理并在 session 变化、视图销毁时关闭。
- 路线每站采用编号、竖线、景点名、到达/离开时间、停留时长和交通来源构成时间轴。时间、时长、等待开放和交通均来自当前 DTO；未提供的时刻明确显示待定。移除、替换和查看安排原因归入单一次级入口，移除/替换仍先比较再采用。
- 一般出行提醒默认折叠，以数量与展开入口呈现；路线不完整、硬校验 violations、不可保存状态、未匹配起终点和不可行时的调整建议始终显示。核对服务端 validator 后确认 `violations` 决定 `passed`，`uncertainties` 导致 `ESTIMATED`，因此估算与未知信息不会被错误当作阻断。原有生成、canSave、采用、保存复核和不确定结果禁用条件均保留。比较与保存复核中的提醒仍完整展开。
- 行程卡突出真实出行日期，显示当前展示修订号；查看/继续游览保持主要入口，历史修订选择保持次级入口。缓存数量、离线说明、原有修订选择与执行身份规则未改变。列表主要操作改为全宽纵向排布。
- 现场页突出第几站、到达状态、下一站及主要到达/完成操作。增加从真实已完成 activityId 计算的进度条，以及与原全文按钮选择规则一致的真实讲解预览。固定播放器仍在路线滚动区之外；音频来源/失败说明去掉截断，定位失败文本仍在折叠区之外。手动讲解/到达、权限设置、完整步骤与撤销、全部警示、在线参考刷新均保留。

## 修改文件

路径均位于 `dev/askway-android/app/src/main/`：

- `res/values/colors.xml`
- `res/values-night/colors.xml`
- `res/values/themes.xml`
- `res/layout/fragment_planning.xml`
- `res/layout/fragment_trip_list.xml`
- `res/layout/item_trip_card.xml`
- `res/layout/fragment_trip_detail.xml`
- `res/layout/item_planning_stop.xml`（新增）
- `res/drawable/bg_stage_idle.xml`（新增）
- `res/drawable/bg_timeline_number.xml`（新增）
- `java/com/askway/app/planning/PlanningFragment.kt`
- `java/com/askway/app/trip/TripCardAdapter.kt`
- `java/com/askway/app/trip/TripDetailFragment.kt`

## 验证与自查

工作目录：`D:\AAA大三上\软件工程\问途立项`。

执行命令：

```powershell
& '.venv/Scripts/python.exe' -B 'dev/askway-android/scripts/check-layout-structure.py'
git diff --check
```

XML 检查输出（exit code 0）：

```text
fragment_trip_detail.xml: one scroll content child; expanding list; 14 required controls reachable in scroll hierarchy
fragment_trip_list.xml: scrollable travel cards; account/configuration removed from travel list
fragment_planning.xml: draft scroll and fixed composer; generation/comparison/review/retry controls present
Parsed 27 XML files. Static component structure checks passed.
```

`git diff --check` 无输出、exit code 0。实施前同一 XML 检查也通过，当时为 24 份 XML。

源码自查覆盖：新增 binding ID 与动态时间轴 binding 已对应接入；通知切换状态在新计划、新旅行、账号变化和视图销毁时重置；现有会话身份检查保留；日期月份索引与两位格式正确；所有新编辑按钮采用至少 48dp 的 MaterialButton；必要操作不依赖横向裁切标签；原列表刷新、离线缓存恢复、导航返回与音频生命周期处理未改动。

本任务没有增加纯计算或业务工具，也没有添加镜像样式/源码的测试。完整 JVM 回归和 Android debug/release 构建由控制代理统一执行，以免共用缓存并发写入。没有运行 Gradle、网络请求、依赖安装或向工作区外写入；本任务没有产生额外临时缓存。

## 限制与评审关注

- XML 检查能证明组件结构与保留入口，不能证明 Android 实际渲染。新包仍需真机检查小屏、大字体、键盘弹出、原生日期时间确认/取消、折叠提示、菜单比较采用和固定播放器的实际布局。
- 本任务尚未取得 Android 编译或真机运行证据；必须以控制代理后续构建与独立评审结果作为交付依据。
- 讲解预览最多显示五行，完整正文仍通过全宽“展开讲解全文”入口访问；音频来源和失败说明完整显示，较大字体时播放器可能增高，需在真机验收中检查可用滚动空间。
- 一般提醒与阻断提示按现有 DTO 与 validator 语义区分；后端如以后新增新的阻断字段，需要对应更新客户端呈现。此次没有改变当前保存/生成业务决策。

## 独立评审修复：无对话的条件编辑阶段

评审定位到阶段 2 原先要求 `draft.messages` 非空。已核对服务端 `applyFieldEdit` 和 Android `PlanningRepository.edit`：字段编辑会更新条件及同步草稿，但不会持久化对话，所以用户直接编辑条件时可能仍显示阶段 1。另一个相关事实是首次 `loadDraft` 也会设置 `needsRegeneration=true`，不能把该标记本身当成用户已经编辑过条件。

修复仅涉及 `PlanningFragment.kt` 的界面阶段判断与对应提示：

- 展开分组编辑即记住本次旅行已经开始核对，收起时不回退阶段。该 UI 记忆在新旅行、账号变化和视图销毁时重置。
- 实际日期/时间/地点/预算/人数/时长/步行、交通选择、必去/不去、宠物、备注、未匹配地点及已确认状态都可证明已开始整理条件，不再依赖对话记录。
- 既有 `createdAt` 与 `updatedAt` 的不同也作为持久化编辑证据。已核对服务端 persist 对每次条件操作递增更新时间，因此“不带宠物”或空列表等与初始默认值相同的明确选择，收起编辑、切页和重新恢复草稿后仍能进入阶段 2。
- 当前有效路线仍进入阶段 3；保留路线但待重新生成时回到阶段 2。完整条件需要重新核对时显示生成提示；初次空白草稿不受首次读取的 `needsRegeneration` 误导，保持阶段 1 和欢迎内容。没有对话的条件编辑也不再宣称“想法已记录”。

源码路径自查覆盖：空白草稿及默认三种交通方式；展开后收起；仅选择宠物/必去；选择默认“不带宠物”/清空列表；编辑后切页与草稿恢复；当前路线及待重新生成路线。Repository、API、后端、生成/保存禁用规则没有修改。

修复后执行同一 `python.exe -B .../check-layout-structure.py`：exit code 0，27 份 XML 全部通过；`git diff --check` 无输出、exit code 0。以上是结构与源码检查，Android 重编译及独立复审由控制代理继续执行。
