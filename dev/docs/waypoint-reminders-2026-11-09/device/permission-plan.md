# G4 新载荷的设备操作许可方案

当前：用户已明确批准上述具体范围，G4设备验收及恢复清理已完成，结果见[最终清理](cleanup/final-cleanup-verification-001.json)。本方案是按用户AGENTS.md第5条提出的唯一具体外写范围；G3旧fd955许可不自动覆盖。

可审查新包：[AskWay-0.4.2-G4-waypoint-reminders-debug.apk](../../../交付/AskWay-0.4.2-waypoint-reminders/AskWay-0.4.2-G4-waypoint-reminders-debug.apk)，47544633字节，SHA-256 `e34b0d46eeb926dfdf914653a0a83618ee74b06de0cf0f4c7b1e352604548429`。com.askway.app / 0.4.2 / code7 / 原debug签名；主机测试与172构建输入绑定已通过。

只操作已存在MuMu Android12镜像 MuMuPlayerGlobal-12.0-1（预计127.0.0.1:7555；必须先核对实际序列号/Android12/实例，不匹配立即停），不操作15.0-0、其他应用或宿主系统设置。

命令范围：现有 `D:\AndroidSdk\Sdk\platform-tools\adb.exe -P 65081 start-server`、`connect 127.0.0.1:7555`及只读身份核查；`-s 127.0.0.1:7555 install -r <上述具体APK>`；专用API端口65082的reverse及AskWay PID的65083 JDWP forward；`shell am start/force-stop com.askway.app`、AskWay/正常权限页input/uiautomator，exec-out截图与run-as读取本应用Room/偏好；通过新包已含debug-only G4ForegroundSimulation进入原生产前台回调的受控位置测试。所有宿主认证副本、测试DB/profile/编译probe/日志/截图/JDI均在工作区 .agent_tmp/askway-g4/device 与本阶段device/证据内，外部现存工具和认证原件只读。

外写路径：设备/data/app、/data/user/0/com.askway.app、正常权限选择所需的设备运行时权限记录，以及仅本次/data/local/tmp/askway-g4-ui.xml；宿主仅现有镜像 `D:\Program Files\Netease\MuMuPlayer\vms\MuMuPlayerGlobal-12.0-1\` 中data/镜像、logs及运行缓存。若发现需额外宿主路径或不同镜像，停止并另外说明，不能扩大许可。

原因：G4-01/07/08–11/14与A2/A3/A6要求真实Android UI、真实Room/冷恢复及现场可见提示证据，主机或旧包不能替代。预计40–70分钟（含同点≥10分钟观察），新增约50–200MB；不安装依赖/SDK/模型，不启动新MuMu实例。

备份与清理：先在工作区保留旧fd955包与新包、记录已安装身份和当前后端/账号状态，独立测试账号与后端库不在原业务库造数。结束解除本次reverse/forward，仅结束登记的自身ADB/API/JDI进程，清设备精确UI临时文件；保留应用、用户账号/Room、旧包、原件与验收证据，不卸载、不pm clear、不删镜像。应用内后端/账号状态在记录和许可范围内恢复；发现非预期外写立即报告，不自行删除工作区外文件。

许可后恢复入口：先核对本方案SHA与实际包；为本阶段新建authorization记录，旧G3authorization文件只读；核对设备后进行Android推荐闭环→三模式Room/换端/生产冷恢复→前台A6受控移动→非干扰与收尾。未观察部分不得记通过。
