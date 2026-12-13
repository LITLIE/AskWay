# Android 会话、缓存与音频的 JVM 检查

常规 JVM 运行器将正式 `AudioPlayer.kt`、`PlaybackSequence.kt` 与 `stubs/` 中的 Java 平台替身一起编译。测试控制初始化回调、播放开始回调和主 Handler 时钟，执行实际的超时、取消、请求代次、状态切换与清理逻辑。

这些文件位于 `app/src` 之外，不进入 Gradle 标准单测或 APK，也不需要额外依赖。运行器不模拟 Android TTS binder、系统音频引擎、MP3 解码或设备生命周期；这些仍需真机验证。内存音频夹具用于文字/文件身份匹配，并验证修改过的讲解不会进入 MP3 解码器。

## 覆盖范围

- `SessionContinuityTest` 使用内存 `SharedPreferences` 边界执行正式 `AppPrefs`，检查同账号续期失败、迟到请求拒绝、切换账号、注册、切换服务器和显式退出。不能替代设备持久化或进程重建测试。
- `RouteStopCacheRoundtripTest` 执行正式 `TripLatestDto`、`TripRepository`、`OwnedSnapshotCodec` schema 4 和 `TripCacheRepository`，仅 HTTP 与 DAO/事务边界使用内存替身。JVM 侧 Room 注解和快速失败的 `RoomTripCacheStore` 只提供编译边界，不代表 Android Room 磁盘持久化。
- 共享合成 `route-stops.json` 覆盖 0/1/5 个途经点以及不同坐标的同名地点。设置 `ASKWAY_ROUTE_STOPS_EXPORT` 为浏览器保存行程的白名单 JSON 导出时，要求同一生产管线消费该文件；文件缺失或格式错误即失败。未设置时运行共享夹具回归，并打印较窄的证据范围。
- `ContentPrivacyContractTest` 与发现页应用仓储检查覆盖待审内容/图片的属主隔离、结构化地点应用和隐私字段。
- `TextScaleSessionTest`、`RoomTestContextRoutingTest` 检查字号会话与测试 Room 上下文路由。

## 0.5.0 内容与真实 HTTP 契约

要在隔离服务上执行正式 Retrofit/Gson 链路，先构建后端，再在仓库根用已有 Node 22 运行：

```powershell
node dev/askway-android/scripts/start-content-contract-server.mjs
```

该 helper 在工作区 `.agent_tmp` 下创建全新合成数据库和媒体目录，绑定随机回环端口，打印服务 origin 与停止标记路径，不打开业务数据库。把进程环境 `ASKWAY_CONTENT_HTTP_BASE` 设为打印的 origin，再运行 JVM 测试。结束后写入停止标记或在 helper 终端按 Ctrl+C；helper 只关闭并清理自己的临时目录，15 分钟后也会自动过期。

`ContentHttpContractTest` 检查真实编辑 DTO 与目录停靠点、浏览后草稿不变、收藏、结构化应用与幂等重试、待审内容的属主隔离、编辑/删除和角色数据。它不模拟 Android View、真实图片选择器、设备存储、GPS 或播放。

## 运行

在 `askway-android/` 中使用已有 JDK 与依赖缓存运行：

```powershell
./scripts/run-pure-jvm-tests.ps1 -RunName tts-check
```

可用 `-JavaExecutable` 和 `-ReadOnlyDependencyRoot` 指定已有环境。编译产物、临时文件、Java 用户目录和日志均位于本工程 `.agent_tmp/pure-jvm-tests/<RunName>/`。JVM 检查与 Gradle 标准单测有重叠，分别记录，不能相加充当独立覆盖；两者都不能替代真机、Room 磁盘、系统定位或音频验收。
