# Web G1 RouteStop 实现与验证

完成时间：2026-11-05 20:08（Asia/Hong_Kong，UTC+8）。写入范围仅 `dev/askway-web` 和本报告所在目录；未安装依赖、未下载、未提交或推送、未写工作区外路径。

## 实现行为

- `src/api/types.ts`：Preference、JourneyView（从而 Itinerary/TripDetail/onlineJourney）携带 `routeStops`、`waypointMode`、`stayEvents`；TripLeg 添加 `stageIndex/fromStopId/toStopId`，RoutePoint 添加 `stopId`，新旧活动 DTO 添加 `stageIndex`。仅提供 MANUAL 类型。
- `src/state/AppContext.tsx`：planningConditionKey 纳入 MANUAL 默认及逐点 stopId/role/name/坐标/system/source/verified/attractionId/stayMinutes/note，保持数组顺序；既有集合字段语义不变。坐标、顺序、停留、备注、来源单独变化的刷新均会使旧计划失效。
- `src/features/condition/RouteStopEditor.tsx` 与 ConditionCard：设置起点、终点和 0–5 途经点；增删、上下移、0–1440 整数停留与备注；稳定 stopId。手动草稿坐标为空时明确拒绝，绝不 Number('')→0。库内下拉绑定真实 attractionId；改名称/坐标转 USER_TEXT 并去除 ID；库外始终 verified=false。显式应用复用 `saveField('routeStops', stops)` → `/api/dialog/field`；失败保留编辑，忙碌期间禁用，并阻止重复提交。账号或 prefId 改变立即卸载草稿；取消或尚未应用不会修改条件。字段状态和冲突中文名接入原确认流程。
- `src/utils/tripSave.ts` 与 ItineraryPanel：新协议全部锚点合法即可走原保存门槛，纯锚点可保存；仍要求账号、条件确认、planReceipt、独立 validation 通过并保留重试/乐观锁。旧协议仍维持库内起终点及非空活动兼容限制。新协议校验坐标、角色、数量、重复 ID、非法来源、假库内 ID、同址起终点、完全重复点及停留边界；服务端继续独立核验真实库内资料和 proof。
- Timeline：新协议逐区间呈现全部交通段，不再按活动 seq 或活动数推算锚点区间。真实库内活动保留移出/替换/必去动作，路线候选、道路质量、steps、导航均复用 LegRow。显示全部 stopId 锚点、用户停留、经过/来源/备注与库外提示。旧协议保留原展示。
- `features/map/types.ts`、MapView、CanvasMap、AmapMap：锚点以 stopId 区分，同名异坐标不会合并；多段区间仍保留每段几何身份。离线 SELECTION_ONLY 从保存坐标展示全部锚点，不生成路线几何。地图下方提供每个锚点的经过/停留/来源提示，支持锚点选择联动。
- TripsPage、ItineraryPanel 的已保存安排、PlanComparison 将新字段传给 Timeline；比较同时展示前后路线点顺序与停留。

## 可访问接口

ConditionCard 按钮：`设置路线点`；对话框：`设置路线点（MANUAL）`。

每行有 `data-route-stop-index`（从 0 开始）与 `data-route-stop-role`（ORIGIN/WAYPOINT/DESTINATION）。输入 aria-label 为 `第N行名称`、`第N行纬度`、`第N行经度`、`第N行停留分钟`、`第N行备注`。库内入口为原生 select，aria-label `第N行选择库内地点`。

按钮：`添加途经点`、`删除途经点`、`上移`、`下移`、`应用路线点`、`取消`。时间轴每个锚点有 `data-stop-id` / `data-stop-role`。

## Red → Green 证据

所有 Node 命令使用已有可执行文件：

`C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe`

工作目录：`D:\AAA大三上\软件工程\问途立项\dev\askway-web`。日志均为本目录 `web-*.log`，只有合成 fixture、测试名称和构建输出，无供应商资料。

| 时间（UTC+8） | 实际命令（Node 后参数） | 结果 | 证据 |
|---|---|---|---|
| 19:57:01 | `tests/route-stops.cjs` | 初始 12/35 通过、23 失败、0 跳过，退出 1；失败为旧库外保存门槛、旧地图身份、时间轴漏锚点、缺少编辑器及条件键未绑定 | `web-red.log` |
| 20:01:46 | `tests/route-stops.cjs` | 实现后 35/35，0 失败/跳过，退出 0 | `web-green-initial.log` |
| 20:04:16 | `tests/route-stops.cjs` | 追加 6 条生命周期/原事务兼容回归后 41/41，退出 0 | `web-green.log` |
| 20:06:43 | `tests/route-stops.cjs` | 字段状态新增失败测试：41/42，1 失败、0 跳过，退出 1 | `web-field-state-red.log` |
| 20:07:26 | `tests/state-regressions.cjs` | 原 50/50，退出 0 | `web-final-state-regressions.log` |
| 20:07:29 | `tests/ui-regressions.cjs` | 原 35/35，退出 0 | `web-final-ui-regressions.log` |
| 20:07:29 | `tests/map-lifecycle.cjs` | 原 8/8，退出 0 | `web-final-map-lifecycle.log` |
| 20:07:32 | `tests/route-experience.cjs` | 原 27/27，退出 0 | `web-final-route-experience.log` |
| 20:07:34 | `tests/route-stops.cjs` | 最终新增 42/42，0 失败/跳过，退出 0 | `web-final-route-stops.log` |
| 20:07:25–20:07:36 | `node_modules/typescript/bin/tsc -b` 然后 `node_modules/vite/bin/vite.js build` | 类型检查退出 0（无诊断）；构建退出 0，1033 模块 | `web-build.log` 与工具实际退出结果 |
| 20:07 后 | `git diff --check -- src tests` | 退出 0，无空白错误；Git 仅提示原文件 CRLF 将规范为 LF | 工具实际退出结果 |

最终总计：原 120 条用例全部保留通过，新增 42 条通过，合计 162/162，0 失败，0 跳过。原 state/UI runner 仅增加可重用 harness 导出及 `require.main` 运行保护，原测试项和断言未删除或跳过。

新增统一 runner 接入项：`dev/askway-web/tests/route-stops.cjs`。它读取 `dev/fixtures/route-stops.json` 的 0/1/5、同名异坐标、invalidCases，执行真实生产函数、AppContext 回调与 TSX 渲染/编辑行为；属于内存 Hook/MUI/API 替身测试，不是浏览器 E2E。

构建过程把进程 TEMP/TMP 指到 Web `.agent_tmp`；仅使用现有 node_modules。dist 与 tsbuildinfo 均留在 Web 工作区，供集成复验使用。

## 边界与后续集成

- 尚需主代理的真实 Chromium 操作流程与跨端 Android 导出往返；本报告不宣称浏览器或真机通过。
- Vite 提示主包压缩前 631.40 kB（gzip 204.54 kB）超过 500 kB 建议阈值，构建成功；本次未扩大范围做拆包。
- 客户端新保存校验是 UI 前置反馈，账号/proof/服务端资料白名单与最终验证继续由原服务器路径执行。
- 未加入 AUTO/MIXED、POI 查询入口、地图手势、拖拽或定位功能。

## 20:45 视觉复验修正

主代理真实 Chromium 视觉复验发现，编辑器库内地点选择框为空时，浮动标签与原生 select 空选项文字重叠。本次仅在 `RouteStopEditor.tsx` 的该 TextField 添加 `InputLabelProps={{ shrink: true }}`，固定标签位置；字段值、事件与 aria-label 不变。未增加镜像或 CSS 测试。

2026-11-05 20:44:49–20:45:00（UTC+8）重跑 `tests/route-stops.cjs`，**46/46 通过，0 失败、0 跳过，退出 0**。共享 fixture 新增的 `missing-coord`、`empty-coord`、`partial-coord`、`null-coord-values` 四例均由现有校验直接拒绝，不需要生产逻辑或导入调整。证据为 `web-label-fix-route-stops.log`。

同次 `node_modules/typescript/bin/tsc -b` 退出 0，无诊断；`node_modules/vite/bin/vite.js build` 退出 0，1033 模块，约 6.93 秒，保留同一 >500 kB 提示；证据为 `web-label-fix-build.log`。按主代理要求没有重复旧 120 条；最终完整回归及浏览器视觉复验由主代理执行。
