# 问途 AskWay 0.2.0

面向珠海片区单日游：Web 商讨与规划，Android 保存、恢复并执行行程。当前目标是课程验收与真机试用。

## 交付入口

> 📦 **APK 不在 Git 仓库中**。安装包是构建产物，每次重建都会产生几十兆的二进制差异，
> 会让仓库迅速膨胀且无法有效 diff，因此 `.gitignore` 已排除 `*.apk`。
> 取包渠道：本机 `开发/交付/AskWay-0.2.0/`、课程云盘、或 GitHub Releases。
> 校验请用同目录的 `SHA256SUMS.txt`。签名私钥（`keystore/`）同样不入库。

- [组员共创指南](组员共创指南.md) ← **第一次接触本项目请先看这份**
- [本轮改进与验证报告](08_改进交付与验证报告_2026-10-08.md)
- [手机安装与试用](交付/AskWay-0.2.0/手机安装与试用.md)
- 安装包：`交付/AskWay-0.2.0/AskWay-0.2.0-release.apk`（试用装这个）／ `AskWay-0.2.0-debug.apk`（需连调试器）
- [安装包版本、签名与SHA-256](交付/AskWay-0.2.0/artifacts.json)／[真机验收记录表](交付/AskWay-0.2.0/真机验收记录.md)
- [原审计报告（历史基线）](07_项目深度评估与修复报告_2026-10-08.md)
- [场景核验与创新清单](docs/场景核验与创新清单_2026-10-08.md)

## 仓库结构

仓库根在**立项目录**（`问途立项/`），而非本目录。除 `开发/` 外还包含：
立项报告与 PPT（`01`~`06`）、核查证据（`资料依据/`）、PPT 生成脚本（`make_ppt.py` / `make_ppt.mjs` / `check_gate.py`）。

`.gitignore` 排除：依赖（`node_modules/`）、构建产物（`dist/` `build/` `.gradle/`）、
三端本地凭据（`.env` / `.env.local` / `local.properties` / `keystore.properties`）、
业务数据库（`*.db`）、安装包（`*.apk`）与 Python 虚拟环境（`.venv/`）。
凭据只提交 `.example` 模板——**新增配置项时请同步更新对应模板**。

## 当前能力

- 起点—全部活动—终点的完整路线，含末段、开放前等待、当日结束限制、允许交通方式、预算和步行校验。
- 已知闭馆、禁宠或超限明确拒绝；未知事实可先估算，逐项提示。`ESTIMATED` 可以选定保存，`CONFIRMED` 表示用户选定安排，并不表示所有现场事实已核验。
- 自然语言／条件卡片修改后重新确认；支持一次提交替换景点和量化变化说明；旧请求不会覆盖新编辑。
- 保存自有数据重建的完整估算快照；外部地图几何不落库，跨请求地图缓存默认关闭。
- 保存保留包括末段在内的交通方式；同样的景点只改变末段方式也会形成新版本，重复保存同一选择保持幂等。
- Android 按服务器和账号隔离，执行版与查询版分开，支持离线／进程恢复、版本切换确认、导航跳转、定位质量过滤和真实播放登记。
- 长核实清单通过可滚动弹窗查看，短屏幕中的步骤和操作可随页面滚动到达。

## 本机启动

在本目录使用 PowerShell 7。两个终端分别执行：

```powershell
./scripts/start-local.ps1 server
./scripts/start-local.ps1 web
```

电脑规划页默认 `http://localhost:5173`，后端健康检查 `http://localhost:3000/api/health`。安卓连接电脑当前局域网 IPv4 的 3000 端口，具体流程见安装指南。

`start-local.ps1` 只使用已安装的 Node 22，不下载依赖；如路径不同，用 `-NodePath` 指定已有可执行文件。后端首次启动会执行增量迁移，保留账号与旧行程。正式试用前仍建议备份业务数据库。

跨端保存的起终点需使用项目景点库中的地点，可查看条件卡候选；如海滨泳场、珠海渔女、野狸岛，也支持已维护的日月贝等别名。地图服务能够识别的库外酒店／住址可用于在线预览，当前不能保存到手机，页面会提前说明并停用保存入口。

## 构建与回归

已安装的 Node 22 可执行文件：`C:/Users/wzc/.workbuddy/binaries/node/versions/22.22.2-6/node.exe`。在本目录执行：

```powershell
& 'C:/Users/wzc/.workbuddy/binaries/node/versions/22.22.2-6/node.exe' scripts/verify-workspace.mjs
& 'C:/Users/wzc/.workbuddy/binaries/node/versions/22.22.2-6/node.exe' scripts/build-all.mjs server web
./scripts/build-android-workspace.ps1
./scripts/build-android-workspace.ps1 -Task ':app:assembleRelease'
./scripts/build-android-workspace.ps1 -Task ':app:testDebugUnitTest'
& 'C:/Users/wzc/.workbuddy/binaries/node/versions/22.22.2-6/node.exe' scripts/package-delivery.mjs
```

`package-delivery.mjs` 仅读取已构建APK，校验嵌入版本、签名、ARM64库及20份音频后，复制到交付目录并生成 `artifacts.json` 与 `SHA256SUMS.txt`；不会编译或下载工具。

关闭占用3000和5173端口的开发服务后，可执行本地流程检查：

```powershell
& 'C:/Users/wzc/.workbuddy/binaries/node/versions/22.22.2-6/node.exe' scripts/verify-local-workflow.mjs
```

此检查通过上述启动脚本临时启动两端，用独立SQLite库走注册、条件确认、生成、保存与读取，检查后关闭自身进程并清理临时库。只访问本机HTTP，地图使用local估算；不访问原业务数据库，不调用模型或高德，不运行浏览器，也不能代替真机验收。

`build-all.mjs` 不再自动安装依赖。未指定目标时构建三端；可用 `--skip-android`，或用 `android --release` 构建发布包。Android 调用 PowerShell 7，可用 `ASKWAY_PWSH` 指定已有解释器。

Android 工具链保持 JDK21、Gradle8.5、AGP8.3.2、compile/target SDK34、minSdk24。`android.overridePathCheck=true` 适配中文路径。构建脚本仅读既有工具，首次将约712MB现有依赖复制到工作区缓存，使用 `--offline`，不会下载或写原缓存；输出、Android用户目录、JVM临时目录均在工作区。

Windows中文路径的Gradle8.5测试参数文件存在编码差异，本机启动探针已确认：测试任务用GBK写参数，与Java启动器的原生编码一致；普通构建保持UTF-8。该调整仅限子进程，不修改系统设置。

原型层验证入口仍保留：

```powershell
./askway-android/scripts/run-pure-jvm-tests.ps1 -RunName manual
python -B askway-android/scripts/test-local-migration.py
python -B askway-android/scripts/check-layout-structure.py
```

独立JVM脚本包含6项真实 `AudioPlayer` 的初始化／超时／取消测试，Android平台调用使用测试专用替身；这些测试不在标准Gradle的40项中，也不会被打包到APK。

## 配置与签名

| 用途 | 位置 | 字段 |
|---|---|---|
| 后端地图与模型 | `askway-server/.env` | `AMAP_WEB_KEY`、`LLM_API_KEY` 等 |
| Web 地图 | `askway-web/.env.local` | `VITE_AMAP_JS_KEY`、`VITE_AMAP_SECURITY_CODE` |
| Android 地图 | `askway-android/local.properties` | `amap.key.debug`、`amap.key.release` |
| Android release 签名 | `askway-android/keystore/keystore.properties` | `storePassword`、`keyAlias`、`keyPassword` |

客户端地图Key已移出build.gradle并保留在忽略提交的本地配置中；签名口令不再有源码默认值。生产后端要求独立且至少32字节的JWT密钥。当前HTTP与局域网入口用于本地试用，对外部署需配置HTTPS。

debug与release沿用各自原签名。二者签名不同，不互相覆盖。交付目录只包含APK、校验信息和指南，不应把整个开发目录连同.env、私钥、数据库和缓存直接打包。

## 数据与版本兼容

- SQLite以追加列迁移；Room v2保留旧无归属记录到隔离作用域，不自动猜测属于哪个账号。
- 新版本使用真正的UTC时间戳，按Asia/Shanghai显示；旧版本没有新标记时保留原墙钟语义。
- 景点种子只补缺失记录，不覆盖人工核验和讲解。未知费用不能当作免费；真实开放、入口、接驳、携宠和讲解来源仍需现场核查。
- 保存的local估算与当次在线结果可能有差异；两端显示保存说明，导航请实时查询。

## 验证记录

本轮后端77项回归、72个既有规则断言、Web37项检查、Android40项标准Gradle测试及46项独立JVM回归、3项SQLite测试通过。两组Android测试有40项重合，另6项为真实播放器加平台替身测试。debug/release APK已完整重建并验证签名，release关键Lint通过。本地HTTP启动、生成、保存与读取闭环也已通过。证据在[docs/upgrade-2026-10-08](docs/upgrade-2026-10-08/)。

Web替身测试与静态布局检查不等于真实浏览器/真机验收。尚未在用户的Redmi设备运行，也未在本轮重新验证真实地图、模型服务和线下景点事实。按安装指南完成一次真实三端闭环后记录结果。
