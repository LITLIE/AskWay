# G3 device helper audit turn 2 — closure

结论：原审报告的 P1/P2 验证脚本缺口已修复，并通过 33 个真实 SQLite 磁盘正反例断言。全部样本为工作区合成 Room schema 数据，不能证明设备 Room、Android Gson decode、SDK、定位或实际重启恢复。冻结产品/SDK/设备均未修改；服务端本机认证查询由根任务单独验证。

## 原件与改动边界

- 修改前已 capture-before `-Owner audit` 登记 repo reproduction 的 inspect-room-copy.mjs、README.md、manifest.json 及新增模块/报告/检查记录。prepared1 完整原件保留在该 owner 的 before image；临时原 inspect-room-copy.mjs 与 workspace-paths.mjs 完整保留于 `.agent_tmp/askway-g3/device/before-audit`，原 helper 摘要为 `832455f82e50a45cc69fbb2fc5d7b12ed4c29a9b99ffe93e5041f69ad4f14cd1`。
- 仅修改 `.agent_tmp/askway-g3/device/inspect-room-copy.mjs` 和 repo reproduction 对应验证入口；新增 owned-codec-check.mjs、helper-selfcheck.mjs，并更新 reproduction README/manifest 和新 audit-turn2-checks.json。本报告新增，原审报告保留。
- 原 reproduction/prepared-checks.json 原样保留，摘要仍为 `30bd0c2a27c614eedaa0f685a380f481fca95334da99e8ac387629392932067c`。没有更改旧 NoExecution 记录、旧 G1/G2 材料、拒清目录、APK、产品源码、生产构建或测试计数。所有源、临时文件、合成 DB/WAL/SHM、分析 copy 与检查输出均在工作区，没有安装、下载、提交、推送或设备操作。

## P1 闭环：身份与指针成为验收前置条件

新检查强制提供可信 userId、versionId 和实际应用 scopeHash。可从受保护工作区 identity JSON 提供 userId/versionId 及 origin 或 scopeHash；backend-run 可从本次 credentials/seed 补充一致 owner/version，再结合实际应用 origin 或 scopeHash。拒绝缺失和冲突身份；只输出摘要，不输出 origin、Token、payload 或坐标。

origin 处理对照生产 SessionScope：方案和主机小写、默认 http/https 端口省略、统一末尾 `/`，以规范化 origin、NUL、稳定 userId 的 UTF-8 数据做 SHA-256。拒绝 userinfo/query/fragment/非根路径，保留 Java URI 的 ASCII 主机拼写，避免 WHATWG URL 自动改写 IPv4 主机。真实应用可直接提供可信 scopeHash，避免把服务器监听 origin 当作 Android 实际连接 origin。

selected 必须同时满足 row.scopeKey、row.versionId、payload.versionId、payload.userId 和独立期待事实。`history` 模式检查匹配行；默认 `latest` 另核对同 scope 的 trip_state.latestVersionId；`execution` 另核对 executionVersionId。三个布尔分开输出，检查新 latest 不要求旧 execution 指向新版本。源 Room user_version 必须为生产当前版本 3。

负例已证明错误 scope、行版本不一致、错误 owner、不可达 latest 指针和把旧 execution 当作新 execution 均被拒绝。正例证明 latest 保存新版本时旧 execution 可以保留，history 无指针仍可检查该行，execution 指向被检查版本时通过。

## P2 闭环：逐层白名单与 schema4 形状

新增 owned-codec-check.mjs，按当前 OwnedSnapshotCodec 的 Owned/OwnSpot/OwnStop/OwnStay/OwnLegSelection/OwnEstimate/OwnLeg 和 SummaryDto/RoutePointDto/CoordinateDto 列出各层允许字段。所有 JSON payload 扫描 unknownKeys；匹配本次身份的行另要求 schema4、必要字段、类型、坐标数值范围和库来源身份规则。保留原禁止字段扫描，补 transitLines/queriedAt。

合法自有活动、用户停留、选择腿、起终点与 LOCAL_ESTIMATE.summary/legs 的正例通过。root、stop、coord、point、spot、stay、selectionLeg、estimate、estimateLeg、summary 的未知字段反例全部拒绝。非法 schema、缺少 spots、必要字段错误类型、坐标类型/范围和非 estimate 本地来源均拒绝。Summary/legs 仅在合法 localEstimate 路径允许，避免全树禁止合法估算。

这是 JS 对持久化投影的保守验证，未启动 Android JVM 或运行 Gson。固定输出 `productionDecodeExecuted=false`、`productionRestoreExecuted=false`、`deviceRoomProven=false`，PASS 的范围是 `SCHEMA4_WHITELIST_FACTS_AND_DATABASE_POINTER_ONLY`；不能据此写完整生产恢复 PASS。旧 schema1..3 历史行不强制当前测试行的 schema4 必要字段，仍扫描其未知键；当前被验收的选中行必须 schema4。

## 验证证据

每次 selfcheck 使用新 run，调用真实 inspect-room-copy.mjs 子进程，使用已存在 Node22 和 better-sqlite3，无 fake DAO、backend、ADB 或网络请求。先在工作区 generator 建表并产生 WAL/SHM，再复制三文件形成不可修改 capture；关闭 generator 后 helper 仅打开另造分析 copy。运行时读取 better-sqlite3.readonly 和 PRAGMA query_only 实值，正反例均核对它们；身份提前拒绝例不打开 SQLite。

| 新 attempt | 断言结果 | 解释 |
| --- | --- | --- |
| audit-room-red-001 | 17 例，6 满足/11 暴露缺口 | 调用完整 prepared1 helper，证明原误判存在 |
| audit-room-green-001 | 17/17 | 初版修复 |
| audit-room-green-002 | 27/27 | 扩展到所有投影层与非法类型/范围 |
| audit-room-green-003 | 32/33 | 合法另一 origin 夹具误把 trip_state 放在默认 scope；helper 正确拒绝不可达指针 |
| audit-room-green-004 | 33/33，退出码 0 | 修正夹具 scope，最终完整身份边界和投影检查 |

上述尝试均保留新证据，没有覆盖失败记录。最终证据位于 `device/helper-checks/audit-room-green-004/result.json`；各例 helper 结果另在 `device/room-checks/audit-room-green-004-<case>/result.json`。33 个 source capture 均实际包含 DB/WAL/SHM，独立前后 SHA-256 全部相同；SQLite 只开分析 copy 的 readonly/query_only 值来自运行时。最终 runner 源码与结果中的 helperSha256 对应，临时 helper 和 reproduction 完全相同。

reproduction 的 5 个 mjs 均已由已有 Node22 `--check`，退出码 0；新的审查记录在 reproduction/audit-turn2-checks.json，源码摘要和文件大小在更新 manifest.json。prepared1 的 NoExecution 原记录保留，不能当作新代码语法证据。

根任务另完成工作区本机生产 API 自检，并在 reproduction README 开头保留其独立范围：local-seven-turn2-001 的认证/生成/保存/并发查询链 5 项通过，12 个有效 POI 对应 6 次受控 provider 调用、最大 3 在途；local-facts-turn2-001 的 fresh controlled7 版本含 4 个与独立 UI 期待一致的锚点。原始 run/result/stop JSON 位于 device/local-backend-checks 的两个同名新目录。根任务已关闭两个自身后端；Ctrl-C 外层 shell 退出码为 1，不能改称 exit0，停止凭 stopped marker 和 PID 消失证据。此本机结果与本报告的合成 schema helper 测试各自独立，不构成设备 Room 或 SDK 通过。

## 仍未执行的设备项

实际设备授权、APK 安装/交互、Android Codec decode/restore、真实 Room 捕获来源、SDK 实例/fit、可靠位置与物理 GPS 仍待本次独立证据。所有自检 JSON 明确 synthetic/deviceRoom=false。Goal 自动续接不是设备外写许可，root 的本机后端真实 API 验证也不是设备通过。P1/P2 仅在验证脚本范围闭环，设备验收不勾通过。
