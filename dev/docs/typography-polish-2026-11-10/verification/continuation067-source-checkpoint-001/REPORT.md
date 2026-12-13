# 067 当前源码检查点与只读恢复预检

065六份主文档稳定后，使用既有finalize-typography-polish.mjs刷新source-delta.json，并运行verify-g5-rollback.mjs默认只读模式。本次仅source-delta及本新目录收到写入；没有apply、产品/Git/设备/主文档修改，没有安装下载。TEMP/TMP和Node缓存只在本目录。

旧128检查点完整字节保存在source-delta-before.json；当前130登记及source-delta-checkpoint.json复制件逐字节相同。当前清单129个文件、126个真实变更、1个自排除manifest路径；原登记130/完整pre-G5原件53保持，两条新增MapLabelLayout源/测试仍existed=false。既有原SHA、原件路径和每条当前路径逐项核对。

原工具默认预检exit0、applied=false、原件/当前SHA差异均0。其legacy字段hasFinalInventory=true只表示清单存在，不表示不可变Final、恢复已执行或T7完成。当前source-delta SHA为32d7ca8a117038db7c54ab7afc906060438a985662ee9940116ceda0892a0ea2；后续文档/源码改变应再刷新检查点。

独立verify.mjs实际完成1565项断言/0失败。所有192个013来源SHA/大小匹配；归档APK47,809,922字节、SHA883e24d539a4c94d286385d3ca6eb955544a76c3eab8345ae8aeb91df3c1c10b匹配。直接解析APK v2/v3签名块取得证书SHA57cbc3ce1650a8a3f99f7e3c3f70c7d97e05bdb744d62bf6fbf19874305cbcd1并验证signed-data签名；同时完整APK字节与已检查013 SHA一致。原身份com.askway.app/0.4.2/code7、min24/target34、20音频/2SO和原签名/native匹配记录保持。这不是新的设备安装或运行验收。

日志为finalize.log、rollback-preflight.log、verify-readonly.log；具体命令在commands.json。result.json包含每个当前文件、53原件和192来源及包签名的完整核对行。verify.mjs无参数时只读、只输出stdout；--record仅为本次首次写result.json，重复核验不要再传--record。

源文件/原件/恢复前置条件当前通过。完整A1–A8、T5/T6/T7、原账号/G4 Room/设置/端口进程恢复与Goal仍未完成；fullT7=false、fullGoal=false，不创建不可变Final声明。
