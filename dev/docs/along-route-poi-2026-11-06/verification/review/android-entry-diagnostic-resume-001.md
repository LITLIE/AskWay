# Android 重新进入页：只读源码与旧诊断复核

本次 GPT-6.1 Sol 独立审查发生在人类明确批准 09a83 安装并继续、且已手动切回 AskWay 但仍不能进入之后。该直接授权是新的可信任务条件；旧 completion-audit 中当时未回复的许可状态保留为历史，不覆盖或修改。Goal 工具此前显示 blocked 不构成拒绝本次明确恢复任务的理由。本审查未修改 Goal 状态，也没有操作设备、窗口、ADB、构建、供应商或业务数据库。

**结论：未找到足以确认 blank / no-focused-window 原因为产品代码的可操作 P1/P2。** 当前可确认的是产品入口控制流、测试启动方式的不同 task 语义，以及旧 f05 诊断的证据限制。不能据旧 ANR、一次空闲采样或启动命令返回0推断环境、Room/restore 或 SDK 根因。新的运行结论只能绑定到由唯一设备操作者验明的 09a83 实际安装包。

只读时钟在审查中返回 2026-11-07 00:33:51 UTC；不是完整起止时间。读取当前 MainActivity、PlanningFragment 生命周期、TripDetailFragment load/restore、RouteMapHost/AmapViewWrapper 初始化与局部回退，并关联读取 manifest/theme/activity布局、App启动、Room store 和列表入口。只新增本报告，既有review与产品源码不改；不读私人locals、原日志、Room payload或设备状态。

## 明确源码可达的入口路径

| 源码位置 | 已核实的行为 | 对 blank / focus 的实际含义 |
| --- | --- | --- |
| MainActivity.kt:22–42 | super → inflate主布局 → setContentView → toolbar/navigation/backstack；fresh state调用showPlanning，restored state仅updateChrome并依FragmentManager恢复 | 若到达setContentView，主布局含toolbar、加权fragment容器、bottom navigation；未发现主动隐藏整个root或设置不可聚焦窗口。restored分支需核实实际恢复了哪些fragment，不能只看savedRoot值 |
| MainActivity.kt:60–76 | 先pop detail backstack；hide其它root并降到STARTED；当前root show/add、RESUMED、primary navigation、commitNow | 是同步fragment事务，当前代码未另建Activity/task/display；不能把隐藏root的STARTED状态解释成系统无focused-window |
| PlanningFragment.kt:168–229 | onResume确保session/render，再按需要启动loadDraft；新operation以LAZY先登记/arm再start；取消/换scope/view有fence | 即使没有condition，render仍提供基本页面及busy/账户入口；网络加载不是阻止setContentView的await。SDKconfigure会在render内同步调用，须用实际主线程/阶段时间确定是否停在那里 |
| TripDetailFragment.kt:142–180 | 先inflate并写“正在恢复执行安排”；无session则请求popBackStack；lifecycleScope内先TripSession.execution，再cache.restore.execution；无选择则提示并pop，异常则明确恢复失败header | 未发现restore失败直接清整个Activity窗口的路径。看到恢复header、返回列表或失败header是不同阶段；空树/黑屏不能单独证明到了Room读取或读取失败 |
| TripDetailFragment.kt:183–210 | selected后初始化progress/location/audio对象、header/steps/map/controls/progress观察；mapResume只在resumed时 | 构造器与setupMap有同步调用，source没有在主线程runBlocking/sleep；但外部SDK调用是否返回不能靠源码或旧空闲采样替它确认 |
| RoomTripCacheStore / AppDatabase | 原Room builder及迁移，restore经suspend withTransaction；无allowMainThreadQueries或清库恢复 | 未找到为了恢复直接改execution/清Room的入口；源码证明异步API使用方式，不证明当前数据库可达、decode成功或冷恢复已执行 |

Manifest 的MainActivity为正常MAIN/LAUNCHER导出Activity，无launchMode/display或不可聚焦参数；Theme为非透明Material3.NoActionBar并设置windowBackground。主代码范围搜索未发现FLAG_ACTIVITY_MULTIPLE_TASK、NOT_FOCUSABLE、setLaunchDisplayId、runBlocking或Thread.sleep。此搜索结论仅属于产品源码；不证明系统/SDK运行时从未修改窗口。

MainActivity restored state路径没有自行重建root fragment；它依Android标准FragmentManager保存恢复。必须先确认savedInstanceState、实际restored fragment数量/tag/visibility/lifecycle/backstack与当前root，才能判断是否存在恢复状态不一致。当前没有“savedState存在而应恢复fragment缺失”的新09运行证据，因此不据这条依赖提出产品修复。

## 地图初始化与局部回退

Planning render和TripDetail.setupMap复用RouteMapHost.configure。无地图隐私同意即showSchematic；同意后创建wrapper，绑定局部状态回调，wrapper.init失败时showSchematic。wrapper按privacyShow/Agree → MapView构造 → addView → onCreate → getMap顺序初始化，之后注册marker/mapLoaded/camera回调。捕获Throwable时只fail并通知host替换为SimpleMapView，不主动关闭Activity或改变Window focus。

Map loaded通过post检查同一map/gate后转READY；onResume先调用SDK mapView.onResume，再运行gate计时/measure与flush，LOADING默认时限12秒；pause/destroy移除timeout并释放局部SDK。地图state失败会回退示意，原toolbar/列表/恢复提示不被该回退代码清空。

这不等于已排除SDK入口卡顿。MapView构造/onCreate/getMap/onResume均是同步调用；若某个调用长期不返回，随后同主线程postDelayed的超时回调也不能运行。当前旧证据没有把ANR时刻的主线程栈绑定到这些调用，因此只将它们列为需要新09阶段性元数据核对的阻塞点，不把一般SDK风险判为已确认P2。

## 测试launch flags的确定差异

`device/reproduction/operator-f05-001/device-step.mjs:69–71` 的launch模式在显式指定display 0时固定加 `0x18000000`，即 `NEW_TASK | MULTIPLE_TASK`。这是测试入口请求“另建task”的确定语义，不能称为恢复原task或原presentation窗口；反复使用可产生多个任务，是现有实验状态的必要元数据。产品MainActivity源码没有设置这两个flags。

另一个 `operator-t7-001/launch-clean-task.mjs:8` 使用 `0x10008000`，即 `NEW_TASK | CLEAR_TASK`，清UI task栈但不直接清应用数据/Room。root提供并在旧记录保留的CLEAR_TASK尝试也未恢复可用UI，故不能声称单靠去掉MULTIPLE_TASK或CLEAR_TASK就能修复当前问题。

可操作的诊断入口要求是把“launcher/恢复原task”“明确另建task”“清UI栈”分成不同实验，并记录实际flags、requested/actual display、task identity。不要继续将显式display0的MULTIPLE_TASK模式标作normal restore，也不要把不同flags/task/display实验合并为同一次冷恢复证据。本审查没有改脚本或发出新启动命令；这项确定工具语义差异尚不构成产品ANR因果结论。

## 旧f05证据只证明什么

只读解析现有脱敏metadata：`v2-cold-anr-metadata-001` 记录AskWay系统ANR事件1次、input dispatch timeout与no-focused-window提及，原事件日志未写出；`v2-online-startup-metadata-003` 的PID-only范围无fatal/ANR/debugger等待提及，并记录当时focused display为12。这两类日志来源与范围不同，不能用后者的false否定前者的系统ANR。

root转交的旧主线程39ms空闲采样仅说明采样时刻看到空闲，不覆盖之前input timeout、其他时段同步初始化或当前09进程。本审查没有读取私人locals/原线程dump，不扩写这一采样。旧逐display截图/空树、启动退出0、PID仍在和clear-task失败分别保留；都不能单独证明Room decode/restore已经成功或失效。

旧f05的task/display/focus数据和旧静态backend链不能升级为09包运行结果。用户手动切回仍不能进入是新的真实反馈，但没有提供足以定位到Activity/Fragment/Room/SDK某一阶段的09元数据，因而当前不推断恢复根因。

## 供唯一设备操作者采集的新09最小元数据

以下是新运行调查清单，不是本审查已执行的结果。先由操作者核对设备安装来源与09a83完整APK SHA、applicationId/version/code/证书、进程启动时间；后续每组证据绑定该包与同一次启动窗口，只保留脱敏scalar/booleans/class-stage/时间。

1. **一次启动的task/display/focus基线：** 请求flags及display、实际MainActivity task/display、app-owned窗口数、top-resumed app Activity、app window可见/hasSurface/hasFocus；同时记录fragment容器与toolbar是否已attach/shown。不要采集或输出其他应用标题/完整窗口dump。
2. **Activity/Fragment阶段：** MainActivity onCreate/setContentView/onStart/onResume是否到达；savedState是否存在；selectedRoot、backstack数量、当前root/detail的存在/hidden/added/lifecycle/primary状态。只用class/tag类别和计数，不读参数或账户数据。
3. **主线程跨时段状态：** 在无响应窗口使用短、有限多次采样，记录RUNNABLE/BLOCKED/WAITING/TIMED_WAITING与产品/SDK/Room相关帧类别和持续时间。不要靠单次idle推断全程健康，不持久化私密locals或原堆栈文本。若ANR发生，以与该09进程/启动时间吻合的新事件计数及timeout/focus类别配对。
4. **恢复阶段：** TripDetail恢复header是否显示；selected来自内存还是Room；restore enter/return/selected-null/失败类别/current-fence结果；只读scope匹配boolean、execution/latest/history可达boolean、row/codec schema计数，禁止payload、名称、坐标和身份。列表restore/history返回与fragment首次render分别记时间；不直接改Room或execution指针。
5. **SDK阶段：** consent boolean、MapView constructed/onCreate returned/getMap obtained/onResume returned、loaded/gate state、host尺寸/attach/visibility、fallback触发类别、地图child数量。每阶段只布尔/时间；map显示灰底或加载失败也应和Activity整体窗口焦点分开。
6. **错误归属：** app PID-only fatal/debugger/wait类别与系统ANR事件分开；不输出供应商响应、凭据、完整连接地址或其他app信息。若新线程状态指向明确可达源码阻塞，再附具体文件/行和最小修复进入产品诊断。

本报告不要求新的定位、网络、供应商请求、清库、改系统display或新增轮询。所有设备/runtime采集继续由sole operator在已授权目标范围执行；本独立审查不与其争用设备。

## 源码绑定与范围

当前只读核验的六个主要路径开始/收尾SHA和bytes一致，未观察到审查中产品变化：

| 路径（相对dev） | bytes | SHA-256 |
| --- | ---: | --- |
| askway-android/app/src/main/java/com/askway/app/MainActivity.kt | 4818 | ea5dc0634bd3ac1c048cb6a50ac5f80799ac9ade8d24c78d3a24811e27307cf0 |
| askway-android/app/src/main/java/com/askway/app/planning/PlanningFragment.kt | 62308 | aaee0bb38bcc177aa15d9ee33a2c98f87da22bb5eda7808a2bd0bdac3617ff24 |
| askway-android/app/src/main/java/com/askway/app/trip/TripDetailFragment.kt | 58404 | cb7f53ecec053d712bf06e806970235018551ac5dde2525ffa863af1ce03fa73 |
| askway-android/app/src/main/java/com/askway/app/map/RouteMapHost.kt | 10110 | 95697fad00a33bdd57741d2100adfa27ae234e4fc78f651b48f58845846e4953 |
| askway-android/app/src/main/java/com/askway/app/map/AmapViewWrapper.kt | 18762 | 7abc6829d21b90e023e13ba3255fff9750a36d4d49adee68dca7c5818f42d73e |
| askway-android/app/src/main/AndroidManifest.xml | 2555 | 1ff075768667c4d3a5405578b15e445d2aa53893f1f3188270ed7770d50db185 |

此处是源码内容绑定，不是设备installed SHA声明。本次尚未直接核验09设备安装或新runtime；其新证据由操作者负责。没有新源码修复、构建、外部写入或既有review改写，Goal完成门槛不因人类恢复任务或本诊断报告而关闭。
