# Android saved-version explicit refresh intent

当前未提交 G1/G2/G3 上的最小客户端接线已冻结。最终独立 JVM **308/308**，标准 Android **290/290、35 suites**，failures/errors/skipped/stale XML 均 0；两组有重合，不相加。原 290 JVM、272 标准及原 243/225 范围未删除旧测试。新增 18 项操作、契约和兼容性断言。

## 接线与行为

新增独立 `data/VersionRefreshApi.kt`：认证 `POST api/trips/{versionId}/along-route-refresh-intent` 严格空 JSON map，随后 `GET api/trips/{versionId}?refreshRoute=true` 以 `@Query("alongRouteRefreshIntent")` 携带服务端 opaque token。`ApiClient.createVersionRefreshService(session)` 复用现有固定端点/凭据 Retrofit 工厂。**AskWayApi.latestTrip / tripDetail 的旧签名和所有旧 Fake 保持原样**。

`trip/VersionOnlineRefreshOperation.kt` 是当前明确用户操作的私有内存对象。mutex 使并发读取只 prepare 一次；prepare 前即记录已尝试，prepare 断连、404、业务失败或丢失响应都不能自行 mint 新意图。GET 传输失败的同操作重试使用原 token；本地到期不自动更新 token，兼容/失败/到期则普通 GET 并去掉 alongRouteContext，主路线/已保存活动仍可返回。401/403 保留认证/归属 code，取消向上传播；新读取通道不公开原异常 message、URL、HTTP body 或 cause。

DTO 为非 data class，read-only Gson TypeAdapter 只读取必要 token/expiry、跳过多余字段，拒绝超过128或坏类型 token。token 仅私有 transient 字段，不打印；DTO 和操作的 Gson 序列化都为 `{}`。它不进入 TripLatestDto、Preference、版本、Room、缓存 codec 或日志。到期解析使用严格 UTC SimpleDateFormat，接受服务端秒/三位毫秒 ISO，拒绝错误日期、后缀与非契约偏移格式，不依赖 API26 才提供的 java.time。

Repository 增加可选 `readResponse`，默认仍走原普通 API；新操作也经过同一 owner 校验、活动/景点/讲解 join、资料失败恢复与 snapshot 组装。没有复制或削弱旧读取逻辑。只为显式通道做安全错误投影，旧默认读取的认证语义与错误处理保留。

`TripDetailFragment.refreshOnlineRoute` 唯一明确按钮创建/复用操作，绑定原 session scope.key、epoch、version、捕获 view 与操作代次。普通打开、latest、restore 与 geometry repair 没有 prepare。busy 操作不会重复创建；prepare/GET/内容 join/cache select 后均检查旧 view/session/version/generation。失败保留同操作供重试；成功或 scope/view 销毁时关闭并清 token、取消旧 job。`onDestroyView`、`clearExpiredMap` 清操作，不新增定位、collector、轮询、guide 或路线自动生成。原 ExecutionRefresh、MANUAL 路线、进度及几何修复接线保留；沿途授权失效只提示局部不可用。

## 红绿与兼容性证据

所有命令通过现有 `.agent_tmp/askway-g3/run-android.ps1` 封装，独立 JVM 使用既有 JDK21 与 workspace 只读依赖 cache，标准使用 `dev/scripts/build-android-workspace.ps1 -Task :app:testDebugUnitTest -RerunTasks`。主机运行串行，所有临时/编译/Gradle/cache/user.home 仅 workspace，offline、no-daemon，不安装下载，不写外部 JDK/SDK。

| 新证据目录 | 实际结果及范围 |
| --- | --- |
| `android-version-intent-red-1` | 新 API/生产类缺失，编译失败、0 tests；不是旧 tests 本轮通过 |
| `android-version-intent-green-1` | 首实现 JVM307/307，17 new；当时使用 Instant，不能证明 API24，已被末稿替代 |
| `android-version-intent-standard-green-1` | 首实现标准289/35，全fresh；对应 Instant 版本，保留范围 |
| `android-version-intent-api24-red-1` | JVM308 / 1 fail，字节码发现 API26 java.time 依赖 |
| `android-version-intent-green-2` | UTC替换后字符串else语法导致编译失败、0 tests，已修且保留 |
| `android-version-intent-green-3` | **JVM308/308、exit0、skip0**；25.932s，最终UTC parser |
| `android-version-intent-standard-green-2` | **标准290/35 suites、exit0、failure/error/skip/stale0**；83.326s，新XML最终源码 |

18 项验证包括：被动读取无prepare；一次显式prepare→同version/token GET；并发一次prepare；GET失败重试原token；404/意图业务失败普通主快照仍可用但无ctx；到期不renew；DTO/操作不JSON或toString泄漏、巨量字段拒绝；原owner拒收；401认证保留；取消传播；准备/读取间scope/view变化拒旧结果；close 后无新I/O；真实 Retrofit 注解与原API签名；透明 OkHttp interceptor 验证实际生成的POST空body/GET查询字段，无网络供应商I/O；API24字节码和严格ISO解析。

两组继续消费原G2实际跨端export和原G3 controlled-7 全数组 expected export，SHA分别为 `a660ccae9f7659a20026d3b59c81f4621bdc5f8d912787e4b35c368b87817729` / `ecf54ca368aa27a8f10cf5ac078857b5c0dd3d409b6886fae275cb42089a58ee`。它们保留原共享fixture回归范围，不冒充新意图的浏览器/设备真实跨端验收。

## 文件、备份与交付

完整八路径、当前 SHA256/bytes、原件 SHA 与全部16受保护匹配结果在 `android-version-intent-source-audit.json`：ApiClient、TripRepository、TripDetailFragment、run-pure-jvm-tests、VersionRefreshApi、VersionRefreshIntentDto、VersionOnlineRefreshOperation、VersionOnlineRefreshOperationTest。新增 converter-gson 仅引用已存在 workspace cache 的固定 JAR；项目依赖/SDK/applicationId/versionCode/min/target/签名均未改。

当前 G3 四份完整原件和新增清单保存 `.agent_tmp/askway-g3/android-version-intent-before-001/manifest.json`，均核验匹配；原 authoritative before 中已有G3路径复用，未登记的ApiClient/新路径补到Owner android，未用中间G3 hash覆盖原件。原before full images不变。

没有 assembleDebug、没有触设备、没有安装/下载或真实厂商调用。主APK仍是原批准的 SHA `f05fe3a8a18f216e7d8c35cc06808eee654af2b99db60edc0c8af6ef08624ec6`，标准单测未覆盖它。根代理负责独立代码审阅、真实Web/Server/Android联动、生成新的具体可审包以及取得新的安装批准；旧f05授权不覆盖新payload。该主机结果不将整个Goal标记complete。
