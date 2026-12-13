# Android 高德地图与道路几何修复

本轮按 `android-brief.md` 与 `2026-10-30-amap-visualization-fix.md` 实施，保留全部既有 0.4.1 UI 改动。实现者未修改版本、签名、Repository、后端/API/DTO、缓存编码或交付文件，未运行 Gradle、安装依赖、启动 adb/emulator/Studio、提交或推送。所有写入在 `D:\AAA大三上\软件工程` 内。

## 修复行为

- 两页采用共享 `RouteMapHost`。规划不再硬编码 `SimpleMapView`：在有方案且已有 `onlineMapConsent` 时创建高德；未同意、SDK/网络加载失败均保留本地虚线示意，提供明确启用/重试入口。规划使用与现场页相同的既有在线地图同意说明与同一个偏好字段，没有新的权限层级。
- 两页有全宽、至少 48dp 的普通/卫星切换、独立实时交通开关和“查看完整路线”入口。默认普通+实时交通；文字显示选中状态及交通开关状态。地图说明区分 SDK 加载、道路实线/虚线数量、拒绝的几何段和交通方式；明确交通图层不会更改行程时间。
- SDK `MapView.onCreate` 在 `getMap` 前调用，只接收地图自己的 Bundle。宿主转发 resume/pause/destroy/save，地图模式与交通选择也保存在该地图 Bundle 内。站点/道路绘制与初次 camera fit 等待 loaded、非零布局尺寸和前台状态同时满足。
- `MapLoadGate` 只累计前台加载时间，暂停移除计时任务，恢复继续剩余预算。失败/销毁是终止状态；迟到 loaded 回调不能复活失败实例。地图初始化、恢复、暂停、保存和绘制异常均可安全回退，诊断不输出 Key 或异常原始内容。
- 道路几何与站点标记独立：规划传入当前 `plan.legs`，活动标记优先采用当前 leg 端点坐标，缺失时才用景点资料；现场传入经已有选择校验后的 `snapshot.displayLegs` 与 `snapshot.mapSpots`。坐标按 `lng,lat` 读取、按 `LatLng(lat,lng)` 交给 SDK。
- 仅 `source == amap` 且完整、有效且至少两个不同点的 polyline 绘制道路实线。估算、缺失和被拒绝几何回退到有效端点间的虚线；步行/骑行/公交分别用蓝/紫/绿。存在无效中间点时拒绝整段，不过滤点后伪造实线桥接。
- 几何解析限制单段 196608 字符、4096 个点，整条路线最多 16384 道路点和 128 段；超限保守拒绝相关道路段并在图例计数。站点绘制上限 512。解析先检查大小/点数再分配坐标集合。
- 无 leg 的本地顺序示意只连接原序列相邻且有效的站点，不跨过无效中间站或 seq 缺口。`routeComplete` 未被用作几何完整性判断。
- 同站点新道路可重绘路径，不移动相机、不重建标记或丢 GPS/信息窗。首次路线和用户主动完整路线动作适配真实道路范围；新规划对象可主动重 fit，纯元数据/GPS 更新保留视野。恢复 SDK 已保存相机时不自动覆盖其视野。
- 规划 plan 变空、新旅行、账号/服务会话变化和视图销毁都会清掉 host 的道路、GPS、SDK 与迟到任务，不能只隐藏旧 planCard。现场页面恢复时核对 session，并在普通内容刷新之外单独更新当前道路几何。地图内触摸阻止 NestedScrollView 抢走拖动/缩放。
- provider polyline 只存在当前 DTO、map helper/host 和 SDK 视图内存，未增加任何 Room/缓存/Spot 几何字段。保存、撤销、选版、离线资料、触发坐标转换和音频生命周期不改变。

## 本轮文件

Android 根目录 `dev/askway-android/`：

- `app/src/main/java/com/askway/app/map/AmapViewWrapper.kt`
- `app/src/main/java/com/askway/app/map/MapScene.kt`
- `app/src/main/java/com/askway/app/map/SimpleMapView.kt`
- `app/src/main/java/com/askway/app/map/MapRouteGeometry.kt`（新增）
- `app/src/main/java/com/askway/app/map/MapLoadGate.kt`（新增）
- `app/src/main/java/com/askway/app/map/RouteMapHost.kt`（新增）
- `app/src/main/java/com/askway/app/planning/PlanningFragment.kt`
- `app/src/main/java/com/askway/app/trip/TripDetailFragment.kt`
- `app/src/main/res/layout/fragment_planning.xml`
- `app/src/main/res/layout/fragment_trip_detail.xml`
- `app/src/test/java/com/askway/app/map/MapRouteGeometryTest.kt`（新增）
- `app/src/test/java/com/askway/app/map/MapLoadGateTest.kt`（新增）
- `app/src/test/java/com/askway/app/map/MapSceneGeometryTest.kt`（新增）
- `scripts/run-pure-jvm-tests.ps1`（仅添加上述纯 sources、tests、runner entries）

## RED → GREEN 证据

工作目录：`D:\AAA大三上\软件工程\问途立项`。每次使用同一现有隔离脚本，输出/JVM 临时目录均在 Android `.agent_tmp/pure-jvm-tests/<RunName>/`，只读既有工作区依赖缓存与现有 JDK。

```powershell
& 'dev/askway-android/scripts/run-pure-jvm-tests.ps1' `
  -JavaExecutable 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' `
  -ReadOnlyDependencyRoot 'D:\AAA大三上\软件工程\.agent_cache\askway-gradle\caches\modules-2\files-2.1' `
  -RunName '<name>'
```

1. `amap-red`：先添加消费 API 的最小壳与 12 个几何/加载测试，在生产行为实现前运行。`Tests run: 119, Failures: 11`，exit 1。失败包括：道路中间点缺失、相机缺少真实道路范围、估算/坏点无保守虚线、过大几何未拒绝、暂停仍计时、未测量即允许渲染、失败/销毁被 loaded 复活。另一个无效中间站“不画道路”测试在空壳阶段已符合预期。
2. `amap-geometry-green`：实现保守几何解析、相机点集与前台加载门闩后，`OK (119 tests)`，exit 0。
3. `amap-scene-red`：先添加 MapScene 路径接口及三个场景回归，在 scene 仍未消费 legs/refit 时运行。`Tests run: 122, Failures: 3`，exit 1，准确复现相同标记换道路未重绘、清空未发布空路径、完整路线 fit 未使用道路边界。
4. `amap-green`：实际 scene 与地图 UI 接入后，`OK (122 tests)`，exit 0。原有 MapScene 标记选择/相机测试继续通过。

12+3 个新增回归检查真实 helper/scene 输出和状态，不检查源码字符串、样式或截图。它们能抓到 lat/lng 对调、忽略中间点、跨无效点桥接、按 spots 缓存路线、错误 fit、暂停计时和终止状态被覆盖等错误。

其他检查：

```powershell
& '.venv/Scripts/python.exe' -B 'dev/askway-android/scripts/check-layout-structure.py'
git diff --check
```

XML exit 0：固定输入区、固定播放器与所有必要控件保留；`Parsed 27 XML files. Static component structure checks passed.`。diff check exit 0，无差异错误；Git 提醒既有 build.gradle 和修改的 ps1 行尾将在下次 Git 操作时规范化，未因该提醒改动文件内容。

只读 `javap -J-XX:-UsePerfData` 核对已安装 `3dmap 10.0.600`：存在 `setMapType`、`isTrafficEnabled/setTrafficEnabled`、`OnMapLoadedListener`、`PolylineOptions.setDottedLine` 和有尺寸参数的 `newLatLngBounds`；未安装或更换 SDK/Key。

## 限制与后续关注

- 上述通过证据是纯 JVM/结构验证，不包含 Android SDK 初始化的真机运行、Key 鉴权成功、实际卫星瓦片或实时交通显示。控制代理需做标准 Gradle 测试、debug/release 编译与独立评审；设备需检查两页拖动/缩放、卫星/交通切换、加载时切页/返回、断网重试和真实道路绘制。
- 保守拒绝超大或不完整 polyline 后只显示端点虚线；这可能少显示部分真实道路，但不会把未提供的空隙画成实线。另一实现者修复服务端遗漏步段拼接，未增加协议字段。
- SDK loaded 事件证明 SDK 报告底图就绪，不能单独证明线上鉴权、卫星内容和道路事实已验证。实时交通开关只控制图层，不证明本次在线路线查询成功。
- 地图存储只转发 SDK 自己的 map Bundle 与普通/卫星/交通 UI 选择；本实现未在 Bundle 塞入 proof、route DTO 或 polyline，未触及 OwnedSnapshotCodec。
