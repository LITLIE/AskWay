# G4 T5 提醒纯逻辑验证

新增 **39 项纯逻辑测试**：Engine 16、Motion 17、Session 6。先在空行为骨架运行得到 **424 测试 / 30 项预期行为失败**，再完成生产实现；最终 `g4-reminder-green-001` **424/424、退出码 0**。这套实际 full JVM 还计入 Root 的 3 项布尔偏好测试。新增 guide 源码无编译警告；六处旧 G3 警告保留。

所有命令从 Git 根的 `dev` 执行，现有 JDK/依赖只读，无安装下载：

```powershell
& '.\askway-android\scripts\run-pure-jvm-tests.ps1' -JavaExecutable 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' -RunName 'g4-reminder-red-001'
& '.\askway-android\scripts\run-pure-jvm-tests.ps1' -JavaExecutable 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' -RunName 'g4-reminder-green-001'
```

证据为 `red.log`、`green.log`、`compile-green.log` 和 `results.json`；三份纯源与三份测试的冻结 SHA-256 位于 `source-delta.json`。修改前登记原件，G1–G3 保留。未修改 G3 `AlongRoutePoiGeometry.order`、原位置门控、TriggerEngine、AudioPlayer，也未加入 UI、后台定位、网络、持久化或任意生产坐标强制注入接口。

Engine 使用 `evaluate → UI 确认 → commit` 两阶段接口。evaluate 只选择最近的可靠前方候选，不占额度；commit 再核完整候选、当前 fix、单调时间、过期、同地点与六条总额。每 fix 最多一条；关闭、不可见、旧 view、运动未知和清 pending 都不补发旧定位或恢复额度。拒绝非有限数字、无效坐标、空身份与非法位置时间。硬门槛维持直线距离 `<=150m`、夹角 `<60°`、原始沿线差 `>0`、精度 `(0,50m]`、位置最多 30 秒。

同一游览同地点仅一次，使用 G3 的 trim + 合并空格（保留大小写）或坐标 `<=30m` 去重，不能只靠供应商 ID。整次最多六条。整次 once 强于同地点十分钟冷却；不同地点之间没有另加全局十分钟冷却。仅保存最多六条已提示 POI 的必要名称/坐标投影和单调时间，未存供应商响应或用户轨迹。

Motion 复用 G3 的可靠 `order.projection` 与 trusted segments，另在 guide 内计算严格方向和多位置歧义，G3 列表的身后 30 米夹零规则不变。严格前方直接计算 `segment.start + 原始 position.offsetMeters - currentProjection.totalOffsetMeters`，不使用夹零后的 `row.aheadMeters`。直线距离由当前定位至 POI 计算，不能拿沿线差替代；359°/1° 的圆周差为 2°。只保存一个有效 Fix + Projection 样本，可保留至多 15 秒等待超过定位噪声，未存多点轨迹。

运动判断的工程降噪口径为：两点间隔含边界 2–15 秒；物理位移与沿线推进都须超过 `max(5m, 两次精度半径之和)`；真实位移方向与当前真实路段方向差小于 60°。另外拒绝速度超过 35m/s，沿线/直线位移差超过 `max(20m, 2×noise)` 的跳点；当前投影有横向合理且沿线位置差超过 `max(20m, 2×accuracy)` 的多解时拒绝提醒。这些是首版 motion-only 保守降噪设计，不修改原 150m/60° 门槛。静止、重复、倒序、粗略、过期、未来时间、反向、gap、错误 geometry/view、进度冲突、小/大自交、多 POI 位置和无道路几何都只保留 G3 列表。

Session 的 `clearCurrent()` 仅清 pending/motion，版本/context/页面变化不清 seen/count。Registry 需先 `activateOwner(scope.key)`，再 `forJourney(owner, journeyId)`；缺稳定旅行身份或迟到的旧 owner 查询返回 null。相同 owner 的旅行往返保留同一个 engine；owner 改变/退出清理。最多 128 个当前 owner 旅行会话，容量满只拒绝新会话，不淘汰旧会话来补额度。进程终止后不从磁盘恢复提醒状态。

Root 的 `AlongRouteReminderAdapter` 与 `AlongRouteReminderLifecycleTest`（7 项）已在实际 JVM 列表注册，随后脚本独占权交给 Root；本助手未将其个别 7/7 报告算作自己再次执行的 full 结果。下一轮 full 预计至少 431 项。Root 明确要求 T5/T6 一批后统一标准 Gradle，避免重复全量构建；本报告的 T5 标准状态因此是“由 Root 集成验证”，没有借用旧 364 项标准结果来声称 T5 已执行标准测试。原生设备、真实可见区域与生产 foreground adapter 的 A6 受控移动由 Root 的 T7 验证，单测不替代该范围。

T6 调用边界：view identity 本身没有 expiry 字段；G3 ctx 过期/UNAVAILABLE、旧 epoch、隐藏、设置关闭或语音忙时，适配器必须把当前 view 判为无效并 clearCurrent。接口只接收现有 foreground 回调，不申请定位或语音权限。Root 已独立审查首版纯源，无必须 P1/P2，纯源与测试现已冻结。
