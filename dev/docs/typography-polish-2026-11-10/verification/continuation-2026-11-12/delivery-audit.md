# G5 续接独立交付审计

审计日期：2026-11-12。只读检查现有文件与 SHA；没有构建、测试、设备操作或恢复。唯一新写入为本报告。以现有最新候选为准，不将采集轮次编号当作 APK 候选编号。

## 当前载荷与原件

- 最新候选是 **009**，不是任务接手时提到的008。实物 `dev/交付/AskWay-0.4.2-typography-polish/AskWay-0.4.2-G5-candidate-009-debug.apk` 实际 47,946,022 字节，SHA-256 `e47556ed9e8198131fd39f833a0e3089311c95f40e22ac7fa6fd77a188e5c3ca`。
- `delivery/candidate-inspection-012/result.json` 中191个源/资源构建输入逐项重新计算 SHA，**全部匹配当前字节**。该归档记录原包名 `com.askway.app`、0.4.2/code7、min24/target34、原签名、20音频、2SO与权限通过；本审计没有重新执行 aapt/签名工具。
- `.agent_tmp/askway-g5/before/originals.json` 共125登记路径，其中52份完整 pre-G5 原件；52份原件本次逐项 SHA 全部匹配。来源是未提交的 G1–G4 当前完整字节，不是旧 HEAD/pre-G4。
- `device/candidate-009-install-001/result.json` 归档安装成功、实际 SHA 和偏好保持。本审计没有新查询设备。
- 009仅补播放器播放/停止等宽；`verification/player-actions-green-001/result.json` 记录 API32、大档、系统2.0，两按钮各146×52.33dp、正文90px、各一行和原帧目视。

## 必须继续的验收

| 范围 | 已有证据 | 仍须补齐 |
| --- | --- | --- |
| T0/T1、G5-01/02 | 新基线、12字号、52原件、独立偏好与资源验证 | 最终清单一致性仍留T7 |
| T2、G5-03/04/05 | 主机偏好/订阅/隐藏页/复用与窗口接线通过 | 当前包输入光标、滚动/返回栈、隐藏/新建/复用、已开/后开弹窗、账号切换和冷启动的真实状态保持 |
| T3/T5、G5-06..10 | 当前009 player绿证据；`main-baseline-010/result.json` 已有36样本通过；其 actual-audit 为1974检查通过；`main-stress-010/result.json` 已有18样本通过 | 完整同包压力审计/像素对比/逐图目视，全部窗口，Canvas/AMap现有对象与图标更新，相机/路线/预算保持，实际48dp可达/祖先裁剪/键盘，播放器忙音频/提醒共存 |
| T4、G5-11 | 真实200%方法、组件布局35、原浏览器97与G4独立37归档通过 | 独立Web审计核对现有源码绑定；有新Web源码变动才补受影响组 |
| T6、G5-12/13、A1–A8 | 当前生产backend准备、Web/主机跨端457与筛选Gradle7 | 009实际自由设点排序→三模式/建议→采用撤销→保存→Web/Android读取→Room冷/断网→前台位置/POI→提醒→切字号继续；独立事实对照；七站≥8/过滤配额/SDK详情；六条/十分钟不重复/关闭零/返回不退款；最新修复后完整注册回归 |
| T7、G5-14/A8 | 候选身份/输入/原件当前匹配 | 设备验收SHA与最终交付一致；文档/完整登记清单/只读恢复演练；原账号/服务/偏好/Room、font_scale/ui_mode和自有端口/进程精确恢复；最终报告与Goal完成记录 |

`main-baseline-010` 的部分 `clippedTargets` 是滚动边缘，固有尺寸通过不能证明完整点击可达；不能简单将其全部判成产品缺陷，也不能以 `passed=true` 关闭 G5-09。`main-stress-010` 的原始 result 通过尚不能代替完整审计和目视。

008的 `main-baseline-009` / `main-stress-009` 中“009”是采集轮次。`windows-baseline-011` 是008载荷的48窗口历史证据，必须读取 `apkSha256`，不能凭目录编号当009最终通过。所有旧001–008矩阵可保留为历史，不累计为同包最终验收。

用户明确批准本台MuMu替代列明原真机项目和同签名同身份、仅G5视觉修复包；物理GPS/物理触屏/API34+非线性/instrumentation仍未执行，最终须保留这些限制。当前既有授权应复用。

## 收口时需要纠正的结构化状态

`delivery/source-delta.json` 生成于2026-11-11T03:13:24.452Z。本次与当前文件对照，有 **13项 SHA 落后**、**7个新增登记路径未纳入**；这表示当前恢复预检应该拒绝，不能强制恢复。原件完整无损。

落后13项：MainActivity.kt；fragment_account.xml、fragment_planning.xml、fragment_trip_detail.xml；verify-workspace.mjs；contract.md、ui-inventory.json、progress.md、REPORT.md、delivery/summary.json；AppTypography.kt；G5TypographyInspection.kt；verify-typography-colors.mjs。

未纳入7项：selection_control_tint.xml；g5-adb-transport.mjs、g5-adb-transport.test.mjs、g5-adb-bridge.mjs；verify-typography-viewport.mjs、typography-viewport.test.mjs；candidate-009 APK。

`acceptance.md` 的总表仍写多项 not-run，README仍写实际Android未执行，rollback仍写设备备份未完成；这些与后续局部实际证据不一致，需在真实验收结论明确后更新，历史段落按历史保留。`delivery/goal-completion.json` 尚不存在，符合当前未完成状态，最终关闭时再生成。

`summary.automated.current` 仍为标准436/51fresh、JVM457；`deviceFixes.fullRegressionAfterLatestFixes=pending`。新增日期时间4测试已注册，因此不能将旧436/457当最新产品修复后的最终完整回归；实际新计数须以运行结果为准，不推算作通过。

## 主机安全执行入口建议

以下均用已有工具，产物仅在工作区。应由主执行者串行运行并保存独立新证据；本审计没有执行。

1. Git根启动已有Node22，使用新 `.agent_tmp/askway-g5/verification-final-...` 与 `docs/typography-polish-2026-11-10/verification/workspace-final-...` 环境运行 `dev/scripts/verify-workspace.mjs`。该脚本内部把子进程 TEMP/TMP、NODE_DISABLE_COMPILE_CACHE 和独立DB导向工作区，并拒绝覆盖旧证据。
2. `dev/scripts/build-android-workspace.ps1 -Task ':app:testDebugUnitTest' -RerunTasks`。脚本使用只读现有JDK/SDK/Gradle，离线、不自动下载，Gradle/Android用户目录/java.home/TEMP/TMP都在工作区。开始时间先记录，再以 `dev/scripts/archive-g5-android-tests.mjs` 新名称归档fresh XML；保留失败/陈旧结果。
3. `dev/askway-android/scripts/run-pure-jvm-tests.ps1 -JavaExecutable 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' -RunName 'g5-final-...'`。脚本只读既有依赖、输出在Android工程 `.agent_tmp/pure-jvm-tests`，禁止安装补依赖。
4. 最后产品/文档冻结后，运行 `dev/scripts/finalize-typography-polish.mjs` 更新登记清单，再 `dev/scripts/verify-g5-rollback.mjs` **不带 --apply**。Node进程设置 `NODE_DISABLE_COMPILE_CACHE=1`，若需临时目录则使用工作区 `.agent_tmp`；恢复脚本只读模式检查路径/junction/身份/全量当前SHA与原件SHA。

源码不变的文档更新无须反复全量产品测试；完成有效最后一次完整回归和同包视觉/链路验收后，做文档/链接/恢复清单完整性检查即可。
