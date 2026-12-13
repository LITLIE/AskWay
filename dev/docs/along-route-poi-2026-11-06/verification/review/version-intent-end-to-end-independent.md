# 版本在线刷新意图：独立端到端源码审查

本次是对当前未提交工作树的独立只读代码审查，模型为 GPT-6.1 Sol；只读时钟在审查过程中返回 2026-11-06 17:34:43 UTC，该时刻不是完整审查起止时间。审查服务端冻结 6 路径、Web 冻结 6 路径、Android 冻结 8 路径，及其相关几何、保存和缓存边界。没有运行设备、ADB、浏览器、供应商调用、业务数据库、构建或全回归；没有把此前主机测试、旧 f05 APK 或 controlled-7 的结果称作本次端到端运行通过。唯一新增文件为本报告，产品、测试、备份和受保护文件未修改。

审查依据为原 [G3 plan 第 132–144 行](../../../superpowers/plans/2026-11-06-askway-g3-plan.md)、[沿途契约](../../contract.md)、[版本预算原复现与修复](version-refresh-budget-audit.md)、[root 服务端复核](root-version-refresh-review.md)，以及当前源码。Git HEAD 为 `fa29d3f6969dee739b122a0e6f45a87a3f1dc061`，分支 `feat/mobile-ui-0.4.1`；未用 HEAD 代替未提交的 G1/G2/G3 成果，未执行 reset、clean、commit 或 push。

## 结论与可操作发现

未发现新的可操作 P1 预算退款或真实三槽绕过。原先被动版本读取在 TTL 后重新 create 的 P1 已由源码中的显式意图边界关闭。发现以下一个新增 P2，尚未在本审查中修改。

**[P2] Android 在本地验收和发布之前关闭本次刷新操作。**

位置：`dev/askway-android/app/src/main/java/com/askway/app/trip/TripDetailFragment.kt:934`，清理发生在同文件 `:985–987`。源码 SHA-256 为 `718482a66b170d6f2b09a6854588f21e699afc3b2a1834743cbec82e0303eb04`。

`completed=result is ApiResult.Success` 在 `fresh == null` / `baseline.sameSelectionAs(fresh)` 校验（938 行）和 `cache.select(fresh)`（941 行）之前执行。因此，成功 HTTP/业务响应之后若选择不匹配而拒收，或 Room 事务/白名单编码抛异常，原执行数据会保留，但 finally 仍将 `completed` 当作成功，调用 `operation.close()`、清空操作与 scope 并递增 generation。下一次用户尝试刷新会新建 operation 并再次 prepare，不能重试这个未成功发布的操作。已有的 operation 单测只覆盖 GET 传输失败、prepare 失败及操作对象自身的重试，没有覆盖 Fragment 在成功 response 后的验收/缓存失败。

这是失败重试身份丢失，和实现报告中“失败保留同操作供重试”的承诺不一致。有效版本 context 仍会被服务端重用，故本发现不声称立即返还已经消耗的六次额度；问题在于重试换了服务端意图，失去了原意图在过期/淘汰后的失败关闭约束。

最小修复：保留 `completed=false`，只在 fresh 已通过一致性校验、`cache.select` 返回、其后的 view/session/version/generation fence 通过并成功发布后才设置 `completed=true`。把 934 行赋值移到成功分支尾部，例如 `updatePrimary()` 成功之后；拒收、事务失败和取消路径继续保留/取消原操作，按现有 lifecycle 分支处理。建议以缓存失败后再次点击的定向行为断言验证 prepare 仍为一次、GET 重试仍使用原意图，且本地执行数据/进度未被替换。本审查没有创建镜像测试或运行该场景。

## 已核实的协议与预算链

服务端 `tripplan/routes.ts:39–42` 在原认证和 `getTripById` 归属检查后处理严格空对象 POST；响应只含 `intentToken` / `expiresAt`。Web `endpoints.ts:168–169` 的空对象 POST、`:163–165` 的 `alongRouteRefreshIntent` 查询参数和 Android `VersionRefreshApi.kt:14–18` 的 Retrofit 注解与之吻合。普通 latest / detail 仍走原主路线接口，不 prepare；没有把旧 Android `AskWayApi` 签名改为要求新参数。

`along-route-service.ts:99–108` 的缺省分支仅 bind 已登记版本引用，没有 create 回退。未知、过期、淘汰、重启、错账号或错版本意图都没有创建入口。已使用或准备时绑定 live context 的意图在 105 行只 bind 原 ID，原 ID 失效后不能转回未消费状态。首次 `rememberVersion` 会把同账号/版本仍未绑定的 sibling intents 钉到同一事件，避免延迟重放获得第二个 context。新的显式操作在仍有 live context 时同样复用其累计预算。

保存适配在原 save 成功之后，使用原验证完成的 planReceipt lineage；`registerVersion:84–88` 拒绝无 lineage、失效 lineage 及无既有引用的重复 legacy save。重复保存已有版本只返回原 live 引用。`bind:59–61` 的身份/几何变化增加 revision，不更改 attempted/succeeded/failed。POI 上下文不参与 proof、签名、conditionKey、planKey、幂等决策或持久版本内容。

真实请求额在 `point:117–124` 的账号槽位取得之后、provider 开始之前同步累计；失败/超时不退额。槽位只由原 provider promise 的 finally 释放；caller timeout/abort、context 失效或 metadata 淘汰不会直接释放仍未结束的 provider。相同 revision 的查询 single-flight；版本映射容量淘汰同步失效 context 及版本别名，已有绑定意图仍指向旧 ID。此处核实的是源码和现有断言，未运行实际 provider。

`poi-geometry.ts` 继续只采样 source=amap 且合法 FULL/PARTIAL `geometrySegments.points`，拒绝 estimate/noMovement/离线、坏 FULL 或超限点；没有把兼容 polyline、gap 连线或候选 preview 当实际搜索几何。缓存仍为进程内规范化候选与 coverage，过滤重新排除当前行程锚点/活动，未新增持久化或任意客户端走廊入口。

## 客户端边界

Web 的唯一全版刷新入口是 `TripsPage.tsx:259` 明确按钮；`openVersion`、`loadLatest` 和页面 effect 未 prepare。operation 通过私有字段保留一次 prepare 的结果，retry 复用同意图；prepare 失败标记已尝试，不能自行 renew。operation epoch/version 与 AppContext session epoch/current predicate 在 prepare 和 GET 返回前后检查，版本选择与 unmount 取消旧链。未拿到可用意图时普通 GET 的新 unsolicited context 被丢弃；错误经安全投影后进入原 auth 处理，不把 query 意图、异常原文或业务 data 写入全局 UI 状态。

Android API 工厂复用原固定 origin / credential 捕获；operation mutex 使并发 read 只 prepare 一次，传输重试保持同意图。取消向上传播，401/403 不退化到普通读取；可选接口 404、无效 root/字段或本地过期退化到原普通 GET，并清空沿途 context。Fragment 的 scope.key/epoch/version/view/generation fence 在 response、内容 join 与 cache.select 后检查；唯一发现是上面的过早 completed 标记。owned codec 仍通过明确字段投影，intent/context/在线 geometry 未进入 Room 内容。

Android intent DTO 为非 data class，私有 transient 字段、固定 toString、只读 Gson adapter，序列化输出空对象。adapter 只保留有限 token / expiry 字段，跳过额外字段并拒绝坏类型；非法 root 降级为空意图。expiry 使用严格 UTC `SimpleDateFormat`，接受服务端秒/三位毫秒 ISO，拒绝坏日期、附加后缀和非契约时区偏移；本实现未引用 API26 的 java.time，项目 minSdk/依赖/签名设置未改。

Web 的 private projection 只保留 token / expiry，不保留响应 raw 或附加字段，token 长度有上限。非阻断加固观察：`version-route-refresh.ts:26` 对 expiry 仅用 Date.parse 判断，没有独立长度或 ISO 格式上限；纯内存表达式确认“合法日期加 500000 个空白”的 Date.parse 仍为有限值，因此这种非契约 expiry 会被保留并在重试时重解析。当前真实服务端固定输出短 ISO，该观察未提升为本报告的 P1/P2；若需要和 Android 的异常字段边界完全一致，可在 Date.parse 前增加有限长度与契约格式检查。

审查到的新代码未新增定位订阅、语音、follow、自动重新生成、轮询或预算重置；原执行进度、手动路线和旧客户端主要 route/save/read 行为保留。请求 debug 日志使用 req.path，不记录新 query 参数；两端操作 state 和 owned snapshot 无意图持久字段。

## 源码和证据绑定

本次实际重算 SHA-256/字节数，以下三份冻结清单的 **20/20** 路径全部匹配，未发现中途源码变化；其中包括产品及对应测试/脚本路径，不把 20 称作全仓库审查覆盖。

| 清单 | 实际核对 | 已归档运行范围（本次未重跑） |
| --- | --- | --- |
| [server green-2 source audit](../server-version-budget-green-2/source-audit.json) | 6/6 SHA / bytes 匹配 | 服务端 406、规则 72，原记录 exit 0 |
| [Web green-002 source audit](../web-version-intent-001/green-002/source-audit.json) | 6/6 SHA / bytes 匹配 | Web 288，typecheck / Vite 原记录 exit 0 |
| [Android source audit](../android-version-intent-source-audit.json) | 8/8 SHA / bytes 匹配 | JVM 308、标准 290 / 35 suites，原记录 fail/error/skip/stale 0；两组有重合 |

关键源码 hash：服务 `4e71bd4687983b8ded2c896663778448bd61237d391e8997b5672239a7b01a4c`；Web operation `13445f29fe3dd0932b93166131731292e36164f3f1dd82d62c91b17571ab73bb`；Android operation `a3731fa320d3f41b1d5d1f085c4527f8525386521cc250c09bd0729cd5b90c78`；Android Fragment 见 P2 位置。

另实际重算 Android 清单列明的 **16/16 protected** 文件，与 expectedSha256 全匹配；只读核验 workspace 的 Android intent-before manifest 4 份原件、server version-budget-before manifest 6 份原件，10/10 备份 SHA 匹配。第一次 server-array 哈希命令因 PowerShell 对集合属性访问产生空项而失败，结果未采用；改用明确 array/hashtable 迭代后得到有效 6/6 结果。该错误未产生文件修改。

本报告的判断来自源码路径、实际控制流和定向现有断言阅读，而不是测试总数推断。新的协议仍需要批准后的新包及实际浏览器/服务端/Android 联动验收；旧 APK 和旧受控结果没有因为本次源码审查而扩大范围。
