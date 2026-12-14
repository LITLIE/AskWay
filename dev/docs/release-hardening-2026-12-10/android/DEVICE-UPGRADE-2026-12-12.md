# 2026-12-12 MuMu 安装升级后数据保留

已核验 MuMu 用户 0 从 AskWay 0.4.2 debug / versionCode 7 覆盖安装 AskWay 0.5.0 debug / versionCode 8。使用 `adb install -r --user 0`，未卸载应用或清除数据。两个版本 Room schema version 均为 3，Room identity hash 相同，无需 schema migration。

升级前后的 SQLite `integrity_check` 均为 `ok`，`exec_progress`、`owned_snapshots`、`trip_state`、`room_master_table` 和 `android_metadata` 的行内容逐表完全一致。SharedPreferences 的账号、用户 ID、会话 token、服务地址、主题和文字大小均与升级前一致；实际界面显示已有登录账号与 3 份本机行程，打开了缓存中的当前安排。

测试期间创建的 Android 用户 10 已停止并删除。设备当前用户为 0，当前只剩用户 0；应用保持在 0.5.0 debug。用户主题 LIGHT、字号 STANDARD，系统字号、自动旋转、旋转角度及硬键盘设置均保持原值。未对 PICO 设备写入。

软键盘复测时输入框收到焦点，Sogou 输入法报告显示请求成功，但 IME Insets 高度仍为 0，屏幕没有显示键盘。这项未通过。截图：[软键盘复测](soft-keyboard-recheck-2026-12-12.png)。机器可读的脱敏数据对照见 [device-upgrade-preservation-2026-12-12.json](device-upgrade-preservation-2026-12-12.json)。

该设备结果覆盖 MuMu 的 x86_64 debug APK。ARM release 安装、实体手机 GPS/室外路线和不同厂商输入法仍需各自验收。
