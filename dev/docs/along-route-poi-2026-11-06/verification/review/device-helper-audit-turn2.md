# G3 device helper audit — turn 2

审查日期：2026-11-06。结论：设备验收仍未执行；发现 1 项 P1 和 1 项 P2，当前 Room helper 的 PASS 不能直接关闭生产恢复及所有权验收。

本次仅静态读取 helper、生产 Room/Codec/API 和当前设备验收入口；没有启动 Node 后端、ADB、SDK、设备或任何测试进程，没有创建 SQLite 文件。所有新增写入仅为本报告和 capture-before 登记，位于工作区。写报告前已用 `capture-before.ps1 -Owner audit` 登记此新路径。没有修改产品源码、冻结构建、旧 G1/G2 资料、NoExecution 记录或拒清目录；没有安装、下载、清理、提交或推送。

## P1：Room PASS 没有证明生产 scope / version / restore 可达性

位置：`.agent_tmp/askway-g3/device/inspect-room-copy.mjs:29-41`；reproduction 中同名文件内容相同。

helper 读取 `scopeKey, versionId, payload`，但 selected 只用 payload 中的 routeStops、可选 userId 和可选 versionId 作比较。row.scopeKey 和 row.versionId 没有参与断言，trip_state 没有读取，payload.schema 只是输出，没有验证。即使传入 backend-run，`ownerFilterApplied=true` 也仅表示 payload.userId 被筛选。

生产规则更严格：`SessionScope.kt:8-29` 将规范化服务器 origin、NUL、稳定 userId 的 UTF-8 数据做 SHA-256；`TripCacheRepository.kt:38-44,70-73` 按这个 scopeKey 查询，并核对 payload.userId 与行版本身份，restore 只读取同 scope 的 trip_state.executionVersionId/latestVersionId；`OwnedSnapshotCodec.kt:82-86` 拒绝超出 1..4 的 schema、空身份或 schema4 非法坐标。

具体误判：选择事实正确、payload.userId 正确的行，若 row.scopeKey 属于另一服务器 origin，或 row.versionId 与 payload.versionId 不同，仍可 selected>0、forbiddenKeys=0，从而 PASS。缺失对应 trip_state 的孤立行也可 PASS，但应用 restore 不会恢复；schema=5 的同事实 payload 可 PASS，而生产 Codec 返回 null。

建议在关闭 G3 Room 恢复项前，仅修验证 helper：从本次实际应用连接 origin 的受保护工作区输入计算 expected scopeKey（或由可信捕获提供 expectedScopeHash，不输出完整地址）；强制核对 owner、row.versionId/payload.versionId/本次 seed 版本，核对 schema4 及生产 decode 必需形状。分开输出 ownedSnapshotFactsMatch、historyReachable、latestRestorable、executionRestorable，只有与本次验收目的相应的 state 指向和实际强停/重启观察同时成立才关闭恢复项。不要要求新 latest 自动替换旧 execution；保留旧执行版本是生产行为。

## P2：禁止字段黑名单不足以证明 OwnedSnapshotCodec 白名单

位置：`inspect-room-copy.mjs:19-20,34-36`，对照 `OwnedSnapshotCodec.kt:17-50,56-77`。

现有递归扫描包含 context、alongRoutePois、polyline、geometrySegments、gaps、steps、alternatives、routeId、poiId、typecode、rating、address、tel、tag、raw 等，覆盖了很多明确禁止项。但生产在线路线的 transitLines、queriedAt，以及供应商候选的通用 id / summary 并不在集合中；把这些字段附加到 otherwise matching owned payload，当前 forbiddenKeys 仍为 0。生产 Codec 的显式 Owned/OwnStop/OwnLegSelection 投影不会写它们，因此“禁止字段计数为零”不能替代完整白名单验证。

建议根据真实 Codec 的每一层 Owned、OwnSpot、OwnStop、OwnStay、OwnLegSelection、OwnEstimate/OwnLeg 结构校验允许字段和类型，并另计 unknownKeys。合法 LOCAL_ESTIMATE 下确实允许 summary 和估算 legs，不能在全树无条件禁 summary 或 legs；应按父节点和 provenance 校验。现有黑名单可以保留，作为额外检查。此项属于验收探针缺口，没有证据表明冻结产品已经写入这些字段。

## 静态边界核对通过的部分

- workspacePath 对解析后的路径及已有父目录 realpath 做工作区边界检查；freshDirectory 拒绝复用已存在的输出 run。三份临时 helper 与 reproduction 的 SHA-256 均相同，且匹配 manifest / prepared-checks 的源码摘要。
- Room 源仅通过 readFileSync 取摘要及 copyFileSync 复制，SQLite 只打开另造的 room-analysis 副本，使用 readonly:true / fileMustExist:true 和 query_only。分析副本可能使用自己的 SHM，仍在工作区。source DB/WAL/SHM 不交给 SQLite；sourceCopyUnchanged 会对实际存在的各源文件重新摘要。静态审查证明这个隔离设计，未运行 helper，因此本报告不声称任何实际源副本已经完成前后 hash 核对。
- Owned facts 按顺序逐项核对 stopId/role/name/system/source/verified/stayMinutes/note/attractionId 和坐标；note、attractionId 的缺失归一为 null，stay 缺失归一为 0。默认 controlled-7 独立 expected 共有 4 个锚点，verified 全为 false，source 为 USER_TEXT/POI_SEARCH，与当前 Codec 的降信任投影一致。
- backend 在任何生产模块 import 前设置工作区 DB_PATH 和当前进程临时目录，清空地图/LLM 凭据并关闭编译缓存；导入后核对 resolved DB path。它调用真实 register、condition PATCH/confirm、generate、trip save API；只替换隔离进程的供应商 routeTime/poiAround。production save 的 SAVED 状态被显式核对。此处仅为静态核对，实际链路由根任务单独验证。
- map/along-route-poi 的生产入口确实使用 req.body.contextId 和 req.userId；AsyncLocalStorage 保持同一 request 对象，因此 helper 按 request 取得 context/account 的计数方式与当前生产入口对应。production scheduler 的上限是每 context 生命周期 attempted≤6、每 account 实际供应商 operation 在途≤3，helper 的累计 perContext 与 perAccount.max 对应这些语义。
- ready.json 的 contextsWithinSix/accountsWithinThree 在零 POI 调用时会因 every(empty) 为 true；authenticatedSeedSaved 仅证明播种保存，初始计数不能证明查询或压力上限。验收时必须配对实际认证查询、非零 aroundCalls/contexts 和具体负载；初始 maxAround=0 不作并发证明。当前 README 已区分准备与设备执行，本报告不将其改标通过。
- source=amap/FULL 道路为受控合成供应商 I/O；vendorRequests=0 和 actualSdkObserved=false/actualDeviceOperated=false 的含义准确。实际高德网络、Android SDK 实体、物理手机/GPS、fit 次数及设备磁盘捕获来源仍必须另取本次证据。

## 仍保留的执行边界

本次设备外写许可尚未取得，Goal 自动续接不构成许可。禁止以本报告或 root 的本机后端自检替代设备授权、安装、交互、SDK、定位、Room 捕获或实际重启证据。USER-ACCEPTANCE.md 与 reproduction/prepared-checks.json 的未执行记录原样保留。没有设备通过结论。
