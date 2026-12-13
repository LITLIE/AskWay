# Android G1 独立评审

结论：**需要修改；spec compliance 尚未通过，code quality 存在 1 项必须修复的数据边界问题。** 除下述问题外，未发现本轮范围内阻止验收的独立缺陷。

本次按 android-review-brief.md 读取 contract.md、android-report.md、tracked diff package、当前生产源码、新增两组 RouteStop 测试、Room adapter 与 JVM stubs。评审只读；唯一写入为本文件。按任务要求没有重跑完整测试、启动 DB/服务、构建 Android、安装依赖、修改代码或提交。standard 169 / JVM 184 是主代理已重新验证的输入证据，本评审不把静态推导冒充新增执行结果。

## 必须修复

### [P2] 缺失坐标分量被 Gson 补为零，并升级为已确认锚点

- 主要位置：`app/src/main/java/com/askway/app/data/dto/RouteStopDto.kt:7`、`:27–33`。
- 相关路径：`data/dto/TripDto.kt:107`、`trip/TripModels.kt:174–176`、`trip/OwnedSnapshotCodec.kt:66–67,102–103`；真实网络使用 `data/ApiClient.kt:22` 的默认 Gson converter，codec 使用默认 `Gson()`。
- 可复现输入：取任意有效两点或四点 fixture，将一个锚点的 `coord` 替换为 `{}`、`{"lat":null,"lng":null}`、`{"lat":22.2}` 或 `{"lng":113.3}`，保持其他锚点坐标不同。`CoordinateDto` 的两个 primitive Double 都默认 `0.0`，普通 Gson 对缺失或 null primitive 字段保留该默认值。因此前两种输入成为 `(0,0)`，单分量缺失则成为半个伪造坐标。
- `RouteStops.valid` 只能看到非 null、有限且在范围内的数字，因此不能再识别原始缺失；当 Preference 与 Itinerary 同时携带该输入且其余既有保存条件成立时，`PlanningState.canSave` 会接受。恢复路径也未检查坐标分量是否曾存在，codec 会把这些数字写进 schema 4，`anchorMapSpots` 无条件设置 `coordinateConfirmed=true`，使伪造 `(0,0)` 被绘制为用户选定地点。
- 违反契约：未解析文本或缺失坐标不得补 `(0,0)`；必须区分用户明确选择 `(0,0)` 与缺失数值。当前缺失坐标测试只删除整个 `coord` 对象（RouteStopContractTest:84–87），而显式零坐标测试验证了相反的有效边界（:118–124），未覆盖对象内部缺字段/null。
- 修复要求：在新 RouteStop 的 JSON/codec 边界保留分量缺失信息并拒绝或保留未解析状态，不能只加 `(0,0)` 禁令。可采用专用可空坐标表示或严格 RouteStop/coordinate adapter；需同时覆盖生产网络 Gson 和私有 codec 读取。新增 `{}`、各单分量缺失、各分量 null 的回归，同时继续允许显式 `{"lat":0,"lng":0}`，保持 schema 1–3 的历史坐标兼容。

## 其他检查结论

- 有序 RouteStop、停留分钟、note、坐标及 MANUAL 模式进入 DTO equality、规划条件再核对及 `sameSelectionAs`。schema 4 的锚点/stay/leg 列表采用 map 保序；同版本缓存写入核对账号与选择身份，延迟响应保护仍在。
- 纯锚点方案的保存、预览/采用/撤销 guard 已切换到合法 RouteStop；旧协议继续保留原库内端点与非空活动限制。旧文本缺整个 coord 的草稿不会凭空获得库内身份。新字段缺省通过全默认参数 DTO 的无参构造获得 MANUAL/USER_TEXT；TripLeg 原有 source 默认仍是 unknown，没有本轮引入的 source 回归。
- schema 1–3 仍可读取，历史端点不经过新 RouteStops.valid 同址限制。现有历史测试通过删除新字段验证这一分支。cache store 的实际 Android 构造仍使用 AppDatabase 和 Room withTransaction，JVM adapter 为 fail-fast 替身且位于 app/src 之外。
- 白名单没有保存 routeId、polyline、steps、候选或在线 journey；RouteStop 仅选择字段，非 LIBRARY 的 attractionId 被剥离，verified 固定 false。SELECTION_ONLY 保留有序端点/区间/停留身份但去除路线时间、停留时间戳及在线几何；LOCAL_ESTIMATE 仅保留已有自有估算条件允许的数据。
- 地图锚点与活动使用独立 marker 身份，锚点未进入进度/讲解活动列表，同名异坐标不会折叠。UI 已显示全部锚点和用户停留、未核验提示。
- 新增测试真实运行生产 DTO、TripRepository、OwnedSnapshotCodec、TripCacheRepository；HTTP/DAO/transaction 边界使用替身，范围说明准确。浏览器导出、真实 Room 磁盘、设备地图和重启恢复由主流程/后续设备验收负责，本评审不作已通过声明。

## 坐标问题修复复审（2026-11-05，20:23 验证后）

**当前结论：原 P2 已解决（addressed），未解决项为 0；Android G1 本次评审范围内 spec compliance / code quality 通过。此结论取代本文开头的初审“需要修改”。** 本次仅复核该问题及修复影响，没有扩大到设备验收。

- 已直接核对当前 `RouteStopDto.kt:13,25–34`：`@field:JsonAdapter(RouteStopCoordinateAdapter::class)` 仅作用于新锚点字段。adapter 必须同时取得 lat/lng，且两者必须是 JSON 数值；空对象、单分量、null、字符串数值及非对象都保持为 null。有限值/范围检查共享 `RouteStops.validCoordinate`。默认网络 Gson 会读取字段注解，无须全局改变旧 CoordinateDto。
- 已直接核对 `OwnedSnapshotCodec.kt:46–48,54,83–84`：私有 `OwnStop.coord` 使用同一 adapter；encode 拒绝未解析/非法坐标，schema 4 decode 拒绝包含未解析坐标的缓存。因此原先“补零→保存→恢复→标记已确认”的路径被同时封闭。合法显式 `(0,0)` 未被特判拒绝。
- 新增实际 Gson/codec 测试 `RouteStopContractTest.kt:126–165` 覆盖 `{}`、仅 lat、仅 lng、双 null、单 null、字符串数值、整个 coord 为 null；校验 stop.coord / point() / canSave、schema 4 坏缓存拒绝与写入拒绝。原有显式 `(0,0)` 的保存/地图/codec 回归仍保留；新增 legacy 用例验证 CoordinateDto 默认值与 schema 1–3 旧端点读取不受影响。
- 已读取归档 `route-stops-coordinate-green/run.json` 与 `tests.log`：退出码 0、`OK (188 tests)`；已读取标准 run.json：173 tests、0 failures/errors/skipped、17 个当前 XML、countsAreStale=false。直接核对的 RouteStopContract/CacheRoundtrip XML 分别为 14/6 tests、0 failures/errors。
- 两组归档分别在 JVM 日志与标准 CacheRoundtrip XML 中明确记录实际 browser export 经 TripLatestDto → TripRepository → OwnedSnapshotCodec → TripCacheRepository → restore，检查 4 个有序锚点。run.json 指定 `browser/attempt-1/cross-end.json`。这补充了初审时尚未配置的跨端输入证据；仍不代表真实 Room 磁盘或真机测试。

复审仅追加本报告；未重新运行测试/构建，也未修改实现、数据库、服务或其他文件。
