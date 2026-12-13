# G2 对话续接记录 — 2026-11-06

原对话因模型调用错误中断，已有G2实现、工程回归、debug包、MuMu跨端与生产Room证据。续接在实际未提交G1/G2工作区进行；用户此前已明确授权虚拟机验收，物理手机由用户自行验收。本次没有重新实现功能、操作ADB或修改产品源码。

| 本次执行 | 结果 | 新记录 |
|---|---|---|
| Node统一检查 | 14项exit0；服务端353、规则72、Web231全部通过，类型检查与构建通过 | [计数](resume-node-1/verification.json)、[命令](resume-node-1/run.json) |
| Android标准 | 225项、28 suites；失败/错误/跳过/stale0；31任务全部执行 | [命令/XML入口](resume-standard-1/run.json) |
| 独立JVM | 243项、失败0；与标准组有重合，分别计数 | [命令](resume-jvm-1/run.json)、[JUnit日志](resume-jvm-1/tests.log) |
| G1与交付保护 | 819原件、69归档、16受保护源码全部匹配，分支/HEAD/暂存不变 | [完整性](resume-integrity-1/result.json) |
| APK | 0.4.2/7/com.askway.app、原签名、20音频、47,366,269字节；构建输出与交付SHA相等 | [重新核验](../delivery/resume-apk-1/result.json) |

本次命令使用 `.agent_tmp/askway-g2/run.ps1` 记录起止时间、参数、退出码和实际数量，TEMP/TMP/缓存/隔离库及浏览器profile均留在工作区。Node28.750秒、Android标准177.734秒、JVM44.965秒。Android仍消费本阶段 `browser/g2-final/cross-end.json` 的安全测试导出，经生产codec/仓储恢复；实际Room磁盘仍由原MuMu设备证据独立证明。

原G1 13组、旧流程19组、G2受控SDK23组浏览器记录和MuMu AndroidV2→WebV3→Android/生产Room记录完整保留。实际Web SDK补充探针另存 `browser/real-sdk/`；其结果与合成定位、物理手机层保持独立。所有失败尝试保留，最终验收范围以对应result.json及 [逐项矩阵](../acceptance.md) 为准。

实际AMap Web SDK最终第7次探针 [8/8通过](../browser/real-sdk/result.json)，命令 [exit0/24.627秒](../browser/real-sdk/attempt7-command/run.json)，pageerror0。真实鼠标取点覆盖ORIGIN/WAYPOINT/DESTINATION，显式确认保留身份/角色/停留/备注；真实SDK10个Polyline与地图/fit在位置和草稿更新时不变。两张截图的SDK complete事件与真实底图/覆盖物已核对；非关键瓦片网络失败次数保留。原生Chromium位置为合成fixture，触屏长按和有效样本间覆盖物身份分别标注受控事件/回调；不扩为物理GPS或真实触屏。观察器只转发真实SDK方法，未使用替代SDK。前5次失败、第6次成功及最终第7次全部保留；复现源码见 [独立SDK报告](../browser/real-sdk/REPORT.md)。

收尾前11份文档/汇总与校验器原件保存在工作区 `.agent_tmp/askway-g2/resume-before/`。G1 before-image和精确回退资料继续保留；回退只执行预检，最新清单/预检见 [回退入口](../delivery/rollback/README.md)。本次没有申请或扩大外部写入许可，不清理曾被拒绝的目录，不提交/推送/合并/发布。
