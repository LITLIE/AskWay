# G5 Web 独立续接核查（2026-11-12）

本文件记录最初只读审计及补证的冻结点，当时 Web 归档源码 SHA 匹配、产品未改。后续特殊窗口检查实际发现 summary 点击区与焦点循环缺陷，已获主任务授权完成最小展示修复；最新源的原 97+37、35 布局及独立对比/窗口复验见同目录 `web-disclosure-fix.md`，不能将本文件下述旧 post-run 绑定当成修复后的当前绑定。完整 G5 的 Android/设备/综合链路/交付状态仍由主任务单列。

## 当前证据绑定

- `browser/layout-green-003/source-postrun-binding.json` 登记的 7 份产品文件，当前 SHA 全部匹配。这是已注明的 post-run 绑定，不伪称原始采集时的 before/after 绑定。
- `browser/regression-001/acceptance.json` 的 29 份复制证据与各自原文件、登记 SHA 全部匹配。
- 既有 `layout-green-003` 为 35 项真实 Chromium 组件布局检查，全部通过；`native browser zoom really reached 200%` 记录 innerWidth 1366→683、outerWidth 1366 不变、DPR 1→2。320/390/1366 下建议、POI 详情、编辑器和首载状态原断言保留。
- 既有原六组 19/13/23/8/17/17 共 97，G4 独立 37 全部通过，分别计数。本轮只读核查，不把这些归档结果计为新增运行。

## 本轮实际浏览器补证

最终独立证据为 `browser/web-contrast-focus-004/result.json`：102/102 检查通过，789 个真实当前视口内的文字/输入值对比样本，unknownBackground 0，pageErrors 0；9 份产品源码 before/after SHA 相同。普通文字使用 4.5:1，大文字使用 3:1，实际最小文字对比 4.9792496356:1。8 组键盘序列共 64 个焦点观察，元素 outline 或实际 `.MuiInputBase-root.Mui-focused` 的 fieldset 边框均至少 2 CSS px，实际最小焦点边界对比 5.6686539683:1。

实际范围：320/390/1366 与原生浏览器 200% 四种布局下，生产建议卡、选中 POI 类别及列表、POI 详情 Dialog、已加载版本的长金额/日期、比较表/长路线点/未知费用/错误约束、MIXED 满 5 途经点编辑器和实际生产校验错误。键盘序列检查可访问名称、可见焦点、Dialog 内焦点及 Escape 退出；文本与错误内容通过真实页面/内容滚动进入视口后量化，不把仅 DOM 存在当成可见。错误产生后未自动聚焦错误区，本次记录为用户可通过滚动查看，不称自动定位。

原生 200% 继续通过专用工作区 Chromium profile 的 `chrome://settings/appearance` 真实菜单选择。before：width/outerWidth 1366、DPR 1；after：width 683、outerWidth 1366、DPR 2；没有使用 CSS transform 或改变 viewport 冒充缩放。

共 40 张真实浏览器原截图留存。本轮直接目视复核了 10 张（003 与 004 同产品源码）：native200 比较表、320 已加载版本、390 POI 选中/详情焦点、native200 输入焦点、320/native200 编辑错误，以及 320/390 比较错误与长路线事实。已看帧中金额日期/错误/未知事实/长名称均换行可读，Dialog 操作区可见，输入和关闭按钮焦点明显；没有把未逐张目视的其余帧称全部目视通过。

失败与采集诊断保留：

- `web-contrast-focus-001` 的 4 条焦点失败只检查 input 自身 outline，遗漏 Material 真正绘制在祖先 fieldset 的 2 px 焦点边框。390 原帧证实边框存在；002 起采集实际 fieldset CSS 及背景对比。
- 001/002 Vite helper 未锚定 Web cwd，Tailwind 提示缺 content。003/004 修正为与原归档 helper 相同的 Web cwd、加载生产 Tailwind；001/002 不作为最终产品验收。
- 003 的错误存在检查没有保证错误进入截图，004 用真实滚动与实际视口矩形补采。最终只计 004 的 102 项与 789 样本，不将 001–003 重复累计。

最终结果 SHA：`a40a2bbb50cca26f61ddc4e73417098672d45a2843fe0999a696b8aeb8eac3b3`。采集器 `verification/continuation-2026-11-12/verify-web-contrast-focus.mjs` SHA：`ae4409124b8fc544a8cacada4041f3db50953950326924f3fdb3a43f3e78d4b5`。

## 范围和后续

补证使用真实 React/MUI 组件及生产样式，上游 Context、POI 和对照旅行均为合成边界。没有触发真实供应商请求，不证明业务 API、SDK 实例/预算、Room、Android 或物理设备。地图与业务不变仍由原 97/37 套件和 G5 T6 同旅行链路独立证明。

未新增 Web 字号设置、主题系统或账号同步。最初本轮没有单独打开 `ItineraryPanel` 的保存/采用 Dialog 或 `VersionConflictDialog`；这一缺口随后已通过真实生产组件与合法合成 Context 的 320/native200 独立检查补齐，见 `web-disclosure-fix.md`。此文件最初的 8 个 Tab 采样仍不代表编辑器全部 7 行每个控件的穷举焦点遍历。

所有输出位于工作区：`.agent_tmp/askway-g5/browser-contrast/web-contrast-focus-00[1-4]` 和上述文档目录；浏览器专用 profile/cache/temp/home/AppData/XDG 与启动 helper 的工作目录均显式锚定工作区。只读使用现有 Node22、Playwright、Chromium，不安装或下载依赖，未使用宿主 default profile。本轮没有发现工作区外写入；未删除诊断/恢复证据。

最小重跑入口（需要新的未存在 evidence name）：在 Git 根为当前进程设置工作区内 TEMP/TMP/HOME/USERPROFILE/APPDATA/LOCALAPPDATA/XDG_CACHE_HOME/XDG_CONFIG_HOME 与 `NODE_DISABLE_COMPILE_CACHE=1`，然后调用现有 Node22：

```powershell
& 'C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe' 'dev\docs\typography-polish-2026-11-10\verification\continuation-2026-11-12\verify-web-contrast-focus.mjs' web-contrast-focus-005
```

采集器自行验证新证据路径 containment/realpath/无 link，并为 browser 的完整 profile/cache/env 建立独立工作区子目录；拒绝覆盖旧轮次。
