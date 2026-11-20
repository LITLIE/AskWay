# Android Planning SDK 合法续验入口独立审查

本报告只读审查当前源码、原 G3 计划和既有测试断言，未操作设备、读取业务数据库、触发接口、构建或运行测试，未修改产品、测试及主验收文档。没有发现新的可操作 P1/P2。Planning 的合法新入口是现有“重新生成路线”；现场保存版本的显式在线刷新没有更新 Planning 当前计划/上下文的现有 UI 桥接入口。同内容保存命中既有版本时，不能据此宣称新 generation 的预算已传递到该版本。

此次结论仅提供正常用户操作的续验入口。原实际 Add 流程一次 field、confirm、generate、save(created V2) 及该生成窗口过期的记录继续保留。此次新验收不能倒填原窗口，也不能修改既定五点、坐标或停留 17 分钟来强制创建新版本。现有 Web/Tour 成功范围与 Planning 待补范围仍分开。

## 可达源码入口

| 可达路径 | 源码依据 | 实际作用与边界 |
| --- | --- | --- |
| Planning “重新生成路线” | `PlanningFragment.kt:131`、`:360`；`PlanningRepository.kt:187–214` | 正常 `generate()` 先读取现有条件，只有非 CONFIRMED 才调用 confirm；明确调用主生成，成功后设新的 plan 和 alongRouteContext，清除旧 saved 状态。不会为获取新版本自动编辑任何条件。 |
| Planning 渲染当前 POI | `PlanningFragment.kt:375`、`:578–590` | 只消费 repository 当前 context 与当前 display legs，owner 为当前 session；bind 的 view 身份同时包含 context/revision/geometry。未生成或失效时局部不可用。 |
| Planning 几何补拉 | `PlanningRepository.kt:15–18`；`PlanningFragment.kt:775–797` | 仅当前 plan/repairGeneration 和受保护的合法几何更新可发布更新引用，不能用别的历史版本、候选或 Tour 响应替换它。 |
| Planning 正常 Save | `PlanningRepository.kt:271–316` | 携带当前原 planReceipt 与 latestVersionNo 保存；SAVED 更新 saved/版本基准，保留当前 plan。此方法没有将 Save 响应中的沿途引用写入 PlanningRepository.alongRouteContext。 |
| 查看保存行程/返回规划页 | `PlanningFragment.kt:125–126`；`MainActivity.kt:48–88` | 根页使用 hide/show 保留现有 fragment；详情独立加入 back stack，返回可恢复 Planning。此导航不等于保存版本映射为当前 Planning plan，也不创建上下文。 |
| Tour “刷新在线参考” | `TripDetailFragment.kt:520`、`:915–989` | 使用当前保存版本、当前 view/session 和一份 server-issued operation intent，刷新后完整发布当前 Tour selection。它没有引用或修改 PlanningRepository。 |

表中行号区间用于说明相关方法；可点击源码定位以当前实际文件为准。完整受审来源与 start/end SHA 见同名 source-audit JSON。哈希边界采集在源码读取后、报告组成前后，不伪称是更早的 APK/SQL 冻结事件。

## created=false 的预算行为

原计划 132–144 行将未保存上下文关联“实际生成事件”，将保存版本上下文关联该版本的显式在线刷新，并要求同一上下文的重绘、两页打开、分类、重试共享累计预算。新一轮明确重新生成才产生新的生成预算，绑定缺失或过期只能局部降级，不能收到旧 ID 就重建满额。

当前 `/generate` 路由在原签名结果取得后创建新的生成引用（`planner/routes.ts:37–38`）。正常 Save 同内容时，`tripplan/service.ts:413–432` 根据原用户条件、访问身份及模式计算幂等结果，返回 `created:false` 和既有版本；原存储行不会为验收被复制为新版本。

`tripplan/routes.ts:71–72` 调用 `registerVersion` 时实际传入该 created 值。`along-route-service.ts:84–88` 的结果如下：

- 已有 version alias 且其 context 仍 live：返回原 alias 的预算，即使本次提交了新的 generation receipt。
- 已有 alias 但 context 已过期：返回缺失，不转绑定本次新 generation。
- 没有 alias 且 created=false：返回缺失，不注册新的生成预算。
- 只有真正新建版本、有效且已经原 Save 校验的 receipt，才有原生成预算的注册路径。

这个行为保留旧版本不退款的边界。现有测试 `along-route-pois.test.mjs:126–135` 明确覆盖“新的 generation + 同内容 Save 仍使用既有预算”及“过期/legacy 幂等 Save 不注册新预算”，`route-stops-save.test.mjs:26–28` 覆盖相同用户选择的新 proof 仍幂等。本报告只读这些现有断言，未重跑或把它们当成新的设备通过记录。

因此，在当前条件保持不变的本次续验里，正常新 Generate 可以得到 Planning 的新 context；随后若 Save 返回 created=false，它不能保证 Tour 与 Planning 使用同一 context。再从 Tour 明确刷新得到的是保存版本的一次独立合法 event，不能把两个各自合法的预算合并成原生成的同一预算。即使两端显示相同五点或类似几何，也不能据此推断 context 相同。

## 最少正常 UI 续验流程

1. 正常返回当前 Planning 根页，确认仍是当前 Four 的五个已确认用户事实，保留新增点的 17 分钟，不改条件或旅行身份。先准备好受许可的实际 SDK 观测窗口，再明确点击一次“重新生成路线”。这是完整主路线生成操作和独立验收 event，不伪装为 POI 刷新，不后台重生成。若条件仍 CONFIRMED，不应将原先的 confirm1 倒记为本次新 confirm。
2. 在新的实际 context 仍有效时先完成 Planning 的全部 SDK 断言：基线 map/锚点/Polyline 身份，四类开关分别关闭/恢复，列表到独立 POI 标记互选，低缩放实际至少两个成员的聚合，以及两个不同成员的选择、详情关闭/恢复。使用正常地图手势或明确相机操作建立聚合状态，单成员点击或过期前“曾有六点”不能替代这组完成证据。每个 POI 操作记录对象/fit/path 差值，明确的用户 fit/手势另列，不混作 POI 导致的 fit。
3. 正常保存该次路线，接受并记录真实 created 返回值。若 created=false，保留既有 V2，不强制改条件制造 V3。可通过原 UI 查看该真实版本；其普通打开和上下文缺失应如实记录。若本轮只需补缺的 Planning SDK 断言，完成第 2 步后已有独立 Planning 范围，不能因相邻 Tour 先前通过而遗漏 Planning 的实际成员证据。
4. 若仍需当前 Four 的 Tour SDK 断言，正常进入该版本并明确点击一次现有“刷新在线参考”，在该保存版本 event 的 live 窗口完成 Tour 的同样断言。它和第 1 步的 generation 必须分 scope 记账。回到仍 live 的 Planning 时，复开应使用其生成预算/缓存；不能将 Tour 新引用赋给 Planning 或延长旧引用 TTL。

上述流程是当前 UI 中无需改条件、源或包的完整页面续验路径。是否实际有四类可见结果和至少两个聚合成员，必须由每页当前真实 pool 和 SDK 投影证明；本报告不预测结果数，也不以多次生成/刷新挑选一个更有利的数据集。新生成的正确原因、明确用户操作、当前结果和不足原因都保留。

原 G3-09 要求三处页面的实际图层、列表、详情、分类、聚合及对象稳定；它没有要求三处都在一个统一 TTL 窗口完成，不能额外添加这个门槛。现有 Web 的实际独立范围、现有 Tour Seven 实际范围和新 Planning 范围可以逐页映射原断言。另一方面，同上下文预算共享要求仍须对应真实同一 context 的请求证据，不得用上述两个独立 event 的计数替代。原生成后 created=true 的 Save 注册链路事实继续作为其本身范围，错过的 SDK 展示窗口仍标未采齐；本报告不将 created=false 的新续验改称该链路重现。

## 当前仍未证明的范围

当前 Planned six-POI 截图、两个页面使用相同 RouteMapHost 源码，均不足以把 Planning 标为 fullPassed。必须补齐该页四类、实际多成员、不同成员选择与对象/fit 稳定的运行时元数据。原 A5 Seven 的真实预算/过滤阈值、FD Tour Seven 与 Four 各自数据范围不变，不能将新 Four pool 换算成原 A5 实际结果。

本报告没有提出后台轮询、自动定位、重新登录、复活旧 context、复制 Room、私有指针修改、延长 TTL、强制版本号或新 APK。当前普通 UI 续验已在 Root 传达的继续验收授权内；任何新的 APK、设备文件或工作区外工件仍由 Root 复核具体许可范围。Room/production codec/cold restore 和原 V1 正常 UI 恢复仍是独立 case，不由本流程替代。Goal 未完成。
