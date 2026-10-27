# 后端验收覆盖：PRS V1.2 AC01–AC16

依据《产品需求规格说明书》V1.2。本文只描述 `dev/askway-server` 后端实现，所有结论都以当前代码和测试为准。

测试运行方式：`npm run build && npm test`（测试直接加载 `dist/`）。`MAP_PROVIDER=local` 时地图端点走本地估算，不调用高德。环境变量模板与启动期校验见 `.env.example` / `src/config.ts`；Provider 相关说明见 [provider-check.md](./provider-check.md)。

## 总表（AC01–AC16）

| AC | 主题 | 状态 | 主要测试（或说明） |
|---|---|---|---|
| AC01 | 出游偏好确认 / 再确认 | 已覆盖 | `plan-map-acceptance.test.mjs` / `AC01 HTTP: missing required fields and known conflicts block confirm…`；另有 `audit-regressions` service 层再确认 |
| AC02 | 生成初始行程 | 已覆盖 | `plan-map-acceptance.test.mjs` / `AC02 HTTP: generate returns a complete estimated route…`；另有 `journey-regressions` 完整路段 |
| AC03 | 多轮商讨保留无关已确认条件 | 已覆盖 | `plan-map-acceptance.test.mjs` / `AC03 HTTP: three dialog/field rounds…`；另有 `upgrade-integration` 延迟抽取不覆盖新编辑 |
| AC04 | 替换景点 | 已覆盖 | `plan-map-acceptance.test.mjs` / `AC04 HTTP: replacing one attraction…`；另有 `journey-regressions` service 层替换 |
| AC05 | 景点详情 / 内容 | 已覆盖 | `plan-map-acceptance.test.mjs` / `AC05 HTTP: attraction detail exposes location…` |
| AC06 | 地图路线示意与估算标记 | 已覆盖 | `plan-map-acceptance.test.mjs` / `AC06/AC10 HTTP: ordered markers stay complete offline…` |
| AC07 | 保存行程幂等 / 版本 | 已覆盖 | `trip-acceptance.test.mjs`、`save-route-regressions.test.mjs`、`audit-regressions.test.mjs`（详见下表） |
| AC08 | 账号登录与后端连接 | 已覆盖（后端侧） | `trip-acceptance.test.mjs` AC08/AC11 系列；客户端网络提示见「客户端」 |
| AC09 | 地点检索澄清 / 珠海外排除 | 已覆盖（本地 Provider） | `plan-map-acceptance.test.mjs` / `AC09 HTTP: ambiguous owned POIs…`；在线高德同名澄清留待有 Key 的联调 |
| AC10 | 路段查询与步行约束 | 已覆盖 | `plan-map-acceptance.test.mjs` / `AC06/AC10 HTTP…`；另有 `save-route-regressions` 允许方式拒绝 |
| AC11 | 读取行程 | 已覆盖（后端侧） | `trip-acceptance.test.mjs` AC08/AC11 系列；断网本地恢复见「客户端」 |
| AC12 | 查看移动端行程 | 客户端 | Android 跨端一致性 / 断网重启；后端已保证同账号读取一致（AC08/AC11） |
| AC13 | 查看文字讲解 | 部分（薄 API） | `GET /api/guides/:id` 已在 AC05 测试中校验来源；未知事实标记与 UI 展示属客户端 |
| AC14 | 播放语音讲解 | 客户端 | 暂停/恢复/后台停播等播放器行为 |
| AC15 | 前台到点讲解 | 客户端 | 定位半径 / 冷却 / 后台停止 |
| AC16 | 取得讲解语音 | 客户端 | 打包音频离线与系统 TTS；后端仅提供 `audio_url` 字段 |

## 本 PR 新增明细（AC01–AC06 / AC09–AC10）

| AC | 行为 | 测试名 | 状态 |
|---|---|---|---|
| AC01 | 必填缺失无法确认（2001）；必去∩不去冲突无法确认（2002）；修改后回 DRAFT 且无关字段保留；DRAFT 时生成被拒，再确认后可规划其它有效日期 | `AC01 HTTP: missing required fields and known conflicts block confirm; edit forces reconfirm while unrelated fields stay` | 新增 |
| AC02 | 生成返回起点→活动→终点完整路段，`estimated`/leg `source=estimate`；硬约束无解返回 3001；失败后已保存版本不变 | `AC02 HTTP: generate returns a complete estimated route; known hard conflict is refused; failure keeps a saved version` | 新增 |
| AC03 | 连续 3 轮 dialog/field 修改后保留日期/起终点等未涉及条件；不可行 replace 返回 3001 且已保存行程不变 | `AC03 HTTP: three dialog/field rounds keep unrelated confirmed values; failed recompute leaves the saved trip` | 新增 |
| AC04 | HTTP replace 成功后更新 must/avoid、重算路段；不可行替换保留原条件 | `AC04 HTTP: replacing one attraction recomputes affected legs; an infeasible replace keeps the prior conditions` | 新增 |
| AC05 | 景点详情含坐标与 sourceRefs；缺项 fee/open/pet 为 UNKNOWN；无讲解 1004；只读不改变已保存行程 | `AC05 HTTP: attraction detail exposes location, intro and sources; missing facts stay UNKNOWN; reads do not mutate a trip` | 新增 |
| AC06 | `/api/map/status` 离线 local；生成结果顺序完整；腿来源 estimate | 与 AC10 合并于 `AC06/AC10 HTTP…` | 新增 |
| AC09 | 同名关键字返回多个自有 POI 供澄清；珠海外/库外 geocode 为 null；未确认起点生成 1001，不可当作可保存自有行程 | `AC09 HTTP: ambiguous owned POIs need clarification; outside-catalog places stay unowned and unsavable` | 新增 |
| AC10 | 只允许步行时全部路段（含终点段）为 WALK；`/api/map/route` 与保存快照均为 estimate，终点段方式保留 | 与 AC06 合并于 `AC06/AC10 HTTP…` | 新增 |

## 既有明细（AC07 / AC08 / AC11）

| AC | 行为 | 测试文件 / 测试名 | 状态 |
|---|---|---|---|
| AC07 | 重复保存同一选择幂等（service 层） | `save-route-regressions.test.mjs` / `changing only the terminal mode creates a version and repeating it is idempotent`；`legacy callers may omit the terminal mode and keep the default selection`；`audit-regressions.test.mjs` / `same route on a different date creates a new version and persists the new snapshot` | 已覆盖（原有） |
| AC07 | 重复保存幂等 + 只改终点段方式产生新版本（HTTP，含响应 message、版本号、`/latest` 末段方式） | `trip-acceptance.test.mjs` / `AC07 HTTP: repeating the same selection is idempotent and a terminal-mode change is a new version` | 已覆盖 |
| AC07 | 只改终点段方式形成新版本，且末段方式被正确保存（service 层） | `save-route-regressions.test.mjs` / `changing only the terminal mode creates a version and repeating it is idempotent` | 已覆盖（原有） |
| AC07 | 历史版本缺少末段数据时不能被误判为同一内容 | `save-route-regressions.test.mjs` / `a historical version with … cannot claim terminal-mode equivalence`（3 个） | 已覆盖（原有） |
| AC07 | 版本冲突（乐观锁）返回 4001（service 层） | `audit-regressions.test.mjs` / `optimistic locking rejects stale versions and trip ownership is enforced` | 已覆盖（原有） |
| AC07 | 版本冲突返回 HTTP 409 / 4001 且不写入 | `trip-acceptance.test.mjs` / `AC07 HTTP: a stale expectedVersionNo is a 409/4001 conflict and writes nothing` | 已覆盖 |
| AC07 | 写入失败（事务中途失败）完整回滚，旧版本仍为最新，重试版本号不跳号 | `trip-acceptance.test.mjs` / `AC07: a failed write rolls back completely and the previous version stays latest` | 已覆盖 |
| AC07 | 非法或不被允许的终点段方式在写入前拒绝 | `save-route-regressions.test.mjs` / `the save schema rejects …`、`the service also rejects …`、`HTTP save rejects a valid terminal mode excluded by confirmed allowedModes` | 已覆盖（原有） |
| AC07 | 10 份 Web 保存快照与 APP 读取一致 | — | 未覆盖（端到端：需要 Web 和 Android 客户端，后端只保证读取与保存内容一致） |
| AC08 / AC11 | 同账号通过 `/latest`、`/:id`、列表读到一致内容（完整快照、末段、终点、时区、warnings） | `trip-acceptance.test.mjs` / `AC08/AC11: the same account reads identical saved content from latest, by id and in the list` | 已覆盖 |
| AC08 | 同账号 HTTP 全流程保存后从 `/latest` 读到最新版本 | `audit-regressions.test.mjs` / `HTTP flow: register, discuss, confirm, generate, save, recompute and read a new version` | 已覆盖（原有） |
| AC08 / AC11 | 他人读取按 id 被拒（service 层，1003） | `audit-regressions.test.mjs` / `optimistic locking rejects stale versions and trip ownership is enforced` | 已覆盖（原有） |
| AC08 / AC11 | 他人通过 HTTP 读取：`/:id` 返回 403/1003，`/latest` 返回 1004，列表为空；他人保存不影响原账号 | `trip-acceptance.test.mjs` / `AC08/AC11: another account cannot read the trip by id, latest or list` | 已覆盖 |
| AC11 | 无行程：`/latest` 返回 1004「尚无已保存的行程」；未知 id 返回 404/1004 | `trip-acceptance.test.mjs` / `AC11: no saved trip and an unknown version id return accurate not-found responses` | 已覆盖 |
| AC08 / AC11 | 缺失、格式错误、篡改或其它后端密钥签发的 token 都返回 401/1002 和明确提示 | `trip-acceptance.test.mjs` / `AC08/AC11: missing, malformed, forged or foreign-secret tokens get a clear 401/1002` | 已覆盖 |
| AC08 | 切换后端或账号后不显示原作用域内容 | 部分覆盖：其它后端密钥签发的 token 会被 401 拒绝（见上一行） | 本地缓存隔离属于客户端，后端无法测试 |
| AC08 | 连接失败有明确提示 | 后端侧：`GET /api/health` 可作为连通性探测；认证失败返回明确的 1002 提示 | 网络不可达的提示属于客户端，后端无法测试 |
| AC11 | 断网时仍能恢复已有的本地执行版本 | — | 客户端（Android）职责，不在后端范围 |

## 行程保存与读取 API

统一响应格式：`{ code, message, data }`。`code = 0` 表示成功。HTTP 状态码与 `code` 分开表达：1001→400、1002→401、1003→403、1004→404、1005→429、4001→409、5000→500；其余业务码（2001/2002/3001 等）返回 HTTP 200。

请求关联：每条响应带 `X-Request-Id` 头（可入站透传）；错误体不含堆栈。详见 [request-logging.md](./request-logging.md)（NFR12）。

认证方式：请求头 `Authorization: Bearer <token>`。token 由注册或登录接口返回，使用 JWT HS256 签名，所以只对签发它的后端有效。

### 连接与认证

| 方法 | 路径 | 认证 | 请求 | 成功 `data` | 错误 |
|---|---|---|---|---|---|
| GET | `/api/health` | 否 | — | `{ mapProvider, modelAvailable, …, timestamp }` | —（不可达时由客户端提示检查局域网、端口和防火墙） |
| POST | `/api/auth/register` | 否 | `{ account(3-64), password(6-128), nickname(1-32) }` | `{ token, user: { userId, account, nickname, createdAt } }` | 1001 参数错误或账号已存在；1005/429 频率限制 |
| POST | `/api/auth/login` | 否 | `{ account, password }` | 同上 | 1001；1002/401「账号或口令错误」；1005/429 |
| GET | `/api/auth/me` | 是 | — | `User` | 1002/401；1004 用户不存在 |

### 行程（`/api/trips`，全部需要认证）

| 方法 | 路径 | 请求 | 成功响应 | 错误 |
|---|---|---|---|---|
| POST | `/api/trips/save` | `{ activities?: [{ seq(从1连续), attractionId, stayDurationMin, legMode: WALK\|BIKE\|BUS, …其余字段会被忽略，由服务端重建 }], destinationLegMode?: WALK\|BIKE\|BUS, expectedVersionNo?: int≥0 }`。省略 `activities` 时，服务端按已确认的条件重新生成 | `data: { versionId, versionNo, created, warnings[] }`；新建版本时 `message` 为「已保存为新版本」，内容不变（幂等）时为「内容无变化，返回既有版本」，且 `created=false` | 1001/400 参数错误、未知或重复景点、序号不连续、起终点不在自有景点库；2001 条件未确认；2002 条件冲突；3001 未通过硬约束校验或交通方式不在允许列表；4001/409 版本冲突（请刷新）或保存期间条件已改变；1005/429 已有保存操作正在处理；1002/401；5000/500 写入失败（事务整体回滚，旧版本保持为最新，可以安全重试） |
| GET | `/api/trips/latest` | — | `data: TripDetail`（当前账号版本号最大的那一版） | 无行程：HTTP 200，`{ code: 1004, message: "尚无已保存的行程", data: null }`；1002/401 |
| GET | `/api/trips` | — | `data: { total, items: TripVersion[] }`（按 versionNo 降序，只包含当前账号） | 1002/401 |
| GET | `/api/trips/:id` | — | `data: TripDetail` | 1004/404 版本不存在；1003/403 不属于当前账号；1002/401 |

`TripVersion`：`{ versionId, userId, versionNo, status, summary: { totalMinutes, totalFee, walkMeters, spotCount, travelModes[], feeComplete, timeZone, routeSnapshotKind: "LOCAL_ESTIMATE" }, confirmedPrefSnapshot, createdAt, updatedAt }`。

`TripDetail`：`{ version: TripVersion, activities: [{ activityId, seq, attractionId, attractionName, lat, lng, plannedArrive, plannedLeave, stayDurationMin, estFee, legRouteTime, legMode, reason, … }], origin, destination, legs: [{ seq, from, to, mode, seconds, meters, source, plannedDepart, plannedArrive }], routeComplete, timeZone: "Asia/Shanghai", warnings[], validation }`。`legs.length = activities.length + 1`，最后一段就是终点段。旧的历史版本可能只有 `version`、`activities` 和一条提示重新生成的 `warnings`。

幂等判断依据：活动的序号、景点、各段交通方式（包括终点段）加上已确认的条件。只改终点段方式会生成新版本；派生的时间字段不参与判断。

## 相关：NFR04 性能压测

行程保存 / 读取的并发延迟压测见 [`perf-trip-save-read.md`](./perf-trip-save-read.md)（脚本 `scripts/perf-trip-save-read.mjs` / `npm run perf:trip`）。

## 相关：外部接口权限与额度核对

地图（高德）与大模型 Key / 连通性 / 预算人工核对清单见 [`provider-check.md`](./provider-check.md)（脚本 `scripts/check-providers.mjs` / `npm run check:providers`）。无真实 Key 时默认 SKIPPED 且 exit 0；密钥只留本机 `.env`。

