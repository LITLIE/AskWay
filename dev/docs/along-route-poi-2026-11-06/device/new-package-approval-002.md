# 修复包指定 MuMu 安装许可

主机工作已完成：406服务端/72规则/288Web/299标准Android/317独立JVM，浏览器13/19/23/8/17/17分别fresh通过；两个Android范围有重合。版本预算、发布确认、冷草稿交接独立源码审核闭环。实际新包和来源见[修复包说明](../../../交付/AskWay-0.4.2-along-route-poi/版本意图修复包说明.md)、[包审计](../delivery/apk-version-intent-002/result.json)及[源变化清单](../delivery/source-delta.json)。官方G3分类截图灰底与MuMu展示恢复限制保留，未宣称全设备通过。

新载荷：D:\AAA大三上\软件工程\问途立项\dev\交付\AskWay-0.4.2-along-route-poi\AskWay-0.4.2-G3-version-intent-debug.apk

大小 47348954字节；SHA-256 09a83e9f96672ad6bf35e48b07148c22731e1e6fdf29d44a15aaaf565830e001；com.askway.app/0.4.2/code7，原证书57cbc3ce1650a8a3f99f7e3c3f70c7d97e05bdb744d62bf6fbf19874305cbcd1。原f05与备份保留，新包未安装。

申请操作仅面向已核对的MuMuPlayerGlobal-12.0-1、127.0.0.1:7555，既有专用ADB65071：

`adb -P 65071 -s 127.0.0.1:7555 install -r <上述APK>`

随后复用原已限定的本次专用端口reverse、AskWay正常启动/权限/地图隐私及导航回退、分类/成员/加入保存和版本明确选择、截图/SDK对象及fit计数、真实Room只读捕获与冷恢复。设备/data/app、/data/user/0/com.askway.app、必要安装运行元数据和/data/local/tmp/askway-g3-ui.xml及对应宿主D:\Program Files\Netease\MuMuPlayer\vms\MuMuPlayerGlobal-12.0-1\data.vdi与该VM缓存/日志会写入；所有新主机API库、profile/cache、认证目录、日志和证据仍仅工作区，原ADB认证文件只读。预计20–40分钟，新增约50–200MB。结束关本次专用进程、解除本次精确reverse/forward及自身UI临时文件，保留应用、缓存、镜像和恢复材料，不pm clear/uninstall，不改全局display或操作其他VM。

当前许可状态：APPROVED_BY_DIRECT_USER（记录于 2026-11-07T00:35:02.834Z）。用户之前明确批准的是f05载荷；本次09a83不同，按聊天AGENTS.md第5条外写先许可及第7条仅被批准具体操作范围，需新载荷明确答复。未获答复不安装。

直接答复：允许安装09a83新包并继续指定MuMu验收。用户手动恢复标签后仍进不去，不能记为UI恢复通过。授权只覆盖本文09a83及原限定设备操作，原ADB认证只读，禁pm clear/uninstall/VMrestart/globalconfig仍保持。receipt位于workspace/.agent_tmp/askway-g3/device/adb-host-001/authorization-09a83-001.json。
