# AskWay G3 沿途 POI 中间 debug 包

**此为首个中间包。后续4096片段计算边界修复和完整聚合成员交互尚须新构建。保留本包及检查记录，不用它作最终设备验收或最终G3包SHA；最新可安装包由G3 delivery/summary.json明确指定。**

本包在当前未提交 G1/G2 成果上新构建，未 commit/push/merge/release。G3 工程实现和自动化已交付；Android 实际 SDK/设备与物理定位证据仍须按 G3 矩阵执行，不能以本包构建成功称完整 Goal 完成。

- 文件：`AskWay-0.4.2-debug.apk`，47,332,570 字节。
- SHA-256：`2bfd355cc9c4fd4969c7172ebca2c7321358c8272dfd7d4a948e16629f9c30c0`。
- 包名 `com.askway.app`，versionName `0.4.2`，versionCode `7`，minSdk24 / targetSdk34。
- 实际证书 SHA-256：`57cbc3ce1650a8a3f99f7e3c3f70c7d97e05bdb744d62bf6fbf19874305cbcd1`，与原调试签名相同。
- ARM64 / armeabi-v7a；20 份原 MP3 和 2 份原 native SO 逐项内容 SHA 全相同，没有新增 SDK。
- 编译资源包含 `btn_planning_pois`、`tv_planning_pois`、`btn_tour_pois`、`tv_tour_pois`。

构建为 `:app:assembleDebug -RerunTasks`，实际 2026-11-06 18:48:31–18:49:27（Asia/Hong_Kong）执行退出0。签名、包名/版本、ABI、资源与包体检查本次退出0，见 [新包检查](../../docs/along-route-poi-2026-11-06/delivery/apk-1/result.json) 与 [原音频/native 完整性](../../docs/along-route-poi-2026-11-06/delivery/native-audio-integrity.json)。构建输出与本交付副本 SHA 相同，较 G2 包小33,699字节；该包体差异不会被当作功能验收。

覆盖安装保留原应用数据；不要先卸载、pm clear、清原 Room 或用旧设备截图验收新包。代理执行设备安装/运行须取得当前聊天 AGENTS 第5条具体外写许可；历史ADB授权不扩为本次设备写入。设备步骤及范围见 [G3用户验收](../../docs/along-route-poi-2026-11-06/device/USER-ACCEPTANCE.md)。

源码回退见 [只撤G3工具](../../docs/along-route-poi-2026-11-06/delivery/rollback/README.md)，默认只读预检。设备覆盖恢复为单独需授权操作，不能与源码回退混用。
