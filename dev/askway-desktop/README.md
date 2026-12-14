# 问途 Windows 客户端 0.5.0

此工程提供普通用户桌面客户端，连接统一局域网服务。客户端包不包含后端、业务数据库、密钥或 Node 开发环境。服务电脑保持在线时，客户端可登录、浏览内容、规划和读取行程。

## 普通用户使用

1. 运行 `AskWay-0.5.0-Windows-x64-Setup.exe`，选择安装位置。
2. 打开「问途 AskWay」。首次启动会显示服务连接窗口。
3. 输入维护者提供的地址，例如 `http://192.168.1.10:3000`，检查连接后进入问途。
4. 以后可通过菜单「问途 → 服务连接」或「我的」修改地址。成功连接才保存新地址。

切换到另一台服务电脑时，应用提醒先保存，再重新打开。每个服务地址使用独立的会话、登录与本地草稿。不同服务的数据不自动互通。返回原地址会使用原服务的本地会话。

服务关闭或离开局域网时，界面仍能打开，但联网操作会明确失败。该桌面版本不承诺离线规划或已同步。已缓存的画面也不是新的服务器状态。

升级：关闭问途后运行新版安装包，保留用户数据。卸载：Windows「已安装的应用」中卸载问途；卸载默认保留连接与会话数据。服务电脑数据库不属于客户端，不会被客户端升级/卸载删除。安装包当前没有代码签名，Windows 可能提示未知发布者。

## 服务电脑维护

双击 `../scripts/start-product-service.cmd`（或运行同名 PowerShell 脚本）。它只使用已安装的 Node.js 和已构建的后端。启动前检测已有问途服务及端口占用，保留 `.env`、SQLite 和媒体目录，不改防火墙、不注册系统服务、不设置开机启动。

启动后显示本机检查地址及可用局域网 IPv4。日志写到工作区 `.agent_tmp/askway-product-service`。后端继续使用原 `DB_PATH` 和 `MEDIA_PATH`，默认分别为 `data/askway.db`、`data/media`。迁移由现有后端执行。备份时应同时备份数据库和媒体目录，密钥配置单独保管。

状态检查：

```powershell
../scripts/start-product-service.ps1 -Action Status
```

服务在后台运行，关闭提示窗口不会停止服务。服务 PID 记录在上述日志目录的 `service.json`；维护者可在任务管理器核对 PID 和对应 Node 进程后停止，或关闭服务电脑。脚本不会结束其它程序。

## 工作区构建与验证

本机 Node22 已有完整 npm 时：

```powershell
./scripts/build-workspace.ps1 -InstallDependencies -Package -Smoke
```

此脚本把 npm、Electron、electron-builder、Node 编译缓存、临时目录及桌面运行数据都放在授权工作区内。依赖安装禁用所有 lifecycle 脚本，仅明确运行 Electron 的下载解压脚本。构建读取 `../askway-web/dist`；先构建 Web 再重新打包，才能包含最新页面。

输出：`dist/AskWay-0.5.0-Windows-x64-Setup.exe`，以及 `dist/win-unpacked`（无需安装的解包应用）。编译阶段不执行安装器。工作区运行时需设置 `ASKWAY_DESKTOP_DATA_DIR` 指向工作区绝对路径；未设置时，正常安装版使用当前用户应用数据目录 `AskWayDesktop`。

代理自动监听 `127.0.0.1`，本地端口保存在连接配置中以保持 Web 存储来源稳定。该端口只提供应用静态文件以及 `/api/*` 代理，不向局域网开放。后端目标只能由连接配置窗验证后更换，不接受请求参数指定代理目标；拦截跨来源请求、API 请求需本地 HttpOnly 会话标记，后端跳转不跟随。

`window.askwayDesktop` 仅暴露 `info()`、`checkService(url)`、`openConnectionSettings()`，主窗口与设置窗口的 IPC 来源均校验。Node 集成关闭、上下文隔离与沙箱开启；外链只允许 HTTP/HTTPS 并先确认。

自动化代理测试：

```powershell
node --test tests/*.test.cjs
```

## 验收与报告

构建、便携运行、实际安装、升级、卸载和物理设备检查分别记录，不相互替代。当前 AskWay 0.5.0 Windows 候选的大小、SHA-256、签名状态和 Electron 实窗矩阵见主工程[发布加固核验记录](../docs/release-hardening-2026-12-10/verification.md)及 [Windows 候选清单](../docs/release-hardening-2026-12-10/windows-artifacts-2026-12-12.json)。每份记录只适用于其中列出的具体安装包；本机实窗回归不代替安装器首次安装、升级与卸载。

实际桌面兼容检查：`node scripts/verify-electron.mjs`。它启动隔离后端和实际 Electron，测试注册、缩放、连接配置、服务切换隔离与断线；测试目录写入工作区并保留报告。跨机器可通过 `ASKWAY_PLAYWRIGHT_MODULE` 指定已有Playwright，不下载浏览器。

服务入口验证：PowerShell 7运行 `scripts/verify-service-launcher.ps1`，指定独立数据库及媒体目录，检查启动、健康和重复启动复用进程；最后只停止测试自身创建的服务进程，不改现有业务数据库。

备份细节见[内容服务与管理说明](../docs/product-experience-2026-11-29/backend-operations.md)：运行中的WAL数据库不能只复制主 `.db`；使用SQLite备份API，或正常关闭服务后成套备份数据库与 `MEDIA_PATH`。恢复时使用同一备份时点，并保留既有 `.env`。安装器及 `win-unpacked` 都不是业务数据备份。

安装验收的工作区外路径和注册表范围见[原安装授权清单](安装验收范围.md)。产品使用用户选定的A形路径图标，Windows ICO包含16、24、32、48、64、128、256像素。

结构化路线的点数与额外游览分别显示。仅浏览或修改精选预览不保存到个人草稿，仍需明确应用、核对条件、生成并保存；0分钟表示仅经过，参考停留不代表已核验的现场安排。
