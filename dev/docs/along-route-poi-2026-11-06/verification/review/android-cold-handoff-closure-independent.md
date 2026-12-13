# Android 冷草稿选点交接：独立闭环复核

本次为当前工作树的独立只读源码复核，模型 GPT-6.1 Sol。目标为 PlanningFragment、AlongRouteSelectionIntent（含 AlongRouteOperationCompletion）、AlongRouteColdHandoffTest 和独立 JVM 脚本；关联阅读原 repository / 现场 inbox offer / root 冷交接诊断。只读时钟在复核过程中返回 2026-11-06 18:03:56 UTC，不将它称作完整运行起止时间。未构建、执行测试、操作设备/ADB/浏览器、调用供应商或访问业务数据库；只新增本报告，没有修改产品、测试或其他报告。

**结论：原冷 loadDraft 在 still-active finally 渲染后无人消费 inbox 的时序缺口已由当前源码关闭；未发现本次改动新增的可操作 P1/P2。** 此结论是源码闭环判断，不是修复后新包的设备验收。

## 完成回调与无挂起任务时序

`PlanningFragment.kt:203–229` 捕获 repository 和 ownerView，先设 uiBusy 并 render，再以 `CoroutineStart.LAZY` 创建原 action job，随后依次 `operation=job`、arm completion、`job.start()`。因此，即使 action 没有任何挂起就完成，finally 和完成回调也能看到已经登记的同一 job，不会出现 launch 同步执行完、最后再把过期 job 覆盖回 operation 的竞态。

finally 的原 render 继续发生在 job 尚 active 时，`consumeAlongRouteSelection:642` 因 operation.isActive 返回，冷读取期间不会提早消费。job 正常完成后，`AlongRouteOperationCompletion:38–41` 只注册一个 invokeOnCompletion 并 post 一个 callback；callback 验证 completion generation、job 已非 active、当前条件，生产 completed lambda 额外验证 `operation===job` 后清 operation，再直接调用 consume。没有用额外 render、fitRoute 或重复读取绕过时序。

实际 callback 的 current / ready 判断包括同 ownerView、同 repository、prefs.isCurrent(session)、RESUMED、无 uiBusy、repository.state.busy=null 和无 uncertain。消费本身再次检查 resumed/busy/active operation，并通过 inbox 的 scope、epoch、目标 prefId、120 秒和合法坐标校验。inbox.consume 在检查时清空唯一 pending 项，因此正常冷 load 完成后只交付一次，后续 render 或 completion 不会再次交付该项。

## 隐藏、取消、切换与新任务

取消 job 的 completion cause 非 null，不 post。ensureSession 的实际 session 替换和 onDestroyView 都 invalidate lease 并取消旧 operation；ownerView/repository/session 检查拒绝旧界面或账号结果。新的 perform 会 arm 新 generation 并替换 operation，旧 callback 即使已排队也不能通过 lease 和 job identity 双重检查。

页面 hidden 时 isResumed=false，排队 callback 不消费或弹窗；未被消费的普通交接意图仍在 inbox，恢复 RESUMED 时由原 ensureSession/render 重新检查，只有尚未过期且目标匹配才处理。若意图已进入明确 newDraft 操作，隐藏/取消/目标变化会阻止其 afterCompleted 插入，不会迟到将地点应用到其他草稿。这里不声称跨隐藏恢复会自动重放已经消费的新草稿意图。

同 session 的旧 job 完成时，正常 finally 更新 uiBusy；启动新 job 后旧 completion 不会把新的 operation 清空。源码没有新增计时器、轮询、定位订阅、语音或 follow 行为。

## 新草稿的目标和失败边界

`consumeAlongRouteSelection:648–652` 在一次性消费 newDraft 意图后，调用原 `newPlanning()`，并把插入交接放到该 job 的 afterCompleted 中。回调要求结果确实为 PlanningOutcome.Data<PlanningDraftDto>，当前 preference.prefId 与 created.condition.preference.prefId 相等、当前 draft.journeyId 与 created.journeyId 相等，而且原选择仍处于 120 秒窗口。该回调只有在前述 owner/session/view/job/ready fence 通过后才运行，随后 requestPoiInsertion 仍再次校验当前 session 和编辑状态。

原 repository 的 newPlanning 继续要求 expectedPrefId，校验 owned condition、非空 journeyId 和新 prefId，再替换内存草稿。失败/不确定/取消不会由 completion 自动 create 第二次；原 inbox 已消费，没有 render 自动重复 newPlanning 的路径。插入仍进入显式位置/名称/停留确认和既有 stop editor，不直接条件 PATCH、confirm、generate 或 save，也不改原已保存执行版本。

跨页只携带一项 G2 PointCandidate 及短期 scope/epoch/目标/时间元数据；completion helper 仅持有 job/current/post/completed 回调。没有新持久化字段，provider ID、context、collection 和原供应商内容未进入交接数据。

## 现有断言与主机记录

已静读新增 4 项真实 coroutine / inbox / repository 行为断言：冷 load active 时零消费、job 结束后恰好一次且无条件写；stale current / invalidate / cancel 不交付；新 job 使旧 lease 无效，错 prefId 和过期意图拒绝；明确 newDraft 在其创建 job 完成后一次插入，newPlanning 一次而其他写为零。测试使用实际 Job 生命周期和排队 callback，不以源码字符串顺序替代这些行为。两处标准模块边界不能 smartcast 的 nullable fixture 已用断言后显式非空读取；未据旧编译结果声称当前版本通过。

独立 JVM 脚本已将该 suite 加入编译 sources 与 JUnitCore 路由清单；仍复用既有 JDK/固定只读 JAR 和 workspace 输出，未新增依赖安装、下载或外部缓存入口。

只读读取以下 run.json 后保留精确范围：

| 归档记录 | 实际结果 | 解释 |
| --- | --- | --- |
| [cold JVM green-1](../android-cold-handoff-green-1/run.json) | 317 tests、fail/skip 0、exit 0 | 既有主机记录，本审查未重跑；与标准有重合 |
| [cold standard green-1](../android-cold-handoff-standard-green-1/run.json) | exit 1、294 tests/35 suites、staleXml 35 | 编译失败后的旧 XML，不能作为本次 passing |
| [cold standard green-2](../android-cold-handoff-standard-green-2/run.json) | 299 tests/36 suites、fail/error/skip/stale 0、exit 0 | 复核时已归档最终运行，结束 2026-11-06 18:04:18 UTC；本审查未执行 |

行为 control red/green 补充记录在本报告创建前未读取到，因此不替它们作通过声明。原 [root 冷路径诊断](android-cold-handoff-root.md) 和 [publication 独立闭环](android-publication-closure-independent.md) 均保留；实际新包冷启动交接仍需后续批准与设备证据。

## 开始与收尾内容绑定

四条目标路径开始、收尾均实际重算 SHA-256/bytes，4/4 前后相同，未观察到审查窗口内目标源码变化。它只证明下列内容的本次绑定，不代表整个未提交工作树永久冻结。

| 路径（相对 dev） | bytes | 开始/收尾 SHA-256 |
| --- | ---: | --- |
| askway-android/app/src/main/java/com/askway/app/planning/PlanningFragment.kt | 62308 | aaee0bb38bcc177aa15d9ee33a2c98f87da22bb5eda7808a2bd0bdac3617ff24 |
| askway-android/app/src/main/java/com/askway/app/planning/AlongRouteSelectionIntent.kt | 2444 | 4b7f686086283616d21eb02891e265ab7e002ac0bfecaae49b2f380c2a21fe83 |
| askway-android/app/src/test/java/com/askway/app/planning/AlongRouteColdHandoffTest.kt | 7120 | e75bc5ee61ccc01e2f9ca34a37fe0a20aa5ffd845c1aff7d86fe8125d061bc18 |
| askway-android/scripts/run-pure-jvm-tests.ps1 | 14152 | 4bd0e60b8090d5e5c3d929af8b42ef3e12f8544f213d41cb5495158f82e6f340 |

publication 独立报告仍为 SHA-256 `19bbdfd013a34223207df88848f488e4b47c03ea480ab47732cdd63f598ed51d`。本报告未把此前主机测试、新 API 源码或旧 APK 的安装权限扩展为任何修复后设备／实际厂商通过。
