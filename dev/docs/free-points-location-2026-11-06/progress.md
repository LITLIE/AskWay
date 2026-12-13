# G2 执行进度 — 2026-11-06

当前基线feat/mobile-ui-0.4.1，HEAD fa29d3f6969dee739b122a0e6f45a87a3f1dc061。G1未提交成果69/69归档哈希匹配，缺失/不匹配0。完整原件819个、28,919,601字节及原G1 APK已保存到工作区 `.agent_tmp/askway-g2/before/`；该目录是恢复资料，不清理。

| 任务 | 状态 | 下一步/证据 |
|---|---|---|
| T0 | 通过 | 新基线337/72/166/173/188，standard stale0；baseline/source-audit.json |
| T1 | 实现及自动化/UI指定范围通过 | Web28生产会话与原G1编辑器46项，浏览器真实DOM；MuMu编辑/候选/应用/保存V2 |
| T2 | 实现及搜索验证通过 | server16/Web10，真实供应商3次ONLINE；MuMu实际类型化搜索/确认；Android真实IME仍待手机 |
| T3 | 实现、浏览器/状态及真实Web SDK通过，待Android/物理触屏 | Web真实SDK8组含三个角色鼠标取点/实际Polyline身份稳定；受控触屏投影单列；MuMu上下移动，Android拖拽尝试未算通过 |
| T4 | 实现、门控/生命周期通过，待设备权限矩阵 | Web20、Android标准/JVM：粗略展示、精确/讲解独立门控、3秒流与静默到期；原生Chromium合成定位 |
| T5 | 实现、状态/浏览器及真实Web SDK通过，待Android现场定位/手势 | Web实际Marker/Circle/setCenter及真实鼠标平移/滚轮，位置明确合成；Android双页及现场物理GPS待验 |
| T6 | MuMu实际跨端/生产Room通过，物理手机待用户 | Android UI保存V2→Web UI读/改/stay16保存V3→Android读；强停/专用后端不可达/实际Room两次精确比较；同签名覆盖与实际安装SHA |
| T7 | 工程回归/包/评审/文档已交付，续接复测通过 | 再次353/72/231/225/243，standard225/28 suites/stale0；14统一检查exit0，APK与819原件/69G1/16受保护源码复核匹配；旧浏览器13/19及新23保留；默认只读精确回退 |

决策：继续在实际G1工作区实施；不切main、不新开旧HEAD工作树、不安装依赖、不提交或发布。已批准详细设计无需重复设计审批。每次执行单独保存命令/退出码/计时；失败及stale XML不算通过。

T0初次快照命令在git diff输出参数处失败（exit1）；已复制原件全部重新逐哈希验证后完成剩余快照，未覆盖原件。修复只影响本阶段记录参数。

设备边界：用户明确允许ADB默认认证目录的必要写入；adbkey/adbkey.pub仍为2024-07-08修改时间，未观察到修改。首次无设备后，用户改为可用则使用现有虚拟机，否则自行验收。MuMu127.0.0.1:7555、Android12、ARM64转译，开始AskWay未安装，先建立实际G1缓存后覆盖G2。当前最终APK已实际安装，账号/缓存未清；真实生产Room schema4/DB v3，V3四点2途经16分钟精确比较通过。专用后端/Vite和本次ADB服务已停止。不能将虚拟设备结果称为真实手机/现场GPS或全断网通过。androidTest既有依赖缺失，不安装下载；源码未编译/执行，实际生产磁盘证据单列。

Web接线曾误用buildPointsFromPlan参数，类型检查exit2；核对原builder活动/库/完整journey签名后修正，类型检查exit0。StrictMode关闭/恢复的生命周期代次独立于草稿revision，迟到应用仍失效；新用例红→绿已记录。所有旧测试断言保留。

阶段末核对发现baseline/source-audit的初次摘要字段全为null，完整T0 manifest与原件完好；错误摘要保留，新核验819/819与69/69后修正，未改造旧测试执行结果。Android评审F1–F5及恢复标签/评分错误、Web三个P2均红→绿并最终复审关闭；评分String?与服务端字符串契约一致。

当前最终新包SHA-256 `1fec7b439ca896911175d178491cf1dd2abb9e136e45a50c1f797bd7ec614c16`，47,366,269字节，0.4.2/7/com.askway.app，原签名、ARM64、20音频。实际设备base.apk SHA相等。交付副本在 `dev/交付/AskWay-0.4.2-free-points-location/`，原G1与历史交付保留。

续接对话保留原用户“可用则使用虚拟机，物理手机自行验收”的授权安排。本次未启动ADB或改设备，产品源码未变；新的临时profile/测试库/命令输出均在工作区。收尾前11份文档、汇总与校验脚本原件保存在 `.agent_tmp/askway-g2/resume-before/`。独立追加真实AMap Web SDK验证，受控SDK旧23组和物理GPS层分别记录，不把合成浏览器位置当现场定位。

新browser-g2目录的可选清理被自动审批拒绝（仅显示blocked by policy），143.67MiB保留；旧G1清理拒绝与恢复备份继续保留，没有换工具绕过。下一步仅需 [用户真实手机验收](device/USER-ACCEPTANCE.md)，结果按 [G2-01至12](acceptance.md) 更新；当前Goal未标完成。G3入口见REPORT末尾，总指南中沿途POI另行实施。

真实Web SDK续接结果8/8、exit0、pageerror0，见 [result](browser/real-sdk/result.json) 与 [报告](browser/real-sdk/REPORT.md)。官方SDK/真实鼠标与合成定位/受控触屏分别记录，原受控23组保持独立；失败尝试完整保留。收尾将此新增证据纳入汇总和精确回退路径，旧回退manifest保存到history，默认只读预检，不执行Apply。
