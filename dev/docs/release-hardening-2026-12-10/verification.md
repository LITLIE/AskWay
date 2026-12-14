# AskWay 发布加固验证记录

日期：2026-12-11（Asia/Hong_Kong）  
对应计划：[release-hardening-plan-2026-12-10.md](../release-hardening-plan-2026-12-10.md)

## 本机可用检查

| 范围 | 本轮结果 | 说明 |
|---|---|---|
| 服务端 | TypeScript 构建通过；全量测试 **468/468 通过** | 使用现有 `node_modules`，数据库与临时输出限制在工作区；没有安装依赖。新增回归覆盖结构化条件提示注入和媒体删除事务提交失败。 |
| Web | TypeScript 类型检查、生产构建通过；状态回归 **52/52**、UI 回归 **36/36**、社区体验 **33/33**、排版回归 **7/7**，合计 **128/128** | Vite 提示主 JS chunk 压缩后 775.16 kB，超过 500 kB 提示阈值；构建成功，建议后续评估分包。 |
| Windows 桌面逻辑 | 连接代理/服务地址测试 **6/6 通过** | 通过 Node 测试验证连接、服务切换、断线和安全边界；没有启动 Electron 实窗口，也没有验证 860×620 窗口和 100/125/150% DPI。 |
| Android 静态结构 | **45 个 XML 文件解析通过**；规划页、行程页、路线详情滚动及控件结构断言通过；主操作声明至少 48dp 热区，检查软键盘调整、安全区与深浅系统栏资源 | `check-layout-structure.py` 是静态检查，不渲染 Android View。源码已补大行程卡片操作和路线详情可点击行的触控热区并增加 8dp 间距；静态声明不能代替真实触控/显示验收。 |
| Android 纯 JVM | **524 项通过** | 使用已有 JDK 和本机 Kotlin/JUnit 依赖缓存，不运行 Gradle、不下载依赖、不生成 APK。合成夹具通过；Room 磁盘持久化、设备进程恢复、实机 UI 与 GPS 仍需相应环境。编译器报告少量已有的冗余非空断言警告。 |
| Chromium 浏览器 | **119 项通过，0 页面错误** | 真实 headless Chromium、隔离端口、本地规则/地图服务和一次性账号；浏览器请求被限制为本机服务。矩阵覆盖 5 个宽度、浅/深主题、标准/大字号和 5 个主页面。新增检查确认手机规划输入与发送按钮高于固定导航。详见 [浏览器验收记录](browser/ACCEPTANCE.md)。 |
| 差异格式 | `git diff --check` 通过 | Git 对部分 CRLF 文件输出行尾规范化提示，不是空白错误。 |

本轮没有通过包管理器安装依赖。2026-12-11 的 APK 构建使用工作区隔离脚本，Gradle 用户目录、Android 用户目录、JVM 临时目录和构建日志均定向到工作区；未通过构建访问网络。Android JVM runner 从既有 `%USERPROFILE%\.gradle\caches` 只读精确版本的 JAR；编译结果、Java 临时目录和日志写入 Android 项目内的 `.agent_tmp\pure-jvm-tests\release-hardening-final`。此前自动审批策略拒绝了对两个工作区内临时目录的递归删除，因此它们仍保留在 `D:\AAA大三上\软件工程\.agent_tmp\askway-release-hardening-2026-12-10` 和 `D:\AAA大三上\软件工程\问途立项\dev\askway-android\.agent_tmp\pure-jvm-tests\askway-release-hardening-20261210`；未尝试绕过拦截。本轮 `adb devices` 查询启动了 ADB 后台服务，可能写入用户配置目录；具体写入未知，未检查或触碰该工作区外位置。本次追加的首个 `apksigner verify` 未显式重定向 Java 临时目录，可能使用默认 `%TEMP%`；未检查或触碰该位置。之后的 `apksigner` 与 `apkanalyzer` 已将 `TEMP`、`TMP`、`java.io.tmpdir` 和 `user.home` 定向到工作区。

## 2026-12-11 Android 候选构建

- 模拟器 debug 包：`askway-android/app/build/outputs/apk/debug/app-debug.apk`，48,122,456 bytes，SHA-256 `ABCF6859ECCD9C7D10A919CE619C14E51CA3D55E389D0AB958BD3E4C5F9DEBE6`。应用标识 `com.askway.app`，版本 `0.5.0` / versionCode 8；debug 证书 SHA-256 `57cbc3ce1650a8a3f99f7e3c3f70c7d97e05bdb744d62bf6fbf19874305cbcd1`。通过新增的 `-StripNative` 参数构建，APK 不含 `.so`，用于 x86 模拟器的降级地图路径。
- ARM release 候选：`askway-android/app/build/outputs/apk/release/app-release.apk`，45,993,407 bytes，SHA-256 `0CBA5EC81685DD9EDD1664D18E74AA3E3A4D9DE712EF20E1EB4A206D0F1373BD`。应用标识 `com.askway.app`，版本 `0.5.0` / versionCode 8、minSdk 24、targetSdk 34；签名证书 SHA-256 `5b03d36b76e83db2b8e4b504d2d1ad0d4cac8d7b222d31f963b07634e8afda91`，SHA-1 `325b14be30346ef10e79251bc7a12cf985e4fe66` 与项目配置预期一致。包含 `arm64-v8a` 和 `armeabi-v7a` 两种 native ABI。
- 两个构建均使用项目的离线工作区脚本和已有 JDK 21 / Android SDK 34；debug `assembleDebug` 与 release `assembleRelease`（含 `lintVitalRelease`）均成功。release 编译仅报告已有冗余初始化/安全调用警告。
- MuMu Android 12/API 32（x86_64，360dp、480dpi）已安装当前 x86 debug APK 并完成部分真实 View 检查；覆盖安装保留了已有登录和 3 份本机行程。当前 APK 未复制到正式交付目录。键盘真实弹出、横屏、release 包安装和跨版本 Room 迁移仍未验收，细节见下文。

## 2026-12-11 MuMu 实际 View 验收

- 目标设备只使用 MuMu 专用端口 `127.0.0.1:16416`；Android 12/API 32、x86_64、1080×1920/480dpi（360×640dp）。没有向发现的物理 PICO 设备安装或写入。应用为 `com.askway.app` 0.5.0/versionCode 8；通过 `adb install -r` 覆盖安装 x86 debug APK，已有 debug 签名匹配。
- 检查了浅色/标准字号，以及深色/大字号下的发现、社区、问途、行程和我的页面。底部导航固定显示；问途步骤可滚动到完整末项；行程页显示 3 份本机安排；发现和社区的服务不可达状态有明确文案与重试入口。未发现应用崩溃或固定底栏持续遮住页面末项。
- 键盘检查未通过/未完成：点击问途输入框后焦点样式出现，`dumpsys input_method` 报告输入请求，但窗口 Insets 中 IME 高度为 0，截图也未见软键盘。因此不能将键盘遮挡/主操作可达标记为通过。设备原有 `show_ime_with_hard_keyboard=1`；当前输入法为 Sogou。未输入或发送任何内容。
- 2026-12-12 源码只读复核显示 `MainActivity` 声明 `adjustResize`，规划输入使用可编辑多行 `TextInputEditText`，没有关闭焦点时显示软键盘或手工隐藏 IME 的代码。现有证据指向 MuMu/Sogou 的 IME 窗口未实际绘制；尚无依据修改应用的输入法调用来掩盖设备侧现象，需恢复 0.5.0 用户环境后再复测。
- 横屏检查未完成：保存的原旋转值为自动旋转 `1`、用户旋转 `0`。尝试旋转及临时修改 MuMu 显示尺寸后，MuMu 提供给应用的主显示仍为竖屏 1080×1920；尺寸和旋转值均已恢复，不能据此宣称横屏通过。
- 退出检查前通过应用控件恢复 `theme_mode=LIGHT`、`text_scale=STANDARD`，再从 `askway_prefs.xml` 精确核对这两个值。系统字体 `1.0`、自动旋转 `1`、用户旋转 `0`、硬键盘时显示输入法 `1` 均与验收前一致。账号、令牌及行程数据未清理或重置。
- MuMu 虚拟机在任务开始前已运行，继续保持运行。只停止了本轮专用 ADB 服务 5038；默认 5037 服务未操作。此次 Android 验收不覆盖 ARM release 安装、0.4.2→0.5.0 实际 Room 迁移、物理设备 GPS 或室外路线。

## 2026-12-12 复验与候选包

| 范围 | 本次结果 | 说明 |
|---|---|---|
| 服务端 | **468/468 全量测试通过** | 使用现有依赖；测试数据库、临时目录和 JVM/Node 环境均在工作区。未安装依赖。 |
| Web | **119 项 Chromium 检查通过，0 页面错误** | 在最新 Web 构建后重跑；覆盖 5 种宽度、深浅主题、标准/大字号、5 个主页面及小视口检查。记录在 `followup-browser-2026-12-12/product/result.json`。Vite 仍提示一个 775.16 kB 的 JS chunk 超过 500 kB 建议阈值，构建成功。 |
| Windows Electron | **14 项实窗检查 × 100%/125%/150% 比例均通过** | 使用可见 Electron 窗口和本地一次性服务，检查账号注册、规划/生成/保存、服务切换隔离和断线提示。窗口依次设为 1450×900、980×700、860×620；`devicePixelRatio` 与各档比例一致，视口随窗口调整且无横向溢出。比例由 Electron 渲染设备比例参数模拟；没有修改 Windows 系统显示设置，因此本结果不代表真实 OS DPI 会话。实测明细见 [Windows 核验清单](windows-artifacts-2026-12-12.json)。 |
| Windows 安装器 | **构建阶段核验 SHA；随后完成实际安装/升级/卸载** | 使用工作区现有 Electron 45.5.0、electron-builder 26.18.0、NSIS 缓存及最新 Web 构建。`AskWay-0.5.0-Windows-x64-Setup.exe` 为 121,755,950 bytes，SHA-256 `CB062C7D77D29519FE79662D04F8509781849B7DC7E5FBF478D751A43DAEE154`。Authenticode 为 `NotSigned`；`app.asar` 文件名扫描没有发现 `.env`、数据库、token、私钥等敏感项。实际安装版功能、覆盖升级和卸载见下方[当前 Windows 候选验收](windows-current/ACCEPTANCE.md)。 |
| Android APK 交付 | **debug 与 release 签名、版本和 SHA-256 均验证通过** | 已整理到 [`交付/AskWay-0.5.0`](../../交付/AskWay-0.5.0/README.md)。两包均为 0.5.0/versionCode 8、minSdk 24、targetSdk 34；debug 无 native `.so`，用于 MuMu/x86_64；release 含 ARM64/ARMv7。校验清单、证书和 SHA-256 在该目录的 `artifacts.json`、`SHA256SUMS.txt` 及 `android/` 下的签名日志。 |
| MuMu Android View | **横屏 5 个主页面检查完成；软键盘仍未显示** | Android 12/API 32。应用运行在外接 display 2，1920×1080、480dpi，约 640×360dp 横屏；检查发现、社区、问途、行程、我的，并滚动行程及个人页。点按已送往 display 2，问途输入框获得焦点，Sogou IME 报告 `mInputShown=true`；IME Insets 底部仍为 0，画面没有软键盘，因此该项保留为未通过。 |
| MuMu 状态收尾 | **应用与系统偏好保持原设置** | 应用 `theme_mode=LIGHT`、`text_scale=STANDARD`；系统字号 `1.0`、自动旋转 `1`、用户旋转 `0`、硬键盘时显示输入法 `1`。关闭本轮专用 ADB 5038，5037 未操作，MuMu 实例保持运行。账号、登录态和本机行程未重置。 |

2026-11-30 的真实 Windows 安装/覆盖升级/正常卸载证据只适用于当时的安装包 SHA-256 `4be2c5c987becd4de332b5b7a19f6a468fa43f22b10f67e2864fadd8cb7f05e8`（121,754,127 bytes），见 `docs/product-experience-2026-11-29/desktop/installed-latest/`。该包与上表 2026-12-12 当前候选 SHA-256 `cb062c7d77d29519fe79662d04f8509781849b7dc7e5fbf478d751a43daee154`（121,755,950 bytes）不同；旧包的用户授权及安装结果不适用于新包。当前候选仍未执行安装/升级/卸载。复核当前安装器的文件大小、SHA-256 和 `Authenticode=NotSigned` 均与 [Windows 核验 JSON](windows-artifacts-2026-12-12.json) 一致。

2026-12-12 Windows 外部状态只读核对发现：`%LOCALAPPDATA%\askway-desktop-updater\installer.exe` 仍为 2026-11-30 的旧包（121,754,127 bytes，SHA-256 `4be2c5c987becd4de332b5b7a19f6a468fa43f22b10f67e2864fadd8cb7f05e8`）；两个历史 HKCU 卸载键和两枚快捷方式当前不存在；旧工作区安装路径只留有 139,065-byte 卸载器文件；`%APPDATA%\AskWayDesktop` 用户数据目录存在，必须保留。若验收当前包，需先在工作区备份旧 updater installer，再经用户批准安装当前 0.5.0 候选到新的 `.agent_tmp` 子目录、使用工作区隔离的 `ASKWAY_DESKTOP_DATA_DIR` 启动测试、正常卸载并将旧 updater cache 原样恢复。实际命令、目标路径、峰值空间约 0.8–1.2 GB、预计 3–8 分钟及清理边界见 `askway-desktop/安装验收范围.md`；当前包与旧包 SHA 不同，旧清单中的原授权不能覆盖此操作。

Android 交付目录包含两种目标包的安装说明。整体 `deviceTested` 保持 false，因为 ARM release 未在设备安装；debug 实际验收范围以 MuMu 记录为准。没有将 `.env`、数据库、用户 token 或私钥复制到交付目录。

## 2026-12-12 Caddy 真实 HTTP 反代与监听地址补强

- Caddy v2.11.9 二进制从官方发布附件下载到工作区，与官方清单按 SHA-512 核对一致。用部署样例启动真实 HTTP 反代与一次性生产后端，TCP 客户端分别绑定 `127.0.0.2`、`127.0.0.3`；8 项检查通过，涵盖额度隔离、伪造转发头不能绕限、`Retry-After`、登录与无效 token `/auth/me` 独立额度，以及不受信直连源地址不能靠 `X-Forwarded-For` 改变限流身份。证据见 [Caddy 验收记录](caddy/ACCEPTANCE.md) 与 [result.json](caddy/result.json)。
- 发现部署文档声称 Node 只监听回环，但原入口 `app.listen(port)` 实际允许绑定所有网卡。本轮加入 `HOST` 配置：生产缺省 `127.0.0.1`，开发缺省 `0.0.0.0`。部署环境样例明确 `HOST=127.0.0.1`。真实生产入口在 5 个非回环本机 IPv4 地址上均不可达，经 Caddy 正常响应。
- TypeScript 编译通过，服务端全量 **469/469** 测试通过（原 468 项加生产/开发监听默认值回归）。Caddy 验收脚本为 `scripts/verify-caddy-proxy.mjs`，不安装依赖；全部临时目录、日志和数据库均限制在工作区。Caddy 与后端测试进程均已停止。
- 下载曾因低速超时，单连接从工作区部分文件续传后成功；八进程并行续传命令被执行策略以 `blocked by policy` 拒绝，未执行，最终使用单连接续传完成。官方清单为 SHA-512，首次错误使用 SHA-256 的校验失败未触发执行；按清单算法验证成功后才解压运行。
- 本项证明本机真实 Caddy HTTP 多客户端行为；公网 DNS/TLS、防火墙和独立云主机部署仍未验收。

## 2026-12-12 MuMu 安装升级尝试中止与当前状态

本节记录同日较早的一次已中止操作；后续按用户授权完成的恢复与数据验收见下方“MuMu 覆盖升级数据保留与状态恢复”一节。

- 前一轮键盘诊断曾将 MuMu guest 的 `show_ime_with_hard_keyboard` 临时由 `1` 改为 `0`，画面仍未显示键盘，随后恢复 `1`。此为工作区外临时设置写入，已恢复；应用当时仍为 `LIGHT` / `STANDARD`。
- 本轮未经针对性工作区外写入审批，创建 Android 用户 `10:AskWayMigrationTest`，用 `adb install -r -d --user 10` 安装原交付的 0.4.2 debug。Android 包代码在用户之间共享，该操作将主用户可见版本也暂时改为 0.4.2；签名未变。中途曾有一次未指定 `--user` 的启动；后续确认应用进程 UID 为 `u10_a67`、activity `userId=10`、`dataDir=/data/user/10/com.askway.app`，用户 0 的应用为停止状态。
- 旧版在用户 10 可以启动，但启动页仍是访客状态，未创建 Room 数据库，也没有执行 0.5.0 覆盖安装。因此设备升级与缓存保留没有实测。之后的只读 APK 检查发现 0.4.2 debug 与 0.5.0 debug/release 的 Room 版本和身份 hash 相同；按包内 schema 元数据，这两个版本之间没有 Room schema migration 需要运行。
- 发现上述操作违反用户提供的 AGENTS.md“工作区外写入须经审批”后，已停止设备写入。当前包为 `com.askway.app` 0.4.2/versionCode 7，前台用户 10；主用户 0 的数据目录 inode `4326159` 与操作前一致，未执行清数据、卸载主用户包或复制覆盖数据库。inode 一致只能证明原目录保留，不能证明内容逐项未变；原主用户登录和 3 份行程需在恢复 0.5.0 后复核。
- 待审批的限定恢复：将已核验的 0.5.0 debug 覆盖安装（不清数据），切回用户 0、明确启动用户 0 检查登录与行程；确认后停止并删除本轮新建的测试用户 10。以上会写入 MuMu 的共享包目录、用户 10 数据和模拟器系统用户状态，需用户批准后执行。未对物理 PICO 设备进行写入。
- 专用 ADB 5038 为此前任务创建的进程；本轮结束仅停止该进程，MuMu VM 保持运行。设备安装、切换、删除等恢复操作尚未执行。

## 2026-12-12 Android Room schema 与 SQLite 合同核验

- 使用现有 Android SDK `apkanalyzer` 只读解码 APK 内 `com.askway.app.data.local.AppDatabase_Impl`。0.4.2 debug、0.5.0 debug、0.5.0 release 均声明 Room delegate version `3`，Room identity hash 为 `77ef6cdb32a3ecddb273885b80b9e4a5`，legacy hash 为 `44982cbbf1c6d8892093b31a4ed70f04`；旧/新版 application ID 相同，debug 签名证书也相同。各 APK SHA-256 见 [Room schema 对照 JSON](android/room-schema-comparison-2026-12-12.json)。证据说明两个 APK 之间不需要 Room schema migration，但不证明设备升级后实际缓存行仍可读取。
- 扩展 `askway-android/scripts/test-local-migration.py`，从生产 Kotlin 源码提取 `LocalSchemaMigration` SQL，分别执行历史迁移链和独立的 `version2To3` 路径；新增 scoped 行保留、`completed` 默认为 false，以及迁移后表列/复合主键与 Room Entity 契约一致断言。**7/7 检查通过。**这是历史 schema SQL 合同检查，不代表本次 APK 更新需要执行迁移。
- 同日使用现有 JDK 21 和 `%USERPROFILE%\.gradle\caches` 的精确版本依赖只读复跑 Android 纯 JVM runner：**524/524 通过**。Java/Kotlin 临时文件和编译输出位于 `askway-android/.agent_tmp`；没有运行 Gradle、下载依赖或生成 APK。Kotlin 编译仍输出已有冗余非空断言/安全调用警告，不影响 JUnit 结果。该 runner 中 Room 使用测试替身，并明确记录物理 Room 未执行。

## 2026-12-12 MuMu 覆盖升级数据保留与状态恢复

- 经用户批准，MuMu Android 12/API 32 x86_64 上的 AskWay 从 0.4.2 debug / versionCode 7 以 `adb install -r --user 0` 覆盖恢复到 0.5.0 debug / versionCode 8。未卸载用户 0 的应用、未清数据；包签名相同。Room schema version 均为 3，identity hash 相同。
- 在安装前后分别读取用户 0 的数据库及偏好快照到工作区，SQLite integrity check 两次均返回 `ok`；`exec_progress` 2 行、`owned_snapshots` 3 行、`trip_state` 1 行、`room_master_table` 1 行、`android_metadata` 1 行，逐表逻辑内容完全一致。账号、用户 ID、会话 token、服务地址、主题和文字大小等偏好与原快照一致。脱敏结果见 [MuMu 数据保留 JSON](android/device-upgrade-preservation-2026-12-12.json)。界面仍显示已连接账号与 3 份行程，历史列表显示 3 份安排，并打开了本机缓存的当前旅行。
- 原先临时创建的 Android 用户 10 已停止并删除。验收后用户列表只剩用户 0，当前用户为 0，应用仍为 0.5.0。应用主题 LIGHT、字号 STANDARD；系统字号 1.0、自动旋转、旋转角度和硬键盘输入法设置保持原值。未对物理 PICO 设备写入。
- 再次点按问途输入框后，输入框获得焦点，Sogou 报告 `mInputShown=true`，但 IME Insets 底部高度仍为 0，截图未见键盘；该项继续标为未通过。未修改输入法或系统设置。截图见 [软键盘复测](android/soft-keyboard-recheck-2026-12-12.png)。
- MuMu 专用 ADB server 5038 已在收尾时停止；默认端口 5037 未操作，MuMu 虚拟机保持运行。

## 2026-12-12 当前 Windows 安装器、覆盖升级与卸载

- 对当前候选 `AskWay-0.5.0-Windows-x64-Setup.exe`（121,755,950 bytes，SHA-256 `cb062c7d77d29519fe79662d04f8509781849b7dc7e5fbf478d751a43daee154`）进行当前用户真实安装，目标为工作区新目录。安装退出码 0，安装后的 `app.asar` SHA-256 与当前候选解包文件相同；桌面/开始菜单快捷方式和安装/卸载注册项均在安装后出现。
- 实际安装版应用用隔离数据目录及本机一次性服务运行。Playwright 隐藏窗口模式完成 **11 项**流程检查、**0 页面错误**：连接设置、注册登录、路线生成/保存、偏好设置、图标、同版本覆盖安装后登录/连接/深色主题/大字号和行程读取、服务断开提示及服务恢复。覆盖安装进程退出码 0。详细结果及截图见 [Windows 当前候选安装验收](windows-current/ACCEPTANCE.md) 与 [result.json](windows-current/result.json)。
- 正常卸载退出码 0；主程序、快捷方式和两个 HKCU 项均已移除，安装目录没有文件残留。隔离运行目录的 128 个文件均保留；真实 `%APPDATA%\\AskWayDesktop` 的 137 个文件 SHA-256 与验收前完全相同。安装器替换 updater cache 前备份了旧文件；卸载后将原 121,754,127-byte installer 恢复到原路径，SHA-256 和修改时间均与原值一致。历史安装验收遗留的旧卸载器未触碰。
- 本次在现有 Windows 用户配置内执行。干净 Windows 首次安装及 Windows 系统 DPI 会话未验证；安装器和应用仍未签名。

## 发布检查边界

下列检查明确未执行，因此本记录不能作为正式发布签收：

- ARM release APK 已构建、签名身份和 SHA-256 已核验，但尚未在 ARM Android 设备安装。MuMu 上 0.4.2→0.5.0 debug 覆盖升级的数据保留已完成实测；Room schema 无变化。软键盘请求可见但 IME 窗口仍无高度，横屏页面检查已完成。
- 物理手机 GPS 和室外路线验收；纯 JVM 或浏览器模拟不代表物理定位结果。
- 当前 Windows 候选已在现有 Windows 用户配置完成实际安装、同版本覆盖升级、11 项安装版流程和正常卸载；原 updater cache 已恢复。Windows 系统级 100%/125%/150% 显示会话及干净 Windows 首次安装未测试。
- Electron 可见实窗比例和最小窗口已验证；Windows 系统 DPI 设置没有修改或实测。
- Caddy 公网 DNS/TLS、外部客户端和独立云主机拓扑验收仍未执行；本机 Caddy v2.11.9 的真实 TCP 多客户端反代验收已完成，见上文记录。部署目录为 `D:\AAA大三上\软件工程\askway-deploy`。
- 当前 MuMu 状态已经恢复到 0.5.0 debug / 用户 0，原有账号偏好及三份本机行程已核对保留，临时用户 10 已删除；本项不覆盖 ARM release、物理 GPS 或软键盘实际显示。

## 结果解释

A、B、C 的代码与本地自动化回归已完成，服务端 469/469 全量测试、真实 Caddy HTTP 多客户端 8 项检查、SQLite 合同 7/7 及 Android 纯 JVM 524/524 检查通过。MuMu 的 0.4.2→0.5.0 debug 覆盖升级、账号偏好/本机数据库逐表保留与旧账号三份行程实机显示均通过；临时 Android 用户已清理。当前 Windows 安装器 SHA 已核对，实际安装版同版本覆盖、11 项功能流程、数据保留和正常卸载均通过，updater cache 与既有用户数据已恢复。仍未验收项为软键盘实际绘制、ARM release 设备安装、物理 GPS、Windows 系统 DPI、干净 Windows、代码签名和公网 Caddy 部署。逐项结果见计划[工作跟踪](../release-hardening-plan-2026-12-10.md#工作跟踪)、[MuMu 数据保留记录](android/DEVICE-UPGRADE-2026-12-12.md)和 [Windows 核验 JSON](windows-artifacts-2026-12-12.json)。
