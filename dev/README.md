# 问途 AskWay 0.4.2

面向珠海片区单日游，Android 在「问途｜行程｜我的」中完成需求对话、条件核对、生成、调整、保存和现场游览；Web 保留电脑规划入口。当前版本面向商业产品体验与小范围真机试用。

## 交付入口

> 📦 **APK 不在 Git 仓库中**。安装包是构建产物，每次重建都会产生几十兆的二进制差异，
> 会让仓库迅速膨胀且无法有效 diff，因此 `.gitignore` 已排除 `*.apk`。
> 本轮路线升级调试包在本机 `dev/交付/AskWay-0.4.2-route-upgrade/`；源码与安装包保存在本机工作区。
> 校验请用同目录的 `SHA256SUMS.txt`。签名私钥（`keystore/`）同样不入库。

- [组员共创指南](组员共创指南.md) ← **第一次接触本项目请先看这份**
- [本轮路线升级验收报告](docs/route-upgrade-2026-10-31/REPORT.md)／[需求逐项核验](docs/route-upgrade-2026-10-31/requirement-audit.md)
- [四阶段源码回滚包](docs/route-upgrade-2026-10-31/rollback/README.md)
- [路线升级调试包说明](交付/AskWay-0.4.2-route-upgrade/说明.md)
- 安装包：`交付/AskWay-0.4.2-route-upgrade/AskWay-0.4.2-route-upgrade-debug.apk`；原release包是历史产物，本轮没有新建release版本。
- [安装包版本与SHA-256](交付/AskWay-0.4.2-route-upgrade/artifacts.json)／[实际签名核验](交付/AskWay-0.4.2-route-upgrade/debug-signature.json)／[真机验收记录](docs/route-upgrade-2026-10-31/android/A7-device-verification.md)
- [0.4.2前期地图修复报告（历史）](docs/amap-visualization-2026-10-30/交付与验证报告.md)／[独立评审](docs/amap-visualization-2026-10-30/最终代码审查.md)
- [0.4.1 手机界面改造报告（历史）](docs/mobile-ui-2026-10-29/交付与验证报告.md)／[界面独立复核](docs/superpowers/plans/2026-10-29-mobile-ui-work/task-1-re-review.md)
- [0.4.0 手机规划交付报告（历史）](docs/commercial-2026-10-16/交付与验证报告.md)／[登录切页修复记录](docs/commercial-2026-10-16/final-code-review.md)
- [0.3.1 目标验收与修正报告（历史）](11_目标验收与0.3.1修正报告_2026-10-10.md)
- [0.3.0 改进与验证报告（深度验收基线）](10_0.3.0改进交付与验证报告_2026-10-09.md)
- [0.2.0 交付报告（升级基线）](08_改进交付与验证报告_2026-10-08.md)
- [原审计报告（历史基线）](07_项目深度评估与修复报告_2026-10-08.md)
- [场景核验与创新清单](docs/场景核验与创新清单_2026-10-08.md)

## 仓库结构

仓库首页说明见上一级 [README.md](../README.md)。仓库根在 **`AskWay/`**，而非本目录。除 `dev/` 外还包含：
立项报告与 PPT（`01`~`06`）、核查证据（`资料依据/`）、PPT 生成脚本（`make_ppt.py` / `make_ppt.mjs` / `check_gate.py`）。

`.gitignore` 排除：依赖（`node_modules/`）、构建产物（`dist/` `build/` `.gradle/`）、
三端本地凭据（`.env` / `.env.local` / `local.properties` / `keystore.properties`）、
业务数据库（`*.db`）、安装包（`*.apk`）与 Python 虚拟环境（`.venv/`）。
凭据只提交 `.example` 模板——**新增配置项时请同步更新对应模板**。

## 当前能力

- 0.4.2支持WALK/BIKE/BUS/DRIVE/TAXI。FULL几何为实线，PARTIAL仅真实有效片段为实线且缺口虚线，NONE显示“路线待查询”；离线快照不保存几何。段详情包含步骤与转向图标，可比较采用真实候选并撤销，时间和校验同步；每段单次补拉预算3秒、并发最多3。用户已完成2026-11-03真机核验。
- 0.4.1 海蓝与暖白手机界面：规划阶段提示、分组条件、原生日期时间选择器、路线时间轴与次级景点编辑；一般提示可展开，阻断问题直接显示。行程突出日期和修订，现场页增加真实完成进度和讲解预览，保留固定播放器与手动兜底。
- 手机内完整规划：对话与条件草稿按账号持久恢复，路线支持调整比较、采用/撤销、交通变化复核和结果不确定时重试。
- 行程按一次旅行组织卡片，修订记录保留在卡片内；新建旅行使用新草稿，不覆盖已保存行程。旧版本归入历史行程组。
- 我的页集中账号、服务地址、离线资料和帮助；切换主入口保留进程内未保存方案，重启后恢复条件与消息并重新生成路线。
- 起点—全部活动—终点的完整路线，含末段、开放前等待、当日结束限制、允许交通方式、预算和步行校验。
- 已知闭馆、禁宠或超限明确拒绝；未知事实可先估算，逐项提示。`ESTIMATED` 可以选定保存，`CONFIRMED` 表示用户选定安排，并不表示所有现场事实已核验。
- 自然语言支持取消、清空必去／不去要求，未识别的地点持续待澄清；地点名称或事实描述不应误改人数、预算等约束。局部移出或替换保留其他景点顺序，先比较再采用，并可撤销上次调整。
- 高德步行、骑行、公共交通数据贯通规划与校验；可用的分步指引、公交线路、上下车站、票价、接驳步行和查询时间传递到客户端。未知费用保留待核实；未取得公交接驳距离时显示已知步行小计，不能将未知部分当作零。
- 保存用户选择与独立的自有离线参考；高德路线详情不落库。在线确认的选择不因离线估算较慢而被直接拒绝；无可用离线估算时明确显示仅保存选择、交通待查询。
- 保存绑定当前条件和已核对方案；交通重查发生变化时先比较、确认后保存。保存保留包括末段在内的交通方式，重复提交保持幂等；响应丢失时显示结果待确认并提供重试入口。
- Web 生成后以地图和时间轴为主，条件／对话可展开；地图与景点联动，重新生成或修改会显示未保存，保存后提供手机交接说明。历史页专注查看版本。
- Android 按服务器和账号隔离；同账号续期失败保留本机入口，版本列表可切回旧版，各版到达／完成进度独立且可撤销。在线交通参考不改变执行版本。
- 手机突出当前站、讲解正文与固定播放器；内容请求部分失败保留对应已下载资料，同版本刷新同步地图及导航点。位置更新保留用户地图视野，正文变更后避免播放不匹配的旧预置音频。

本轮Web、服务端与Android需要一起更新。旧页面不带当前方案凭证的调整或保存请求会被拒绝，刷新并重新生成后再操作。0.4.1整理Android界面，0.4.2接入五种交通方式、分段几何、候选与步骤，沿用保存身份和签名语义；试用需运行本轮后端。2026-11-03用户已确认0.4.2路线流程的真机核验通过。核心地点的公开参考位置不代表现场入口、开放时间或收费已核验。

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

在本目录执行。需要 Node.js 22（版本见 `.nvmrc`），并且 `node` 在 `PATH` 上。

```powershell
node scripts/verify-workspace.mjs
node scripts/build-all.mjs server web
./scripts/build-android-workspace.ps1
./scripts/build-android-workspace.ps1 -Task ':app:assembleRelease'
./scripts/build-android-workspace.ps1 -Task ':app:testDebugUnitTest'
./scripts/build-android-workspace.ps1 -Task ':app:testDebugUnitTest' -RerunTasks
$env:ASKWAY_EVIDENCE_DIR = 'docs/amap-visualization-2026-10-30'
node scripts/package-delivery.mjs
```

`package-delivery.mjs` 仅读取已构建APK，校验嵌入版本、签名、ARM64库及20份音频后，复制到交付目录并生成 `artifacts.json` 与 `SHA256SUMS.txt`；不会编译或下载工具。

`-RerunTasks` 是可选验证参数，禁用本次构建缓存复用并重新执行任务，用于取得实际单测执行证据；省略时保持正常增量构建。

关闭占用3000和5173端口的开发服务后，可执行本地流程检查：

```powershell
node scripts/verify-local-workflow.mjs
node scripts/verify-browser-workflow.mjs
node scripts/verify-amap-live.mjs
```

`verify-local-workflow.mjs` 通过上述启动脚本临时启动两端，用独立SQLite库走注册、条件确认、生成、保存与读取，结束后关闭自身进程并清理临时库。只访问本机HTTP，地图使用local估算。

`verify-browser-workflow.mjs` 使用已安装的 Playwright 和 Chromium，浏览器配置、缓存和临时库全部放在工作区；可通过 `ASKWAY_PLAYWRIGHT_MODULE`、`ASKWAY_CHROMIUM_EXECUTABLE` 指定已有运行时。它不下载浏览器，不访问原业务库，并阻止外网请求。`verify-amap-live.mjs` 则使用后端已有密钥做三次真实地图接口检查，仅记录字段存在性等诊断，不保存原始响应。两类检查均不能代替手机现场验收。

`build-all.mjs` 不再自动安装依赖。未指定目标时构建三端；可用 `--skip-android`，或用 `android --release` 构建发布包。Android 调用 PowerShell 7，可用 `ASKWAY_PWSH` 指定已有解释器。

Android 工具链保持 JDK21、Gradle8.5、AGP8.3.2、compile/target SDK34、minSdk24。`android.overridePathCheck=true` 适配中文路径。构建脚本仅读既有工具，首次将约712MB现有依赖复制到工作区缓存，使用 `--offline`，不会下载或写原缓存；输出、Android用户目录、JVM临时目录均在工作区。

Windows中文路径的Gradle8.5测试参数文件存在编码差异，本机启动探针已确认：测试任务用GBK写参数，与Java启动器的原生编码一致；普通构建保持UTF-8。该调整仅限子进程，不修改系统设置。

原型层验证入口仍保留：

```powershell
./askway-android/scripts/run-pure-jvm-tests.ps1 -RunName manual
python -B askway-android/scripts/test-local-migration.py
python -B askway-android/scripts/check-layout-structure.py
```

独立JVM脚本包含真实 `AudioPlayer` 的初始化／超时／取消测试，Android平台调用使用测试专用替身；这部分额外测试不在标准Gradle测试集中，也不会被打包到APK。两组测试有重合，数量分别记录而不相加充当独立覆盖。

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

- 服务端 SQLite 与 Android Room 均使用追加迁移；保留旧账号、行程及进度。Room v3 为进度追加完成状态，既有无归属记录继续隔离，不猜测所属账号。
- 新版本使用真正的UTC时间戳，按Asia/Shanghai显示；旧版本没有新标记时保留原墙钟语义。
- 景点种子补齐缺失记录；六处核心地点通过带来源的公开参考资料修正，迁移仅匹配精确的旧种子身份、坐标和未核验状态，不覆盖人工维护内容或旧行程快照。未知费用不能当作免费；真实开放、入口、接驳、携宠和讲解来源仍需现场核查。
- 在线结果与自有离线参考分开显示；刷新不会静默改变已选执行版本。导航及未来班次请在出发前实时查询。

## 验证记录

0.3.1 的构建、浏览器操作与真实接口检查见[历史目标验收报告](11_目标验收与0.3.1修正报告_2026-10-10.md)，详细证据在 `docs/upgrade-2026-10-09/deep-audit-2026-10-10/`。

本轮实际命令、测试数量和证据见[路线升级报告](docs/route-upgrade-2026-10-31/REPORT.md)：273项服务端、120项Web、149项Android标准单测、164项独立JVM、72项规则回归；两套Android测试有重合，分别记录。提交前复测见报告的pre-commit-2026-11-03目录；真实高德五方式生成、实际SDK渲染及用户真机确认分别记录。0.4.0验证见[历史报告](docs/commercial-2026-10-16/交付与验证报告.md)。

用户此次真机确认覆盖“生成—看路线—切方案—进段详情—返回”。音频、键盘、大字体、覆盖安装及强停恢复没有在此次A7确认中提供额外结果，保留既有验收范围；门票、开放时间、入口和携宠等事实仍需现场核实。
