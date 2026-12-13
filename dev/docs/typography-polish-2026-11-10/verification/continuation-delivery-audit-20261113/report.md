# 候选012交付来源与恢复绑定独立核对

本次读取当前文件、归档主机输出及恢复材料，并按 root 授权修正三个当前交付文档。未运行产品测试、构建、浏览器、设备操作、恢复预检或恢复应用；完整 G5/T5/T6/T7 与整轮 A1–A8 验收仍未完成。

交付候选012及 Android 构建输出实际均为47,946,022字节，SHA-256均为 `3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`。191个源码/构建输入逐项当前SHA与字节均匹配同SHA包检查；build-binding.json当前SHA为 `630af6827ec0b71054512face82a450697c055ae185d2bd845dc2c9bbf617742`，与包检查所绑定SHA一致。签名、权限、版本、20音频与2SO身份取自该同SHA归档检查，没有重新调用分析器或读取设备APK。

| 独立组 | 归档核对结果 | 最终门槛 |
| --- | --- | --- |
| server / rules / Web | 431 / 72 / 342，23个实际入口退出码均0 | 431 / 72 / 335 |
| Android标准 | 52 XML / 440项，failure/error/skip均0；UTC时间戳均晚于开始时间；原414 class/name缺失0 | 414 / 45 fresh suites |
| 最新012独立JVM | 实际原日志 `dev/askway-android/.agent_tmp/pure-jvm-tests/g5-candidate012-final-001/tests.log` 为461通过；合成夹具，未配置Web导出 | 432 |
| 旧010独立JVM | continuation-final-002为461、两份Web导出单列保留 | 不与最新461相加 |
| 原浏览器六组 | 最新regression-disclosures记录19/13/23/8/17/17共97，原名称保持；各记录来源当前匹配 | 97独立计数 |
| G4浏览器 | 最新独立37及174来源当前匹配 | 37独立计数 |
| 当前Web对比焦点 | resume-web-contrast-paired-002为146/0、789可见样本、最小文字4.979249635595271:1、9源当前匹配、40捕获几何记录 | 与业务和设备结果分列 |
| 当前Web特殊窗口 | resume-web-special-001为132/0、466可见样本、13源当前匹配 | 与146和业务结果分列 |

当前Web原生200%证据记录宽1366/DPR1变为683/DPR2，外窗宽1366不变。native-zoom-method-001只证明方法探针；当前产品证据来自paired002和special001。早期web-contrast-focus-004的102项虽当时通过，但CSS/PlanComparison/Timeline三源现在不同，已明确保留为历史，不计为当前且不与146相加。浏览器上游Context/数据/回调及各SDK范围仍保留原记录的限制。

完整pre-G5备份当前128条登记：53份完整原件逐项SHA一致，75项原不存在。恢复清单source-delta.json仍为2026-11-11T03:13:24.452Z生成、118登记/117文件，SHA `100a5fb5cc10648ef266d3bd92045a5bafbb8de35d033f337b3dc00c152b2126`；当前21文件SHA与清单不同，10项新登记尚未被该清单覆盖。旧rollback-readonly-002只覆盖107/52，resume-static-001最终记录为2026-11-10，不能作为012最终恢复干跑。

finalize-typography-polish.mjs只更新登记源码清单；verify-g5-rollback.mjs默认只读，校验完整原件、当前SHA、登记身份、路径与链接边界，遇差异拒绝。本次未执行这两个入口。root应在最后授权文档/源码修改后刷新清单，并保存新一轮只读预检；`--apply`没有在本次执行。设备账号/G4 Room/字号/主题/端口/自有进程最终恢复仍独立待T7。

此次文档修正前，完整副本及SHA已保存在工作区 `.agent_tmp/askway-g5/continuation013-doc-backup/`。只改了：

- delivery/summary.json的当前JVM路径/作用域、当前Web146与来源链接，追加旧102历史对象并更新时间。
- dev/README.md当前G5入口第14行，指向最新97/37及35/146/132证据。
- 交付说明当前主机/浏览器段，明确最新012合成461、旧010导出461、当前146/132及旧102历史。

JSON解析有效，八项文档不变量检查均通过：最新JVM入口正确、旧010导出对象未变、146/102分列、所有其他summary属性未变、五项剩余工作未变且完成状态仍false、候选001历史尾段未变、README仅当前第14行改变、更新证据链接存在。这里的文档检查不累加到任何产品回归计数。

具体当前SHA、来源差异、缺少登记与文档before/after SHA见同目录result.json。后续主文档、source-delta或恢复预检更新需要新证据，不能重用本次“恢复未收口”状态声称已完成。
