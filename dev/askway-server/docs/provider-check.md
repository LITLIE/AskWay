# 地图与模型接口核对（Provider check）

依据《产品需求规格说明书》V1.2：项目经理协调核对**模型接口与高德接口的权限、额度**，以及立项建议的约 **300 元**现金预算边界。外部服务效果需在真实 Key 下另行实测；本仓库脚本只做**配置可见性 + 可选廉价探测**，不代替控制台账单核对。

`dev/askway-server` 后端：`scripts/check-providers.mjs` / `npm run check:providers`。

## 原则

| 原则 | 说明 |
|---|---|
| 密钥只留本机 | 从 `.env.example` 复制为 `.env` 后填写；`.env` **严禁提交**。脚本只打印「是否配置」与密钥**末 4 位掩码**，从不打印完整 Key。 |
| 无 Key 不误报失败 | 默认：缺 Key → 对应节标记 `SKIPPED`，进程 **exit 0**（本机 Linux 无真实高德/模型 Key 时仍可跑通）。 |
| 强制有 Key 时失败 | 加 `--require-keys`：缺 `AMAP_WEB_KEY`（且 `MAP_PROVIDER=amap`）或缺 `LLM_API_KEY` / `LLM_BASE_URL` → **exit 1**。 |
| 预算是人工事项 | 脚本打印核对清单与已知公开文档 URL；**不编造**配额数字或已用金额。 |

## 如何运行

在 `dev/askway-server` 目录：

```bash
# 推荐：与日常验证同一目录
npm run check:providers

# 等价
node scripts/check-providers.mjs

# 仅看配置，不发外网请求
npm run check:providers -- --no-ping

# 运维机：要求 Key 已填，且默认会 ping
npm run check:providers -- --require-keys

# 帮助
npm run check:providers -- --help
```

不依赖 `npm run build`（纯 Node ESM + 已有依赖 `dotenv`）。可与 `npm run build && npm test` 分开跑。

## 相关环境变量

与服务端 `src/config.ts` / `.env.example` 一致：

| 变量 | 作用 |
|---|---|
| `MAP_PROVIDER` | `local` \| `amap`（默认 `local`；非法值在 `config` 加载时启动失败） |
| `AMAP_WEB_KEY` | 高德 **Web 服务** Key（仅服务端） |
| `AMAP_WEB_BASE` | 默认 `https://restapi.amap.com` |
| `LLM_API_KEY` | OpenAI 兼容协议 Key；空则 RulesEngine 降级 |
| `LLM_BASE_URL` | 模型服务基址（需含协议，无尾斜杠也可） |
| `LLM_MODEL` | 主力模型名 |
| `LLM_FALLBACK_MODELS` | 逗号分隔降级链（可选） |
| `JWT_SECRET` | 会话签名密钥；**生产**须独立且长度 ≥32 字节（见 `.env.example`） |
| `AUTH_RATE_MAX` | `/api/auth` 限流上限（默认 30 / ~60s 窗口；代码仅读此变量） |

服务器行为摘要：

- `MAP_PROVIDER=amap` 且无 Key → 退回 `LocalMapProvider`（与 `createMapProvider()` 一致）。
- 无 `LLM_API_KEY` 或无 `LLM_BASE_URL` → `isModelAvailable() === false`，对话走规则引擎。
- 运维完整变量清单以 `.env.example` 为准；本表只列与 Provider/鉴权相关的项。

## 如何解读输出

脚本分三节：**Map provider**、**Model provider**、**Budget & quota checklist**。

| 标记 | 含义 |
|---|---|
| `SKIPPED` | 未配置或不该发请求（如 `MAP_PROVIDER=local`、缺 Key、`--no-ping`）。默认不算失败。 |
| `OK` | 廉价探测返回成功（高德 geocode `status=1`；模型 `/models` 或回退的 `/chat/completions` 为 2xx）。 |
| `FAIL` | 探测报错、非 2xx、或高德业务失败；或 `--require-keys` 下缺配置。 |

**高德探测**：`GET /v3/geocode/geo`（地址「珠海市」），与 `AmapMapProvider.geocode` 同源路径。成功条件：HTTP 2xx 且响应 `status=1`。常见失败：`INVALID_USER_KEY`、`DAILY_QUERY_OVER_LIMIT`、网络超时——请到控制台核对 Key 类型（须为 Web 服务）、权限与配额。

**模型探测**：优先 `GET {LLM_BASE_URL}/models`；若 404/405 再试一次极小的 `POST /chat/completions`（`max_tokens: 1`）。成功条件：HTTP 2xx。401/429 等请到**该供应商**控制台核对 Key、模型名与额度。

## 预算与额度核对清单（人工）

脚本末尾会打印下列提醒（数字需登录控制台查看，勿依赖脚本）：

1. 立项建议现金预算上限约 **300 元**（见 PRS / 立项文档）；已用金额与是否续费由项目经理与开发共同核对。
2. [高德控制台](https://console.amap.com/)：应用、Key、调用量。
3. [高德产品定价](https://lbs.amap.com/upgrade#price)、[流量限制说明](https://lbs.amap.com/api/webservice/guide/tools/flowlevel)。
4. 模型：打开 `LLM_BASE_URL` 对应厂商的用量 / 账单页（供应商不同，URL 不统一）。
5. 把实测结果记入测试记录：HTTP 状态、错误类型、是否触发本地估算 / 规则引擎降级。

## 退出码

| 码 | 含义 |
|---|---|
| 0 | 自动化检查通过，或缺 Key / 未 ping 的节已明确 `SKIPPED` |
| 1 | 探测失败，或 `--require-keys` 下缺少必要配置 |
| 2 | 脚本自身异常 |

## 与验收文档的关系

功能验收见 [`acceptance-coverage.md`](acceptance-coverage.md)。本脚本覆盖「外部接口权限与额度」的**运维侧核对工具**，AC07/AC08/AC11功能测试另按对应入口执行；`npm test` 中仅有**无 Key 模式不崩溃**的冒烟，**不会**在 CI/本地测试里打真实外网。
