> **2026-11-30 新交付：0.5.0产品体验改造**，当前工作分支 `feat/product-experience-20261129`。最新[交付入口](dev/交付/AskWay-0.5.0-product-experience/README.md)、[Git LFS获取说明](dev/docs/product-experience-2026-11-29/GIT-DELIVERY.md)、[另一电脑从零测试](dev/交付/AskWay-0.5.0-product-experience/异机从零测试/另一电脑从零测试说明.md)。下文保留G1–G5原时点。

# AskWay G1–G5 Git接续说明

本分支 `feat/mobile-ui-0.4.1` 保存截至2026-11-21的G1–G5源码、测试、共享fixture、计划、阶段报告、验收、现有交付产物，以及G6设计与实施规划。G6目前仅完成规划，尚未实施。以这次交接提交为后续改造起点。未合并main，团队人工PR评审仍由接手者安排。

## 当前结果

| 阶段 | 交付内容 | 接续资料 |
|---|---|---|
| G1 | 路线点、排序、停留与跨端用户事实 | [报告](dev/docs/route-stops-2026-11-05/REPORT.md) |
| G2 | 自由设点、搜索、手工坐标、前台位置 | [报告](dev/docs/free-points-location-2026-11-06/REPORT.md) |
| G3 | 沿途POI、分类、详情、加入草稿、版本隔离 | [报告](dev/docs/along-route-poi-2026-11-06/REPORT.md) |
| G4 | 三模式、建议预览/采用/撤销、轻提醒与额度 | [报告](dev/docs/waypoint-reminders-2026-11-09/REPORT.md) |
| G5 | Android三档字号、浅深主题、长内容、Web布局；音频/离线/方向/弹窗地图修复 | [完成记录](dev/docs/typography-polish-2026-11-10/G5完成记录-2026-11-20.md) |

G5已按用户“直接标记G5完成即可”的明确指示关闭。三批019人工补验通过：地图边界及交互，大字体长内容与操作入口，切字号后的输入/列表/地图选择/播放连续性。原跨端、账号、音频和离线人工通过结果保留。

完整A7定量矩阵、额外SDK/hitRect独立测量和临时资源机器收尾不是本次用户批准关闭的前置条件，保留未执行事实。物理GPS/物理触屏、API34+非线性字体平台、instrumentation、真实IME均未执行；MuMu和受控高度替代范围已获批准。最大可用系统字体的人工结果不等于本次测到了2.0。

最新验收APK为019：`com.askway.app`、0.4.2/code7、48,072,155字节，SHA256 `a57afd7cad6792074192d7b20a29fa35b9579625bc6554257a311710ab8735a3`。2026-11-21用户明确授权把当前所有交付产物直接推送到此分支。019及`accepted`别名已入Git，可在[交付目录](dev/交付/README.md)直接找到；全部原有交付产物及旧版归档见[清单](dev/交付/产物清单-2026-11-21.json)。签名私钥、配置密钥及业务数据仍不入库。接手者也可从源码重建；自己的Key/签名/换行环境会改变二进制SHA。

G6接续规划：[设计](dev/docs/superpowers/specs/2026-11-20-askway-g6-design.md)、[实施计划](dev/docs/superpowers/plans/2026-11-20-askway-g6-plan.md)、[Goal文本](dev/docs/superpowers/plans/2026-11-20-askway-goal-stage6.md)、[核查资料](dev/docs/superpowers/plans/2026-11-20-askway-g6-readiness.json)。这些规划原快照的HEAD和分享约定只对应2026-11-20，当前分享范围以本次授权为准。

## 克隆与工作区

原辅助脚本把Git根目录的父目录作为工作区，缓存写到父目录的`.agent_tmp/`、`.agent_cache/`。建议先建专用父工作区，再在里面克隆；将父工作区作为AI工具授权工作区，别直接将checkout当作这些脚本的唯一允许写入根目录。

```powershell
New-Item -ItemType Directory -Path AskWay-workspace
Set-Location AskWay-workspace
git clone --branch feat/mobile-ui-0.4.1 https://github.com/LITLIE/AskWay.git AskWay
Set-Location AskWay
```

仓库需要访问权限。先阅读[CONTRIBUTING.md](CONTRIBUTING.md)及[组员共创指南](dev/组员共创指南.md)。新任务从此提交创建自己的分支，不覆盖其他人未提交的修改。

## 环境与配置

Node.js 22.x、JDK21、Android SDK Platform34/Build-tools34、Gradle wrapper8.5。npm依赖使用各工程已有package-lock.json；第一次准备环境需要联网安装，具体缓存位置由接手者的工作区规则决定。

三端源码在`dev/askway-server`、`dev/askway-web`、`dev/askway-android`。复制工程内`.env.example`/`local.properties.example`到本地配置，填自己的高德Web服务、JS API/安全码、Android包名与签名绑定Key；服务端JWT_SECRET使用自己的随机值。密钥和数据库不随clone提供，登录后创建自己的测试数据。

例如在Git根设置进程级缓存，然后在server/web分别安装：

```powershell
$taskWorkspace = Split-Path (Get-Location).Path -Parent
$env:npm_config_cache = Join-Path $taskWorkspace '.agent_cache/npm'
$env:TEMP = Join-Path $taskWorkspace '.agent_tmp'
$env:TMP = $env:TEMP
New-Item -ItemType Directory -Force -Path $env:TEMP,$env:npm_config_cache
Push-Location dev/askway-server
npm ci
Pop-Location
Push-Location dev/askway-web
npm ci
Pop-Location
```

安装依赖并填写本地配置后，先在Git根构建server/web。`dist/`不入Git，新clone在构建前没有后端启动文件。启动脚本的默认Node路径也是原作者本机路径，新机器需显式传入自己的Node22：

```powershell
$taskNode = (Get-Command node -CommandType Application | Select-Object -First 1).Source
& $taskNode dev/scripts/build-all.mjs server web
# 终端1
./dev/scripts/start-local.ps1 server -NodePath $taskNode
# 终端2
./dev/scripts/start-local.ps1 web -NodePath $taskNode
```

Web为`http://localhost:5173`，后端为`http://localhost:3000/api/health`。Android默认后端地址为`http://10.0.2.2:3000/`；MuMu/手机需按自己的网络环境在应用设置中填可访问的后端地址。

## 构建与验证

原`dev/scripts/build-android-workspace.ps1`绑定原作者的Gradle/JDK/SDK路径，适合原机器离线构建。新机器使用标准wrapper：填写`dev/askway-android/local.properties`的`sdk.dir`，设置已有JDK21的`JAVA_HOME`，然后运行：

```powershell
# 从Git根运行；复用上面的父工作区变量和TEMP设置
$env:GRADLE_USER_HOME = Join-Path $taskWorkspace '.agent_cache/gradle'
$env:ANDROID_USER_HOME = Join-Path $taskWorkspace '.agent_cache/android-user'
New-Item -ItemType Directory -Force -Path $env:GRADLE_USER_HOME,$env:ANDROID_USER_HOME
Push-Location dev/askway-android
./gradlew.bat --no-daemon :app:testDebugUnitTest :app:assembleDebug
Pop-Location
```

初次wrapper与依赖解析会下载到配置的工作区缓存；原机器离线验证没有重新下载。使用自己的debug签名时，在高德控制台登记对应SHA1。

主机验证从Git根执行`node dev/scripts/verify-workspace.mjs`，要求已安装Node22依赖。输出临时目录在父工作区，默认报告目录`dev/docs/upgrade-2026-10-09`被Git忽略。JVM专项脚本为`dev/askway-android/scripts/run-pure-jvm-tests.ps1`，通过`-JavaExecutable`指定JDK，`-ReadOnlyDependencyRoot`指定已有依赖缓存；JVM/stub测试不等于实际Android/Room/设备验收。

本次Git交接重新运行的结果见[验证摘要](dev/docs/git-handoff-2026-11-20/verification/verification.json)及同目录Android/JVM摘要。历史计数与本次计数分开保留，不因G5状态关闭而补写未执行测试。

## 证据与回退边界

已纳入阶段文字报告、契约、完成记录和可共享验证摘要。原始截图、设备偏好、带令牌的响应、完整运行快照、第三方包副本和编译文件保留本机；[本机证据索引](dev/docs/git-handoff-2026-11-20/local-evidence-index.json)只记录路径与大小，不包含凭据或私有响应内容。报告里指向这些原始证据或`D:/...`、`.agent_tmp/...`的链接在新clone中不可用，需要原机器协助时按最小必要范围脱敏提供。

旧G5专用回退脚本依赖原机器父工作区`.agent_tmp/askway-g5/before/`的pre-G5完整原件，Git不包含这套私人原件，因此不能在新clone直接执行`verify-g5-rollback.mjs --apply`。接手者的后续改造通过新分支和Git提交回退；本次交接提交包含G1–G5整轮改造，整体revert会撤销整轮，而不是只撤G5。

接续时优先阅读此文件、完成记录及原[整轮指南](dev/docs/superpowers/plans/2026-11-05-askway-next-upgrade.md)。早期报告中的“当前候选”“尚未完成”“PID/端口”只描述各自历史时点，当前基线以此说明及G5完成记录为准。后续若计划投稿、上架或扩大设备范围，再单独安排对应验证。
