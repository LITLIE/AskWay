# Task 2 — 手机规划模块完成记录

日期：2026-10-16。范围：Task 2 规划模块；标准 Gradle、跨模块检查和最终交付由 root 集成者执行。

## 已实现

- 首页欢迎与两条可填入输入框的示例；登录跳转「我的」；固定底部输入；按当前账号的 Draft 恢复持久化用户/助手消息。
- 条件摘要逐项编辑：日期、时间、时长、起终点、预算及口径、人数、步行上限、必去/不去、交通方式、宠物同行。缺失、冲突、未匹配地点和字段说明直接展示。只有缺失/冲突已解决才能确认生成。
- 路线业务结果保留 `OK`、`NO_FEASIBLE`、`TIMEOUT_NO_CANDIDATE`、`TIMEOUT_WITH_CANDIDATE` 数据，包括调整建议；路线卡展示站序、时间、原因、起终点、终点交通、来源和所有核实提示。
- 现有 `SimpleMapView` 展示景点位置与站序，文案明确连线只是顺序示意；实际交通时间来源为每段的在线参考或自有估算。费用和步行不完整时明确标记待核实。
- 移除和替换使用 `recompute` 提案；比较原/新路线、汇总和变化后才采用。采用成功保存撤销凭证；撤销用当前方案凭证与原撤销凭证执行。
- 保存复核展示原路线与最新交通核对及变化；显式确认后使用 reviewToken 与原 expectedVersionNo 保存。成功提供「查看行程，准备出发」入口，调用 `showTripList()`。
- 新建旅行使用当前 expectedPrefId；原已保存历史保留。编辑条件清除在线方案及短期凭证，要求重新生成。

## 状态和身份审计

`PlanningRepository` 的 API client 捕获不可变 SessionContext；请求开始和返回校验 `isCurrent`，并用 RequestGeneration 检查请求代数。Draft/Condition 校验稳定 userId 与 prefId；对话编辑与确认校验捕获的 prefId。生成前读取条件，生成后重新读取并比较完整 Preference（含 revision），条件变动时丢弃候选。普通保存和保存复核确认前重新检查条件。局部调整和采用/撤销依赖服务端签名凭证的原条件守卫，不用客户端原始活动冒充已采用方案。

采用/撤销/保存丢失响应或取消均保留原 Pending 操作；重试直发原 token/receipt/expectedVersionNo，期间禁止其他条件修改、生成或保存。取消仍向协程调用者传播。畸形保存成功载荷也保留不确定锁。条件写入不确定后使用只读 Draft 恢复；读回失败（包括业务失败/登录过期）保持锁定，只有成功读取自有草稿才解除。

`VERSION_CONFLICT` 不自动换保存基准；显示明确提示并要求用户重新生成。`PLAN_REGENERATION_REQUIRED` 使旧路线不可保存。新生成是显式新操作，可以建立新的保存基准。最新版本读取失败时基准置未知，保存保持禁用。

`PlanningSession` 是普通 ViewModel，只保留进程内 repository；没有 SavedStateHandle、Bundle 序列化、SharedPreferences/Room 写入。原路线、provider payload、proposal/undo/review/receipt 一律仅内存。保留标签页不会重新加载 Draft；旋转时 ViewModel 保留内存状态，已发出的视图协程取消会留下相应不确定操作。进程重启需从服务器 Draft 恢复条件/消息并重新生成路线。账号/服务器 scope 或 epoch 改变时重建 repository，清空旧输入，旧结果不发布。

## 实际验证证据

工作区内独立 JVM runner：`.agent_tmp/askway-commercial/run-planning-tests.ps1`；既有外部依赖只读，TEMP/TMP/JVM home/编译产物均在工作区。

- 初始 RED：`.agent_tmp/askway-commercial/planning-red/tests.log`，12 项测试、11 项失败，检验了占位仓库的缺失行为。
- 基础 GREEN：`.agent_tmp/askway-commercial/planning-green-completion/tests.log`，12/12 通过。
- 边界 RED：`.agent_tmp/askway-commercial/planning-edge-red/tests.log`，20 项、3 项失败（生成重试、保存复核条件变化、不确定条件恢复再次失败）。
- 边界 GREEN：`.agent_tmp/askway-commercial/planning-edge-green/tests.log`，20/20 通过。
- 业务恢复 RED：`.agent_tmp/askway-commercial/planning-condition-red/tests.log`，21 项、1 项失败（1002 读回失败误解除条件不确定锁）。
- 当前 GREEN：`.agent_tmp/askway-commercial/planning-condition-green/tests.log`，21/21 通过，退出码 0。
- XML 使用 PowerShell XML parser 读取成功，根元素 LinearLayout。
- 集成者第一轮标准 Gradle 已编译 Android 源码和资源。该轮测试读到补测代码早于修复，出现上述三个 RED；最终统一 Gradle 单测/构建由集成者再次执行，本记录不宣称最终构建完成。

21 项覆盖：超时候选、无解建议、会话迟到、生成期间条件变化、编辑立即失效、保存复核及原基准、原载荷保存/采用/撤销重试、畸形成功数据、不确定取消、预览不修改活动条件、外部端点禁止保存、错误账号 Draft、旅行新建、VERSION_CONFLICT/PLAN_REGENERATION_REQUIRED、生成失败重试，以及条件恢复网络/业务二次失败。

## 文件与集成契约

本任务修改/新增：

- `app/src/main/java/com/askway/app/planning/PlanningRepository.kt`
- `app/src/main/java/com/askway/app/planning/PlanningState.kt`
- `app/src/main/java/com/askway/app/planning/PlanningSession.kt`
- `app/src/main/java/com/askway/app/planning/PlanningFragment.kt`
- `app/src/main/res/layout/fragment_planning.xml`
- `app/src/test/java/com/askway/app/planning/PlanningRepositoryTest.kt`
- 本报告。

既有 `PlanningApi.kt` 与 `PlanningDto.kt` 已核对并直接复用，未扩大其契约。Fragment 调用 `ApiClient.createPlanningService(session)`、Activity `showAccount()`/`showTripList()`；这些契约已由集成者提供。未修改 MainActivity、ApiClient、账号、行程、执行逻辑或全局资源；未执行 Gradle、git mutation、安装、下载、浏览器或 adb。

## 尚待集成者验证的范围

本阶段交接时，标准 Gradle 最终单测、debug/release 构建和最终审查由集成者接续执行。没有真机或模拟器运行证据；布局手感、键盘/小屏、无障碍和实地地图/交通需要试用核验。规划页地图使用位置示意，不展示第三方实际导航折线；行程游览地图保留原独立实现。条件/消息重启恢复依赖服务器连接；该模块没有新增离线草稿数据库。所有任务写入在工作区内，未发现工作区外写入。

当前状态：上述阶段交接待办已由最终集成执行；交付恢复中的复核与修正状态以[交付与验证报告](交付与验证报告.md)为准。设备安装和运行边界仍待真实验收。

# 最终集成界面补充

主代理补齐了条件摘要与详细编辑折叠：默认展示日期/时间/人数、起终点、预算、时长、交通与步行约束，缺失/冲突提示持续可见。详细字段按按钮展开，避免长表单占据主流程。开始对话或生成方案后收起欢迎卡；生成、比较、复核与保存的新结果会滚动进入视野。此次仅修改 PlanningFragment/XML，未改变 repository 或凭证状态逻辑；最终统一编译与测试由集成记录核实。
