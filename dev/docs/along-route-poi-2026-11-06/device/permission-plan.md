# G3 新包的设备操作许可范围

**最终主机包已完成并经原签名/版本/资源检查。以下是本次将请求的具体设备范围；尚未取得授权或执行设备操作。**

当前尚未取得本次设备外写许可，未执行ADB/安装/设备输入。只读主机检查发现MuMu前端进程，安装目录为 `D:\Program Files\Netease\MuMuPlayer`。存在12.0-1与15.0-0两个镜像，不能根据旧报告盲用另一个虚拟机；先确认被批准的ADB序列号/Android版本，再严格限定目标。

可审查新包：工作区 `dev/交付/AskWay-0.4.2-along-route-poi/AskWay-0.4.2-G3-debug.apk`，SHA `f05fe3a8a18f216e7d8c35cc06808eee654af2b99db60edc0c8af6ef08624ec6`，47,332,570字节，原签名/com.askway.app/0.4.2/7。签名和四个G3资源本次检查通过。

拟请求：仅当前指定MuMu（历史序列号127.0.0.1:7555，执行前须验证仍对应12.0-1）与AskWay/其正常权限页面。主机ADB认证文件只读既存文件，不修改；主机新认证/临时目录、数据库、profile、证据、日志均工作区。专用ADB端口与本次隔离API端口独立，不改系统服务或网络设置。

拟执行范围：`adb install -r <上述APK>`；设置仅本次专用端口reverse；启动AskWay、正常输入/切页/分类/详情/导航回退/确认加入草稿/保存；读取UI/截图/实际Room及WAL用于脱敏比对。UI dump可用设备 `/data/local/tmp/askway-g3-ui.xml`，截图优先直接exec-out写工作区，不在设备另建截图。输入前核对前台包名与display，仅AskWay或其系统许可页面可输入，不操作其他应用。

设备会写 `/data/app`、`/data/user/0/com.askway.app` 及指定UI临时文件；MuMu因此修改被批准镜像目录中的data.vdi及本机虚拟设备缓存。对12.0-1对应 `D:\Program Files\Netease\MuMuPlayer\vms\MuMuPlayerGlobal-12.0-1\`，对其它镜像必须先另行明确确认，不能扩大范围。

预计20–40分钟，新增数据约50–200MB（APK47MB、dex/Room/地图缓存）；不下载SDK/模型/依赖。结束关闭本次专用进程/解除reverse，清本次精确UI临时文件；保留原应用、账号/Room和必要恢复资料，不卸载/pm clear，不删除镜像或改系统定位/全局网络。发现未批准的其它外写立即报告并停止，不自行删除。
