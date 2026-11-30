# Windows客户端交付验证

最终更新：2026-11-30。当前包SHA256为 `4be2c5c987becd4de332b5b7a19f6a468fa43f22b10f67e2864fadd8cb7f05e8`，121,754,127字节，已实际同版覆盖安装、启动并做针对性功能验证，然后正常卸载。正式图标采用用户选定A方向，安装包未代码签名。

## 当前包与实际结果

- Web bundle：`index-ie-W6Bac.js`；Windows ASAR中16个源码/Web文件与当前构建逐字节一致。精确文件清单见[windows-artifacts.json](windows-artifacts.json)。
- [安装](installed-latest/install.json)：覆盖前一2142构建，exit0，已安装ASAR与打包ASAR一致。
- [已安装程序5项验证](installed-latest/feature-smoke.json)：恢复原合成账号及服务；实际展开珠海渔女资料，唯一无障碍region、来源及未核验标记存在；参考停留1440可用、1441与空值拒绝；取消预览后服务器条件完全保持；V3显示3路线点、0额外游览。
- [卸载](installed-latest/uninstall.json)：exit0，主程序、两个快捷方式、两个HKCU键均移除，连接配置保持。没有再次尝试被拒绝的手工清理。
- [服务收尾](installed-latest/service-final-stop.json)：隔离服务PID46572通过自有stop.request正常退出，50818端口关闭。未修改原业务库，未操作MuMu。

当前截图 `installed-latest/attraction-facts.png` 经读图确认显示发现列表和品牌，不能作为景点资料展开画面。展开证据来自真实UI操作、唯一region断言及[DOM文本](installed-latest/attraction-facts.txt)。0 capture warning只表示采集成功，不表示画面与DOM处于同一渲染时刻。

## 历史检查保留原范围

- 旧83e9344…A图标包：[实际安装、同版升级后登录/连接/主题字号保持](installed/installed-upgrade-ui.json)及正常卸载原件在installed目录。7尺寸EXE/安装器/卸载器图标资源hash验证见[记录](installed/icon-resource-verification.json)。
- 92f91…包：[同一已安装窗口的断线与恢复](installed-final/README.md)。服务停止后显示普通用户排查文案，原窗口重试恢复相同token及V3。5项功能检查通过、0pageerror，截图超时单列；不扩大为最终包又做过同样全链。
- [13项实际Electron兼容检查](electron-verification.json)、[6组代理测试](proxy-tests.tap)、[写盘失败切服原子性](atomic-service-switch.json)、[PowerShell7服务入口](service-launcher-verification.json)与[Windows PowerShell5.1入口](windows-powershell-launcher.json)各自保留对应时点。
- `installed-latest/previous-2142a`保留前一包5项通过及两次失败采集原件；最后仅移除确定的重复DOM id，未改业务条件。

## 自动化

全部功能修复后的Web回归14组380/380通过（product30、route-count8）。最后删除重复AccordionDetails id后执行类型检查、生产构建，并在当前已安装包实际核对唯一region和上述5项，不重复380项。详见[Web回归](../verification/web-regressions.json)。路线计数已加入verify-workspace与verify-product-web两个统一入口。

## 残留与边界

当前残留安装器缓存 `C:\Users\wzc\AppData\Local\askway-desktop-updater\installer.exe` 为121,754,127字节（当前包），工作区验收安装目录中的卸载器尾文件139,065字节。先前额外清理被自动审批拒绝 `blocked by policy`，没有绕过；正常安装会更新缓存，所以旧清理阻塞记录中的旧大小只是原时点。

全新/干净Windows、跨版本升级矩阵、快捷方式实际点击启动、系统默认浏览器打开外链、物理GPS/完整高德道路矩阵尚未执行。不把界面/合成账号回归等同于这些检查。普通客户端不创建后端数据库，服务启动入口只使用现有Node22/依赖与后端构建。

## 重建

```powershell
./askway-desktop/scripts/build-workspace.ps1 -Package -NodePath 'D:\nodejs\node.exe'
node ./askway-desktop/scripts/verify-package.mjs
```

先构建askway-web/dist。缓存和临时目录由脚本限定工作区。新包生成后须重新记录其实际验证范围，不沿用本页当前SHA结论。原安装授权范围见[清单](安装验收范围.md)。

