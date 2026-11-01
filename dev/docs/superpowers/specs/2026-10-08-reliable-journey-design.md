# 问途可靠行程与手机执行设计

用户已授权按07审计全面改进，并确认：目标为课程验收＋真机试用；未知信息先合理估算并提示。2026-10-08。

## 产品行为

保留 Node/Express/SQLite、React/MUI、Kotlin/Room 架构。在同一条完整行程中贯通起点、全部活动、终点，累计全部路程、等待、停留、费用和步行。已知超时、闭馆、禁宠、禁用交通方式等是硬冲突；信息未知不会停止生成，但必须以“估算方案”显示具体待核实项，不能称全部事实已核验。保存表示用户选定业务安排；外部事实按各项来源和核验状态展示。

新增创新以当前价值为准：逐项信息可信度；调整前后时间/费用/步行差值；执行版与云端新版本并存；离线恢复自有行程；下一站导航。保留五P0及珠海单日范围，不新增社交、支付或跨城多日。

## 统一接口（增量兼容）

```ts
type TravelMode = 'WALK'|'BIKE'|'BUS';
interface RoutePoint { name: string; coord: {lat:number;lng:number}; attractionId?: string }
interface TripLeg {
  seq:number; from:RoutePoint; to:RoutePoint; mode:TravelMode;
  seconds:number; meters:number; source:'amap'|'estimate';
  plannedDepart:string; plannedArrive:string; polyline?:string; warnings?:string[];
}
// Preference: 新增 allowedModes?: TravelMode[]，读取与新建默认三方式，UI明确展示可更改。
// Attraction.openInfo: {state,text,windows?:{start:string;end:string;days?:number[]}[],closedDates?:string[]}
// windows为空数组表示明确不开放；days为0=周日..6=周六。缺windows不得从文案臆断已核验。
// feeInfo: 新增scope?:'PER_PERSON'|'PER_GROUP'；旧金额可作估计但缺口径需要提示。
// Attraction: 新增petPolicy?:'ALLOWED'|'FORBIDDEN'|'UNKNOWN'，默认UNKNOWN。
// PlannedActivity: 新增waitMinutes?:number, feeState?:'KNOWN'|'UNKNOWN', notices?:string[]。
// 现有活动段字段保留；完整道路几何仅在Itinerary.legs在线响应存在。
// Itinerary/TripDetail: 新增 origin?:RoutePoint,destination?:RoutePoint,legs?:TripLeg[],
// routeComplete?:boolean,timeZone?:'Asia/Shanghai',warnings?:string[]。
// ValidationResult: 新增uncertainties?:Violation[],verdict?:'FEASIBLE'|'ESTIMATED'|'INFEASIBLE'。
// passed = 没有已知硬冲突（包括合理估计指标未超限）；ESTIMATED允许保存，必须明显提示。
// ItinerarySummary: feeComplete?:boolean,timeZone?:'Asia/Shanghai'。
// TripDetail.version.summary.timeZone用于识别新语义，历史缺失标记继续旧墙钟显示。
// recompute: {addMust?,addAvoid?,removeAvoid?,removeMust?,replace?:{fromAttractionId,toAttractionId}}
// save: {activities?,expectedVersionNo?,destinationLegMode?:TravelMode}；新版Web传完整方案末段方式。
// 末段模式只决定交通选择，距离／时间／费用仍由服务端重建并校验，模式纳入版本指纹。
```

起点到首站和末站到终点都属于legs；即使最后一段为0，也明确记录终点。新日期时间为真正UTC瞬间，以Asia/Shanghai显示。旧版本不迁移旧时刻，客户端以标记区分。

planner 对外保留 generateFromPreference、generateItinerary、recomputeItinerary，并新增/提供 rebuildJourney(pref, spots, origin, destination, provider, confirmedModes?, deadlineMs?) 返回 {activities,legs,origin,destination,routeComplete,timeZone}。保存只能信任服务端重建数据。

validator.validate(activities,pref,{attractions,legs,origin,destination}) 独立检查完整序列及事实，不依赖生成过程累计值。生成、保存必须传完整context。计费口径未知列入uncertainties，已知费用乘人数时只按PER_PERSON处理。每日巴士票只收一次。所有网络等待受同一截止时间限制。

## 存储与迁移

SQLite仅追加列和版本标记，不删用户账号/历史行程。allowed_modes默认三方式；pet_policy默认UNKNOWN；行程新增journey_snapshot用于自有估算白名单。新增持久化行程使用本地自有数据独立重建的估算，显著标注保存为估算安排；不保存高德几何或原始API响应。在线结果与已保存安排有差异时明确说明，保存仍要通过本地完整约束校验。旧行程保留原内容并标legacy，不默默改历史记录。

高德跨请求缓存默认关闭；单次请求内部去重只用于此次计算，外部调用参数支持signal/deadline。将未核验种子读为未知/估计，不把0升格为已核验免费，不覆盖已有核验数据。

Android使用normalized server origin + userId作为作用域。Room版本迁移保留原无归属记录到保留作用域，不推断归属、不破坏重建。存储自有行程快照、execution/latest指针和分版本进度；不持久化高德路线几何和在线路线估计。查询新版不会直接替换正在执行的版本。离线重新进入必须能恢复自有活动和进度，在线路线不可用时明示。

## 安全与异常

会话绑定服务器，切服务器/账号清旧身份与在途请求；401业务处理、CancellationException穿透。原子创建/更新进度。定位使用单调时间、最大年龄30秒、精度50米门槛与去重，拒绝原因可见。真正开始播放后记已播，准备态防重入，失败可重试，TTS主线程与请求代次保护。新增导航跳转及HTTPS兜底。

后端认证异步密码派生、接口限速、每用户限制昂贵在途任务；不安装新依赖。原始密钥和签名配置不输出。所有构建/缓存/临时文件限工作区；外部已有工具只读。

## 验收

1. 终点末段导致超时/超步行时必须拒绝；允许方式只有WALK时不能自动骑行。
2. 已知闭馆/禁宠不可确认；未知费用/开放信息可生成估算并逐项提示；新时区显示正确。
3. 保存和读取包含完整终点、自有估算与可信度提示，日期变化产生新版本，原历史数据保留。
4. 替换景点一次提交、失败原条件保留，解释新增/移除/顺序及量化变化。
5. Android进程重启可恢复选定版本；新版不会覆盖旧进度；A/B账号与不同服务器隔离。
6. 过期/低精度/重复定位不能触发；播放准备/失败不记已播；TTS旧请求不覆盖新播放。
7. Web IME、保存失败草稿、地图监听清理、会话边界通过回归。
8. 现有回归保留意图，新回归先失败再通过；两端构建及Android可行的本地验证分层记录，不将纯逻辑测试称真机验收。
