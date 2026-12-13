# G4 推荐与前台轻提醒契约

执行用户授权的 G4 Goal；继承 G1–G3，固定下列指南决策。仅升级后三端保证新模式；不扩展 G5。所有主机写入限工作区，无设备外部操作授权。

## 3. 推荐契约与行为决策

以下是本指南建议采用的具体口径；执行引用本指南的 Goal 时先固定到 G4 contract.md。保留原需求硬约束，新增的工程上限明确列出，不把新上限冒充原需求。

### 3.1 三种模式与锚点

- **MANUAL**：维持现有行为，不自动发起推荐请求。用户顺序就是锚点顺序。
- **AUTO**：以起终点及现有已确认锚点为约束，推荐 0–3 个途经点。最常见输入只有起终点；若已经有手动途经点，不因切 AUTO 删除、移动它们。
- **MIXED**：用户已有途经点都是锁定锚点，建议明确标出插入哪个相邻锚点区间。无需新增一套可被系统随意解锁的标记字段。
- 两种推荐模式都以已确认 routeStops 为硬约束；差别体现在推荐入口和区间展示，不通过 AUTO 偷改用户已确认事实制造差异。
- 接受后，建议成为普通的已确认用户 RouteStop。默认 `stayMinutes=0`；途经不自动变必去活动。显式设停留时沿用 G1 合并同址库内活动停留的规则，不能重复计时。
- 切模式、改起终点、调整途经顺序、改必去/预算等都是条件编辑，沿用现有待确认/失效流程。未解析文本不能偷偷 geocode 后成为已确认锚点；需要先经 G2 确认有坐标的路线点。

### 3.2 候选来源、数量和可解释性

首版使用 `listAttractions()` 的自有目录事实。G3 供应商 POI 仍供沿途展示与用户手动加入，不把有限采样集合变成“完整城市推荐库”，也不增加 around 请求或入库供应商内容。

从可用自有条目中排除已在主路线的活动/全部锚点、avoidVisit、必去中已安排的地点和重复坐标/同址同停留语义。库内身份与坐标必须按目录校验，RouteStop 沿用 `source=LIBRARY` 与当前 `verified=false` 契约，不虚构核验状态。

建议采用确定性流程：

```text
现有条件与 basePlanReceipt 校验
→ 计算剩余途经额度；0 额度直接给“已达上限”
→ 以相邻硬锚点区间枚举自有候选，保持原锚点顺序
→ 直线增量只用于粗筛，按增量/attractionId/stageIndex 稳定排序
→ 最多保留 12 个粗筛候选，最多对前 3 个候选执行完整试排
→ 每次试排使用 generateFromPreference 的同一 5 秒共同截止时间
→ 独立 validator 检查时间/预算/步行/必去/停留/锚点顺序
→ 返回 0–min(3, 剩余额度) 个通过当前校验的独立建议
```

12/3/5 秒是首版工程建议：保证有界、不逐景点无限外呼；先返回主路线，用户查看建议时才做独立建议请求。执行时记录尝试数、超时和返回原因，不为每个候选重新获得 5 秒。候选之间默认顺序试排，沿用既有路线查询限制；不引入一套未计数的供应商并发。

每条显示真实自有名称、插入区间、理由、完整方案试排得到的预计时间增量与估算/资料未知标记。直线几何筛选值不得标成道路绕行时间。理由先支持“顺路”；只有真实自有属性或已存在的明确偏好支持时才写“休息点/主题契合”，当前没有结构化主题证据时不捏造偏好。若新增锚点导致可选活动被替换，比较页必须展示这些变化，不能只显示“多了一个途经点”。

单条建议各自可行不证明三条合起来可行。首版不加“全部采用”；逐个采用后旧建议集失效，下一次建议依据新条件生成。必去优先，冲突时放弃建议并说明；不牺牲必去或改变硬锚点顺序。估算信息沿用原 validator 的 ESTIMATED/uncertainties，不把未知费用当作 0 或保证预算满足。

### 3.3 建议旁路与 API

当前实现状态：本契约所述三模式、独立建议会话、proof预览/采用/撤销/保存及Android前台提醒已经接入。下列接口与边界作为本阶段实施契约；实际验收范围以REPORT.md和delivery/summary.json为准，设备部分仍未执行。

建议新增 `server/src/modules/planner/waypoint-recommendations.ts`、`waypoint-suggestion-store.ts`。以下是拟定的新契约，不代表当前已存在：

```ts
import type { RouteStop } from '../../shared/types.js';

export interface WaypointSuggestion {
  suggestionId: string;             // 会话 ID，与 stop.stopId 不同
  stop: RouteStop;                   // 自有事实投影，尚未确认；稳定 stopId
  afterStopId: string;
  beforeStopId: string;
  stageIndex: number;
  reason: string;
  deltaMinutes: number;              // 完整试排总时长差，可为负；UI如实说明变化
  estimated: boolean;
  warnings: string[];
}
export interface WaypointSuggestionSet {
  suggestionSetId: string;
  conditionKey: string;
  basePlanKey: string;
  expiresAt: string;
  items: WaypointSuggestion[];
  complete: boolean;                 // 本次有界候选处理状态，不表示全局最优
  reasons: Array<'LIMIT_REACHED'|'NO_CANDIDATE'|'CONSTRAINT_CONFLICT'|'TIMEOUT'>;
}
export interface WaypointSuggestionSelection {
  suggestionSetId: string;
  suggestionId: string;
}
```

- 新增 `POST /api/plan/waypoint-suggestions`，请求 `{basePlanReceipt}`，用现有 requireAuth/rateLimit 与严格 schema。先读当前确认条件和签名基准方案，再建立内存集；禁止客户端上传完整候选事实、任意地址或自报可行性。
- 内存集绑定账号、conditionKey、basePlanKey 与原 receipt 有效期；有效期不得超过原凭证剩余时间。采用前重查 owner、当前条件、实际基准方案、相邻 stopId、容量和自有目录身份。过期/淘汰/重启返回“建议已失效，请重新查看”，旧 ID 不重建。
- 候选与理由保持旁路；不要把整个集合塞进 Itinerary/Preference/planReceipt 的持久化投影。响应 token 和内部 key 不显示在产品文案，不输出日志。
- 建议查询使用独立的有界任务，同 owner/base 合并并发重复请求；同账号最多一个建议任务实际执行。它不能占据原共享 operation mutex 阻塞保存/采用，且要在条件变化时取消或废弃结果。沿用真实调用结束才释放资源的规则。
- 在 `/api/plan/recompute` 新增可选 `waypointSuggestion: WaypointSuggestionSelection`，与 `routeSelection/routeRefresh/replace/addMust...` 等本次修改意图互斥，拒绝混合含糊请求。
- 选择建议只构造 nextPreference、进行完整重算、独立校验并签原 proposal；不提交条件。试排时生成的临时 planReceipt 不可以被直接拿去保存新条件，UI只使用正式采用后的结果。
- `/adopt` 与 `/undo` 继续使用原签名与事务链。扩展严格条件提交白名单到 routeStops、waypointMode 及从首尾点推导的 origin/destination；不把整个 nextPreference spread 写入 DB。
- 响应丢失重试必须重放相同采用结果、stopId 和版本语义；不能因建议集已消费而破坏原幂等恢复。读取原 replay 的次序与新建议校验协调，记录新用例。
- 预览调用 `alongRoutePoiService.rememberPreview`，采用/撤销沿用原 context lineage；既有预算继承，旧 POI 请求与旧建议请求都受版本/会话 fence 约束。建议本身不触发 POI 查询。

### 3.4 忽略、移除与保存

未接受：一键忽略/逐条移除只清理当前建议会话与预览；主条件、主路线、必去和保存指纹必须保持原值。取消进行中的请求并提升 UI 请求代次，迟到结果不能重新出现。用户明确再次点击“查看建议”才创建新请求；普通重绘/返回页面不能把已忽略集合重新灌回。

已接受：它已是普通用户途经事实；移除走 G2 编辑与确认/再生成，或使用可用的“撤销本次采用”。不能只隐藏卡片，也不能把“忽略当前未接受建议”解释为删除之前已接受的所有锚点。去掉最后一个建议后不得遗留多余 leg、stayEvent、图钉或不同方案的凭证。

保存只包含三种模式、最终已选 routeStops 及 G1 白名单；未接受 suggestionId、理由、候选全集、服务器建议会话、G3 上下文与 POI 不入库。新客户端对旧 MANUAL/缺 mode 数据保持原默认；未知 mode 显式拒绝编辑/采用，不能静默改成 MANUAL。新 AUTO/MIXED 记录的保证范围是升级后的三端；旧 APK 对新模式不具备兼容能力，不能宣传旧二进制已经通过。

## 4. 轻提醒契约与行为决策

### 4.1 触发前提与距离

只在 Android 当前可见现场页、当前账号/执行旅行有效、已有前台定位处于启用状态时判断。规划页不弹提醒；不为提醒新增定位订阅、系统通知权限或前台服务。

复用 G3 当前有效 POI 和 `AlongRoutePoiViewIdentity`，校验 context/revision/实际展示几何一致；过期、离线、NONE、非法几何、切版本和旧异步结果均不得触发。位置满足现有 30,000ms / 50m 门控，倒序、重复、未来时间不能触发。保持 GCJ02，不做二次转换。

有效提醒需同时满足：

1. 当前投影可靠，候选位于**严格前方**，不能使用 G3 容许身后 30m 的夹零距离代替原始沿线差。
2. 当前点至 POI 的直线距离 `<=150m`；沿线距离用于排前后，不能冒充这个 150m 判定。
3. 可靠行进方向至 POI 方位的圆周夹角 `<60°`，角度按 `min(abs(a-b), 360-abs(a-b))` 归一化。
4. 同一次游览未提醒过这个地点，冷却和本次六条额度允许。

新增运动判断只保留**上一条有效定位**，不存轨迹。建议以 2–15 秒内两条有效位置、位移大于 `max(5m, 两次精度半径之和)`、且可靠投影沿线推进作为移动证据；用真实位移 bearing，必要时与当前真实路段切线做一致性检查。该阈值是首版降噪设计，不修改原 150m/60° 门槛。静止、方向未知、反向、跳点、自交歧义、进度冲突、跨 gap 无法可靠投影时只保留 G3 列表，不猜方向。

### 4.2 会话、去重和额度

新增 `guide/AlongRouteReminderEngine.kt` 纯逻辑和 `guide/AlongRouteReminderSession.kt` 应用进程内状态。使用可靠的 owner scope + journeyId 建立游览会话；缺稳定旅行身份时禁止自动提醒并保留列表。内存会话跨 Fragment 重建、页签返回和临时后台保留。

同一旅行内切执行版本、在线刷新、更换 geometryRevision 或 G3 context，清理当前候选/投影/上一位置，但不清掉已提醒集合与六条总额。切到其他旅行后再返回也不能获得这次旅行的新额度。退出账号/切服务器清除对应会话；进程被强停视为结束游览，下次重新开始，不在磁盘保存 POI 去重状态。

POI 的供应商/会话 id 可能随上下文改变，不能仅靠 `item.id` 去重。会话内以现有 G3 的“规范名称相同或坐标 30m 内”为同地点等价规则，保存至多六条已提示的必要投影和单调时间，不存完整供应商响应。相同名称远距分店可能被保守合并，沿用 G3 去重边界并在契约注明，不偷偷换成弱去重。

- 同点整次游览只一次；`>=10min` 冷却是附加保护，不表示 10 分钟后必须再次提示。
- 整次游览最多六条，所有类别合计；类别开关、提醒总开关、地图开关和页面生命周期不重置。
- 同一定位更新若多个候选符合，只取最近的可靠前方候选，避免同帧连弹。已提示计数仅在当前 UI 确认能展示时原子提交；重复回调不能重复展示或占额。
- 提醒关闭立即清除正在展示的轻提示、取消待展示事件；重新开启保留已提醒/计数，不补发关闭期间积压内容。

建议纯逻辑接口如下，所有距离/角度输入都由经过 view/位置校验的适配器产生：

```kotlin
data class ReminderCandidate(
    val id: String, val normalizedName: String, val lat: Double, val lng: Double,
    val directMeters: Double, val signedAheadMeters: Double, val angleDegrees: Double
)
data class ReminderInput(
    val nowElapsed: Long, val fixElapsed: Long, val accuracyMeters: Float,
    val enabled: Boolean, val visible: Boolean, val currentView: Boolean,
    val reliableMotion: Boolean, val candidates: List<ReminderCandidate>
)
// 类持有内存seen/cooldown/count；evaluate不占额，commit在同一主线程复核并占额。
// fun evaluate(input: ReminderInput): ReminderCandidate?
// fun commit(candidate: ReminderCandidate, nowElapsed: Long): Boolean
```

示例边界测试（新增 `AlongRouteReminderEngineTest.kt`，以本节接口实现）：

```kotlin
@Test fun strictAngleAndVisitDedup() {
    val engine = AlongRouteReminderEngine()
    val c = ReminderCandidate("p1", "公园", 22.0, 113.0, 150.0, 100.0, 59.999)
    val input = ReminderInput(100_000, 99_000, 5f, true, true, true, true, listOf(c))
    assertEquals(c, engine.evaluate(input))
    assertTrue(engine.commit(c, input.nowElapsed))
    assertNull(engine.evaluate(input.copy(nowElapsed=800_000, fixElapsed=799_000)))
    val other = AlongRouteReminderEngine()
    assertNull(other.evaluate(input.copy(candidates=listOf(c.copy(angleDegrees=60.0)))))
    assertNull(other.evaluate(input.copy(candidates=listOf(c.copy(directMeters=150.001)))))
    assertNull(other.evaluate(input.copy(candidates=listOf(c.copy(signedAheadMeters=-0.1)))))
    assertNull(other.evaluate(input.copy(enabled=false)))
}
```

测试类补入 JUnit `org.junit.Test` 与 `org.junit.Assert.*`；`evaluate` 还必须拒绝非有限数字、无效坐标和非当前数据。增加相同地点换 id、30m 边界、六个/第七个、开关和旋转生命周期测试，不能仅有上面示例。

### 4.3 UI、设置与旧讲解

在“我的”新增“沿途轻提醒”开关，建议默认开启，文案说明“仅现场页使用已开启的前台定位；每次游览最多 6 条，无语音”。默认开启不等于自动申请定位权限或自动启动位置流；是否定位继续由已有明确入口控制。该默认值是本阶段产品建议，原提示词没有指定默认。

只将这个布尔偏好写入现有 AppPrefs；不与凭据/账号更新事务混写，不上传服务器。可在现场页放直达设置的轻入口。开关立即生效，重开 App 保留设置；POI/位置/提醒名单不持久化。

用现场页内可关闭的轻提示区，位于当前路线信息旁且不覆盖地图操作、当前站点、保存/导航按钮；可打开已有 POI 详情。文案为应用本地模板，例如“前方约 120 米有公园，可查看详情”，名称仅用当前合法显示值，不拼供应商 tag 作提示语。

旧 `TriggerEngine` 仍只判定自有景点自动讲解；新引擎不能调用 AudioPlayer、修改 visited/播放进度或把 POI 转成执行 Spot。旧语音正忙时延后/抑制轻提示，不占已提醒额度，不为轻提醒暂停/抢占音频；恢复后必须使用新的有效定位重判，不能播放积压提醒。

