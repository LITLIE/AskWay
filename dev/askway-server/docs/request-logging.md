# 请求 ID 与错误日志（NFR12）

依据《产品需求规格说明书》V1.2 **NFR12 可维护性**：日志使用请求标识串联调用，记录时间、状态与错误类型；错误信息不泄露内部堆栈给游客。

## 请求头

| 方向 | 头名称 | 说明 |
|---|---|---|
| 客户端 → 服务端 | `X-Request-Id` | 可选。若值安全（`[\w.:-]{1,128}`），服务端原样采用；否则忽略并新生成 UUID。 |
| 服务端 → 客户端 | `X-Request-Id` | **始终**回写。客户端应用此值在后续调用中透传，便于把一次用户操作串到后端日志。 |

响应体仍为严格的 `{ code, message, data }`，**不**额外塞 `requestId` 字段，避免破坏既有契约。需要关联时读响应头即可。

## 日志里有什么

访问日志（pino JSON）在请求开始 / 结束时写入，字段包括：

- `requestId` — 与响应头一致
- `method` / `path`
- 结束时还有 `status`、`durationMs`
- 时间戳由 pino 的 `time` 提供

出错时额外记录：

- `code` — 业务错误码（如 1002、4001、5000）
- `errorType` — `AppError`、解析错误类型，或未捕获异常的 `Error.name`
- 未捕获异常还会写 **`stack`（仅服务端日志）**

口令、会话 token、模型密钥不会写入这些访问/错误日志字段。

## 客户端看到的错误形状

与全文一致：

```json
{ "code": 5000, "message": "服务器内部错误", "data": null }
```

- `AppError`：返回其 `code` / `message` 与对应 HTTP 状态（见 `acceptance-coverage.md`）。
- 未预期异常：HTTP 500、`code=5000`、固定文案「服务器内部错误」。
- 响应 JSON **不含** `stack` / `error.stack`；堆栈只出现在带同一 `requestId` 的服务端日志里。

## 如何按 requestId 查日志

1. 从出问题的 HTTP 响应头取出 `X-Request-Id`（或客户端当时传入的值）。
2. 在后端日志中搜索该字符串，例如：`rg '<requestId>'` 或按日志系统对 `requestId` 字段过滤。
3. 同一 `requestId` 下应能看到 `request start` →（可选）`AppError` / `未捕获异常` → `request end`（含 status / durationMs）。

相关实现：`src/shared/request-context.ts`、`src/app.ts` 全局错误处理；覆盖测试：`tests/request-logging.test.mjs`。
