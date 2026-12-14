# Caddy 本机真实 HTTP 反代验收

日期：2026-12-12。结果：[result.json](result.json)，8 项检查通过。

本次用官方 Caddy v2.11.9 Windows amd64 二进制启动真实代理进程，读取 `askway-deploy/Caddyfile`，仅替换本机 HTTP 端口、静态夹具和日志路径，并关闭 HTTPS、管理端口和配置持久化。代理头处理规则未改写。后端由生产入口 `dist/app.js` 启动，使用一次性数据库和 `TRUSTED_PROXY_IPS=127.0.0.1`，不使用 Express 测试桩代替 Caddy。

下载的压缩包与官方发布清单按 SHA-512 核对一致：

```text
98753d5d42650383d00619ac70917a217141f9e92314185bf6c1b8b439cfcfdf8393da0ebb4675c8cb3b23d29a19aabe99dc5aca64fa1bfc3a1ba22509b06871  caddy_2.11.9_windows_amd64.zip
```

检查结果：

| 检查 | 实际结果 |
|---|---|
| 部署样例语法与有效配置 | `caddy adapt`、`caddy validate` 成功；有效配置见 `effective-config.json` |
| 生产入口监听范围 | `HOST` 缺省时绑定 `127.0.0.1`；本机 5 个非回环 IPv4 地址均无法连接后端 |
| 代理转发与静态路径 | `/api/health` 到达 AskWay；客户端路由回落静态首页；规范地址重定向正确 |
| 多客户端额度 | TCP 源地址 `127.0.0.2`、`127.0.0.3` 各自可用 3 次注册校验请求，第四次各返回 429；一方额度耗尽不阻断另一方 |
| 伪造转发头 | 已耗尽客户端分别修改 `X-Forwarded-For`、`X-Real-IP`、`Forwarded` 仍全部返回 429 |
| 额度窗口提示 | 429 响应包含正数 `Retry-After` |
| 独立认证预算 | 注册、登录、`/auth/me` 不相互挤占；两客户端的无效 token `/auth/me` 请求也分别计数 |
| 非可信源直连 | `127.0.0.8` 直接访问后端，轮换 `X-Forwarded-For` 仍在第四次被限流 |

生产绑定地址修正对应 `askway-server/src/config.ts` 和 `src/app.ts`：生产环境默认回环，开发环境继续默认 `0.0.0.0`，可通过 `HOST` 显式覆盖。部署环境样例显式设置 `HOST=127.0.0.1`。全量服务端测试 469/469 通过。

复验入口：在工作区设置 `ASKWAY_CADDY_EXECUTABLE` 为现有 Caddy 二进制路径，执行 `node scripts/verify-caddy-proxy.mjs`。脚本不下载或安装依赖；Caddy 状态、临时文件与服务数据库均写入工作区。实测进程均已停止，端口已关闭。

本次检查覆盖本机真实 TCP 多客户端和代理行为。它不证明公网 DNS/TLS、独立云主机、外部客户端路由、防火墙或多进程共享限流已经验收。当前限流仍是单个 Node 进程内的计数器。
