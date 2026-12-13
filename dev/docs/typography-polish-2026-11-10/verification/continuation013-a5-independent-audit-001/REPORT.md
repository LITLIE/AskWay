# 候选 012 七站 A5 独立证据审计

审计结论：当前已存证据能关闭“同七站受控数据在 012 实际 UI/SDK 中达到至少 8 点”的数量与可见名称/分类/路线顺序局部项，不能关闭完整 A5。独立文件绑定/原帧对照为 **23 项、0 失败**；`fullA5Accepted=false`。源文件读前读后 240 份 SHA 保持，191 个当前 APK 输入及两份实际 APK 均匹配候选 012 SHA `3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`。六张实际原始 PNG 已逐图查看。没有执行 ADB、JDI、浏览器、设备操作、HTTP、数据库读写或产品测试。

证据汇总在 [result.json](result.json)，完整来源和本次读前/读后摘要在 [sources.json](sources.json)。这里的审计通过表示已存证据的限定结论成立，不是全部 A5 通过。

## 已证范围

| 结论 | 原始来源与可核事实 | 范围 |
| --- | --- | --- |
| 同 012 包与输入保持 | `input-height-candidate-012-inspection-001`、`candidate-012-install-resume-001`、两份 APK 实际字节、191 个当前构建输入 | 主机当前字节与已存安装记录绑定；没有重新安装或当前设备查询 |
| 不需为本次视觉重复外呼 | G4 `baseline/source-audit-001/audit.json` 四项明确预期 SHA 与当前 `along-route-service.ts / amap.ts / poi-geometry.ts / provider.ts` 一致 | 供应商、几何、过滤、预算逻辑保持旧真实成果；按 G5 指南第 201 行允许新包用同受控七站复验。旧 G3 实际 16 点仅作历史，无新供应商实测声明 |
| 七站用户事实保持 | `backend-live-007/seven-ready.json` 的事实 SHA 等于当前原 fixture 七站白名单 JSON；正常生产保存/读取 `stopFactsExact=true`、活动 0、供应商元数据不进入版本 | 已存生产校验记录与期望绑定；本审计不把哈希快照伪装成逐字段设备读取 |
| 12 个可见名称、分类和路线序 | `seven012-poi-scroll-001..005` 原 PNG / UiSafe | 合并显示 `合成沿途seven-1 … seven-12`，顺序一致；景点/公园/购物/餐饮各 3，列表均“距道路 50 米”；个别滚动边界行只计其可见片段 |
| SDK 图层数量和一次真实选择 | `state012-seven-sdk-detail-001/state.json / run.json` | 实际 7 个 station SDK Marker 与 7 个 scene handle 对应，12 个不同 POI SDK 对象、6 条 Polyline；selectedPoi 哈希非 null 且是当前 POI 哈希 map 成员。未捕获 Marker 的明文 name/coord 或 Polyline geometry |
| 详情保留供应商不确定性 | `seven012-flow004-detail-002` 原 PNG / UiSafe | 标题 `合成沿途seven-12`，餐饮/50 米，“高德 · 地点资料待核实”，“覆盖不完整，不代表沿线全部商家”，“采样数量受限”可见；未编造评分或说明 |
| 三窗口资源字号与无省略 | `views-seven012-flow004-detail-002` 实 View / run | 三窗口都是实际 API32/display6/LARGE/fontScale2.0/深色；已显示文字实际 px 等于资源 px，ellipsis=0。这不代表未显示尾部已经可达 |
| 配额与显式刷新范围 | `backend-live-007/counts.json / incoming-http.json` | around24、4 contexts、各≤6、实际 max3/active0、external0；两次到期后刷新有成功的 `along-route-refresh-intent` HTTP 事件，不能归因字号重建预算 |
| 原失败未删除 | `seven012-ui-flow-004/result.json` | 原自动滚动漏掉前项的 `passed=false / fullA5Accepted=false` 保留；后来五个精确滚动原帧补充可见名称，未篡改旧失败 |

当前受控 `poiAround` 返回当前 fixture 的 `sevenStop.candidates` 并以到采样点 300 米过滤；它没有请求真实供应商。实际 SDK 与实际 Android 控件是真实设备证据，路线和地点 I/O 是已声明合成受控数据。

## 仍缺字段与实际动作

1. **实际负例过滤未执行。** 原 `sevenStop.candidates` 只有 12 个合法、唯一、距走廊 50 米的点。得到 12 个结果证明保留合法输入，不证明非法类别、>100 米、同名/30 米重复或用户锚点被实际排除。现有主机产品测试的注册数量不补这一缺口。
2. **实际公共 POI 字段与 SDK ID 关联缺失。** 已存 `poiMarkers` 的键和 `selectedPoiHash` 是实际会话不透明 ID 的字符串 fingerprint；fixture 的 `synthetic-session-N` 是示例 ID。生产 ID 还使用随机 context salt，当前没有可比预期。不能将 12 个哈希直接解释为某 12 个 fixture ID。须从真实已响应结果/实际客户端内存取合成数据的必要公共字段，建立当次 `id→name/typecode/category/coord/positions/coverage→SDK key` 关联；未知仍保留未知。
3. **详情尾段和动作未目视。** 详情原图尾部只显示“未定位，按路线起点”；“顺序显示”以及“导航到这里”“加入途经点草稿”在滚动视区以下。UiSafe 全文本不能代替滚动后的实际原帧。`views.json` 同样显示两动作 visibleWidth/Height=0。
4. **12 点实际分类互选与字号保持缺失。** 五帧是当前勾选集合，不含类别开关前后与已填充同一会话字号切换前后的 route/map/camera/选择/预算比较。旧四站状态检查保持独立。
5. **300 米实际采样与返回清单缺失。** 后端源码和 counters 已证 radius300 规则及调用次数/并发，但没有保存这批实际 sampled point 与原始受控候选返回列表。只凭数学预测不能声称某反例确实到了过滤器或在供应商半径阶段被挡。

缺口在 `result.json.missing` 分列；没有为了覆盖这些缺口扩大物理 GPS、API34+、instrumentation 或真实 IME 范围。

## 供根完成当前 A6 后使用的最小负例提案

[proposed-seven-negative-fixture.json](proposed-seven-negative-fixture.json) 是 **PROPOSED_ONLY_NOT_LOADED**。原七站 journey、12 个合法 candidates 和 12 个 expected items 结构完整保留，不改现行 fixture、后端、账号、Room、DB 或设备。新添 8 个合成候选只对应原 G3 已有规则：7 个应用过滤负例，加 1 个供应商采样圆外反例。预期实际保留仍为原 12，四类各 3、全名/顺序/coord/stay/source/verified 不变，未知评分/说明保持缺失。

| 原始候选 ID | 独立合成位置/距离 | 预期与原规则 |
| --- | --- | --- |
| `g5-a5-negative-category` | 沿线 250m、北偏 70m；离所有合法点与用户锚点 >30m | `010000` 非四类，按 categoryForType 排除；不依赖去重 |
| `g5-a5-negative-corridor-100p1` | 沿线 100m、北偏 100.1m；仍在 300m 查询圆内 | 原 `cases.boundary` 的 >100m 走廊规则排除 |
| `g5-a5-negative-same-name` | 沿线 2200m、北偏 50m；离所有原合法点 >30m | 标准化为 `合成沿途seven-1`；保留靠前原点，排除远处同名，原 `cases.dedup` |
| `g5-a5-negative-near-20m` | 沿线 200m、北偏 50m；与原 seven-2 相隔约 20m | 异名近邻，按 30m 稳定去重排除 |
| `g5-a5-negative-origin-anchor` | 原起点完全同坐标、不同名 | 用户 ORIGIN 锚点排除，原 `cases.anchors` |
| `g5-a5-negative-waypoint-anchor` | 原第 2 站完全同坐标、不同名 | 用户 WAYPOINT 锚点排除 |
| `g5-a5-negative-destination-anchor` | 原终点完全同坐标、不同名 | 用户 DESTINATION 锚点排除 |
| `g5-a5-negative-sample-radius` | 沿线 1100m、北偏 50m；距六个预测采样点最小约 502m | 走廊内合法位置但在所有 300m 实际采样圆外；应在受控供应商返回前排除，覆盖继续不完整。这项必须先核对实际采样清单，否则不计 |

原六段直线的独立算术预测为六次采样各返回 6/3/2/3/2/3 个受控原始候选，不超过原每次 page_size10 或60原始条上限，全部原12及7个应用负例能到达后端过滤器；供应商圆外那1个不返回。9 个夹具算术检查通过，仅说明提案内部一致，**不是产品或设备实测**。`predictedSampling.actual=false` 强制保留。

根在结束当前 A6 同账号旅程后，可以将以下动作合在一批新的明确生成/context 中：

1. 将提案作为新的受控测试输入，保持同七站事实；封存提案 SHA。使用正常规划/保存/打开流程建立当次合法 context，不复活旧 context，不通过字号/渲染重置预算。实际记录六个 sample 的合成坐标、每次返回 raw ID 清单及最终必要公共 POI 字段，才能辨认“未返回”和“实际过滤”。
2. 正常打开当次七站与沿途列表；全量公共结果独立对照原 retained set。类别关闭一个后应为 9 点、恢复为 12；正常点选一个可见 POI，核对当次选择和实际 SDK ID关联。保留前后主路线/锚点/MapView/Camera identity 与 around counter，分类和点选新增外呼应为0。
3. 正常滚动所选详情至尾部，取得“顺序显示”与导航/加入入口完整原帧、实 View 和正常关闭证据。缺少 rating/summary 的原合成输入应保持缺失，不补0；无需为它制造供应商评分。
4. 用已获准字号流程补一次当前12点填充状态的档位切换与同值状态比较；范围须包含当前/隐藏 map、选择、相机、路线/预算/提醒会话保留及无新增外呼。不能把单张 hash-only 快照作为完整前后状态事实。

这些是补当前 A5 最短链所需动作，不是要求重跑全部主机套件、重复刷新真实供应商或提前结束 Goal。应由根在 A6 完成后顺序安排；本代理没有切换任何运行数据。
