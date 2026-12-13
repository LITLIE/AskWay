# G3 saved-version refresh / generation-budget audit and repair

审查与修复对象为当前未提交的 G1/G2/G3 工作树；未取旧 HEAD 替换源码。服务端阶段最终验证为 **406/406 tests、规则引擎 72/72、TypeScript exit 0**。该结论不代表新版客户端或设备验收完成。

## 原条款与事件判断

原 G3 plan 第 132–144 行要求：上下文由真实生成或已保存版本的一次**显式在线路线刷新**建立，界面渲染不能建立；同版本反复读取复用仍有效引用；同次生成的采用、撤销、合法几何补拉及两端/两页、类别开关和重试共享六次累计实际外呼。失败、超时计额，缓存不计额，账号实际在途最多三次。TTL/容量淘汰/重启后旧 ID 不复活；已保存版本的新在线刷新须由用户明确操作；在线版本刷新使用账号/versionId 的现存上下文。

因此，受控设备记录的“五个上下文、三十次 around”本身不能证明违规。三个明确的新生成事件分别有额度是合法的；真实已保存版本的明确全版在线刷新也可成为独立事件。是否违规取决于触发事件、原版本关联、引用是否仍有效及重放关系，不能从方法名或总次数推断。保存与普通读取、几何摘要变化、重复渲染和刷新 POI 都不能把同一预算重置。仍有效的同版本上下文即使收到新的明确刷新意图也复用已消耗额度。

## 已确认 P1 根因

修复前 `along-route-service.ts:68` 的三参数 `refreshVersion` 在版本映射不存在或绑定上下文失效时直接 `create`。`context():47` 到期删除 payload 后没有阻止版本入口重新建立预算。`tripplan/routes.ts:75,96` 对所有 `refreshRoute=true` 的 GET 使用同一 helper；Android 原 `AskWayApi.kt:14,15` 的普通读取默认带该参数，初次打开和明确刷新按钮并无服务端事件区别。产品及两份受控 harness 均未实现服务端 `registerVersion`、意图 nonce 或版本事件墓碑。harness 主要替换供应商 I/O，未替换预算服务。

直接拿旧 context ID 查询已经正确返回 `CONTEXT_EXPIRED`，问题是通过普通版本读取绕开旧 ID 后建立了新满额预算。有效上下文内原 `bind` 的几何修订及采用/撤销都保留计数；原账号实际在途槽机制也正确。保存归属与在线路线来源原先已由 `getTripById` / `refreshTripRoutes` 服务端校验，P1 并非供应商 I/O 或越权绕过。

修复前隔离脚本 `.agent_tmp/askway-g3/version-budget-audit/passive-after-ttl.test.mjs` 使用真实编译服务、注入时钟及合成 provider：首次六次、有效期内读取仍六次、旧 ID 过期后仍六次，随后同账号/版本/几何普通 helper 再生成上下文，累计变成十二次，maxActive=3、active=0、真实供应商调用=0、未打开数据库。政策断言失败，exit 1，tests=1/pass=0/fail=1/cancel=0/skip=0；第二次带安全观察 reporter 的 Node duration=122.469ms、工具墙钟=0.3465965s。运行命令为只读 Node22 加 `--test --test-reporter=../.agent_tmp/askway-g3/version-budget-audit/reporter.mjs ../.agent_tmp/askway-g3/version-budget-audit/passive-after-ttl.test.mjs`，cwd 为仓库根。

原 395 项中的旧第 54 行测试把相同三参数 helper 调用称作“explicit”，允许过期后新上下文，未覆盖默认被动 caller。这次保留其“有效预算复用、明确新事件、旧 ID 过期”断言，改为真实服务端意图，追加普通读取不得新建的断言。

## 已实施的接口与预算规则

冻结接口为认证 `POST /api/trips/:versionId/along-route-refresh-intent`，严格 `{}`，响应 `data={intentToken,expiresAt}`。`tripplan/routes.ts:39–42` 先认证和 `getTripById` 归属校验，不查任何 provider，不占原 `withOperationLimit`。意图由服务端随机签发，只在内存中保留哈希索引和必要 user/version/expiry/contextId；TTL 十分钟、容量 128，不进证明、版本 JSON、Room、Preference 或日志。

现有 `GET /api/trips/latest?refreshRoute=true` 与 `GET /api/trips/:versionId?refreshRoute=true` 保持原主路线行为。明确用户全版刷新才增加 `alongRouteRefreshIntent` 查询参数。缺省时 `along-route-service.ts:99–108` 只绑定已登记的 live version context；缺失、过期、淘汰、重启都沿途局部不可用，不创建满额引用。未知/过期/淘汰/错账号/错版本意图同样失败关闭；主路线返回仍成功。

准备时如果该账号/version 已有 live context，意图立即记住这个 ID，之后即使它失效也不能新建。有效未绑定意图只有在路由取得真实 owned 在线结果后且没有 live context 时才能创建事件。第一次同步登记会把同版本所有未绑定 sibling intents 钉到同一 ID，多意图并发或旧意图迟到只能重用该事件；绑定后的旧意图在 context 失效时成为失败关闭墓碑，绝不回退到 create。

`registerVersion:84–88` 只接受路由在原保存验证与提交完成后传入的真实 planReceipt lineage。新版本继承仍有效的生成 context；重复保存已有绑定复用，`created=false` 且无绑定的 legacy save 不建立新预算，缺失/过期 receipt 也仅降级。适配在响应外层，未改签名、幂等决策、SQL schema 或持久版本内容。保存报价 reviewToken 缺少可证明的 planReceipt lineage 时同样降级，不猜测关联。

版本映射容量 128 淘汰时 `expireContext:71–74` 同步失效对应上下文及全部版本别名，避免映射丢失却隐藏一个仍可退款的 live 预算。已绑定意图仍指向失效 ID，失败关闭。该淘汰属于局部上下文降级，不影响主 route/save/execution；未结束的实际 provider promise 继续占账号槽，只有原 promise finally 才释放。

新增查询意图原本会被 `app.ts` 请求 debug 的 `originalUrl` 记录。现在第 48 行只记录 `req.path`，真实中间件测试证明日志中没有意图值。供应商候选白名单缓存、coverage profile、跨用户重新排除、失败部分缓存和原六次/三槽调度均保留。

## 红绿证据

命令均由 `.agent_tmp/askway-g3/version-budget-audit/run-version-budget.mjs` 运行，Node 为既有只读 22.22.2，cwd 为 `dev/askway-server`。TEMP/TMP/APPDATA/LOCALAPPDATA/USERPROFILE 与 DB_PATH 均为 workspace 隔离目录；DB_PATH 在任何 import/getDb 前设定，厂商 I/O 全合成、LOG_LEVEL=silent。安全 reporter 不打印凭据、完整 URL、响应或轨迹。

| Evidence | 编译 / 测试范围 | Actual result |
| --- | --- | --- |
| `verification/server-version-budget-red-1` | 原编译产品 + 新定向 tests | 50 tests / 40 pass / 10 fail, exit 1 |
| `verification/server-version-budget-red-2` | 原编译产品 + 日志断言；src 已待构建 | 51 / 40 / 11, exit 1 |
| `verification/server-version-budget-red-3` | 原编译产品 + 容量别名/槽断言；src 已待构建 | 52 / 40 / 12, exit 1 |
| `verification/server-version-budget-green-1` | 新编译产品全服务端 | 405 / 405 / 0, tsc/test exit 0 |
| `verification/server-version-budget-green-2` | 最终产品 + 断连剩余额度测试，全服务端及原规则 | **406 / 406 / 0; rules 72 / 72 / 0; tsc/test/rules exit 0** |

各 red/green 均 cancel=0、skip=0。`run.json` 保留命令、UTC start/end、墙钟时间、退出码、实际计数；`test.log` 保留安全失败名称；`source-audit.json` 是对应当前源码哈希。red-2/3 明确使用未重新构建的原生产 dist，不能将待构建 src 哈希称作当时已运行的实现。green-2 的 tsc 发射对应冻结源码，Node test duration=3423.4649ms。规则引擎原 72 条只将 import 换成同源码编译产物，未修改旧断言。

新增范围覆盖：普通版本未登记/TTL/容量/重启零新预算；旧 context ID；server intent 未知、跨账号/版本、TTL、淘汰、重启；已消费与 live-bound 意图；迟到 sibling 意图；同步多 intent 单 context、single-flight 六 starts、max3；保存继承已 spent6、幂等/legacy/失效 receipt；真实认证 API 准备不 I/O/不占主操作锁、保存与在线读取引用同步、未知意图主路线仍成功、SQL 无 token/context；日志不含意图；取消/超时/淘汰后实际槽不提前释放且重放仅用剩余额度。

## 当前文件与备份

本次产品/测试仅六文件：`src/modules/map/along-route-service.ts`、`src/modules/map/along-route-types.ts`、`src/modules/tripplan/routes.ts`、`src/shared/validation.ts`、`src/app.ts`、`tests/along-route-pois.test.mjs`，全部位于 `dev/askway-server`。最终全 SHA256 与字节数见 green-2 `source-audit.json`；服务 SHA256=`4e71bd4687983b8ded2c896663778448bd61237d391e8997b5672239a7b01a4c`，test SHA256=`c03c73e33b7bad3efb65b7de9e9474aaca093d6ef8443efd95fcd0174c67c0f2`。

当前 G3 完整修改前原件与新增路径清单另存 `.agent_tmp/askway-g3/version-budget-before-001/manifest.json`，未覆盖原 pre-G3 before。app 此前无 G3 修改、无任何 owner 的 pre-G3 entry；先完整保存原件且核对 diff 仅本次日志改动，再追加 authoritative `before/server.json` 原 app，哈希 `006e596013f507824651ee4147a7a5d6062870ed2da19ade575eec9027c5d7c4`，记录原实际备份时刻 provenance。原 before full images 不变。

## 交付边界

根代理协调 Web/Android 的明确按钮 prepare→GET、普通读取不 prepare、意图仅本地临时、账号/版本切换与失败不自动 mint/retry，并负责新 controller / 浏览器 / 全端回归及新版 APK。旧 controlled7 后台在新构建前已静态 import 原 dist，独立 f05 设备范围仍属于旧版本证据。该修复没有操作设备、触发真实地图供应商、扩大物理定位或手机声明，也没有对旧 f05 安装授权做推定扩展。

服务端确定 P1 已修并有上述主机行为证据；新版客户端接线、独立代码复核与设备批准后的相关验收仍由根代理完成。Goal 不因本报告或主机 tests passing 自动 complete。
