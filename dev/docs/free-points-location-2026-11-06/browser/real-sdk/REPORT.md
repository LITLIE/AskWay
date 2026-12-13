# G2 实际 AMap Web SDK 补充验证

2026-11-06 本次续接执行的最终 attempt7 **8/8 通过，exit0，pageerror0**。真实 Chromium 加载现有 `@amap/amap-jsapi-loader` 原件及实际 AMap JS SDK 2.0；观测包装转发所有原构造器和方法，没有以替身地图代替真实 SDK。两张最终截图对应的真实 SDK `complete` 事件均已收到，已目视核对真实底图和覆盖物。

最终结果为 [result.json](result.json)，保留本次原始 [attempt7/result.json](attempt7/result.json) 和 [包装命令/退出码/计时](attempt7-command/run.json)。探针24.515秒，包装命令24.627秒。脚本 [verifier-source.mjs](verifier-source.mjs) SHA-256 为 `46b0b8970d8b69d363753ee814169960d92953a8f77f2a03310eff4f76c94fe8`，与工作区临时目录中的实际执行源码相同。

| 检查 | 实际结果 |
|---|---|
| 未生成路线时打开编辑器 | SDK和地图实例真实创建，生成请求0，地图取点按钮可用。 |
| 鼠标取点、候选和确认 | 实际鼠标输入触发真实 SDK click；候选和真实 SDK 地理投影一致，确认后才填局部草稿；来源MAP_PICK，条件写入0。 |
| 触屏长按 | 明确受控的touch PointerEvents经600ms处理和真实containerToLngLat投影，候选可确认；不宣称物理触屏通过。 |
| 粗略/精确位置 | 原生Chromium geolocation接收合成共享fixture；实际蓝色Marker及Circle显示300米/20米半径，粗略精确设点禁用，WGS84只转一次。 |
| 位置覆盖物身份 | 合格→合格的受控定位回调更新保留实际Marker/Circle身份；原生setGeolocation置换期间发出位置不可用code2，按生产逻辑清除后恢复，不把该正常失效路径强行计作连续更新。 |
| 回中/跟随/手势 | 默认关闭，回中一次；关闭跟随时新位置不移相机，开启后新位置移一次；程序setCenter不误退出，真实鼠标滚轮和拖动退出。 |
| 取消及订阅 | 取消不写条件，原SQLite条件相等；原生watch清零，最大同时订阅1。 |
| 已生成路线图层与三个角色 | 实际UI发送完整出行条件、手工四锚点、一次应用/确认/本地估算生成，10个实际SDK Polyline存在。分别用真实鼠标为ORIGIN/WAYPOINT/DESTINATION选候选并确认；目标stopId/角色/停留/备注及其他行保持。位置、候选、草稿更新不重建地图、不替换这10个Polyline、不重复fitView；取消保留条件和已有生成结果。 |

[当前位置和跟随截图](attempt7/real-sdk-location-follow.png) 与 [已有路线图层截图](attempt7/real-sdk-existing-route-stable.png) 使用实际SDK底图和合成选择事实。末图虚线来自自有估算，界面明确标“路线待查询”，没有冒充真实道路路线。截图仅辅助核查界面，监听次数和身份由实际SDK观测断言验证。

所有API、Vite、profile、缓存、隔离SQLite和日志在工作区内，DB_PATH先于应用import/getDb设置；已有依赖只读，没有安装或下载依赖。结束关闭自身API、Vite和Chromium，未执行清理。代码源码未改；旧G1/G2恢复资料及被拒绝清理的目录保留。供应商请求只记域名、数量、状态和安全原因码；不导出密钥、令牌、坐标、响应或几何。最终少量瓦片网络请求失败原因记为NETWORK_ERROR，但SDK complete、交互和断言通过，未宣称所有外部资源均成功。

失败的attempt1–5及成功attempt6均保留。attempt1是观测地图创建早于React按钮就绪的探针同步错误；attempt2/3错误地要求Chromium置换位置的失效间隔保留蓝点，加入原生code2证据并分开验证连续合格更新后修正；attempt4未先提供完整出行条件，确认按钮不可用；attempt5鼠标命中了先前草稿标记，按空白处取点要求避开标记后修正。只计最终8项通过，不累加失败尝试或重复成功覆盖。

本证据关闭了可独立执行的实际 **Web SDK** 补充检查。定位输入仍为合成数据，触屏事件受控，路线后端为自有估算；不覆盖物理GPS、Android SDK/中文IME/权限/拖拽、真机全断网或音频验收，不将G2全量标为完成。

复现：在工作区通过 `.agent_tmp/askway-g2/run.ps1` 调用现有Node22执行本脚本，传入未使用过的 `attempt8` 等编号及新的包装证据目录。脚本路径可为本报告目录的verifier-source.mjs；它始终按固定工作区读取生产源码/既有依赖、本地配置仅在内存使用。无需移动凭据或改全局环境。
