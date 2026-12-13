# G5 新包与实际设备验收的具体许可方案

当前：用户已明确批准本文当前候选及同身份同签名仅G5视觉修复包范围，并明确批准所列原真机项目由本台MuMu替代；实际操作开始前仍核对当前设备与备份。不借G4 e34b授权或“继续”扩大范围。按用户AGENTS.md第5条准备以下可审查动作。

可审查候选：`dev/交付/AskWay-0.4.2-typography-polish/AskWay-0.4.2-G5-candidate-001-debug.apk`，47,551,296字节，SHA-256 `f6ecc6892e4f900ea41ec087589928bd66d02b2a2d6eba668ab501d38409ccaa`。原包名/签名/版本/权限、20音频、2SO及189构建输入已检查；[包说明](../../../交付/AskWay-0.4.2-typography-polish/说明.md)和[完整原件/只读恢复](../delivery/rollback.md)可先审查。

## 目标与命令

只操作已经存在的 MuMuPlayerGlobal-12.0-1 / Android12，旧记录序列号127.0.0.1:7555。先核对实际实例/系统/已安装AskWay及当前状态；不匹配则停，不启动/切换其他VM。ADB使用现存只读 `D:\AndroidSdk\Sdk\platform-tools\adb.exe`，主机认证/配置副本与输出全部定向工作区 `.agent_tmp/askway-g5/device/`。

授权命令组：

- `adb -P 65091 start-server`、`connect 127.0.0.1:7555`、身份/配置/包信息只读查询；专用ADB服务日志、认证、TEMP均在工作区。
- `adb -P 65091 -s 127.0.0.1:7555 install -r <上述具体APK>`；普通AskWay `am start` / `am force-stop com.askway.app`，正常input tap/swipe/keyevent/uiautomator；不卸载、不pm clear、不直接改业务数据库。
- 本次API端口65092的reverse与AskWay PID的65093 JDWP forward；用已经存在的JDK/SDK读取真实UI/字体/布局/地图对象，实际production AppPrefs选档及已含debug-only G4ForegroundSimulation受控位置，不安装instrumentation依赖/运行时或伪造平台结果。
- 读取并保存原设置后，设备 `settings put system font_scale 1.0` / `1.3` / `2.0`，`cmd uimode night no` / `yes`；验证真实Resources配置，不把2.0当系统上限。结束精确恢复原值及原night模式（包含auto等原状态），原缺失值按原缺失恢复。
- 正常系统权限/定位页操作仅用于已列的前台定位拒绝/粗略/允许/关闭和生命周期矩阵；读取/备份本应用Room、偏好与原APK，截图exec-out保存在工作区。uiautomator只用本次 `/data/local/tmp/askway-g5-ui.xml`。

## 工作区外写入路径、必要性、大小/时间

设备：`/data/app`（覆盖APK与优化载荷）、`/data/user/0/com.askway.app`（本机字号枚举及隔离测试账号正常缓存/Room）、`/data/system/users/0` 下font_scale/ui_mode/运行时权限/定位设置记录、本次精确UI临时文件。宿主仅现有镜像 `D:\Program Files\Netease\MuMuPlayer\vms\MuMuPlayerGlobal-12.0-1\` 的data/镜像、logs与运行缓存。如果需要其他宿主路径或其他VM，停止并重新列明，不能擅自写AppData/系统TEMP/注册表等。

必要性：G5-04至09/14、T5及A7要求新包真实字体/布局/触摸/浅深证据，T6要求真实App/Room/冷恢复/POI/提醒的综合链路。主机JVM、XML或旧G4图不能替代。预计1–3小时，设备/现有镜像新增约50–250MB（APK约47.6MB、dex/cache及测试状态）；截图/日志/完整备份预计100–500MB全部在工作区。没有依赖/SDK/模型下载、宿主全局设置或服务安装。

## 备份、恢复与清理

先捕获当前真实已装APK/SHA、账号/后端/字号/主题/权限/Room，并保留完整原件于工作区。使用独立服务DB和测试账号，不在原业务库造数、不打印凭据/完整供应商URL/真实轨迹。原账号与Room按真实前后字节/事实核对，正常UI回到原执行版本；不以直接改Room补验收。退出时恢复授权临时设备设置和权限/状态，解除本次reverse/forward，只结束本次登记自身进程，删除设备精确UI临时文件；保留App/用户数据/旧包/原件/失败证据与拒删目录。任何非预期外写立即报告，不自行删除补救。

候选后如实际UI发现缺陷，只做G5字号/布局/深色修复，先记录新包/哈希和对应重测。若用户明确批准“后续同签名同身份、只含G5视觉修复包覆盖安装”的范围，可在该具体范围内续验；否则每个新SHA安装前重新取得明确许可。

## 最终原真机范围

原要求仍有物理手机的字号/触摸/现场定位和完整链路。安装MuMu的许可不自动调整该范围。最终必须补齐物理手机证据，或用户另行明确批准以本台模拟器真实App/SDK/Room、受控前台位置与鼠标/模拟触控替代A1选点排序/权限、A4跨端冷恢复/离线、A7三档浅深与系统放大/触摸，以及整轮A1–A8新包综合流程中的原真机项目。

若批准替代，物理GPS/物理触屏/API34+非线性/instrumentation未执行均作为具体限制保留，模拟器不能改称物理真机。用户原话及适用项目写入acceptance/summary；未获明确调整或补证时相关最终项保持未完成。
