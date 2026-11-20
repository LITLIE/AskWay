# Android 刷新发布 P2：独立闭环复核

本次只读复核当前 `TripDetailFragment.kt`、`VersionOnlineRefreshOperation.kt`、`VersionOnlineRefreshOperationTest.kt` 的 P2 修复控制流，并复读相关 DTO/API 边界；模型为 GPT-6.1 Sol。审查过程只读时钟返回 2026-11-06 17:53:26 UTC，该时刻不是完整起止时间。没有构建、测试执行、设备/ADB/浏览器、供应商调用或业务数据库操作。产品和测试未改；新增文件仅本报告。原 [独立端到端审查](version-intent-end-to-end-independent.md) 保留原 P2 内容和历史范围，未修改。

**结论：原“成功 response 后过早 completed”的 P2 已在当前源码中闭环，未发现本次 publication 修复新增的可操作 P1/P2。** 此结论为源码复核结论，不是设备或实际 UI 运行通过。

## 接受、存储与完整发布的顺序

`VersionOnlineRefreshOperation.kt:62–66` 的 `publishSelection` 在与读取共用的 mutex 内依次执行：当前 operation 检查 → accepts → store → 当前检查 → publish → 当前检查 → `published=true`。接受失败直接 false；store/publish 抛异常直接退出；当前 scope 失效抛 CancellationException。所有这些失败路径均无法设置确认标记，也不会清 intent。确认标记不是 HTTP/业务成功的别名。

`TripDetailFragment.kt:939–976` 的实际生产调用将 `baseline.sameSelectionAs` 作为 accepts，将原 `cache.select` 作为 store。publish callback 包括 snapshot 更新、ExecutionRefresh、地图路线、TripSession、header、geometry preparation 接线、adapter/timezone/legs/数据、primary 状态和成功提示；确认位只在整个 callback 返回且最后的 current 检查通过后设置。以前 934 行的 `completed=result is ApiResult.Success` 已移除。

Fragment `:985–988` 只在同一 operation / generation 下收尾，只有 `publicationAcknowledged=true` 才 close 并清 operation/scope。fresh=null、selection 拒收、Room/编码失败或 UI callback 抛异常均保持 false：job 在 finally 清理，按钮可恢复，而原 operation 留给下一次按钮重试。重试时 scope 不变就复用同一对象；`readResponse` 的 prepared / intent 没有因此重置，所以有效 token 仍原样复用。过期则按原逻辑普通读取并清 context，不自行 renew。故原 P2 中“尚未成功发布却因成功 response 而创建新的意图”的路径已经关闭。

## 失效和保密边界

Fragment `:918–925` 捕获 scope.key、session epoch、version、view binding 和 operation generation；响应及内容 join 之后的 932 行检查、store 后和 publish 后的 operation 检查使用同一 current predicate。onDestroyView / clearExpiredMap 继续调用 cancelOnlineRefresh，关闭意图并取消旧 job。旧 operation 的 finally 不处理新的 operation 或 generation。取消向上传播，不被改成可继续发布的成功结果。

publish callback 是同步主线程 UI 更新，不在中间开启新的 prepare/nonce。原 `prepareGeometry(updated)` 仍接入既有几何修补流程，其异步结果有独立 baseline/snapshot/context fence；此次修复没有把几何补拉变成新刷新事件，也没有新增定位、语音、follow 或轮询。

`VersionRefreshIntentDto` 和 `VersionRefreshApi` 与前次冻结 SHA 一致。DTO 仍为只读 Gson adapter / 非 data class / 私有 transient 字段 / 固定 toString；坏 root、坏类型、超长字段降级为无意图，额外字段跳过，序列化为空对象。严格 UTC SimpleDateFormat 与短 ISO 校验仍在，没有 API26 java.time 依赖。publication 状态也为 transient，新增 helper 未引入意图持久化或日志。

原 `TripRepository`、`ApiClient` SHA 同前次冻结一致；owner 校验、认证 code、固定 endpoint/credential 捕获、安全错误投影继续适用。store 仍只调用原 Room owned whitelist codec，不写 intent/context/在线几何；已保存选择与进度的持久化结构未改。

## 定向断言与证据范围

已静读新增 5 项 production-helper 行为断言：拒收不存储/发布/确认；本地存储失败同 token 重试；store 后 current 变化或 UI 抛异常不确认；确认严格发生在 accepts/store/publish 之后；消费者在拒收/存储失败之后不能 retire 并 prepare 第二次。最后一项明确模拟实际消费者依 publicationAcknowledged 收尾的决策，覆盖原 P2 的跨对象重试问题。源码还明确检查 publish 返回后的 current；这个判断来自真实 helper 控制流，不由测试总数代替。

只读核对以下归档 run.json：

| 原记录 | 结果 | 此次使用边界 |
| --- | --- | --- |
| [publication behavior red-1](../android-version-intent-publication-behavior-red-1/run.json) | JVM 313 / failures 5，exit 1 | 可编译行为 red，未当作 passing |
| [publication green-2](../android-version-intent-publication-green-2/run.json) | JVM 313 / failures 0 / skipped 0，exit 0 | 归档主机证据，本审查未重跑 |
| [publication standard green-1](../android-version-intent-publication-standard-green-1/run.json) | 标准 294 / 35 suites，fail/error/skip/stale 0，exit 0 | 早于追加最后一项回归；不声称它覆盖当前全部 313/JVM 对应源码 |

JVM 与标准范围有重合，不相加。标准更新仍由 owner 完成；本报告不借旧 XML、旧 APK 或 instrumentation 未执行记录扩大通过范围。

## 前后 SHA 绑定

开始与收尾对三条目标路径实际计算 SHA-256 与字节数；前后均如下，3/3 相同，复核窗口未观察到这些文件变化。因此只将本报告绑定到下列内容，不声称整个 workspace 永久冻结。

| 路径（相对 dev） | 字节数 | 开始/收尾 SHA-256 |
| --- | ---: | --- |
| askway-android/app/src/main/java/com/askway/app/trip/TripDetailFragment.kt | 58404 | cb7f53ecec053d712bf06e806970235018551ac5dde2525ffa863af1ce03fa73 |
| askway-android/app/src/main/java/com/askway/app/trip/VersionOnlineRefreshOperation.kt | 3915 | 6e57cde8728f55a37d97392e7075aa31813c740c0b14de107f4a51079637f2c3 |
| askway-android/app/src/test/java/com/askway/app/trip/VersionOnlineRefreshOperationTest.kt | 18975 | 04ab4d2fa0cbdae0668c2eeec98c9fa3473aeed7693c5c348ad7ac560e4f4e67 |

原独立 P2 报告收尾仍为 SHA-256 `7a0711905e9abb73e56c1e6dcfed6baf9c8135ab4d37761380da8444e379c474`。Planning 冷交接的新 completion helper 不属于本次审查范围，等待 root 的下一次明确派发再复核。
