# AskWay G4 推荐编排与前台轻提醒实施指南（Implementation Plan）

> **For agentic workers:** 使用 `superpowers:executing-plans` 按 T0–T7 执行，以复选框记录进度。本轮仅交付规划，不实施功能、不创建 Goal；执行时默认在当前任务内顺序推进，不要求并行子代理。

**Goal:** 在 G1–G3 当前成果上完成 AUTO/MIXED 可解释途经点推荐及显式采用/忽略/撤销，并在 Android 现场页提供可关闭、同点一次、每次游览最多六条的前台轻提醒。

**Architecture:** 推荐使用自有景点目录，在已确认锚点之间提出独立建议；复用现有规划器、独立校验器和签名 proposal/adopt/undo/save 流程，接受之前不改变条件或主路线。轻提醒复用 G3 的有效 POI 投影和 G2 的前台位置，在独立纯逻辑引擎与应用进程内游览会话中判定，不与景点语音讲解混用状态。

**Tech Stack:** 当前 Node 22 / TypeScript / Express / SQLite，React 18 / MUI / Vite，Android Kotlin/XML / Room / 现有高德 SDK；JDK 21、Gradle 8.5、SDK 34/minSdk 24。复用已安装依赖，不新增 SDK。

**Spec:** [原始需求 R2/R4、A2/A3/A6](2026-11-05-askway-upgrade-original.md)、[总指南第 3、8 节](2026-11-05-askway-next-upgrade.md)、[G1 契约](../../route-stops-2026-11-05/contract.md)、[G2 契约](../../free-points-location-2026-11-06/contract.md)、[G3 契约](../../along-route-poi-2026-11-06/contract.md)。执行入口：[第四阶段 Goal](2026-11-09-askway-goal-stage4.md)。

## Global Constraints

- 工作区：`D:\AAA大三上\软件工程`；Git 根：其下 `问途立项`；以下工程路径均相对 Git 根，`server`、`web`、`android` 分别指 `dev/askway-server`、`dev/askway-web`、`dev/askway-android`。
- 当前成果包含未提交的 G1/G2/G3，不能从旧 HEAD 重做、reset/clean、切 main 覆盖或清理原件；只备份并修改 G4 必需的文件。
- 默认 MANUAL；用户已确认锚点顺序不可被推荐重排。用户途经点与已接受建议合计最多 5 个；原 stageIndex 从 0、leg.seq 从 1 的语义不变。
- 保持保存 proof、幂等、账号归属、条件/版本隔离、迁移语义、签名身份和版本号规则。可以增加新模式/新建议的严格校验，不能绕过原认证或无凭证保存。
- 高德几何与 POI 原始字段不落库、不写日志原文、不进 Git；只保留用户选定事实。候选建议、提醒集合、当前位置与运动判断不进入业务版本或 Room。
- 不新增需要商用授权或显著增大包体的 SDK；不引入后台定位与前台服务新类型。不新增语音播报、偏航重算、离线地图、跨城市多日。
- G3 around 同次生成累计最多 6 次，同账号实际在途最多 3；分类、页面、建议预览/采用/撤销、几何补拉不能变相恢复预算。
- 所有主机写入、缓存、临时库、日志、浏览器 profile、构建和证据均在工作区；外部工具/依赖只读。任何不能保证这一点的操作，依用户 AGENTS.md 第 5 条取得具体许可后才执行。
- 本阶段新增 UI 保持可读、48dp 触摸区和深色适配；全局三档字号与全页面视觉改造仍由 G5 完成。

## 1. 2026-11-09 真实进展核查

### 1.1 G3 已具备接手条件

用户声明 G3 完成，与最终结构化归档一致：`delivery/summary.json` 中 `goalComplete=true`、`goalStatus=complete`，`goalCompletion.toolConfirmed=true`。REPORT/status 的旧“active、待 Root 标记”文本是最终标记前的描述；不据此重新打开 G3，也不重写冻结的历史报告。

本轮实际重新计算 SHA-256：G3 `source-delta.json` 的 **88/88** 个文件、最终审核的 **16/16** 个受保护文件、**9/9** 个 APK 绑定源码全部匹配。实际交付 APK 为 47,365,338 字节，SHA-256 为 `fd955dbe08acc5e214f26837641508591025b9add3bcf4accd94daabbbc25a69`，匹配归档。9/16 项与主清单存在重叠，不能相加为不同文件总数。

分支 `feat/mobile-ui-0.4.1`，HEAD `fa29d3f6969dee739b122a0e6f45a87a3f1dc061`；功能成果仍在工作区。完整本轮核查见 [G4 接手核查 JSON](2026-11-09-askway-g4-readiness.json)。本轮没有构建、运行产品测试、调用供应商接口或操作设备；下表是归档结果，不是本轮新测试。

| 套件 | G3 归档结果 / G4 新回归地板 |
| --- | ---: |
| 服务端 | 406 / 406 |
| 规则 | 72 / 72 |
| Web | 288 / 288 |
| Android 标准 | 317，37 个 fresh suites，fail/error/skip/stale 均 0 |
| 独立 JVM | 335，fail/skip 为 0，与标准测试重叠、分别计数 |
| 浏览器原流程 | G1 13、旧流程 19、G2 23、旧官方 SDK 8、G3 受控 17、G3 官方 SDK 17，共 97，范围分别记录 |

G3 合成七站 12 个有效 POI；真实 v5 BIKE 七站得到 16 个有效 POI，6 次请求、实际并发最多 3，5 成功/1 超时，仍明确标记 PARTIAL。实际 MuMu Android 12/高德 SDK 的两页交互、加入/保存、Room 与离线冷恢复、原 V1 恢复已有证据。物理手机/GPS 未执行；Web 官方 SDK 的路线/POI/位置使用受控数据和软件 WebGL。这些范围不能互相替代，也不因 G4 接手而追加为 G3 完成前置条件。

### 1.2 仍然缺少的能力

| 当前源码事实 | 对 G4 的直接影响 |
| --- | --- |
| `server/src/shared/types.ts` 的 WaypointMode 只有 MANUAL；`shared/route-stops.ts` 拒绝其他模式 | 要做三端模式扩展，不能仅增加下拉菜单 |
| `shared/validation.ts`、`planner/receipt.ts`、`order.ts`、`route-selection.ts`、`validator/service.ts` 仍有 MANUAL 字面量 | schema、规划返回值、签名解析、独立校验必须同步，合法 AUTO 不能保存后变 MANUAL |
| SQLite `waypoint_mode` 已是 TEXT，默认 MANUAL，无枚举 CHECK | 本阶段不因枚举扩展新增表或重建库；先验证旧库读取与新值往返 |
| `planner/service.ts::commitSelectionPreference` 只提交 mustVisit/avoidVisit | 推荐采用/撤销必须安全扩展白名单事务，否则画面变化但条件未更新 |
| Android `RouteStops.valid` 直接拒绝非 MANUAL；Web 编辑器标题写死 MANUAL | 保存资格、缓存解码、编辑器及 DTO 都需覆盖三种模式 |
| G3 `AlongRoutePoiGeometry.order` 的 AHEAD 容许已过 30m 并夹成 0 | 不能直接用 `aheadMeters <= 150` 触发提醒；必须重新判断严格前方与直线距离 |
| `LocationFix` 没有 bearing 字段 | 当前蓝点或列表不能证明可靠方向；需要同流位置的有界内存运动判断 |
| 现场页多处调用旧 `TriggerEngine.reset()`，POI controller 随页面关闭 | 新提醒的已提醒集合和六条额度必须由跨页面的独立会话持有 |
| `verify-workspace.mjs` 的自定义临时目录只接受 `askway-g3/verification-*` | 先扩展严格目录规则，不能给它 G4 路径然后假定命令会成功，也不能覆盖 G3 证据 |

## 2. 本阶段边界与完成顺序

G4 保持一个 Goal，内部依次通过两个里程碑：**G4-A 推荐闭环（T1–T4）**，然后 **G4-B 轻提醒（T5–T6）**，最后 T7 集成验收。两条链均须完成，不能只实现其中一条便结束 G4。

G4-A 的用户结果是：选择 AUTO/MIXED → 看到 0–3 条有理由的建议 → 查看调整 → 明确采用 → 可以撤销/移除 → 保存后换端和离线恢复一致。G4-B 的用户结果是：打开现场页并使用已有前台定位后，接近可靠前方 POI 时得到一次轻提示；关闭开关后零提醒。

字号三档、全局间距和卡片层级、全页面深色与大字号综合验收进入 G5。G4 只做本阶段新控件的正常布局和触摸区，不顺带重构地图首帧、整份现场 Fragment 或所有布局。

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

## 5. 分步实施与文件责任

### T0：冻结 G3 接手状态与安全执行入口

**读取/修改：** 本指南、G3 最终 summary/source-delta；`dev/scripts/verify-workspace.mjs`；`dev/scripts/build-android-workspace.ps1`；`android/scripts/run-pure-jvm-tests.ps1`。

**新增证据：** `dev/docs/waypoint-reminders-2026-11-09/{contract.md,progress.md,baseline,verification,delivery}`，恢复原件位于工作区 `.agent_tmp/askway-g4/before/`。按实际需改文件完整保存原字节，标明原不存在的新路径，不从 HEAD 提取 pre-G4。

- [ ] 重新检查分支、HEAD、已跟踪/未跟踪变化和 G3 清单，记录与本次核查的差异；当前用户变化优先保留。
- [ ] 修正验证脚本临时目录白名单为严格 `askway-g[34]/verification-[a-z0-9-]+`，保留 workspace containment、realpath、symlink/junction 与删除前检查。只清自己本次新建临时子目录，不能清 before、历史回退/被拒删目录。证据目录也验证在工程下且不经外链。
- [ ] 用独立路径测试允许 G3/G4 的新 verification 名称，拒绝 `..`、根目录、before、恢复目录、链接/junction；不真实递归删除已有资料来证明拒绝。
- [ ] 阅读构建/JVM 脚本，确认现有 Node22/JDK/SDK/离线依赖可用；不运行安装器、npx 下载或默认 Gradle wrapper 联网补依赖。
- [ ] 新执行基线并记录 exit/count/fresh XML；写 G4 contract，固定第 3–4 节决策和 A2/A3/A6 范围。

当前自定义验证目录修正前，以下 G4 验证命令不可执行。修改后在 Git 根使用现有 Node22 可执行文件运行（先用 `node --version` 验证主版本 22，若不是则只读定位已有 Node22）：

```powershell
$env:ASKWAY_VERIFICATION_TMP = '.agent_tmp/askway-g4/verification-baseline-001'
$env:ASKWAY_EVIDENCE_DIR = 'docs/waypoint-reminders-2026-11-09/baseline/workspace-001'
node dev/scripts/verify-workspace.mjs
& dev/scripts/build-android-workspace.ps1 -Task ':app:testDebugUnitTest' -RerunTasks
& dev/askway-android/scripts/run-pure-jvm-tests.ps1 -RunName 'g4-baseline-001'
```

只修改当前进程环境并在运行后恢复；新增直接测试需在导入 DB 前设置工作区 `DB_PATH`。标准测试完成后立即归档本次 XML 与开始/结束时间、tests/failures/errors/skipped/stale，不能由之前 XML 凑数。基线失败先定位，不能拿 G3 归档替代它。

### T1：三端模式契约及旧数据往返

**修改：** server `src/shared/{types.ts,route-stops.ts,validation.ts}`、`modules/{condition/service.ts,planner/order.ts,planner/route-selection.ts,planner/receipt.ts,validator/service.ts}`；web `src/api/types.ts`；android `data/dto/{RouteStopDto.kt,PlanningDto.kt,JourneyDto.kt,TripDto.kt}`、`trip/OwnedSnapshotCodec.kt`（仅必要模式白名单）。

**测试/fixture：** 新增 `dev/fixtures/waypoint-modes.json`；扩展 server `tests/route-stops-{contract,planner,save,migration}.test.mjs`、web `tests/route-stops.cjs`、android `trip/RouteStopContractTest.kt`、`RouteStopCacheRoundtripTest.kt`。

**输出接口：** `WaypointMode = 'MANUAL' | 'AUTO' | 'MIXED'`；RouteStop 字段、stopId 和保存白名单不增加建议元数据。

- [ ] 先补三模式相同锚点/停留往返与未知模式拒绝用例，跑当前代码观察 AUTO/MIXED 失败。
- [ ] 用一个明确模式枚举替换 TS schema 字面量；Kotlin `RouteStops.valid` 使用同一允许值集合。旧缺字段仍 MANUAL，空/未知值不能当合法新模式。
- [ ] 修复 `order`、`rebuildJourney`、`route-selection` 返回模式写死的问题；让 `ValidationContext` 接收模式并独立核对与 Preference 一致。
- [ ] 验证已有 TEXT 列支持三值，不新增 DB/Room 版本仅为枚举；只有发现真实 schema 必需变化才做兼容追加迁移并说明。
- [ ] 执行原 RouteStop 保存/旧库/离线往返测试及新共同 fixture；检查历史零移动段、仅锚点无活动、库外未核验和停留不回退。

fixture 至少包含：省略 mode→MANUAL；显式三种 mode；未知值拒绝；3 个锁定中间点；最多 5 与第 6 个拒绝；库外点；17 分钟停留；旧格式版本读取。禁止仅以搜索不到 MANUAL 字符串作为完成证明。

### T2：自有目录推荐与有界建议会话

**新增：** server `src/modules/planner/waypoint-recommendations.ts`、`waypoint-suggestion-store.ts`、`tests/waypoint-recommendations.test.mjs`、`tests/waypoint-suggestion-api.test.mjs`。

**修改/复用：** `planner/routes.ts`、`planner/service.ts::generateFromPreference`、`planner/candidate.ts`、`planner/waypoint-stages.ts`、`validator/service.ts`、`shared/validation.ts`。

**输入/输出：** 第 3.3 节三个接口；候选只来自自有目录。新增纯函数 `insertSuggestion(stops: RouteStop[], suggestion: WaypointSuggestion): RouteStop[]`，验证相邻 after/before、剩余额度、唯一身份后返回新数组，不修改输入。

- [ ] 先写确定性插入测试：`O,A,B,D + (after=A,before=B,S)` 必须为 `O,A,S,B,D`；不存在/不相邻边界拒绝，原数组不变，5 个途经时拒绝。
- [ ] 写推荐行为测试：0/1/3 条、目录不足、无可行候选、必去优先、用户折返仍保留、排序稳定、统一 deadline、失败返回原因、基准条件零写入。
- [ ] 实现有界粗筛/完整试排/独立 validator，只有能解释的数据才生成理由；主规划不等待推荐，MANUAL 不自动查询。
- [ ] 实现内存集 owner/condition/plan/expiry、同账号单任务、重复 single-flight、取消旧结果；明确无可行建议和基础路线失败的不同文案。
- [ ] 测伪造/跨账号/过期/重启 ID、并发生成后旧返回、最多候选/共同时限；同时发保存证明不被建议任务的全局互斥锁挡住。

### T3：预览、采用、撤销与保存闭环

**修改：** server `planner/{service.ts,routes.ts,receipt.ts}`、`shared/validation.ts`、`condition/service.ts`、`tripplan/service.ts`；现有 `map/along-route-service.ts` 只在确需适配 lineage 时调整。

**新增测试：** `server/tests/waypoint-suggestion-adoption.test.mjs`；扩展 `route-stops-save.test.mjs`、既有 receipt/采用/撤销和 G3 上下文预算测试。

**输出接口：** `/recompute` 读取 `waypointSuggestion`，继续输出原 `RecomputeResult`；`/adopt`/`/undo` 返回正式 Preference、planReceipt、undoToken 和现有沿途上下文。

- [ ] 写“预览零条件写入、采用完整 routeStops/mode 落地、撤销逐字段恢复、已有 must/avoid 修改仍正常”的失败测试。
- [ ] 在 recompute 校验建议集与基准，再构造 nextPreference，完整试排、独立校验，原 proposal 只签通过的结果。
- [ ] 在原事务与 replay 机制内扩展选择字段白名单；同步 origin/destination 投影，保存条件时不接收客户端任意 pref 字段。
- [ ] 覆盖采用响应丢失/重复点击、撤销响应丢失、过期 proposal、跨账号、生成后条件变化、两种修改意图混合，以及停留/必去冲突零提交。
- [ ] 测旧 G3 around 预算已耗尽时建议预览/采用/撤销不会恢复 6 次；新几何使旧 POI 失效，但原路线保持。
- [ ] 验证模式与已接受点经 server JSON→Web→Android DTO→Room/冷恢复逐字段一致；合成建议/POI敏感哨兵不得进入数据库与快照，采用后只有白名单事实进入。

### T4：Web 与 Android 推荐交互

**新增：** web `src/features/plan/waypoint-suggestion-state.ts`、`WaypointSuggestionPanel.tsx`、`tests/waypoint-suggestions.cjs`；android `planning/WaypointSuggestionState.kt`、`WaypointSuggestionDialog.kt`、对应 `planning/WaypointSuggestionStateTest.kt`。

**修改：** web `api/{types.ts,endpoints.ts}`、`state/AppContext.tsx`、`features/plan/PlanPage.tsx`、`features/condition/RouteStopEditor.tsx`、`features/itinerary/PlanComparison.tsx`；android `data/AskWayApi.kt`、DTO、`planning/{PlanningRepository.kt,PlanningState.kt,PlanningFragment.kt,RouteStopEditState.kt}` 及必要规划布局/strings。

**状态接口：** 建议状态独立于当前 itinerary/confirmedPreference；绑定 owner epoch + conditionKey + basePlanKey + 本地 request generation。mode 编辑与 G2 路线点编辑统一提交，不建第二份可漂移条件。

- [ ] 先写状态测试：忽略后迟到响应、快速切模式、切账号/旅行、采用中修改条件、拒绝后原方案、页签返回不自动恢复已忽略列表。
- [ ] 提供“手动 / 自动建议 / 混合”入口与清楚说明；建议卡片显示插入区间、理由、时间增量、估算提示、移除、全部忽略与“查看调整”。
- [ ] 选择一项使用 T3 生成原比较页；采用时禁重复点击并显示进度，成功后以服务端正式结果替换当前方案并使旧建议集失效。
- [ ] 接受后的移除/停留编辑走 G2 流程；未接受列表清理不改主条件/地图/时间轴，不向 localStorage/Room 缓存建议。
- [ ] 实测 Web 桌面和 390px、Android 规划页的三模式/零建议/三建议/忽略/采用/撤销/保存，记录选择前独立预期与实际输出。地图仍使用原实例，无未接受建议图钉残留。

首版不额外绘制所有未接受建议的地图线路；比较页在用户请求预览时才显示候选方案。这能避免“已经经过建议地点”的主路线错觉，又满足原要求的建议可解释/采用/忽略。

### T5：严格前方与轻提醒纯逻辑

**新增：** android `guide/AlongRouteReminderEngine.kt`、`AlongRouteReminderSession.kt`、`AlongRouteReminderMotion.kt`；测试同名 `*Test.kt`。

**修改/复用：** `map/AlongRoutePoiGeometry.kt` 提取可验证的严格投影/方向帮助函数，保持现有 `order()` 返回语义；复用 `AlongRoutePoiState.kt`、`location/LocationFixGate.kt`，不为新提醒改变旧门控/列表宽容度。

**输入/输出：** 第 4 节 `ReminderInput`/`ReminderCandidate`；`evaluate` 返回待展示的一项或 null，`commit` 原子检查去重/冷却/上限并记录，无网络/Android UI/存储依赖。

- [ ] 先写第 4.2 节阈值测试与运动几何测试，在缺实现状态得到失败。
- [ ] 实现两点有界运动、圆周角差、严格前方、真实连续片段约束；正确处理 359°/1°、60° 边界、150m 边界、自交、反向、静止、粗略/过期和跨 gap。
- [ ] 实现每游览同点一次、10 分钟附加冷却、六条上限、换 ID 去重、单帧一条、开关不重置和 display commit 去重。
- [ ] 实现跨页面会话，切版本/上下文只使当前位置和候选失效；账号/服务器隔离，强停不恢复 POI。
- [ ] 将新纯 Kotlin 测试与所需最小无 Android 依赖源码注册到 Gradle 和 `run-pure-jvm-tests.ps1` 的实际列表；分别运行并核对新用例确实计入。

### T6：现场页提醒与“我的”开关

**修改：** android `trip/TripDetailFragment.kt`、`data/AppPrefs.kt`、`account/AccountFragment.kt`、`res/layout/{fragment_trip_detail.xml,fragment_account.xml}`、`res/values/strings.xml` 及对应 night 资源（仅必要新增色彩）。

**新增测试：** `guide/AlongRouteReminderLifecycleTest.kt`；需要主机 UI 适配时新增小型适配器，避免把纯逻辑塞入大 Fragment。

- [ ] 为 settings 即时开关与持久化、隐藏页零提交、原音频忙零抢占、旧回调被 fence 丢弃、旋转/返回不重置建立失败测试。
- [ ] 接入已经存在的 ForegroundLocationController 回调及当前 POI state，无新 watch/start；在同一主线程验证当前页面/view 后展示并 commit。
- [ ] 设置布尔值立即生效；页内轻提示可关闭、可开已有详情，不遮挡站点/地图与主按钮。关闭开关清理可见/待展示提示但保留计数。
- [ ] 处理 onPause/onDestroyView/切版本/过期/账号变化；旧讲解的 reset 不能清新提醒集合。原 Auto/Manual 讲解和执行进度保持。
- [ ] 用受控位置经过真实生产适配器与现场 UI 执行 A6，不只直接调用引擎。debug 注入只进入工作区测试夹具或明确 debug-only 入口，不留生产任意坐标接口。

### T7：集成验收、实际包与可恢复交付

**新增：** `dev/scripts/verify-waypoint-reminders-browser.mjs`（复用现有安全 browser harness）；阶段 `acceptance.md`、`REPORT.md`、`delivery/summary.json`、`delivery/source-delta.json` 与只撤 G4 的回退说明；更新 `dev/README.md` 的实际能力与新验收入口。

- [ ] 按第 6 节逐项新执行 G4 矩阵；浏览器 harness 使用工作区 profile/隔离 DB 和现有运行时，不调用默认用户 profile。
- [ ] 运行全量 server/rules/Web、Android 标准和独立 JVM，新结果不低于 406/72/288/317/335，并保留原断言。新 Web 套件注册到 verify-workspace；Android 两入口分别登记。
- [ ] 原浏览器六组按 13/19/23/8/17/17 的范围执行并记录；新增 G4 组另列。若扩充原组，应保留原断言并解释新的数量，不用新小套件代替 97 个历史范围。
- [ ] 构建新的 G4 debug APK，核对实物 SHA、包名/签名/0.4.2/code7 规则、权限、20 个音频和 2 个 SO、包体变化。新功能不能直接复用旧 FD APK 当交付。
- [ ] 在获准的具体设备/载荷上验证 G4 模式与采用/撤销/保存、真实 App 现场受控移动提醒、关闭零触发、返回/重建不重复；实际 Room/冷读取新三模式与选定事实。UI、生产纯逻辑、真实 SDK、受控移动、物理 GPS 分层记录。
- [ ] G3 SDK/预算/主图与音频非干扰复验；真实高德 A5 的已归档结果保留为基线。若 G4 改动到供应商/过滤/预算行为，追加相关真实核验；不每次换按钮就重复付费外呼来刷记录。
- [ ] 保存执行命令/时刻/退出码/错误与跳过，清单绑定最终源码和实际包。只读演练 G4 回退路径，完整保留当前 G1–G3；不默认执行回退，不 commit/push/merge/release。
- [ ] 自查原需求覆盖、持久化白名单、文档链接、状态字段一致性；完成状态最后写一次，避免复制“active/pending”快照作为最新结论。保留历史失败，但每份报告只有一个明确最新状态入口。

最终命令与 T0 同源，换全新的 `verification-final-001`、独立 evidence 和 JVM RunName；构建用 `& dev/scripts/build-android-workspace.ps1 -Task ':app:assembleDebug'`。最终结果已通过且源码未变，不因文档修改重复所有产品回归；若再改产品，只复测受影响范围和必要集成。

## 6. G4 验收矩阵

| 编号 | 必须观察到的结果 | 原需求/主要任务 |
| --- | --- | --- |
| G4-01 | 三端 MANUAL/AUTO/MIXED 往返；旧缺字段 MANUAL；未知值明确失败；新 mode 保存/离线不回退 | R2/R9，T1 |
| G4-02 | AUTO 返回 0–3 条自有建议，每条理由与真实试排增量可追溯；0 条有原因、无造数 | A2，T2/T4 |
| G4-03 | MIXED 锁定锚点逐项保序，插入只在绑定区间；篡改顺序由独立校验器拒绝 | A3，T2/T3 |
| G4-04 | 用户点+已采用≤5；必去/时间/预算/步行/停留冲突不静默放松、不重复计时 | R2，T2/T3 |
| G4-05 | 查看/忽略/移除未接受建议零条件写；清预览后地图/时间轴/保存没有残留，迟到返回不复活 | A2，T3/T4 |
| G4-06 | 采用/撤销走原 proof/幂等，重复与丢响应恢复同结果；跨账号/条件变化/旧建议被拒绝 | R9，T3 |
| G4-07 | 已采用点与 mode 经保存、换端、Room/冷恢复一致；候选集/理由/提醒/供应商字段不持久化 | A4/A8关联，T1/T3/T7 |
| G4-08 | ≤150m 且角差<60°且严格前方才提醒；粗略/过期/静止/反向/跳点/自交/gap/旧view 零触发 | A6，T5 |
| G4-09 | 同点一次、冷却≥10min、整次六条；换POI id/页面/开关/版本/上下文不补额度 | A6，T5/T6 |
| G4-10 | 关闭总开关立即零触发且设置持久；同帧不连弹；后台/规划页不显示、不新增定位流 | A6/R3，T6 |
| G4-11 | 轻提示可关闭且不遮挡关键内容；旧语音/进度/导航/跟随与地图对象保持 | R4，T6/T7 |
| G4-12 | 建议不阻塞主路线和保存；有界共同截止时间；G3 6/3及context lineage无重置 | R4/A5关联，T2/T3 |
| G4-13 | 新回归≥406/72/288/317/335、原浏览器范围保留、新套件真注册，fresh XML/失败跳过透明 | A8，T7 |
| G4-14 | 新APK实际身份/来源匹配；升级后三端UI及设备受控移动有证据；报告/只撤G4恢复可审查 | 阶段交付，T7 |

A6 本来就是模拟移动验收：可通过获准模拟器中的真实 App、受控前台位置与生产路径完成，不把“物理手机户外 GPS”新增为硬前置。只有单元测试而没有现场 UI 触发证据仍不足以通过 G4-14。真实移动如有条件作为额外观察，按来源明确标注。

旧 G2 物理设备待同步记录保留；它既不由 G4 自动改通过，也不妨碍先完成当前可独立工作的部分。阶段完成必须新矩阵全部满足，不能仅因为额度/时间接近耗尽或剩设备项就标完成。

## 7. 文件系统、设备许可与停止边界

规划本轮只生成本指南、Goal 文本、接手核查，并更新总指南入口。实际执行时，所有工作区内可逆修改与验证按 Goal 推进，不逐项问“是否继续”。

设备安装、ADB 启动/连接、模拟器缓存、宿主浏览器或工具默认 profile 可能写工作区外。G3 的“指定 MuMu + fd955”许可绑定旧载荷，不能推定授权 G4 新 APK 或全局环境操作。**先完成可审查的新 APK/哈希/备份方案与工作区内测试，再就仍必需的具体外部写入询问一次**，列命令、写入路径、原因、预计大小/时间和清理方式；已获当前明确授权的同一操作不重复索取。

无法取得必要许可时不执行依赖动作，完成独立工作并写精确恢复入口；不能用 mock/API/旧包证据替代剩余实际 UI 验收。发现非预期外部写入立即报告，不自行删除。保留之前拒绝清理的目录，不换工具绕过。

进程与端口收尾只处理本次登记的自身对象，运行前后记录 owner/PID；禁止结束用户其他服务。临时文件尽量清理，但恢复原件、未完成验收证据和拒删资料不能当缓存删除。

## 8. G4 完成后的 G5 接手

G4 全部通过后，下一阶段 G5 聚焦 Android 三档字号、可读性/触摸目标、视觉层级和 A1–A8 综合验收。正文 13/14/15sp、次要 11/12/13sp、标题 17/18/20sp、数字 22/24/26sp；系统 fontScale 保持有效，正文≥12sp、触摸区≥48dp。

届时按 G4 新增文件和真实界面重新扫描 XML/themes/Kotlin/Canvas 文本，不沿用最初“9 个布局”作为完整范围。先做 G4 可用性闭环再精修页面；G4 不自动启动 G5，也不将当前阶段的通过写成整轮三端升级完成。
