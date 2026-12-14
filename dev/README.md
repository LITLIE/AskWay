# 问途 AskWay 0.5.0

> **2026-12-14 官网统一管理**：品牌官网 3.3.0 位于 [askway-site/](askway-site/README.md)，与业务 Web 规划端 `askway-web/` 独立构建。提交 `askway-site/` 到 `main` 后，GitHub Actions 自动发布至 [litlie.zh.kg](https://litlie.zh.kg)。应用 0.5.0 的近期改进和验证见 [发布加固记录](docs/release-hardening-2026-12-10/verification.md)。

面向珠海片区单日游的商讨式 AI 导游。当前目标为课程验收和真机试用：Web 负责商讨、规划与查看行程，Android 负责保存、执行与现场讲解，Windows 客户端连接同一局域网服务，服务端提供账号、规划、社区与管理能力。

## 当前版本

2026-11-30 的 0.5.0 产品体验改造已完成五入口、发现、社区与管理、跨端路线采用、Windows 客户端和图标 A。当前交付范围以[本轮报告](docs/product-experience-2026-11-29/REPORT.md)和[0.5.0 交付说明](交付/AskWay-0.5.0-product-experience/README.md)为准；更早 G1–G5 报告中的“当前”、PID、端口和未完成项只对应各自记录时点。

- Web：顶部/窄屏导航、发现精选、社区、规划、行程版本与执行基准查看。
- Android：发现/社区/问途/行程/我的五入口，离线缓存、字号与主题、到点讲解和播放。
- Windows：Electron 客户端、NSIS 安装、服务地址记忆、连接检查与会话隔离。
- 服务端：Node 22、Express、SQLite；规划凭证、版本校验、媒体净化、社区审核和管理员鉴权。

## 交付入口

> 安装包在 Git 中保存为 Git LFS 指针，不是可直接运行的文件。克隆后先执行 `git lfs pull`，再用 `SHA256SUMS.txt` 核对实际载荷。签名私钥、模型/地图 Key 和业务数据库不入库。

- [0.5.0 交付说明](交付/AskWay-0.5.0-product-experience/README.md)
- [安装、连接与使用指南](交付/AskWay-0.5.0-product-experience/USER-GUIDE.md)
- [交付文件大小与 SHA-256](交付/AskWay-0.5.0-product-experience/artifacts.json)
- [Git LFS 获取与校验说明](docs/product-experience-2026-11-29/GIT-DELIVERY.md)
- [另一电脑从零测试](交付/AskWay-0.5.0-product-experience/异机从零测试/另一电脑从零测试说明.md)
- [全部交付产物清单](交付/README.md)

debug 和 release APK 使用不同签名，不能互相覆盖；升级时保留原应用数据。Windows 安装器尚未代码签名。

## 文档与归档

| 内容 | 入口 |
| --- | --- |
| 仓库入口与目录说明 | [README.md](../README.md) |
| 接手状态、环境与回退边界 | [HANDOFF.md](../HANDOFF.md) |
| 组员首次启动 | [组员共创指南.md](组员共创指南.md) |
| 本轮 0.5.0 报告 | [REPORT.md](docs/product-experience-2026-11-29/REPORT.md) |
| 立项、需求与公开资料 | [docs/](../docs/README.md)、[立项](../docs/立项/)、[需求](../docs/需求/) |
| 历史阶段报告 | [G1](docs/route-stops-2026-11-05/REPORT.md)、[G2](docs/free-points-location-2026-11-06/REPORT.md)、[G3](docs/along-route-poi-2026-11-06/REPORT.md)、[G4](docs/waypoint-reminders-2026-11-09/REPORT.md)、[G5](docs/typography-polish-2026-11-10/G5完成记录-2026-11-20.md) |
| 更早架构、任务与审计归档 | [docs/archive/](docs/archive/README.md) |
| 全部历史交付与校验 | [交付目录](交付/README.md)、[产物清单](交付/产物清单-2026-11-21.json) |

## 仓库结构

仓库根为 `AskWay/`；工程代码在本目录，课程立项与需求在上一级 `docs/`。

```text
dev/askway-server/      Node 22 + Express + SQLite
dev/askway-web/         React + Vite
dev/askway-site/        品牌官网、视频素材与 GitHub Pages 构建
dev/askway-android/     Kotlin + Gradle
dev/askway-desktop/     Electron + NSIS
dev/scripts/            启动、构建、打包与本地核验
dev/docs/               工程阶段报告、契约、验收与归档
dev/交付/               版本交付说明、LFS 载荷与校验文件
```

`.gitignore` 排除依赖、构建产物、三端本地凭据、业务数据库与安装包；新增配置项时同步更新 `.example` 模板。

## 当前能力

- 条件确认后生成起点—活动—终点完整路线，校验时间、预算、步行、开放、禁宠和交通方式；未知事实保留待核实，不当作免费或已确认。
- 规划、比较、采用、撤销与保存有签名凭证和状态保护；交通变化先返回 `REVIEW_REQUIRED`，确认 `reviewToken` 后才保存，避免旧页面无凭证写入。
- 路线点支持 0–1440 分钟整数停留，0 分钟表示仅经过；库内、手工、地图和搜索候选先进入局部草稿，应用时才提交。
- 行程按旅行归组并保留逐修订进度；Android 按服务器和账号隔离，允许离线恢复旧执行版本，在线交通参考不静默改变执行基准。
- 发现提供珠海编辑精选、来源与核验说明、筛选和账号收藏；社区支持图文/问答、评论回复、点赞收藏、本人编辑删除、举报与审核。
- 媒体最多 6 张、每张 4 MiB，校验实际图片结构、去元数据并独立持久化；仅提交模板和说明，不提交业务媒体。
- Windows 客户端通过本地代理连接局域网服务，按服务隔离会话，不创建独立业务数据库。
- 服务端统一返回 `{ code, message, data }`，携带 `X-Request-Id`，错误不回传堆栈；地图 Provider 在启动期严格校验。

Web、服务端与 Android 需要一起更新。旧页面不带当前方案凭证的调整或保存请求会被拒绝，刷新并重新生成后再操作。

## 本机启动

Windows 开发机在 `dev/` 使用 PowerShell 7，两个终端分别执行：

```powershell
./scripts/start-local.ps1 server
./scripts/start-local.ps1 web
```

Web 默认 `http://localhost:5173`，后端健康检查为 `http://localhost:3000/api/health`。脚本只使用已安装的 Node 22，不下载依赖；路径不同时用 `-NodePath` 指定。正式试用前建议备份业务数据库。

0.5.0 产品服务复用已有 Node、后端构建、`.env`、SQLite 与媒体目录：

```powershell
./scripts/start-product-service.cmd
```

Android 连接电脑当前局域网 IPv4 的 3000 端口；手机不要填 `localhost` 或模拟器宿主别名。Windows 与 App 必须填写同一局域网地址并登录同一账号，社区和同步才可用。

## 构建与测试

首次环境准备使用各工程既有 `package-lock.json` / Gradle wrapper，不修改清单或锁文件。以下命令在对应目录执行：

```powershell
# dev/askway-server
npm ci
npm run build
npm test -- --test-concurrency=2

# dev/askway-web
npm ci
node --test tests/*.cjs
npm run build

# dev/askway-desktop
npm ci
node --test tests/connection.test.cjs
```

Android 使用 JDK 21、SDK Platform 34 和既有 Gradle 配置：

```powershell
cd dev/askway-android
./gradlew.bat --no-daemon :app:testDebugUnitTest

# 仓库根
python -B dev/askway-android/scripts/check-layout-structure.py
```

独立 JVM 脚本与既有环境入口：

```powershell
./askway-android/scripts/run-pure-jvm-tests.ps1 -RunName manual
python -B askway-android/scripts/test-local-migration.py
```

`build-all.mjs` 默认构建三端，可用 `--skip-android`；Android release 用 `android --release`。GitHub Actions 的 `.github/workflows/ci.yml` 在 Windows 上并行运行 server、web-desktop 和 android 三个 job。

本地核验命令：

```powershell
node scripts/verify-local-workflow.mjs
node scripts/verify-browser-workflow.mjs
node scripts/verify-amap-live.mjs
```

`verify-local-workflow.mjs` 用独立 SQLite、本机 HTTP 与 local 地图估算走注册、确认、生成、保存和读取，结束后关闭自身进程并清理临时库。`verify-browser-workflow.mjs` 使用已安装的 Playwright/Chromium，临时文件留在工作区，不下载浏览器、不访问原业务库并阻止外网请求。`verify-amap-live.mjs` 使用已有 Key 访问真实地图接口，仅记录字段存在性等诊断。以上检查不能代替 Android/Windows 真机或现场验收。

## 配置与签名

| 用途 | 位置 | 字段 |
| --- | --- | --- |
| 后端地图与模型 | `askway-server/.env` | `AMAP_WEB_KEY`、`LLM_API_KEY` 等 |
| Web 地图 | `askway-web/.env.local` | `VITE_AMAP_JS_KEY`、`VITE_AMAP_SECURITY_CODE` |
| Android 地图 | `askway-android/local.properties` | `amap.key.debug`、`amap.key.release` |
| Android release 签名 | `askway-android/keystore/keystore.properties` | `storePassword`、`keyAlias`、`keyPassword` |
| 桌面安装包签名 | `askway-desktop/` 本地构建环境 | 仅本机使用，不提交证书或口令 |

生产后端要求独立且至少 32 字节的 `JWT_SECRET`；`MAP_PROVIDER` 仅允许 `local` 或 `amap`，非法值启动即失败。当前 HTTP 与局域网入口用于本地试用，对外部署需配置 HTTPS。

## 数据与版本兼容

- 服务端 SQLite 与 Android Room 使用追加迁移，保留旧账号、行程、媒体和进度；无归属旧记录继续隔离，不猜测所属账号。
- 新版本使用 UTC 时间戳并按 Asia/Shanghai 显示；旧版本缺少新标记时保留原墙钟语义。
- 外部地图几何不落库；保存遵循自有数据估算快照规则，在线结果与离线执行基准分开展示。
- 保存绑定当前条件、已核对方案和活动/末段方式；同一内容重复提交幂等，响应丢失可重试，旧凭证不能恢复无凭证写入漏洞。
- 旅行按账号和服务作用域隔离；切换账号或服务器不展示上一作用域内容。
- 景点种子只补缺失记录，不覆盖人工核验和讲解；未知费用不能当作免费，开放、入口、接驳、携宠和讲解来源仍需现场核实。

## 验证记录

以下为 0.5.0 本轮实际记录，详细原件见[本轮报告](docs/product-experience-2026-11-29/REPORT.md)：

| 范围 | 结果 |
| --- | --- |
| 后端 | 456/456，隔离 SQLite/HTTP；含内容、health、审核 CAS、账号隔离、媒体净化和真实 Provider 状态 |
| Web 状态/组件 | 最终功能 14 组 380/380；其后仅删除重复 Accordion id，并用唯一区域专项验证，未重跑 380 |
| Chromium | 原 32 项真实 UI 覆盖注册、精选收藏/采用、生成保存、媒体审核、管理、主动分享与输入恢复；另做 375/768/1440 大字深色检查 |
| Android 业务回归 | 004 标准 504 项/60 suites，0 失败/错误/跳过；独立 JVM 524 项，与标准有重叠，不能相加 |
| Android 构建 | 双 variant、45 XML、原签名/应用身份/20 预置音频/两 ABI；005 目标页复测通过，未重跑全部逻辑测试 |
| Electron | 13 项真实窗口检查，含登录、生成保存、地图/时间轴、三宽度和切服会话隔离；6 代理 + 2 写盘失败原子切换 |
| Windows 安装 | 最终包真实安装、五项 UI 检查、同版覆盖升级和正常卸载通过；干净 Windows 环境未执行 |
| 服务与跨端 | 同端口/同库重启后行程、社区和媒体保持；App↔Web 保存回读、账号隔离、离线缓存与讲解、评论举报及审核在 MuMu Android 12/API 32 实测 |

未执行或不可外推：指南阶段 D 的干净 Windows 安装、物理手机 GPS/室外导航、其它 Android 版本、API 33+ 单色图标、release APK 设备安装、Windows 跨版本迁移、安装器代码签名、真实高德路况，以及现场开放/票价/入口核验。MuMu 和 local 地图估算不能替代这些结果。
