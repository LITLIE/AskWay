# 最终桌面复核（2026-11-30）

| 产物 | 字节 | SHA256 |
|---|---:|---|
| Windows安装包 | 121,754,127 | 4be2c5c987becd4de332b5b7a19f6a468fa43f22b10f67e2864fadd8cb7f05e8 |
| Web.zip | 257,942 | ba50e2de76888f7a52713957f34a8dea8e64450a20d237ef29e60279421c1054 |

最终包已覆盖安装、启动，5项实际UI检查通过，正常卸载exit0。服务46572已正常停止，50818端口关闭。当前包真实安装范围见installed-latest；同窗口断线恢复对应前一92f91包，完整主题字号升级对应旧83e9344包，分别保留准确范围。

Web功能修复380/380全回归通过；最后重复ID删除后类型检查/build及当前包实际唯一region/5项smoke通过。当前包内README在打包前已固定；安装后仅更新外部报告和manifest，没有再次改变包SHA。

截图检查：installed-latest/attraction-facts.png实际是发现列表，不能证明展开资料；资料由UI交互、唯一region和DOM文本支持。早前92f截图超时和2142两次脚本定位失败原记录保留。

指南中未执行范围：干净Windows环境、跨版本升级矩阵、shortcut实际点击启动、系统浏览器真实外链、物理GPS/完整高德道路。服务电脑准备仍要求已有Node22、依赖和dist构建；已在现有电脑验证PowerShell7及5.1入口、重复启动复用。普通用户只需安装客户端并输入维护者提供的LAN地址。

手工清理先前被自动审批拒绝，未重试。正常卸载已移除主exe、shortcut2、HKCU2；当前残留updater installer.exe121,754,127字节及工作区uninstaller139,065字节。原业务库、配置和MuMu未由最后桌面检查修改。
