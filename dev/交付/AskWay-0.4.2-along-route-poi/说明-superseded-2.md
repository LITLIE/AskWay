# AskWay G3 沿途 POI 最终主机 debug 包

本包在当前未提交G1/G2成果上新构建，未commit/push/merge/release。工程、自动化与真实A5已交付；本次Android实际SDK/设备及物理位置证据仍待验收，Goal没有标完成。

- 最终文件：`AskWay-0.4.2-along-route-poi-debug.apk`，47,332,570字节。
- SHA-256：`1c4b66bd44d63a5734a362f2b88272fd49a6b1b4c6bfa2403290ccd3c49785aa`。
- com.askway.app，0.4.2/versionCode7，minSdk24/targetSdk34，ARM64/armeabi-v7a。
- 实际证书SHA-256：`57cbc3ce1650a8a3f99f7e3c3f70c7d97e05bdb744d62bf6fbf19874305cbcd1`，与原签名一致。
- 四个G3规划/现场POI资源已实际检查，20原MP3/原native SDK保持；没有新SDK。

本次构建为2026-11-06 19:32:08–19:33:03（Asia/Hong_Kong），:app:assembleDebug -RerunTasks，exit0。实际签名/包名/版本/ABI/资源/包SHA本次检查exit0，见[最终包核验](../../docs/along-route-poi-2026-11-06/delivery/apk-final/result.json)。原2bfd…中间包与说明-superseded-1.md保留，不用作最终验收。

代理覆盖安装与设备SDK/Room输入需要当前聊天AGENTS第5条具体外写许可，历史ADB授权不扩大。本次尚无ADB/安装/设备通过声明。覆盖时不先卸载或pm clear；[实际验收入口](../../docs/along-route-poi-2026-11-06/device/USER-ACCEPTANCE.md)与[许可范围](../../docs/along-route-poi-2026-11-06/device/permission-plan.md)区分MuMu/物理手机/合成位置。

[源码精确回退](../../docs/along-route-poi-2026-11-06/delivery/rollback/README.md)默认只读预检，恢复开工时实际G1/G2原件，非HEAD。设备覆盖回退是另一次需明确授权的操作。
