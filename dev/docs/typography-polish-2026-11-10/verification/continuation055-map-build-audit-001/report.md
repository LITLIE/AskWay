# 055 当前052/013主机与APK字节独立核验

2026-11-14T02:07:41.519Z。只写本新目录；未修改产品、主文档、原件、helper或APK，未操作设备/浏览器/HTTP/既有进程。收到root明确构建结束通知后才读取完成APK。

当前标准真实53份XML共455 testcase，failure/error/skipped/stale均0；XML声明数、实际testcase、独立fresh metadata及Gradle31任务实际执行一致。原52suite/440 testcase名字逐项全部保留，新增15。独立JVM476日志SHA匹配，focused GREEN41/0、保留RED40/6；默认只读verify-change未带--record新执行93 sourcechecks退出0，完整stdout/stderr及精确调用/sourceSHA记录在本目录。53真实pre-G5原件独立SHA/字节匹配，130登记中两新路径仍原不存在。

新build-binding passed/exit0/offline/before-after匹配，192输入当前逐项SHA/字节一致；与012原191相比恰好4个既有生产输入改变、187保持、1个MapLabelLayout主源新增。该组不重复统计成业务测试或实际设备证据。

原012完整APK47946022字节/SHA 3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d，新013完整APK47809922字节/SHA 883e24d539a4c94d286385d3ca6eb955544a76c3eab8345ae8aeb91df3c1c10b。按中央目录与local header精确关联，在内存解压每个条目，核对真实解压长度及CRC，再直接比较完整Buffer、SHA和字节：20个MP3和2个SO共22条全部相同。没有只比较名称或压缩大小，未提取到外部目录。原APK与新APK比较后再次whole-SHA保持。

002 identity inspector包名com.askway.app/0.4.2/code7/原签名权限已通过并与本次build-binding SHA绑定。可提取的PKCS7公开证书/SPKI哈希前后相同，未输出Key/Token/完整URL；公开证书读取不称独立APK v1/v2签名密码学验证。

source-manifest保存146份完整证据/源码副本与SHA；host-analysis有53 XML/440旧名/192输入/53原件逐行事实；apk-assets有22条实际解压比较。通过范围仅host安装前置检查，fullG5/fullA7/fullUpgrade/deviceVerified/actualRendererVerified均false。真实新包画面、透明命中、字体主题、marker/相机/预算及其余整轮设备项由root串行验收。

verify.mjs只读复核源副本/原件、192输入/53原件、53 XML与全部旧名、两个APK whole SHA和22条解压字节，不运行测试、编译或设备采集器。
