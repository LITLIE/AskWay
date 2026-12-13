# G3 原浏览器流程与既有真实 Web SDK 回归

2026-11-06，基于本阶段当前 G3 生产服务端/Web 源码，新执行 G1、原流程、G2 与已归档真实 Web SDK8组回归。四组分别记数，交互覆盖存在重合，不将它们相加作为新增功能数量。没有修改生产源码、旧 verifier 断言或旧 G1/G2 证据。

| 套件 | 新结果 | pageerror | 包装时长 | 证据 |
|---|---:|---:|---:|---|
| G1 `verify-route-stops-browser.mjs` | 13/13，exit0 | 0 | 12.065s | `g1-regression/result.json`、`g1-regression/command/run.json` |
| 原流程 `verify-browser-workflow.mjs` | 19/19，exit0 | 0 | 10.386s | `legacy-regression/current/result.json`、`legacy-regression/command/run.json` |
| G2 `verify-free-points-browser.mjs` | 23/23，exit0 | 0 | 38.029s | `g2-regression/result.json`、`g2-regression/command/run.json` |
| G2 候选生命周期修复后定向复跑 | 23/23，exit0 | 0 | 36.530s | `g2-regression/post-candidate-fix/result.json`、`g2-regression/post-candidate-fix/command/run.json` |
| 归档真实 Web SDK `verifier-source.mjs` | 8/8，exit0，attempt1 | 0 | 24.134s | `g2-real-sdk-8/attempt1/result.json`、`g2-real-sdk-8/attempt1-command/run.json` |

每个 `run.json` 保存命令、工作目录、执行源码 SHA256、UTC起止时间、持续时间、实际 exit/count/pageerrors、隔离与0真实around记录。包装日志在同目录 `command.log`，完整远程 URL/Bearer/凭证赋值均经过隐藏；真实 SDK verifier 原生 silent/safe emit。四组本次首次执行全部通过，没有本次失败尝试；旧 G1/G2 历史失败资料不删除、不代替新执行。

Web随后修复PlaceSearch.dispose影响POI候选的生命周期问题及长名称加入边界，依新增生产修改在2026-11-06 10:14:55–10:15:32 UTC只再执行相关G2受控23组，不无差别重复另外三组。新临时根为`.agent_tmp/askway-g3/browser-g2-post-candidate-fix`；当前15个Web源码/测试路径的开始和结束SHA均实际记录在post-candidate-fix包装run.json，15/15一致，productionSourcesUnchanged=true。原 verifier 断言与执行hash仍是5b962d606a700d864b8cf7fdb7037a8a310bea078c09fc3e609f3b048e961c0a；前次23组证据保留，重复通过不累加为46组覆盖。

## 执行与隔离

已有 Node22 运行原 `dev/scripts` 三个 verifier；没有安装或下载运行时、依赖、浏览器。已有 Chromium/Playwright 只读使用。包装进程 `windowsHide:true`。各自 `ASKWAY_BROWSER_TMP_ROOT` 为工作区 `.agent_tmp/askway-g3/browser-g1`、`browser-legacy`、`browser-g2`；SDK副本使用 `browser-g2-real-sdk`。每个 verifier 自建独立 TEMP/TMP/APPDATA/LOCALAPPDATA/USERPROFILE/profile/cache 和 SQLite 子目录，DB_PATH先于应用/config/database import/getDb设置，各自分配API/Vite端口。

G1与原流程仅允许本地请求，后端为自有估算。G2使用原受控SDK/关键词POI/位置输入，外部供应商请求阻断。真实SDK8组使用现有官方 loader/SDK、实际构造器和方法转发观测，以及自有估算后端；四组均未真实调用around。

G1/原流程按原 verifier 的绝对范围检查后清理本次独立 scratch。G2与真实SDK按原 verifier 结束关闭自身Chromium/API/Vite，但保留本次新 scratch；没有重试删除先前被拒绝清理的旧目录。包装 launcher与复现脚本位于工作区 `.agent_tmp/askway-g3/browser-regressions/`。所有证据位于本 G3 browser 目录。

原三 verifier 执行源码 SHA256：

- G1：`247a63afb6eca16932aa89db8effda7787d690817b3f69ad723cbe7e99d6515e`。
- 原流程：`b159317a856b68ec73a690f69f9d3e8b49bbf531527edfaaf620f00272844fc5`。
- G2：`5b962d606a700d864b8cf7fdb7037a8a310bea078c09fc3e609f3b048e961c0a`。

## 真实 Web SDK8组副本

原件 `dev/docs/free-points-location-2026-11-06/browser/real-sdk/verifier-source.mjs` SHA256：`46b0b8970d8b69d363753ee814169960d92953a8f77f2a03310eff4f76c94fe8`，与 G2 归档记录匹配。原件只读，副本为工作区 `.agent_tmp/askway-g3/browser-g2-real-sdk/verify.mjs`，执行哈希 `43c76fe615e3405b29bc19e89370a38124a276d00899fbd3ae82aa135ddd396a`。

只改两处字符串：临时 parent `.agent_tmp/askway-g2/browser-real-sdk` → `.agent_tmp/askway-g3/browser-g2-real-sdk`；evidence `docs/free-points-location-2026-11-06/browser/real-sdk` → `docs/along-route-poi-2026-11-06/browser/g2-real-sdk-8`。原8个 probes/断言/源码观测/位置输入/截图/失败分类/清理策略未改，stack regex仍适配 `verify.mjs`，没有更改断言。原件、副本和路径适配清单在 `g2-real-sdk-8/verifier-source-original.mjs`、`verifier-source-adapted.mjs`、`adaptation.json`。

8组重新验证：生成前真实SDK地图；鼠标取点/候选确认；受控触屏长按由真实投影处理；合成原生粗略/精确位置下实际蓝点和米制圈；程序回中/跟随与真实鼠标平移/滚轮退出；取消/订阅清理；手工应用/确认/自有估算生成的实际Polyline；三个角色候选、草稿、位置更新保持地图/Polyline身份且不重复fit。`actualSdkLoaded=true`、`actualMapCreated=true`，两张本次SDK截图的complete事件均实际收到。

## 范围

这些结果证明原 Web 业务流程在当前 G3 实现下仍可运行，并复核既有真实 **Web SDK** 范围。SDK鼠标与覆盖物为真实操作；位置明确合成，触屏为受控PointerEvent，生成后端为自有估算。它们不替代 G3 真实沿途A5、Android SDK、物理手机GPS/触摸/权限/全断网/音频验收，也不声明整个Goal完成。
