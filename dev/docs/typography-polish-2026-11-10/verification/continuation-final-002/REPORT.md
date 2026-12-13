# 候选010 / Web最终展示修复的主机全回归

2026-11-12，以当前候选010与Web最终六处summary修复源码执行新的 `continuation-final-002`。没有重放刚完成的浏览器97+37，也没有由本任务安装/操作设备。001证据与旧XML均保留；002使用新输出、缓存/临时目录与独立fallback数据库。

| 注册验证 | 本次结果 |
| --- | --- |
| Server / rules / Web | 431/431、72/72、342/342，0失败/跳过 |
| Android标准Gradle | 440，52 fresh suites；failure/error/skip/stale均0 |
| 标准原名称保留 | 原52份XML名称与旧440个testcase名称全部保留；直接对照T0原414名称，缺失0 |
| 独立JVM | 461，通过；与标准有重叠，分别计数 |
| 新Node圆角契约 | 7/7，另计；不当作Android布局或字形验收 |
| 原工具与静态 | transport/bridge20、viewport8；12字号/161角色/45颜色保留，exit0 |
| 候选/源码绑定 | `11c3bcfebdf03fe60034ae0473eafda2c25542faf98360f1edf84d6531de97b4`前后相同，191输入before/after匹配 |

四个执行阶段 workspace、标准Gradle、XML归档、独立JVM都exit0。runner在声明通过前强制检查上述计数下限、fresh52、XML/testcase名称、当前候选SHA与源码，不以进程退出0代替计数和freshness。

实际使用本轮新的Web安全导出：

- G1 `browser/regression-disclosures-001/g1/cross-end.json`，SHA `c5444a3c84d375b05e65e4de0a2fa65733a03df8e3b0cd544b25b54f87269fb8`。
- G3real `docs/waypoint-reminders-2026-11-09/browser/regression-g3-full-090/g3real/cross-end.json`，SHA `7393007cd92ab75302ca97e1131f24538b2faab92a4f67c50e36e5349fcf728c`。

Gradle/JVM通过实际配置导出走生产DTO、仓储、OwnedSnapshotCodec、TripCacheRepository与恢复断言；HTTP/DAO仍为测试边界，不推断实际Room磁盘/设备/物理GPS。系统放大和真实字形仍由010实际UI证据独立验收。

所有HOME/USERPROFILE/AppData/XDG/PS模块缓存/TEMP/DB均显式在工作区。JVM读取现有工作区Gradle依赖cache，标准Gradle保持现有脚本的offline/不下载工具/工作区JVMhome与cache设置。没有覆盖旧结果、原件或拒删目录。

完整阶段日志/状态见 `result.json`；紧凑汇总 `host-summary.json`。52份新XML见 `verification/verification-continuation-final-002/android-standard/`；旧XML及之前构建日志备份在 `standard-before/`。独立JVM完整输出在 `android-jvm.log` 与 `dev/askway-android/.agent_tmp/pure-jvm-tests/continuation-final-002/`。

主机结束后再次逐文件核对原浏览器新重放冻结的Web/src与server/dist，均匹配，见 `browser-binding-after-host.json`；浏览器原97+G4独立37继续引用 `browser/regression-disclosures-001/acceptance.json`，不因这次主机验证重复累计。
