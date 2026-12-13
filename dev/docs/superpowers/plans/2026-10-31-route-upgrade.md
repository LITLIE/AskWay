# AskWay 真实路线升级实施计划

用户已批准以当前代码为基线继续四阶段升级。现有工作区包含尚未提交的 0.4.2 地图/UI 改动，保留这些内容，不重置、不提交无关文件。所有输出位于工作区，使用现有 workspace 脚本，不安装依赖。

## 契约与验收口径

- `TravelMode` 从集中注册表派生，旧默认 WALK/BIKE/BUS 保留；新增 DRIVE/TAXI。
- 实时段增加 `geometryQuality`、`geometrySegments`（原始有效坐标连续片段及步骤索引）、`gaps`（已知两端、原因）、`degradationReason`、`routeId`、`roadSummary`、`alternatives`。旧快照缺字段按 NONE 处理。
- steps 保留原 instruction/road，追加 roadName/maneuver。没有提供的动作标 UNKNOWN，不推断方向。
- 仅 FULL 兼容返回旧 polyline。PARTIAL 逐片段渲染；非法点拆断、绝不删除后连接；缺口只虚线。估算无实线。用户确认 A3 用 NONE fixture 全段无实线，另验 PARTIAL 有效片段为实线。
- 候选最多三条（包括推荐方案；仅单条或接口不支持时空数组），id 仅在该段该查询内有效。切换从服务端已签名显示计划选择候选，复用 recompute→adopt→undo，重算后续时间与独立校验。
- `RouteFare.amount` 对未知费用省略；`state=UNKNOWN`、scope 明确。TAXI 按真实 taxi_cost 计全组；DRIVE 不填 0。旧票价金额口径不变，公交估算日票仍 20 元/人计一次。
- 补拉 POST /api/map/route：mode/strategy/alternatives/出发日期时刻；服务端与客户端单段 3s、同屏并发 3、每段一次。补拉仅内存展示覆盖几何；原签名费用/时间不静默改，变化需正式比较采用。
- 几何不落库、不写原文日志、不进离线快照。离线地图仅点位，标“离线无路线几何”。

## 阶段 1：共享与服务端

1. 记录现有 verify-workspace 基线；先添加失败契约测试。
2. 修改 shared/types.ts，再 map/provider.ts；集中方式注册表，同步 schema、模型/对话方式提取、SQLite 字符串验证，保留迁移语义。
3. map/route-geometry.ts 改连续分段与质量分级；新增几何、驾车、费用、候选及降级测试。amap.ts 按真实 v3/v4/v5 字段解析；DRIVE/TAXI v5 driving show_fields=cost,polyline,navi,tmcs。
4. planner/order.ts 同步所有字段、方式排序与请求预算；validator 处理未知费用。planner/service.ts 在现有 recompute 内选择已签名候选并重建后续时刻/校验，禁止客户端传入路线数值。
5. 扩展 map/route 预算和 strategy 缓存键；仅进程内缓存。
6. 运行服务端全部回归，阶段变更文件明确列出，能独立撤回。

## 阶段 2：Android

1. DTO/集中方式说明；MapRouteGeometry 分片段及缺口输出；AmapViewWrapper 自绘转向点（不依赖 DrivingRouteOverlay）。
2. 规划、在线行程段详情与方案比较入口，复用现有采用撤销；离线白名单不增几何。
3. 独立 MapApi/Refresher，3s/3并发/单次及身份取消。
4. 标准 Gradle 单测与独立 JVM 回归分别记录；构建沿用现有签名身份。

## 阶段 3：Web

1. DTO、条件多选、图例；types/withJourney→AmapMap 与 CanvasMap 均执行质量规则。
2. Timeline 步骤图标/道路/距离、段候选；ItineraryPanel 地图与时间轴 hover/高亮联动。
3. 展示几何仅内存覆盖，3s/3并发/单次补拉；切方案复用 AppContext recompute/adopt/undo。
4. 状态/UI/地图生命周期回归与实际浏览器渲染检查。

## 阶段 4：全套验收与报告

- 新增共享合成 fixture，三端解析比较 seq/mode/seconds/geometryQuality；不把合成数据当高德实测。
- 珠海七站五种方式真实生成，报告每段质量与来源分布；只存字段存在性/数量/原因，不存坐标串和指令原文。三段 instruction 在内存逐条比对高德原返回。
- Key失效/断网、NONE/PARTIAL、补拉成功失败/预算和方案采用撤销测试。
- server ≥221、Android standard ≥109、pure JVM ≥124（两组有重合不相加）。
- 安全审计设备工具：默认不启动可能在外部写日志/key的 adb 服务。真机存在才执行生成→看路线→切方案→详情→返回，记录设备与版本；无设备则明确待验，不能完成目标。
- 最终报告逐项 A1–A7，附命令、日志、真实渲染与接口证据，未验项不能宣称完成。
