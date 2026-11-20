# G5 Web 特殊窗口闭合与原生 disclosure 修复（2026-11-12）

当前结果：三个指定生产窗口在 320px 与真实原生浏览器 200% 的独立压力检查通过。实际发现的原生 summary 点击区及 Material Dialog 焦点循环问题已以展示层最小修改修复。修复后的 Web 342、原浏览器六组 97、G4 独立 37、原 35 布局与新增独立窗口/对比检查均已实际执行通过。Android 候选 009、业务规则、账号、供应商逻辑与发布状态未修改。

## 实际 RED 与根因

`browser/web-special-dialogs-001` 是不完整合成 fixture 缺少 `validation.metrics` 导致隐藏 WhyDrawer 渲染失败的工具证据，无产品布局结论。

002/003 使用完整合法合成路线与当前生产组件。保存/采用 Dialog 内两种 summary 的真实点击区：native200 为 22.3984 / 25.5938 CSS px 高，320 为 44.7813 / 25.5938 CSS px 高；主要动作按钮均至少 48px。003 加入每次 Tab 后 120ms 稳定等待后，末尾焦点仍停到 0px 匿名 Material 哨兵（document.hasFocus=true），随后可进入 Body/外层 presentation，故不是只采到同步瞬间的假失败。

根因：六个应用 summary 只有文字/cursor 等样式，缺少完整触摸区。现有 MUI FocusTrap 的默认候选包含 `button/input/select/textarea/a/[tabindex]`，不包含原生 summary，并且未过滤闭合 details 内的按钮；循环时尝试聚焦不可见按钮，未能返回可见 summary。保留 002/003 原始 JSON 与截图，不删除或重写失败。

## 最小产品修改及原件

rg 全 Web 源只找到六处 summary，均在 G1–G4 新流程：PlanComparison 1、ValidationNotice 1、ItineraryPanel 3、Timeline 1。

- `src/styles/index.css`：原生 summary 设置 `box-sizing:border-box`、min-width/min-height 48px 与 12px 纵向内边距。保留原生 list-item 与展开 marker，没有隐藏控件、自动缩字或替换原生 details。
- 上述六处 summary 显式 `tabIndex={0}`。它与原生默认键盘顺序一致，使 Material 的 `[tabindex]` 候选识别可见 disclosure；没有改业务 callback、请求、地图 key、proof 或保存逻辑。

先执行 `g5-snapshot.mjs`，126 登记 / 53 原件，原有 pre-G5 原件没有覆盖。另留本轮修改前五份当前完整字节及 SHA 在 `verification/continuation-2026-11-12/web-pre-disclosure/`，用于独立审查本轮差异；它不替代整轮 pre-G5 原件。独立本轮 diff 为同目录 `web-disclosure-review.patch`，只有 8 行 CSS 和六处 tabIndex 接线。没有 commit/push，未修改 Android 构建输入。

## GREEN 与当前源码绑定

| 当前证据 | 结果与范围 |
| --- | --- |
| `browser/web-special-dialogs-004/result.json` | 132/132；保存/采用/版本冲突三个生产窗口 × 320/native200；13 个生产源 before/after 相同 |
| 特殊窗口实际数据 | 466 可见文字样本；最小文字 5.36043:1；108 稳定焦点观察、最小边界 8.56161:1；当前启用可点击区最小宽72、高48 CSS px |
| 特殊窗口键盘 | 每个窗口正向与反向各至少两轮完整 Tab 闭环；原生 Enter/Space 展开/收起、marker、Escape 退出及取消/刷新 callback 一次到达通过；展开动作不调用工作流 callback |
| `browser/layout-disclosure-green-001/{result,run-source-binding}.json` | 原 35/35 真实组件布局通过，9 个 source before/after 相同 |
| `browser/web-contrast-disclosure-green-001/result.json` | 当前源 102/102、789 可见文字/输入值样本全通过；9 个 source before/after 相同；不是与旧源 102/789 累计 |
| `verification/continuation-2026-11-12/web-regressions-001/result.json` | 12 组原 Web 342/342；typecheck/build exit0，日志保留 |
| `browser/regression-disclosures-001/acceptance.json` | 当前源原六组 19/13/23/8/17/17 共97全部通过；G4 独立37通过；原检查名称、完整冻结源 before/after 相同 |

special004 原生 200%：innerWidth 1366→683、outerWidth 1366 不变、DPR 1→2，通过专用工作区 profile 的 Chromium Settings 菜单实改浏览器缩放。没有 CSS transform 或改 viewport 冒充。

special004 共24张真实原帧保留。直接目视复核320保存顶部/底部长事实、采用焦点、冲突窗口，以及native200保存焦点/冲突窗口；标题、长事实/金额日期、未知提示、原生 marker 和关闭/保存/采用入口清晰完整。其他原帧可供进一步逐图检查，不将未逐张看的截图称全部目视通过。

原97重放保留每组原范围：legacy/G1/G2 受控业务与 SDK 边界、实际 SDK8、G3受控17与真实 SDK17分别计。真实 SDK17保留原软件 WebGL 标记，位置/路由/POI边界依原套件标注，不称物理GPS。G4 37为真实生产 Web/HTTP、独立 SQLite 与受控一分交通报价/SDK；保存、采用/撤销、忽略建议不复活、地图对象与预算原断言仍通过。源码布局修改使此前整源冻结绑定落后，因此本轮重新执行原97和37，没有沿用旧源 SHA。

G4首次重放 wrapper 因预先 import CLI 的 guard，使 main 入口被缓存而未执行，随后缺 result 的 ENOENT 保留为工具失败。修正 wrapper 的 guard 依赖后，实际采用原 CLI 的全新 `g5-disclosures-002` 直接运行，37项成功；没有重跑已通过97。最终证据在 `browser/regression-disclosures-001/g4-final-001/command-run.json` 与 `docs/waypoint-reminders-2026-11-09/browser/g5-disclosures-002/`。

special004 结果 SHA：`0ffcb9de95d9bd60b3d99e4048ff126412bcdc6f1d1493aa7dec41819d19add9`。当前原97+37总表 SHA：`180f1c44973a9fb123d63decf408a28be56149cfa96104ffd70581aa8bd1dd82`。

## 准确边界与恢复入口

特殊窗口是**真实生产 ItineraryPanel/VersionConflictDialog/PlanComparison/Material/CSS**，上游 Context 与 proof/callback 是合法合成旅行边界。实际 hooks 接收空 legs/无 alongRouteContext，位置被显式暂停；它证明布局、键盘与呈现 callback 接线，不冒充完整服务签发 proof/保存成功、SDK地图综合链路或 Android 证据。完整服务行为由重放的37及整轮T6独立证明。

本轮修复前102/789及旧35仍保存为历史，不当作当前源再次通过。新G1安全跨端导出在 `browser/regression-disclosures-001/g1/cross-end.json`，新G3导出在 `docs/waypoint-reminders-2026-11-09/browser/regression-g3-full-090/{g3,g3real}/cross-end.json`；这些文件可供主任务按需要绑定最终跨端/设备事实，不能用此报告将 Room/冷恢复勾通过。

所有 profile/cache/temp/home/AppData/XDG、SQLite、截图、原件和日志均位于工作区。现有Node22/Playwright/Chromium只读使用，没有安装下载或宿主 default profile。相关进程均已退出。原 verifier 需要清理自身新建 scratch 时，重放 wrapper 在实际递归删除前补检查绝对 containment/realpath/非link；旧拒删/恢复目录没有触碰。

只撤本次 Web summary 修复的审查入口是五份 `web-pre-disclosure` 当前原件；整轮只撤G5仍使用 `.agent_tmp/askway-g5/before/originals.json` 和正式恢复方案，不从旧HEAD覆盖G1–G4。主任务应更新最终 source-delta 与T4/G5-11状态，并安排独立代码审查。
