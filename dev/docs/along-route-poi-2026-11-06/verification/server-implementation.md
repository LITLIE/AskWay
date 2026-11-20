# G3 服务端实施与定向验证

2026-11-06，服务端 T1–T3 与 T6 持久化排除范围。依据当前 G1/G2 未提交工作树实施，未 reset、clean、切分支、commit 或改动 G1/G2 归档报告。源代码已供根任务执行全回归；本记录仅声明以下实际执行的定向验证。

## 结果与文件

生产文件共 10 个：

- `dev/askway-server/src/modules/map/along-route-types.ts`（新增）：四类 POI、公开 coverage/result/context，以及内部 around 投影。
- `dev/askway-server/src/modules/map/poi-geometry.ts`（新增）：真实 FULL/PARTIAL 片段资格、400m 逻辑采样、每 leg8/全24/实际6、点线投影、局部最近经过、排除、稳定去重与配额。
- `dev/askway-server/src/modules/map/along-route-service.ts`（新增）：内存 context/凭证 lineage/版本关联、独立账号队列、实际在途槽、累计6请求、single-flight、LRU、geometry repair。
- `dev/askway-server/src/modules/map/provider.ts`：可选 `poiAround` 接口。
- `dev/askway-server/src/modules/map/amap.ts`：复用 getJson 的固定 v5 around adapter，business 可选字段投影，无供应商日志、分页、重试或详情外呼。
- `dev/askway-server/src/modules/map/local.ts`：真实自有目录候选，仍需真实走廊过滤并显示降级理由。
- `dev/askway-server/src/modules/map/routes.ts`：认证且严格的沿途端点、合法纯几何修复的外层引用。
- `dev/askway-server/src/modules/planner/routes.ts`：生成后附引用，预览只建立内存 lineage，采用/撤销沿用生成预算。
- `dev/askway-server/src/modules/tripplan/routes.ts`：显式在线版本刷新附外层引用，普通离线快照读取不创建引用。
- `dev/askway-server/src/shared/validation.ts`：严格沿途 request；adopt/undo/route 的可选外层 contextId。

测试与共享数据：`dev/askway-server/tests/along-route-pois.test.mjs`（40 条自动发现的 Node 用例）、`dev/fixtures/along-route-pois.json`（合成七站 12 有效点、四类，以及 gap/noGeometry/selfCross/boundary/dedup/anchors/quotas/malformed）。合成 around 每采样点只返回 300m 内候选时，仍实际留下 12 点；不是将最终沿途 HTTP 响应直接 mock。

before 登记：工作区 `.agent_tmp/askway-g3/before/server.json`；7 个既有生产原件完整备份及 SHA256 匹配，原件不覆盖。新增源码、测试、fixture 与本记录先登记。修改与测试 SQLite/TEMP/TMP 均位于工作区，测试库在任何数据库 import/getDb 前隔离，结束后检查绝对路径范围并删除独立测试子目录。已有运行时/依赖只读；没有安装、下载或服务端真实供应商外呼。

## 接口与预算

- `POST /api/map/along-route-poi` 严格接受 `{contextId,geometryRevision}`；认证、归属、TTL 与 revision 检查。过期或旧 revision 局部 UNAVAILABLE；任意 geometry/URL/city 等额外字段 400。
- result 为 `{contextId,geometryRevision,status,items,coverage}`。在线生成/采用/撤销/route repair/显式在线版本刷新只在响应外层附 `alongRouteContext`。
- revision 编码为 `<positive monotonic counter>:<binding sha256>`，只在同一 context 内比较 counter；并行补拉客户端忽略较旧 counter。每次服务端纯几何替换基于当前完整 journey，再递增绑定。
- generate receipt hash → context、preview proposal hash → 原 lineage、adopt undo/after receipt hash → 原 lineage。客户端省略 contextId 不得到新预算；无合法 lineage 时主业务成功且 POI 局部不可用。TTL/淘汰旧 contextId 不复活。
- 同账号实际在途最多3，同生成累计实际开始最多6；失败/超时计数。单点默认3s、批7s；外部操作未结束继续占槽，避免 Promise.race 提前释放。POI 不占 withOperationLimit；重复同 revision single-flight。
- 进程 LRU 容量128/TTL10m，key 为真实几何摘要、全部类别、10min窗与算法版本。缓存候选重新做当前行程排除；部分 coverage 继续不完整，cache-hit 不增加真实外呼。
- geometry 每 leg/每 leg segment 数量保守128，与当前 Android renderer；每片段4096/全路线实际道路16384点。FULL 预检整 leg 不能容纳则整体拒绝；PARTIAL 只保留完整且容纳的片段，不连接被丢弃部分。
- 线段距离≤100m、真实目录身份/30m行程坐标排除。远处同名供应商地点不误认现有行程；候选间按要求同名或30m稳定去重；公园/商业街细类优先，每类8、总20。
- 位置投影保留每连续片段的局部最近经过：相邻边同 offset 合并，自交独立局部最小值保留；全部 positions 后均匀上限64。密集短边不再先填满位置。

## 实际证据

所有执行目录保存 `run.json`（命令、UTC时间、持续时间、exit、实际 count）及安全 reporter `command.log`，不保存真实 supplier response/坐标轨迹/凭证。

| 证据目录 | 实际结果 |
|---|---|
| `server-red-1` | 初始27条：0 pass/27 fail，exit1，缺能力的行为断言 |
| `server-spatial-red-1` → `server-green-2` | 28条，实际300m采样共享七站 fixture；最终28/28 |
| `server-api-bounds-red-1`、`server-partial-red-1`、`server-segment-limit-red-1` | FULL整 leg/全路线容量与PARTIAL保留边界红证据 |
| `server-renderer-bound-red-1` → `server-green-5` | 128合法片段与129拒绝、远处同名不误排，最终36/36 |
| `server-shared-sample-red-1` → `server-green-final` | 同一坐标关联两个经过leg，失败coverage保留全部对应leg；最终39/39 |
| `server-dense-projection-red-1` | 独立审阅发现的密集201点/约103m+反走第二leg用例：39 pass/1 fail，exit1 |
| `server-dense-green-1` | 修复局部最近投影后40/40，exit0；中点与第二次经过均保留 |
| `server-tsc-delivery` | Node22 TypeScript完整编译，exit0，1.501s |
| `server-green-delivery` | 最新定向40/40，0 failed/cancelled/skipped，exit0，0.739s |

最终命令：已有 Node22 调用 `node_modules/typescript/bin/tsc -p tsconfig.json`；已有 Node22 调用 `--test --test-reporter=../scripts/safe-test-reporter.mjs tests/along-route-pois.test.mjs`。40 新用例自动加入既有 `node --test`，全量基线353不删旧断言；全回归由根任务执行并另记。

真实 HTTP 用例走生产 Express/认证/条件/签名/过滤/lineage/保存：生成先返回且0次POI，六次受控 around 得12点，比较预览不查POI，采用和撤销不传contextId仍沿用原context，引用只在外层。原 proof 解码无沿途引用，SQLite summary/confirmed_pref_snapshot/journey_snapshot 无context/coverage/供应商哨兵。保存后普通 GET 无引用，显式 online refresh 附引用且重复同版本复用。另有独立锁可用、三真实槽超时不释放、六失败额度不退款、TTL/LRU淘汰、跨用户重新排除、部分缓存、严格请求/归属/旧revision测试。

诊断尝试保留：`server-api-diagnostic-1` 因 Windows reporter 绝对路径缺 file URL、exit7/未执行测试；随后 `server-api-diagnostic-2/3` 使用本地 file URL 的只读 stack/数值 reporter。修复测试替身缺 isOnline 与合成七站需排除真实目录可选活动的 fixture 假设后，生产 HTTP 链路通过。它们不被计作通过证据。

## 范围与限制

本子任务没有真实供应商调用、浏览器操作、Android/模拟器/物理手机操作，也没有改 G1/G2 报告。根任务 v5 能力探针、真实七站 A5、浏览器 SDK、Android与设备结果分别引用各自实际证据，不能以本40条合成定向测试声称整个 Goal 达成。

PARTIAL/采样限额/单页10/失败/预算耗尽按 coverage 显示不完整，完整只表示声明策略，不枚举全部商家。服务器重启会清空 context/cache；单账号无法通过旧 contextId 复活预算。POI 距路线是直线距离，未核验入口可达/步行通达/商家事实。未来算法变化需要升级缓存 key 版本。
