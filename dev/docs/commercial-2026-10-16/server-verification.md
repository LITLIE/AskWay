# 服务端旅行与草稿验证

验证时间：2026-10-16 10:44（Asia/Hong_Kong）。依据已批准的 `superpowers/specs/2026-10-16-mobile-commercial-design.md` 和计划 Task 1。

本轮只修改服务端初始化与测试。既有旅行分组、持久草稿、消息隔离和保存去重实现通过检查；发现并修复了迁移失败后仍发布数据库连接的问题。

## 发现与修复

`initDatabase()` 原先在执行迁移前赋值全局 `db`。真实 SQLite 触发器中止旅行迁移后，迁移事务会回滚，但第二次 `getDb()` 会直接返回该连接，跳过未完成的迁移。新增 `tests/planning-migration-recovery.test.mjs` 注入这一写入失败：旧实现第二次调用没有抛错，RED 为 `Missing expected exception`，退出码 1。

修复后的 `src/db/index.ts` 使用局部连接执行建表及迁移，全部成功后才赋值全局 `db`；失败关闭连接并重新抛错。GREEN 验证连续两次失败均拒绝提供连接，移除故障触发器后完成迁移，版本归入唯一历史组，迁移标记只写一次，关闭重开也不重复迁移。

## 已验证契约

| 契约 | 证据 |
| --- | --- |
| 首次读取活动草稿、保留缺失条件 | HTTP `GET /api/planning/draft`，空消息、缺失硬字段及空日期/起点检查 |
| 新规划校验 `expectedPrefId` | 错误身份返回 HTTP 409/code 4001，缺少身份返回 code 1001，原草稿保持不变 |
| 新条件和旅行身份、历史保留 | 新规划后 `prefId`/`journeyId` 改变，消息为空；旧消息、旧条件及保存版本仍在 SQLite/旅行集合中 |
| 条件与消息恢复、账号隔离 | 关闭重开 SQLite 后 DTO 完整恢复；第二账号读取独立草稿，无第一账号预算或消息 |
| 组内去重和组间独立保存 | 同一旅行同内容返回既有版本；相同内容的新旅行新增版本；组内修订与全账号 V1/V2/V3 顺序保持 |
| 全账号版本基准兼容 | 旧基准 `expectedVersionNo` 对不同新内容仍返回版本冲突 |
| 异步消息归属与原子提交 | 迟到提取不能写入新/旧草稿；消息 INSERT 故障会回滚条件更新 |
| HTTP 新规划与对话/保存互斥 | 对话提取或保存查路期间，新规划返回 HTTP 429/code 1005；操作结束后可创建新草稿 |
| 迟到保存不能提交到其他旅行 | 直接服务调用绕过 HTTP 锁以专门测试身份防线；查路期间切换草稿，原保存返回 code 4001，两个旅行均无新版本 |
| 旧方案/复核/已提交凭证不能复绑新草稿 | 即使新草稿确认了相同条件，旧 `planReceipt`、`reviewToken` 和已提交保存凭证仍被拒绝 |
| 旧库归属与幂等升级 | 两个旧账号各自所有旧版本只归入一个“历史行程”组，版本号及旧 `/api/trips` 保持，summary 增补自有旅行元数据；重开不重复迁移 |

边界测试保留真实 Express HTTP、SQLite 和生产服务。对话提取与路线查询的等待只在外部/异步边界受控，路线数值仍使用既有本地 provider；不联网查询第三方服务。

## 运行与结果

使用只读既有二进制 `C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe`。实际版本 `v22.22.2`，Node modules ABI `127`。未运行 npm、安装器或下载依赖，使用现有 `node_modules`。

工作目录为 `D:\AAA大三上\软件工程\问途立项\dev\askway-server`。命令均设置 `TEMP`、`TMP` 到工作区 `.agent_tmp`，设置 `NODE_DISABLE_COMPILE_CACHE=1`；测试在自身工作区临时子目录创建数据库并由 `after` 清理。

| 命令（以该 Node22 执行） | 结果 | 日志 |
| --- | --- | --- |
| `node_modules/typescript/bin/tsc -p tsconfig.json` | 最终源码退出码 0 | `server-build-verification.log` |
| `scripts/copy-assets.mjs` | 退出码 0，复制 SQL/JSON 两份资源 | `server-assets-verification.log` |
| `--test tests/planning-draft.test.mjs`（本轮补测前） | 7/7，退出码 0 | `server-planning-baseline.log` |
| `--test tests/planning-migration-recovery.test.mjs`（修复前） | 0/1，预期失败，退出码 1 | `server-migration-red.log` |
| `--test tests/planning-draft.test.mjs tests/planning-migration-recovery.test.mjs` | 11/11，退出码 0 | `server-planning-green.log` |
| `--test`（最终重编译之后） | **197/197，fail 0、skip 0，退出码 0** | `server-regressions-verification.log` |

最终完整回归持续 2894.8448 ms。除旅行专项外，包含既有保存/复核/重试、对话条件编辑、路线/交通、资源边界、账号及旧库升级回归。构建的 `dist/db/schema.sql` 与 `src/db/schema.sql` SHA256 同为 `F2B4D3436EB5CB4EE9153A4E3691E3488820998937AF589AF22CAB615E7959FA`；公开坐标 JSON 的源与构建产物同为 `D59BD554B4B40F01CC0335825A2411D038F3669A2F7809EDCE69547D525072D7`。

## 适用范围与保留事项

上述结果验证单进程服务端实现。现有操作锁为进程内锁；若部署多个服务 worker，仍需共享互斥/限流，这一部署边界在 `shared/resource-limits.ts` 已明确。本轮未进行第三方实时交通或多 worker 部署验证。

本轮没有工作区外文件写入、安装、浏览器/adb、git 写入。专项临时目录中发现创建于 10:28:35 的旧 `planning-tests/run-i1xagl`，保留该既存目录供主任务判断；本轮新生成的测试 run 目录由测试清理。
