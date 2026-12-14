# 问途 AskWay 0.5.0

面向珠海片区单日游的商讨式 AI 导游（软件工程课程小组项目）。本版本为四端统一发布：Web 负责商讨、规划与查看行程，Android 负责保存、执行与现场讲解，Windows 客户端连接同一局域网服务，服务端提供账号、规划、社区与管理能力。

## 下载指引

| 文件 | 适用端 | 大小 | 说明 |
|---|---|---|---|
| `AskWay-Server-0.5.0-Windows-x64.zip` | 服务端 | 65,976,149 B | Windows x64 便携包，内含 Node 运行时，解压即用，无需安装 |
| `AskWay-0.5.0-Windows-x64-Setup.exe` | Windows 客户端 | 121,755,950 B | Electron 客户端 NSIS 安装包（未代码签名） |
| `AskWay-0.5.0-Android-release.apk` | Android 真机 | 45,993,407 B | ARM64 / ARMv7，release 签名 |
| `AskWay-0.5.0-Android-debug-emulator.apk` | Android 模拟器 | 48,122,456 B | 仅 x86_64 模拟器（已剥离 native 库，地图走降级路径），**不要装到真机** |
| `AskWay-0.5.0-Web.zip` | Web 端 | 257,942 B | 静态构建产物，须将 `/api` 反向代理到同一后端 |
| `SHA256SUMS.txt` | — | — | 以上五个文件的 SHA-256 |

源码请使用本页底部 GitHub 自动生成的 `Source code (zip/tar)`；品牌官网已由 GitHub Pages 自动发布，访问 https://litlie.zh.kg ，不作为附件分发。

## 快速开始

1. 解压 `AskWay-Server-0.5.0-Windows-x64.zip`，先按包内 `README` 复制 `.env.example` 为 `.env` 并填写地图与模型 Key（Key 不入包，需自行配置）。
2. 双击 `启动问途服务.cmd` 启动后端，健康检查为 `http://localhost:3000/api/health`。
3. Windows 客户端与 Android 客户端填写**本机局域网 IPv4:3000**（不要填 `localhost` 或模拟器宿主别名），并登录同一账号；社区、同步与跨端读取才可用。
4. Web 包部署到静态服务器后，把 `/api` 代理到同一后端地址。

详细步骤见仓库 `dev/交付/AskWay-0.5.0-product-experience/USER-GUIDE.md`，零环境部署见 `异机从零测试/另一电脑从零测试说明.md`。

## 主要能力

- 条件确认后生成「起点—活动—终点」完整路线，校验时间、预算、步行、开放、禁宠与交通方式；未知事实保留待核实，不当作免费或已确认。
- 规划、比较、采用、撤销与保存带签名凭证和状态保护；交通变化先返回 `REVIEW_REQUIRED`，确认 `reviewToken` 后才保存。
- 五入口统一为发现、社区、问途、行程、我的；发现含珠海编辑精选、来源与核验说明、筛选收藏；社区支持图文/问答、评论回复、点赞收藏、本人编辑删除、举报与审核。
- 媒体最多 6 张、每张 4 MiB，校验实际图片结构、去除元数据；仅提交模板与说明，不提交业务媒体。
- 行程按旅行归组并保留逐修订进度；Android 按服务器与账号隔离，可离线恢复旧执行版本。
- 服务端统一返回 `{ code, message, data }` 并携带 `X-Request-Id`；生产要求独立 32 字节以上 `JWT_SECRET`，地图 Provider 启动期严格校验。

## 验证记录

| 范围 | 结果 |
|---|---|
| 服务端 | 469/469 全量测试通过（隔离 SQLite/HTTP，含额度隔离、生产监听地址回归） |
| Web | TypeScript 类型检查与生产构建通过；状态/UI/社区/排版回归 128/128；Chromium 119 项真实检查，0 页面错误 |
| Windows | 14 项实窗检查 × 100%/125%/150% 渲染比例通过；当前安装包完成实际安装、同版本覆盖升级、11 项流程检查与正常卸载 |
| Android | 标准回归 504 项、纯 JVM 524 项通过；MuMu Android 12/API 32 完成 0.4.2→0.5.0 debug 覆盖升级，账号偏好与 3 份行程逐表保留 |

完整证据：仓库 `dev/docs/release-hardening-2026-12-10/verification.md`。

## 已知限制

- **ARM release APK 已构建、验签并通过静态 schema 对照，但尚未在 ARM 真机安装**；真机安装与跨版本升级仍需单独验收。
- 物理手机 GPS 与室外导航、软键盘实际绘制、横屏输入、Windows 系统级 DPI 会话、干净 Windows 首次安装均未验收。
- Windows 安装器与应用**未做代码签名**，SmartScreen 会提示未知发布者。
- 公网 HTTPS 与 Caddy 部署未验收：本项目当前定位为局域网试用，对外部署需自行配置 TLS。
- 现场开放时间、票价、入口与讲解来源仍需现场核实。

## 构建批次与校验

本页五个附件并非同一 commit 的同一批构建，请按下表核对（`SHA256SUMS.txt` 为权威值）：

| 产物 | 构建/整理日期 |
|---|---|
| Android 双 APK | 2026-12-11 ~ 2026-12-12 |
| Windows 安装包 | 2026-12-12（较 11-30 旧包 `4be2c5c9…` 更新，旧包不再分发） |
| Web 静态包、服务端便携包 | 2026-11-30 |

Windows 校验示例：

```powershell
certutil -hashfile AskWay-0.5.0-Windows-x64-Setup.exe SHA256
```

Linux/macOS：

```bash
sha256sum -c SHA256SUMS.txt
```

## 链接

- 仓库与文档：https://github.com/LITLIE/AskWay
- 品牌官网：https://litlie.zh.kg
- 使用指南：`dev/交付/AskWay-0.5.0-product-experience/USER-GUIDE.md`
- 接手与回退边界：`HANDOFF.md`

> 安全提示：Web 静态包的构建产物内嵌了构建机使用的高德 Web 端 JS Key 与安全密钥。若对外公开分发或长期部署，请更换为绑定域名的专用 Key 并重新构建，或在运行时注入配置。
