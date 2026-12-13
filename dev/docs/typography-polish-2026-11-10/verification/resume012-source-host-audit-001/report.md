# 候选012当前来源与主机归档独立审计

本次 FAIL：17项检查，1项失败。审计者只读取当前真实文件与已归档输出，没有运行产品测试或操作设备。

候选012 SHA `3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`；两个当前APK实物均47,946,022字节，归档191个构建输入的名称/字节/SHA与当前文件及离线构建绑定全部对应。原包名/0.4.2/code7/签名/权限/20音频2SO取自同SHA构建检查；没有重新调用包分析器。pre-G5清单实际128项，53份完整原件逐字节SHA匹配，75项原不存在状态明确登记。

标准归档实际读取52份XML，440项测试，fail/error/skip/stale均0；时间戳与本次开始时间、归档各行对应。原414个class/name对照全部保留，缺失0。Node入口server431/rules72/Web342全部退出0；工具20/8/7分列。

较晚的g5-candidate012-final-001纯JVM日志为461通过，但明确未配置Web导出，使用共享合成fixture；不能算当前Web导出复验。较早candidate010的continuation-final-002另有461和两份配置Web安全导出SHA，原日志与导出字节仍保持。010到012唯一APK输入变化为RouteStopEditorDialog.kt，未进入纯JVM显式编译范围；该展示修复必须由root的新包实际UI验收覆盖。纯JVM运行时没有保存完整逐源SHA清单，当前源快照/旧010生产输入子集匹配/修改时间早于最新运行仅作来源补充。

全部读取文件441份在审计前后保持字节一致；完整源清单在sources.json，逐项比较和XML行数据在result.json。

限制：

- This is a current-byte and archived-host-result audit, not a new product test run or device operation.
- The latest461 pureJVM log is candidate012-era shared synthetic fixtures; it does not replay configured Web exports. Earlier candidate010 configured-export461 evidence is listed separately.
- PureJVM did not compile RouteStopEditorDialog.kt; presentation repair requires fresh actual Android verification by the root. PureJVM logs did not capture a complete per-source hash manifest at execution; current source hashes, prior010 matched APK-production subset and file timestamps are corroboration, not a retroactive execution-time manifest.
- Standard freshness is checked against archived XML timestamps/start time and archive rows; no Gradle tests were rerun by this auditor.
- Package identity, certificate, permissions and audio/SO counts refer to the matching archived inspection/build provenance; this audit hashes the exact current APK bytes and does not rerun apksigner/aapt.
- No actual device SHA was queried here; installation/new-package A7/T6 and final recovery remain independent. Physical GPS/touch/API34+/instrumentation/real IME were not performed.
