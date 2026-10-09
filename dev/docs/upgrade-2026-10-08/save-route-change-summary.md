# 保存末段交通方式与地点范围修复记录

日期：2026-10-08。范围：后端、Web 必要源码与回归；Android、业务数据库、README 和验证总脚本未修改。

## 改动

- 保存协议增加可选 `destinationLegMode: WALK | BIKE | BUS`。Web 从当前方案最后一段取值，经 schema 和路由交给保存服务。
- 服务端同时校验枚举与已确认的 `allowedModes`。仅接受交通选择；距离、耗时、停留、费用和保存快照继续用自有数据重建，忽略提交的在线路线/几何数据。
- 未提交活动时，自动生成方案的末段方式也带入重建。旧调用提交了活动但省略新字段时仍采用既有默认选择；这类请求没有提供原末段选择，默认重建仍可能因预算或时长不可行而被拒绝，不能等同于新版完整保存协议已保留原选择。
- 幂等指纹包含末段方式。同一末段重复保存复用版本，仅末段变化创建新版本。旧快照没有完整末段、末段序号或方式时，不推断其与新方案等价。
- 既有五个明确地点别名共享同一精确匹配函数。在线解析前保留自有景点身份；未增加别名、模糊匹配或第三方持久化范围。
- 起终点编辑框使用现有景点列表提供输入提示，并说明跨端保存范围。方案含库外起终点时保留在线预览，显示具体端点与修正方向，禁用规划页、行程页及冲突弹窗的保存入口；`persistTrip` 也有相同守卫。旧方案缺少端点信息时要求重新生成。

## 修改文件

后端：

- `askway-server/src/shared/validation.ts`
- `askway-server/src/modules/tripplan/routes.ts`
- `askway-server/src/modules/tripplan/service.ts`
- `askway-server/src/modules/map/local.ts`
- `askway-server/src/modules/planner/order.ts`
- `askway-server/src/modules/map/place-names.ts`（新增）
- `askway-server/tests/save-route-regressions.test.mjs`（新增）

Web：

- `askway-web/src/api/endpoints.ts`
- `askway-web/src/state/AppContext.tsx`
- `askway-web/src/features/condition/ConditionCard.tsx`
- `askway-web/src/features/itinerary/ItineraryPanel.tsx`
- `askway-web/src/features/trips/TripsPage.tsx`
- `askway-web/src/components/VersionConflictDialog.tsx`
- `askway-web/src/utils/tripSave.ts`（新增）
- `askway-web/tests/state-regressions.cjs`
- `askway-web/tests/ui-regressions.cjs`

原有 13 个文件的修复前副本保留在工作区 `.agent_tmp/askway-resume/save-route-before/`，保留项目相对目录。新增测试没有替换或削弱原断言；状态测试的可保存方案替身补齐了真实端点和分段数据。

## 红绿证据

先新增回归、运行旧源码并确认失败，再修改生产代码。

| 验证 | 红灯结果 | 修复后结果 | 日志 |
| --- | --- | --- | --- |
| 新增后端保存/别名回归 | 2/14 通过、12 失败 | 全部通过，已纳入后端完整回归 | `save-route-red-server.log` / `save-route-green-server.log` |
| Web 状态回归 | 原 13 项通过，新增 3 项失败 | 16/16 通过 | `save-route-red-web-state.log` / `save-route-green-web.log` |
| Web UI 回归 | 15/18 通过、3 失败 | 18/18 通过 | `save-route-red-web-ui.log` / `save-route-green-web.log` |
| 后端完整回归（原 63 + 新增 14） | — | 77/77 通过 | `save-route-green-server.log` |
| Web 地图生命周期 | — | 3/3 通过 | `save-route-green-web.log` |
| 后端 TypeScript 编译 | exit 0 | exit 0 | `save-route-red-build.log` / `save-route-green-build.log` |
| Web 应用 TypeScript 检查 | — | exit 0 | `save-route-green-web-typecheck.log` |

两条独立复现都在红灯日志中出现：

1. A=(22.26,113.57)、B=(22.32,113.57)，起点 A、终点 B，仅游览 A，停留 20 分钟、预算 0 元。生成末段 WALK 可行；旧保存重新选择 BUS，报“总费用 20 元超过预算 0 元”。
2. 将 B 改为 (22.27,113.57)，仅允许 WALK/BIKE、总时长 30 分钟。生成末段 BIKE 可行；旧保存改回 WALK，报“总时长 38 分钟超过上限 30 分钟”。

此外覆盖：末段改变新版本、同模式重复幂等、旧调用兼容、三种历史缺末段情况、非法/未允许模式拒绝、客户端派生数据不被信任、五个在线别名保留自有身份、库外酒店预览，以及 Web 保存 payload 与各保存入口的限制。

## 实际运行方式和边界

使用已有运行时 `C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe`，直接调用现有 TypeScript 与 Node 测试工具，不安装依赖。

每个命令的进程环境设置 `TEMP` 和 `TMP` 为工作区 `.agent_tmp/askway-resume/save-route-fix/`，并设置 `NODE_DISABLE_COMPILE_CACHE=1`。后端测试使用工作区隔离 SQLite；网络边界仅本机临时 HTTP 监听 `127.0.0.1`，地图/模型外网 Key 清空、采用 local provider。新增测试结束后清理其临时数据库。

在 `askway-server` 中运行：

```text
node node_modules/typescript/bin/tsc -p tsconfig.json
node --test tests/save-route-regressions.test.mjs
node --test --test-concurrency=1 tests/audit-regressions.test.mjs tests/journey-regressions.test.mjs tests/resource-boundaries.test.mjs tests/upgrade-integration.test.mjs tests/save-route-regressions.test.mjs
```

在 `askway-web` 中运行：

```text
node --test tests/state-regressions.cjs
node --test tests/ui-regressions.cjs
node --test tests/state-regressions.cjs tests/ui-regressions.cjs tests/map-lifecycle.cjs
node node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit
```

Web 的 37 项行为检查在内存中转译真实源码，采用 Hook/API/MUI 替身；它们不等同于浏览器、真实地图服务或 Android 真机测试。在线别名回归使用明确的 geocode 替身，不请求高德。

新协议与自动生成保存路径的末段问题已通过回归。旧协议“有 activities、无 destinationLegMode”的兼容边界如上：保留原默认语义，不推断未提交的交通选择。只读独立复核及项目整体交付/真机验证由主任务继续执行。
