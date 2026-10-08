# Android 执行恢复与可靠性改进记录

本轮实现使用当前统一行程接口，目标为课程验收和真机试用。源码基准保存在工作区根目录的 `.agent_tmp/askway-upgrade/android-before`，未覆盖上一轮审计备份。

## 已实现行为

- 会话以规范化服务器 origin 和后端 userId 标识。登录和换服务器清旧页面身份、取消旧请求；网络客户端捕获固定服务器及凭据，响应同时校验请求代次和会话代次。
- Room 2 保存自有快照、查询版与执行版两个指针、按作用域和版本隔离的到达/已播进度。查询新版不会切换执行；用户可以继续旧版或明确选择新版。进程重建和断网可以恢复已选版本。
- v1 进度复制到保留作用域 `legacy-unscoped`，保留全部原记录，不推断账号归属，不使用破坏迁移。新到达/播放写入在事务中先 INSERT IGNORE，再只更新对应字段。
- 快照使用显式白名单序列化，保存自有活动、内容和起终点。仅当 summary.routeSnapshotKind 为 LOCAL_ESTIMATE、全部非空路段显式为 estimate 且不含 polyline 时，schema 2 才保留自有估算的时刻、等待、汇总与完整末段；离线页面标示“已保存自有估算”。旧来源、未知来源和外部路线继续剥除路线派生数据，schema 1 仍能恢复自有活动。
- HTTP 错误响应保留业务码；401/403在错误体不可解析时仍保留认证边界。所有可取消仓库调用首先透传 CancellationException。
- 定位使用单调时间，过滤超过30秒、精度大于50米、无效、重复和倒序结果；拒绝结果及后台间隔重置连续命中。坐标转换继续统一在系统定位入口。
- 播放准备状态不计已播，MediaPlayer.start 成功或 TTS onStart 才登记；登记的短本地写入可跨 Fragment 销毁完成。旧回调由请求代次隔离，TTS按未完成句段继续。
- 导航选择下一未到达站点，全部到达后选择终点，支持高德应用与HTTPS网页兜底。离开前台停止定位并暂停/取消音频。
- 地图先显示本地顺序示意；用户在应用内同意后才初始化高德SDK。SDK加载回调后才显示已加载状态，超时/绘制错误回退示意图。地图起终点不加入讲解触发目标。
- 消费终点末段、费用已知/未知、等待、警示和Asia/Shanghai时区；历史无时区标记的版本保留原墙钟显示。
- 两页面整体使用单内容子节点的 NestedScrollView，步骤列表按内容展开并禁用自身嵌套滚动。头部只显示核实项数量，“查看全部核实提示”打开保留每条完整原文的滚动弹窗；详情地图170dp，播放/手动选择/手动到达纵向排列，避免窄屏按钮横向溢出。

## 本代理执行的验证

从Android工程运行：

```powershell
& '.\scripts\run-pure-jvm-tests.ps1' -RunName review-final-core
python -B scripts/test-local-migration.py
python -B scripts/check-layout-structure.py
```

纯 Kotlin/JVM **40/40通过**，包括原17项和新增网络、归属、快照白名单、会话/版本隔离、定位质量、播放代次/句段、导航链接、时区与地图端点隔离。网络5项在旧仓库实现上先出现预期失败，再修复为通过；独立复核新增的自有估算恢复回归，也先复现“LOCAL_ESTIMATE标记丢失”后通过。新增模块首次失败是API尚不存在导致编译失败，不能将全部新增测试描述成已复现旧缺陷。

SQLite **3/3通过**，实际执行生产迁移SQL及DAO更新SQL，验证旧数据保留、作用域隔离及双版本指针。使用内存数据库，无业务库改动。13个资源/Manifest XML已由XML解析器成功解析。

布局静态检查同时确认两个 NestedScrollView 均只有一个内容子节点、RecyclerView 使用 wrap_content 且没有垂直权重、嵌套滚动关闭、9个关键操作位于滚动层级内。详情三个播放/手动操作按全宽排列。证据为 `review-final-core/layout-structure.log`；这些检查不测量实际屏幕，也不能代替 Android 布局渲染。

最新证据在 `.agent_tmp/pure-jvm-tests/review-final-core/`，含 `compile.log`、`tests.log`、`migration-tests.log`。网络失败证据在 `upgrade-red-network-confirmed/`，自有估算恢复失败证据在 `review-red-owned-estimate/`。编译器、JUnit、Retrofit、Gson、OkHttp、Okio和协程依赖只读复用已有精确缓存路径；运行输出、Java用户目录和临时文件均在工程内。

独立复核还修正了 TTS 初始化失败的清理顺序：`AudioPlayer.ensureTts` 在判断 pending 请求前，先无条件清空失败实例、递增初始化代次并 shutdown；因此“用户取消 → pending 已清空 → 初始化失败”的路径仍能回收实例，下一次播放可以重新初始化。旧初始化代次在回调入口即被拒绝，不会回收后创建的实例。此项是源码控制流复核，未在真实 Android TTS 引擎运行。

## 验证边界

上述结果不等同于Android框架验收：本代理没有运行Gradle、adb、模拟器、APK安装、真实地图/定位、真实TTS或Room注解处理。Room生成代码、Fragment生命周期、权限返回、音频驱动、地图SDK回调和导航应用行为，需要主任务后续安全构建与真机步骤验证。布局解析通过不证明小屏幕显示正常。

建议真机按顺序验收：登录A读取并执行V1 → 到达/播放一站 → Web保存V2 → Android查询后继续V1 → 确认切V2 → 杀进程断网恢复 → 登录B验证A数据不可见 → 换服务器检查重新登录 → 拒绝/授予定位 → 导航返回 → MP3失败/TTS失败/后台中断。不得使用旧APK代替本轮源码验收。
