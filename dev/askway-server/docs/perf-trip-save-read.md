# 行程保存 / 读取压测（NFR04）

依据《产品需求规格说明书》V1.2 **NFR04 普通请求性能**：

> 10个并发会话下，对行程保存与读取分别执行100次请求，95%端到端响应不超过3秒；测试排除人为网络中断，失败单独统计。

本脚本只覆盖 `dev/askway-server` 本机 HTTP 端到端延迟（不含人为断网、不含 Android/Web 客户端渲染）。

## 如何运行

在 `dev/askway-server` 目录，先构建再跑（测试与压测都加载 `dist/`）：

```bash
npm run build
npm run perf:trip
# 等价：
node scripts/perf-trip-save-read.mjs
```

严格按 p95 ≤ 3000ms 作为退出门禁（适合性能回归机）：

```bash
npm run perf:trip -- --strict-p95
# 或
node scripts/perf-trip-save-read.mjs --strict-p95
```

脚本自包含：会在临时目录创建 SQLite、用测试用 JWT 密钥启动真实 Express 应用并监听本机临时端口，结束后清理。不依赖外部服务，也不改写仓库内 `data/`。

## 练习的 API

| 阶段 | 方法 | 路径 | 说明 |
|---|---|---|---|
| 会话准备 | （进程内） | `register` + 条件确认 | 创建 10 个用户并确认条件；不走 HTTP 注册以免触发 `AUTH_RATE_MAX` |
| 预热 | POST / GET | `/api/trips/save`、`/api/trips/latest` | 每会话各 1 次，不计入统计 |
| SAVE | POST | `/api/trips/save` | 共 100 次；10 会话并发，每会话同一时刻最多 1 个进行中的保存（与服务端 `withOperationLimit(userId)` 一致）。请求体复用验收夹具：1 个活动点 A + 轮换的 `destinationLegMode`（WALK/BIKE/BUS）+ `expectedVersionNo` |
| READ | GET | `/api/trips/latest` | 共 100 次；同样 10 会话并发池 |

认证：`Authorization: Bearer <token>`。端点语义见 `docs/acceptance-coverage.md`。

## 输出与退出码

脚本打印每个阶段的：`count`、`failures`、`min` / `p50` / `p95` / `p99` / `max` / `mean`（毫秒），以及 `p95≤3000ms: PASS|MISS`。

| 退出码 | 含义 |
|---|---|
| 0 | 全部请求成功；若带 `--strict-p95`，则 SAVE 与 READ 的 p95 均 ≤ 3000ms |
| 1 | 存在失败请求，或（仅 `--strict-p95`）某一阶段 p95 > 3000ms |
| 2 | 启动 / 预热 / 其它脚本异常 |

默认**不以** p95 未达标作为失败，避免在低配 CI-less 开发机上产生假红；课程验收或性能回归机请加 `--strict-p95`，并把实测数字记入测试记录。

## Node 版本

`package.json` `engines.node` 要求 `>=22`。当前部分开发环境（含本仓库本地验证机）可能是 Node 20；只要 `npm run build` 能通过，本脚本在 Node 20 上也可运行。若遇到引擎告警，优先使用 Node 22。

## 与单元 / 验收测试的关系

- 正确性与权限：见 `tests/trip-acceptance.test.mjs` 与 `docs/acceptance-coverage.md`（AC07/AC08/AC11）。
- 本脚本测量NFR04延迟与失败计数；业务功能按对应验收用例检查。
