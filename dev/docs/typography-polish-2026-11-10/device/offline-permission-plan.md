# G5 完整断网与冷恢复的追加具体许可

候选012仍为 `com.askway.app / 0.4.2 / code7`，47,946,022字节，SHA-256 `3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`。原身份/签名/20音频/2SO/191输入及实际安装已核对；不需要重装。仅现有 MuMuPlayerGlobal-12.0-1 / Android12 API32，既有专用bridge65091和API65092。

当前只读状态：airplane_mode_on=0、wifi_on=1、mobile_data=1，默认网络为已验证WIFI/wlan0。具体读取证据为offline-permission-readiness-001/result.json，未执行任何网络切换。

原G5安装/字号/主题与A4模拟器替代授权保留。为T6/A4完成设备断网，追加以下精确设备动作；仅切断测试API不能代替完整断网。

1. 在工作区稳定备份当前AskWay偏好和Room，记录当前飞机/WIFI/移动数据与默认网络。以正常`am force-stop com.askway.app`停止App后复制并校验db/wal/shm，再正常`am start -n com.askway.app/.MainActivity`。
2. 对指定模拟器执行`cmd connectivity airplane-mode enable`、`svc wifi disable`、`svc data disable`，并移除本次精确API映射`reverse --remove tcp:65092`。不修改宿主网卡、网络、注册表或其他VM；不卸载/pm clear、不直接改Room。
3. 核对实际无已验证默认网络、API映射不存在，冷启动读取本机已存用户事实/停留/顺序/未核验/执行版本，截图和实际View/Room比较。若平台仍有可用网络，保留未通过，不能把设置标志冒充断网。
4. 执行`cmd connectivity airplane-mode disable`、`svc wifi enable`、`svc data enable`精确恢复上述原状态，再恢复仅本次`tcp:65092` API映射并核对默认网络恢复。若ADB断连，使用同台模拟器的现有Android设置界面恢复原网络；不改宿主网络或重启其他VM。

设备写入涉及`/data/system/users/0/settings_global.xml`等网络设置、现有WIFI/电话服务配置（`/data/misc/`和`/data/user_de/0/`相应服务文件）、正常App缓存`/data/user/0/com.askway.app`；宿主仅既有MuMu镜像data/logs/cache。设置通常不足1MB，镜像增量预计不超过20MB，验证5–15分钟。主机所有备份、DB副本、截图、日志只在 `D:\AAA大三上\软件工程`。

恢复和清理：备份与失败证据保留，恢复原三个值/实际网络和API映射，不清用户数据、不删旧拒删目录。结束仅解除本次映射和自有进程。发现未列宿主写入立即报告，不自行删除补救。

授权依据：用户AGENTS.md第5条要求工作区外可能写入先列具体命令/路径/必要性/大小/时间/清理；当前G5许可方案未列网络开关操作，不能把“继续”解释为追加这些写入。获明确许可前只执行只读准备和不依赖网络切换的验收。
