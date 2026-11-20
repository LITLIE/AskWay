# Root 服务端版本刷新复核

本记录是当前源码的独立复核，不表示 Android/Web 新意图接线或整个 T7 已通过。复核发生于用户已授权指定 MuMu、服务端预算 P1 修复后；原设备 worker 仍使用其已记录的旧编译产物，不能替代修复后端到端验证。

已对照 G3 原计划 3.3 的第 132–144 行、用户六次累计/三真实在途/过期不复活要求及实际 `AlongRoutePoiService`、版本路由、验证模式和请求日志实现。原始 P1 是三参被动 `refreshVersion` 在失效后回退 `create`；旧测试把该调用命名为 explicit，缺少真正意图边界。原红、405 green-1 与最终 406 green-2 均保留。

修复后的被动分支只尝试绑定已有版本引用，无回退创建。服务端签发的随机 opaque 意图只能在内存登记；用户、版本、期限及已绑定 context 均逐项检查。已绑定意图在 context 失效时返回局部不可用，不能回到未使用状态；未绑定的同版本兄弟意图在首次建立事件时被共同固定到该 context。版本映射容量淘汰同步失效 context 及别名，意图索引缺失、进程重启或旧记录淘汰均失败关闭。

保存接线位于原业务保存成功之后，利用已验证 planReceipt 的现有生成 lineage，仅登记确实新建的版本。未找到可信 lineage 或仍缺有效引用时不补满预算；不修改原签名、conditionKey、planKey、版本幂等或持久快照。重复保存可复用既有 live 引用，不凭重复保存获得新额度。`bind` 更新身份与 geometry revision 时保留 attempted 计数。

意图端点严格空 JSON、认证后通过原 `getTripById` 核对归属；不调用 provider，也不使用原规划/保存 operation mutex。现有在线版本 GET 仍返回主路线，意图不合法时只缺沿途引用。请求日志改为 path，避免把意图 query value 写入 debug 日志。沿途集合端点仍只收 contextId/geometryRevision，不新增任意 URL 或客户端自报走廊输入。

实际 provider promise 仍负责释放账户槽位，caller timeout/abort 与 context 淘汰只请求终止或局部降级，不提前返还未结束的三槽；新增回归覆盖该边界。这里复核的是调用生命周期与预算实现，不读取、输出或归档 supplier 原响应、Key、Token 或真实几何。

服务端代理已实际完成最终 `server-version-budget-green-2`：406 tests、406 passed，failure/cancel/skip 为零，TypeScript 退出 0；原规则 72/72 单列，规则源码未改。Root 已读取冻结六文件，并确认上述设计与源码一致。客户端普通读取不 prepare、明确用户刷新先 prepare、同操作重试复用意图、取消/账号/版本/view fence、旧服务兼容与意图不持久化，仍须由新 Web/Android 回归及新包设备证据闭环。

实际源码哈希与命令证据见 `../server-version-budget-green-2/source-audit.json` 和 `../server-version-budget-green-2/run.json`，详细原始复现及测试范围见 `version-refresh-budget-audit.md`。Root 不将旧 f05/native 场景或已通过主机测试当作尚未执行的新协议设备结果。
