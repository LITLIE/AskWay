# 问途 AskWay 0.5.0 产品体验版

2026-11-30。当前源码在 `问途立项/dev`，基线92af36c，分支feat/product-experience-20261129。安装文件均在本目录；各历史候选子目录仅供追溯。

## 下载与使用

| 文件 | 用途 |
| --- | --- |
| [AskWay-0.5.0-debug.apk](AskWay-0.5.0-debug.apk) | Android当前005，适合原debug签名安装及本轮MuMu |
| [AskWay-0.5.0-release.apk](AskWay-0.5.0-release.apk) | 同源码release签名构建，适合既有release签名安装 |
| [AskWay-0.5.0-Windows-x64-Setup.exe](AskWay-0.5.0-Windows-x64-Setup.exe) | Windows x64安装客户端，连接统一局域网服务 |
| [AskWay-0.5.0-Web.zip](AskWay-0.5.0-Web.zip) | Web静态构建，站点须将/api代理到相同后端 |
| [AskWay-0.5.0-source-changes.zip](AskWay-0.5.0-source-changes.zip) | 相对基线的完整改动文件与tracked补丁，不是独立完整仓库 |
| [USER-GUIDE.md](USER-GUIDE.md) | 安装、连接、规划、社区与服务维护说明 |
| [SHA256SUMS.txt](SHA256SUMS.txt) / [artifacts.json](artifacts.json) | 当前文件大小和SHA256 |

debug和release签名不同，不能互相覆盖；不要为升级而卸载或清空原App资料。原0.4.2覆盖迁移未实测，不能据同版候选升级代替。

服务电脑保留原.env、SQLite与媒体目录，按[使用指南](USER-GUIDE.md)双击 `dev/scripts/start-product-service.cmd`。此入口使用已有Node和后端构建，不包含首次开发环境安装。Windows与App填写同一局域网地址、登录同一账号，一端保存后另一端可在行程读取。普通客户端不新建业务数据库。社区与同步需要服务在线，只有App实际缓存并验证的行程/讲解可离线使用。

## 本轮改进

五入口统一为发现、社区、问途、行程、我的。发现提供三组珠海精选、来源/核验说明、筛选收藏与结构化地点预览；明确应用后保留个人条件，再生成并保存。社区支持图文/问答、评论回复、点赞收藏、本人编辑删除、举报及管理审核。图片最多6张、每张4MiB；分享默认不包含私人起终点、精确日期、预算、同行、轨迹或凭证。

图标已采用用户选定的A形路径。两端支持浅深主题与字号；规划保护未保存输入和结果不确定状态，行程按旅行组织修订。Windows含安装/卸载、地址记忆、连接检查和普通用户失败提示。管理员无默认密码，由维护者按指南设置已有账号权限。

## 已验证范围

- 后端456项；Web最终14组380项，详见最终报告，不把不同快照计数混作一次全量运行。
- Android004标准504项、专项JVM524项（互有重叠）；005仅优化停留范围标签，双版本构建/签名/45XML及MuMu系统2.0深色目标复测通过，未重跑全部逻辑测试。
- MuMu Android12/API32真实完成图片选择发帖审核、评论举报恢复、账号限制、App↔Web保存回读、离线缓存/讲解、同库服务重启后恢复。当前已安装005，系统及应用显示偏好已恢复；保留隔离验收userA和三份缓存。
- Windows最终4be2c5c9包实际覆盖安装及五项目标运行检查、正常卸载通过；92f91包同窗口断线重试恢复及旧A图标包升级偏好保持分别保留原证据范围。

完整证据：[本轮报告](../../docs/product-experience-2026-11-29/REPORT.md)、[Android说明](Android使用与验证说明.md)、[Windows报告](../../docs/product-experience-2026-11-29/desktop/README.md)。

## 验收边界与环境

**指南阶段D的干净Windows安装/启动尚未执行，需用户提供环境或确认接受当前主机＋MuMu验收范围；整体目标因此尚未标为全部验收完成。** 物理GPS/室外导航、其它手机与API33+单色图标未执行。release构建验签但没有设备安装。现场开放、收费和入口仍需核实；安装器未代码签名。

用户要求使用已运行的MuMu、不再备份，后续严格遵守；未关闭或重启VM。原业务库未改、未公开发布、未提交Git。验收采用隔离账号/库，隔离验收服务已正常停止，50818端口关闭；继续联网试用需按使用指南启动服务并配置地址。

正常卸载会核对主程序、两个快捷方式与两个HKCU登记。额外残留清理曾被自动审批以 `blocked by policy` 拒绝，未绕过：`C:\Users\wzc\AppData\Local\askway-desktop-updater\installer.exe` 及工作区卸载器尾文件保留；当前缓存121,754,127字节、尾文件139,065字节，各次包身份见安装证据。工作区Android HTTP合成测试目录也保留，不要求普通用户执行清理。

## 在另一电脑从零测试

新增[新电脑操作说明](异机从零测试/另一电脑从零测试说明.md)及[后端便携包](异机从零测试/AskWay-Server-0.5.0-Windows-x64.zip)，包含匹配Node和已构建后端，无旧数据库或API密钥。携带Windows安装器、后端ZIP与所需APK即可做新环境测试。该补充包有独立[传输校验清单](异机从零测试/传输SHA256SUMS.txt)和[本机全新解压验证](异机从零测试/portable-verification.json)，原5项交付文件哈希不变。新电脑/新局域网的实际验收仍待用户执行，不能用本机解压测试替代。
