# 浏览器路线验收证据

`result.json` 是最终实际 Chromium 运行的安全元数据，**退出码 0，passed=true**。运行时间为 `2026-10-31T21:03:25.447Z` 至 `2026-10-31T21:03:36.557Z`。本次只复测必要的 DRIVE 人工方案和撤销流程，以及独立 A4 受控网络失败页面场景；A2/A3 的已通过结果与原运行时间保留，没有重新调用高德验证它们。A7 真机仍未验收。

## 实际通过的检查

| 项目 | 页面步骤数 | 原实际运行时间 UTC | 比较链及结果 |
| --- | ---: | --- | --- |
| WALK | 6 | 2026-10-31T20:21:04.103Z | 同次 WS → 解析 → 实际 API → DOM，逐项完全相等 |
| BIKE | 5 | 2026-10-31T20:22:41.308Z | 同次 WS → 解析 → 实际 API → DOM，逐项完全相等 |
| DRIVE | 4 | 2026-10-31T20:22:41.308Z | 同次 WS → 解析 → 实际 API → DOM，逐项完全相等 |

各模式均通过实际页面注册临时用户、读取真实 API 设置的七核心景点条件、在 UI 单选交通方式、确认和生成。取第一条非零移动且有高德步骤的路段，展开真实步骤。原路径通过同次响应解析出的 routeId 在内存匹配，所有原指令字段均存在且非空。行程包含海滨泳场起点、日月贝终点、同日 08:00、900 分钟、整组预算 10000、2 人、步行上限 200000 米。

| 明确标注的 synthetic 场景 | 实际 SDK 实线数 | 实际 SDK 虚线数 | 结果 |
| --- | ---: | ---: | --- |
| NONE，含不应采用的旧 polyline | 0 | 6 | 路线待查询，无实线 |
| PARTIAL，两个独立片段和中间缺口 | 2 | 6 | 片段实线、缺口虚线 |
| INVALID_FULL，声明 FULL 但含非法坐标 | 0 | 6 | 几何被降级，无实线 |

这三项原运行时间均为 `2026-10-31T20:27:45.432Z`，最终复测保留这些原证据。它们是注入真实浏览器 API 响应的人工风险夹具，**不是高德返回的原路线**。页面真正加载并调用了高德 SDK。审计对真实 SDK Map/Polyline 构造函数透明转发，只保留线型和数量；没有伪造 SDK，也没有用示意图代替地图验收。对应 PNG 是实际页面截图，已查看检查。

## 方案流程、历史缺陷与当前验收边界

真实 DRIVE 路段提供两个实际候选。验收按 DOM 上点击的 routeId 匹配同次高德原响应，分别绑定该用户 `/api/plan/recompute` 的 routeSelection 请求和 `/api/plan/adopt` 的 proposalToken 请求。历史运行在选择预览和采用后保持选中上失败，后续定位到服务端路由未向规划服务转发 routeSelection、routeSelections、routeRefresh，以及自动补查缺少人工选择保护。主任务已修复这些产品源码并构建，历史 JSON/PNG 按原事实保留。

最终运行（2026-10-31 21:03:25 UTC）验证 `routeSelectionEqual`、`secondsEqual`、`adoptedSelected`、`userSelectedProtected`、`selectionPreservedAfterRepair`、`scheduleFieldsEqual`、`validationEqual`、`timesVisible` 全部为 true。方案 2 的 11 条页面指令与同次真实 WS 解析步骤逐项相等，随后关闭步骤并点击撤销。`restored=true`、`restoredRoute=true`，时间字段和对应路线 ID 恢复本次人工比较的实际 `preview.before`。`drive-scheme-2-adopted.png`、`drive-scheme-2-steps.png`、`drive-scheme-2-undone.png` 是最终这次的实际页面截图。

历史运行的撤销预期曾使用较早的入口 plan 并假定恢复第一候选；人工采用后其它腿的自动采用也曾覆盖人工撤销目标。主任务修复人工撤销保护，脚本改为核对本次人工 `preview.before`。最终实际撤销通过，截图显示推荐恢复选中、方案 2 为外框按钮、撤销成功通知；后续其它候选仅提示手动比较，没有自动反向采用。旧失败 attempt 按原事实保留，没有把旧 false 改写为 true。

## A4 独立受控网络失败页面证据

A4 来源明确为 `CONTROLLED_NETWORK_FAILURE`：仅在本次临时后端实例的 WS fetch 中注入 TypeError，由真实 Provider/API 处理后在真实页面检查。没有修改原密钥文件、没有更改系统网络设置、没有断开用户电脑的网络，也没有声称发生实际高德服务停机或真实 Key 认证失败。

最终结果：6 个移动路段的实际 API 几何全部为 NONE，API 与地图补查各有 6 个 NETWORK_ERROR 原因。页面显示“网络连接失败”和“路线待查询”，高德 SDK 真正加载并渲染，**0 条实线、6 条虚线**，fallbackCanvas=false。临时后端注入 12 次受控失败，A4 额外真实 WS HTTP 请求数为 0。

`a4-controlled-network-failure.png` 是已查看的实际页面截图。本次 A4 运行时间为 `2026-10-31T21:03:25.447Z`，`a4GuiVerified=true`、`a4Status=PASS`。A7 真机仍未验收，没有调用 adb。

前两次是验收脚本自身差异：完整种子库产生 12 景点，随后修为隔离数据库的 7 核心景点；生成后条件面板自动折叠，随后补上真实展开动作。后续尝试逐步修正等待同路径自动补查响应、旧候选 family 预期以及过早读取 SDK 渲染数量的问题。`attempt-*.json` 与对应失败 PNG 保留这些事实，没有将历史失败改写成通过。最终 A2 元数据通过 `runStartedAt` 标明实际原运行时间。

## 复现命令与隔离

从项目 `dev` 目录执行：

```powershell
node scripts/verify-route-browser.mjs
```

它每模式只生成一次，WS 最大并发为 3，无安装或下载。`--resume` 读取已通过 A2/A3 的安全元数据并续跑必要 DRIVE 方案流程，已通过的 A4 也可保留；它不读取或恢复原高德载荷。真实步骤核对的数据始终只在各自原运行进程内使用。本次必要 DRIVE 真实 WS HTTP 数为 18，A4 真实额外 WS HTTP 数为 0。

脚本在导入配置或 DB 之前设置临时 DB_PATH，并断言 resolveDbPath 等于工作区临时数据库后才打开它。所有临时 profile、TEMP/TMP、APPDATA/LOCALAPPDATA、USERPROFILE、Vite 缓存和 Node 缓存均放在工作区。使用只读位置已有的 Playwright 与 Chromium，服务使用独立随机端口，没有启动旧 3000/5173 服务，没有接触业务数据库或业务账号。

报告和控制台只存允许的数量、布尔值、动作名及 HTTP pathname/status；不存 URL 查询参数、坐标串、原步骤正文、原 WS JSON、密钥、签名 receipt、HAR 或 DOM HTML。所有临时服务、浏览器 context、DB 均已关闭，临时运行目录已在工作区 containment 检查后删除。没有调用 adb。A7 真机未验收。
