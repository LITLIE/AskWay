# AskWay 三端升级下一步规划指南（Implementation Plan）

> **整轮完成与后续规划（2026-11-20）：** G5已按用户“直接标记G5完成即可”的明确指示关闭，G1–G5整轮升级完成；019三批人工补验通过，未执行定量/物理设备范围保留。Git交接已提交至`cfb0f8e`（此前`ae32599`保存G1–G5），本轮规划前工作树干净。本轮重新核对195个G5清单文件、193个019构建输入及019/accepted实际SHA，均匹配。最新11/20归档回归431/72/342/483/504，计数来自归档、本轮未重跑。用户本次要求继续规划，新增推荐[G6可复现交付与受控演示指南](2026-11-20-askway-g6-plan.md)、[G6 Goal全文](2026-11-20-askway-goal-stage6.md)、[设计](../specs/2026-11-20-askway-g6-design.md)与[接手核查](2026-11-20-askway-g6-readiness.json)。G6服务课程演示与团队接续，不重新开启G5、不重复已完成Git交接；下方G1–G5建议与旧状态均属历史。

> **G5 规划更新（2026-11-10）：** G4 最终 Goal 已 complete；本轮只读复核185个交付清单文件、172个APK构建输入与实际e34b包全部匹配。新回归地板431/72/335/414/432，原browser97加G4的37分别保留，均为归档结果、本轮未重跑。下一步使用 [G5字号、视觉与综合交付指南](2026-11-10-askway-g5-plan.md) 和 [第五阶段Goal文本](2026-11-10-askway-goal-stage5.md)，细节见 [G5接手核查](2026-11-10-askway-g5-readiness.json)。这是既定升级最后一阶段；下方G1–G4旧启动建议保留为历史。

> **G4 规划更新（2026-11-09）：** G3 最终结构化归档已记录 Goal 完成；本轮只读复核 88 个清单文件、16 个受保护文件、9 个包绑定源码与实际 FD APK 哈希全部匹配。新回归地板为 406/72/288/317/335，计数来自归档、本轮未重跑。下一步使用 [G4 推荐编排与前台轻提醒指南](2026-11-09-askway-g4-plan.md) 与 [第四阶段 Goal 文本](2026-11-09-askway-goal-stage4.md)，核查细节见 [接手审计](2026-11-09-askway-g4-readiness.json)。字号与全局视觉仍留 G5；下方各阶段旧启动建议保留为历史。

> **G3规划更新（2026-11-06）：** 用户已告知G2完成；当前G2清单80个变更文件及16个受保护文件哈希全部匹配，新回归地板为353/72/231/225/243。仓库设备验收仍有待同步标记，保留其证据边界。下一步使用 [G3沿途POI实施指南](2026-11-06-askway-g3-plan.md) 与 [第三阶段Goal文本](2026-11-06-askway-goal-stage3.md)。下方G1/G2启动建议与旧核查保留为历史。

> **2026-11-06 进展更新：** G0/G1 已有完整阶段自动化报告，归档的69个文件哈希与当前工作区全部匹配；成果尚未提交，HEAD仍为fa29d3f。后续回归地板为337/72/166/173/188，真实手机与Room磁盘验收由G2补齐。下一步使用 [G2详细实施指南](2026-11-06-askway-g2-plan.md) 与 [第二阶段Goal文本](2026-11-06-askway-goal-stage2.md)。以下2026-11-05核查保留为历史基线，不代表G1仍未实现。

> **For agentic workers:** 使用 `superpowers:executing-plans` 在当前任务逐项执行，以复选框追踪进度；本指南不要求开启并行子代理。用户本轮只要求规划，尚未启动实施 Goal。

**Goal:** 在已交付的 AskWay 0.4.2 上，逐步实现自由选点、手动/自动/混合途经点编排、前台定位与沿途导览、可调字号，并保持保存、离线执行和既有路线能力可靠。

**Architecture:** 以用户确认的 RouteStop 锚点序列为输入，在相邻锚点之间编排库内游览活动；复用现有路线查询、独立校验、比较/采用/撤销和保存凭证链路。沿途 POI 是独立的内存信息层，定位只在前台运行，持久化只接收明确的用户选择及既有自有资料。

**Tech Stack:** Node.js 22、TypeScript、Express、SQLite；React 18、Vite、MUI；Android Kotlin/XML、Room、现有高德地图 SDK；JDK 21、Gradle 8.5、AGP 8.3.2、SDK 34/minSdk 24。

**Spec:** [用户原始提示词](2026-11-05-askway-upgrade-original.md)。本指南第 3 节明确列出补充定义和建议调整，不覆盖或伪装原始要求。

## 1. 结论与使用方法

**下一步优先打通“有坐标的点 → 固定途经顺序 → 生成 → 保存 → 重新读取/离线恢复”。** 当前障碍跨越三端契约、校验与持久化；先增加地图按钮无法证明这个流程可靠。

推荐分阶段设 Goal：先使用 [第一阶段 Goal 文本](2026-11-05-askway-goal-stage1.md)，完成 G0/G1 后再推进 G2–G5。若希望一次设置全部任务，使用 [全量升级 Goal 文本](2026-11-05-askway-goal-full.md)，按相同阶段顺序推进。

两份 Goal 文本都引用本指南，无需每次重新粘贴全部原始提示词。未来启动时重新检查实际分支、提交、工作区变更和依赖，不把本次静态核查当作未来状态。

## 2. 当前真实进展：2026-11-05 静态核查

### 2.1 基线与证据范围

- 工作区根：`D:\AAA大三上\软件工程`。
- Git 根：`D:\AAA大三上\软件工程\问途立项`；工程目录：其下 `dev`。从工作区根直接执行 Git 命令会报“不是 Git 仓库”。
- 分支：`feat/mobile-ui-0.4.1`；HEAD：`fa29d3f`，提交标题 `feat: upgrade AskWay road routes across server web and Android`。与原提示词一致。
- 本次检查时，已跟踪文件没有未提交差异；存在原有未跟踪文档、市场评估目录及 review-package 文件，不能清理或覆盖。本轮规划文件是另外新增的文档。
- Android 源码版本为 `0.4.2` / versionCode `7`；server/web package.json 显示 `0.4.0`。两者是现有状态，不因文案不同擅自统一版本。
- 本轮只读取代码、脚本与历史结果，没有重新运行构建、单测、真实高德接口或真机操作。

历史证据：

| 项目 | 已归档结果 | 可证明的范围 |
|---|---|---|
| 服务端/规则/Web | 273 / 72 / 120，通过 | 2026-11-03 提交前回归；Web 为 50+35+8+27 |
| Android 标准/JVM | 149 / 164，通过 | 两组有重合，不能相加为独立覆盖数 |
| 真机 | 2026-11-03 用户确认通过 | Redmi Note 10 Pro / Android 15 / 0.4.2；生成、看路线、切方案、段详情、返回 |
| 新目标 A1–A7 | 尚无此次升级的通过证据 | 旧真机记录不覆盖自由选点、排序、字号、沿途 POI 和提醒 |

原始结果入口：`dev/docs/route-upgrade-2026-10-31/REPORT.md`、`pre-commit-2026-11-03/summary.json`、`android/A7-device-verification.md`。这些相对路径均以 Git 根为基准。

### 2.2 能力核查

| 能力 | 当前事实 | 下一步处理 |
|---|---|---|
| 五种交通方式、质量分级、候选、步骤、补拉 | 已实现并有归档回归 | 复用并守住回归，不重新造一套路线系统 |
| RouteStop、waypointMode、stageIndex | 三端生产代码未找到相应结构 | 先建立兼容契约与共同测试数据 |
| 起终点解析 | `resolveRoutePoint` 已支持库内匹配和在线地理编码 | 保留；新选择以显式坐标为准，重新打开不能重查后静默替换坐标 |
| 库外点保存 | Android 界面、状态和服务端保存均有限制 | 必须同时修改，且保留 proof/幂等/归属保护 |
| 路线校验 | 假定每个活动对应一条入段，并有一条末段 | 改为按完整访问顺序校验，增加锚点和停留事件 |
| Android 地图 | 规划页/现场页共用 RouteMapHost；支持当前位置标记 | 扩展选点、精度圈、跟随/回中；不要另建平行地图宿主 |
| 实时定位 | 现场页已有前台定位、单次 WGS84→GCJ02 转换、质量门控 | 提取复用给规划页；沿用可见性生命周期 |
| 关键词 POI | `/api/map/poi`、高德文本搜索和进程内 LRU 已存在 | 原提示词“无缓存策略”不适用于全部 POI；缺的是沿途检索/覆盖/配额策略 |
| 沿途 POI、前方列表、轻提醒 | 未实现 | 在路线生成后独立加载，不能拖住或破坏主路线 |
| 字号 | 无 dimens.xml；8 个布局含硬编码 textSize，主题和 Kotlin 还有字号 | 按全量扫描治理，不以“改完 9 个布局”作为完成标准 |

### 2.3 需要优先处理的代码事实

以下位置均为本次核查时的行号，实施时按符号重新定位。

1. `dev/askway-android/app/src/main/java/com/askway/app/planning/PlanningFragment.kt:351`：库外起终点提示；`:484` 为库内单选入口。
2. 同目录 `PlanningState.kt:30`：`canSave` 还要求起终点有 attractionId；只删界面提示仍不能保存。
3. `dev/askway-server/src/modules/tripplan/service.ts:169`：保存时用 LocalMapProvider 重建起终点，库外点仍被拒绝。
4. `dev/askway-server/src/modules/validator/service.ts:42`：`legs.length === activities.length + 1`；后面还按活动下标关联交通段和时间。
5. `dev/askway-server/src/modules/tripplan/service.ts:149`：`preferenceFingerprint` 对数组统一排序。途经点是有序数据，新增字段时必须采用字段语义明确的规范化，不能继续对它无差别排序。
6. `dev/askway-server/src/modules/planner/receipt.ts:26`：方案 schema 要求非空景点活动，且保存凭证覆盖的点/方案字段需要同步扩展。
7. `dev/askway-server/src/db/schema.sql:130`：TRIP_ACTIVITY 的 attraction_id 关联景点库；不得为库外途经点制造假景点记录来绕过外键。
8. `dev/askway-web/src/features/map/types.ts:114`：缺少 attractionId 的点会退回同一 `journey-destination` 标识；多库外点需稳定独立 stopId，避免标记相互覆盖。
9. `dev/askway-android/app/src/main/java/com/askway/app/trip/OwnedSnapshotCodec.kt`：当前用明确白名单排除路线几何，扩展时不能直接把完整 DTO 序列化进去。

## 3. 实施前应固定的口径

下列是本指南建议采用的解释/修订。设置引用本指南的 Goal 后按其推进；若与之后的人类指令冲突，以之后的指令为准。不能通过悄悄降低验收标准处理冲突。

### 3.1 契约、兼容与保存

- 采用新增 `Preference.routeStops`、`Journey.routeStops`，保留原 `origin`/`destination` 兼容字段。新字段与旧字段冲突时，拒绝该次新协议更新并说明；禁止两套状态各自漂移。
- RouteStop 表示用户设置的起点/途经点/终点。已有库内游览活动仍是活动节点，不把所有活动改标为 WAYPOINT。TripLeg 用 stopId 引用相应锚点，并保留原 from/to 坐标投影；详细字段在 G1 契约中固定。
- `n` 个途经点产生 `n+1` 个**锚点区间**，区间内可能有多个活动和多条 TripLeg。`stageIndex` 建议从 0 开始，`leg.seq` 继续保持现有从 1 开始的连续序号。
- 默认途经只经过，`stayMinutes=0`；停留大于 0 时产生用户停留事件、计入时间和日终约束。自定义停留用独立节点/白名单快照承载，不伪造 attractionId 或写入景点目录。
- **建议补充支持“只有起终点/途经点、没有库内景点活动”的合法路线。** 这是自由设点需要覆盖的边界，当前 receipt/摘要的非空活动假设需一并审查；费用未知仍标未知，不凭空补景点满足 schema。
- 旧请求不携带新字段时走原有兼容语义；旧行程中已经保存的坐标与自有身份原样保留。对于只有原始字符串、无可信坐标/身份的旧数据，新界面显示 USER_TEXT/未核验，先解析并让用户确认；未解析文本是草稿，不能伪造 `(0,0)` 来满足 RouteStop.coord。
- 新协议起终点按原提示词不得同址。旧数据的历史回读不能因新校验规则损坏；历史零移动交通段也必须继续支持。重复中间点先提示，用户选择去重后才修改顺序；同址但有不同明确停留语义时不能自动删除。
- 用户锚点和已接受推荐合计不超过 5 个途经点。推荐卡片不占已选额度；采用时再次校验剩余额度。
- RouteStop 的“未核验”不等于账号未确认；用户确认选点不能把地点真实性改成 VERIFIED。库内资料的事实核验沿用原有字段，库外点始终 `verified=false`。
- **建议澄清持久化白名单：** 原提示词“只保存 name+coord+source+role”应解释为只保留用户选择事实，并允许应用生成的 stopId、固定 system、用户填写的 stayMinutes/note、库内真实 attractionId 和未核验标记；否则稳定身份和停留无法恢复。禁止供应商 POI ID、地址、电话、评分、图片、tag、原响应、路线几何进入业务库/快照/日志/Git。只有用户明确选中的名称和坐标可转成用户事实。
- 沿途 POI 的“加入行程”默认进入“添加途经点”确认流程，可填停留；库内地点另可设为必去。库外 POI 不通过假景点记录加入必去清单。
- 新字段进入条件绑定、比较、采用、撤销、保存幂等指纹。保持原加签、权限、有效期、响应丢失重试、版本增长规则；不是通过关闭 proof 或改成无凭证保存来支持新模型。

### 3.2 自动建议与三端范围

- 建议使用独立建议集合，包含会话 suggestionId、RouteStop 投影、理由、关联锚点区间和预计增量时间；是否接受由用户显式操作决定。
- MANUAL：用户锚点顺序不可变，只允许区间内安排景点。AUTO：返回 0–3 个可解释建议，可展示路线预览，未接受前不写确认条件。MIXED：锁定锚点顺序不变，建议插在区间内。
- 忽略全部/移除建议同时清理建议预览；采用后移除走现有条件失效或比较/采用链路，重新生成无残留建议的路线。不能只隐藏卡片。
- 必去景点优先于自动建议，但必去活动不能跨过锁定锚点造成顺序被改写。不可行时明确指出约束冲突，不偷换顺序。
- 三端契约、保存读取、途经顺序和 POI 展示都在范围内。Android 是现场体验主要验收端；Web 也应具备设点、排序和模式入口，避免只能显示 Android 编辑结果。
- 实时定位的 Android 双页为硬验收；Web 规划页提供浏览器许可下的当前位置入口与回中。浏览器定位受安全上下文限制，非安全来源提示限制并保留手动选点；WGS84 只转换一次。Web 不新增现场导航页面。
- R5 三档字号是 Android 硬目标；Web 本轮负责新增界面的层级、对比度和浏览器缩放，不额外扩展独立帐号级字号同步。

### 3.3 POI 采样、预算与验收

- 400 米间隔、每 leg 最多 8 点、全路线最多 24 点，是**候选采样点上限**。随后用覆盖优先的确定性规则选最多 6 个实际查询点，尽量分布到全路线；每个点把类别合并成一次 around 请求。不能执行 24 次再声称预算是 6 次。
- 一次生成的沿途检索会话最多 6 次外部 around 请求，最多 3 个实际在途请求；重试也计数。刷新组件、切换类别、重复打开不能重置同次会话预算。五方式路线查询与几何补拉保留自己的既有预算，报告分别计数。
- 初版不自动补页、不隐式重试；未查候选点/分页截断/单点失败都能使结果标记不完整。路线先可用，POI 后加载。
- 只在 FULL 几何或 PARTIAL 的真实连续片段上采样和计算垂距；不桥接 gaps，不沿 NONE 的示意直线寻找“沿途”。无有效几何返回不可查询原因。
- 到几何距离 ≤100 米；同名或 30 米内去重；排除本行程所有锚点与活动。公园等细分类优先于其上位分类，避免一处同时占多个配额；每类最多 8，总计最多 20。
- “即将经过”按当前位置投影到路线后的前方里程排序；未定位时按距起点的沿线里程排序。折返/自交路线结合活动进度与上次投影约束，避免简单直线距离把身后点排第一。
- LRU 可复用现有模块；新增键需含实际几何摘要、类别、10 分钟时间窗和过滤策略版本。只缓存必要 POI 投影及覆盖元数据，不缓存原始响应或实时轨迹。几何补拉改变后缓存失效，但同次生成剩余请求预算不会因此恢复。
- 接口建议返回 `items` 和 `coverage`；coverage 至少能表达 complete、候选/实际查询数、请求成功/失败数、缓存命中、原因码、几何缺失，前端映射成“沿线信息不完整”等文案。有限 page_size 的检索不能宣称完整枚举沿线全部商家。
- **A5 建议拆分：** 固定合成七站数据必须得到至少 8 个符合规则的 POI，且请求≤6、并发≤3；真实七站样例记录实际数量、几何覆盖和降级原因。真实结果不足 8 个不能伪造、放宽 100 米过滤或突破配额，也不能把“≥8 实地效果”直接标通过。若原始硬门槛必须保留，则记录待补现场验收或请求用户明确调整门槛。

### 3.4 提醒与字号

- 一次游览同一 POI 至多提醒一次，10 分钟冷却是附加保护，不表示冷却后必须重提醒；整次游览最多 6 条。关闭开关后停止新提醒；重新打开不能清空当次预算与已提醒集合。
- “一次游览”至少跨页面重建/返回保持同一内存会话。POI 不落盘，所以强停后默认结束会话；如果产品要求强停续接提醒去重，须先补充匿名本地状态的授权和数据边界，不能偷偷保存供应商 POI。
- 用新鲜、有效、足够精确的位置；既有 LocationFixGate 的 30 秒/50 米门控可复用。前方方向来自可靠移动方向或路线切线，方向未知/静止时只显示列表，不猜测方位触发提醒。
- 新 POI 轻提醒与现有景点自动讲解 TriggerEngine 分开：不新增语音，不触发 AudioPlayer，不破坏原自动讲解/手动播放。
- 字号基础映射按原文：正文 13/14/15sp，次要 11/12/13sp，标题 17/18/20sp，数字 22/24/26sp。11sp 仅用于辅助信息，按钮、重要警告和正文不能归入该档以规避正文≥12sp。
- “标准比现状正文小 1sp”以令牌正文基准解释，不把所有 12–26sp 控件统一减 1。系统 fontScale 继续生效；不得通过全局篡改系统字号实现应用设置。
- 检查 XML、themes、动态 TextView、Paint/Canvas 文本；48dp 指可点击区域，不以图标/可见字形尺寸替代。大档长中文、系统字体放大、深色模式均要实测。

## 4. 阶段路线图

| 阶段 | 交付的可观察结果 | 依赖与主要验收 |
|---|---|---|
| G0 基线和契约准备 | 写清真实基线、字段及未解问题；安全脚本可运行 | 作为第一个 Goal 的开头，不单独停在报告 |
| G1 RouteStop + MANUAL + 保存恢复 | 在最小 Web 编辑入口生成有序途经路线，库外点可保存并被 Android 缓存读取 | R1/R2 MANUAL/R9；A4 自动化，A8 相关覆盖 |
| G2 双端设点 + Android 双页定位 | 地图、搜索、我的位置可设任意角色；拖拽排序；前台跟随/回中 | G1；A1、A4 真机/跨端场景 |
| G3 沿途 POI | 路线生成后出现分类图标、前方列表和详情；失败可见 | G1/G2；A5 |
| G4 AUTO/MIXED + 轻提醒 | 建议可采用/忽略；固定顺序不变；本地提醒有去重和开关 | G1/G2；提醒依赖 G3；A2/A3/A6 |
| G5 字号、视觉与综合交付 | 三档即时生效、复杂页面可读、全回归和真机证据完整 | 前面全部；A7/A8及A1–A6串行复验 |

G0/G1 是建议的第一个 Goal，边界明确且可自动验证。原文四阶段保留在需求映射中，本指南把最后的视觉/综合验收单独列出，减少同一阶段同时改推荐、提醒和全部页面的风险。

## 5. G0/G1：第一个 Goal 的任务清单

### T0 基线复测与隔离（随 T1 一起交付）

**读取：** 本指南、原提示词、dev/README.md、CONTRIBUTING.md、route-upgrade 报告及提交前 summary。

- [ ] 从 Git 根检查分支、HEAD、tracked/untracked；保留原有文件和 `.agent_tmp/route-audit` 恢复资料。
- [ ] 以 fa29d3f 为此次升级前能力锚点，不按通用贡献说明强制切 main/pull；若已被用户移动到后续提交，核对差异后再继续，禁止回退清理。
- [ ] 阅读验证脚本、确认已有 Node 22/JDK/离线依赖；先固定 TEMP/TMP、证据目录和临时数据库路径，再运行任何会导入 DB 的测试。
- [ ] 运行一次当前基线回归；保存新的执行时间/退出码/数量。失败先定位，不能以历史通过覆盖本次失败。
- [ ] 在 `dev/docs/route-stops-2026-11-05/contract.md` 固定第 3 节的数据字段、旧协议边界、顺序/停留语义与保存白名单。

### T1 三端 RouteStop 契约与草稿

**修改入口（Git 根相对路径）：**

- `dev/askway-server/src/shared/types.ts`、`shared/validation.ts`。
- `dev/askway-server/src/modules/condition/service.ts`、`modules/planning/service.ts`、`modules/dialog/rules-engine.ts`；新增字段涉及模型输出时同步对应 schema。
- `dev/askway-server/src/db/schema.sql`、`src/db/index.ts`；仅追加迁移，不能清库重建。
- `dev/askway-web/src/api/types.ts`、`api/endpoints.ts`、`state/AppContext.tsx`。
- `dev/askway-android/app/src/main/java/com/askway/app/data/dto/PlanningDto.kt`、`TripDto.kt`、`data/AskWayApi.kt`、`planning/PlanningRepository.kt`。

**建议新文件：** server `src/modules/planner/route-stops.ts`（校验/规范化/兼容投影）；`dev/fixtures/route-stops.json`（三端共用的合成输入和期待结果）。

**接口输出：** 有稳定 stopId 的有序 routeStops、明确 MANUAL 默认、逐项字段错误；原字符串兼容投影；未解析文本保留为草稿，不进入已确认 RouteStop。

- [ ] 先加入契约失败用例：0/1/5 个途经点；第 6 个拒绝；角色缺失/重复；无效坐标；重复 stopId；库外伪造 attractionId；旧 JSON 缺字段。
- [ ] 实现服务端规范化、追加存储和三端反序列化；不得从名称“猜出”库内身份。
- [ ] 明确设置新字段、修改旧 origin/destination、自然语言更新三种入口的同步规则，避免更新旧字段后仍使用旧 routeStops。
- [ ] 给 Web/Android 的“条件已变化/方案失效”比较补入有序坐标、停留、模式，排除仅定位预览与未接受建议。
- [ ] 三端读取同一 fixture，逐项核对 stopId、role、coord、source、mode，不只检查字段存在。

### T2 锚点分段规划与独立校验

**修改：** server `modules/planner/order.ts`、`service.ts`、`candidate.ts`、`explain.ts`、`modules/validator/service.ts`；建议新增 `modules/planner/waypoint-stages.ts` 管理区间构造与访问顺序。

**输入：** 已确认 routeStops、库内候选和必去、既有时间/预算/步行约束。

**输出：** routeStops、按 stageIndex 划分的连续 legs、库内活动和用户停留事件、明确不可行原因。

- [ ] 写失败用例：`O → W1 → W2 → D` 必须按序；区间可含 0/多个景点；无景点但有合法路线；有停留/无停留的时间差。
- [ ] 所有区间共享整次时间、预算、步行余量、已安排景点集合与统一规划截止时间，不能各自用全额预算或各跑一次完整超时。
- [ ] 校验器根据权威条件独立重建锚点顺序/访问事件，检查连续性和时间，不直接相信规划器提供的 stageIndex 即为正确。
- [ ] 同地点既是必去又是锚点时只产生合理的一次游览停留，不重复计费/讲解；确需额外用户停留时在契约中明确合并规则并测试。
- [ ] 调整、替换、切方式、采用和撤销都保持锁定锚点顺序；不可行时指出具体区间及违反项。
- [ ] 保留原 FULL/PARTIAL/NONE、候选≤3、人工选择、步骤和单次补拉能力；只扩大访问节点模型。

### T3 库外点保存、幂等与离线快照

**修改：** server `modules/tripplan/service.ts`、`modules/planner/receipt.ts`、必要的 tripplan routes/validation；Android `trip/OwnedSnapshotCodec.kt`、`TripRepository.kt`、`data/local/TripCacheRepository.kt`、`planning/PlanningState.kt`、`PlanningFragment.kt`；Web `state/AppContext.tsx` 及保存入口。

**输入：** 当前账号、确认条件、原有签名方案/复核凭证；只从已绑定方案取用户选择。

**输出：** 可幂等读取的版本、含全部锚点坐标/role/停留的白名单快照、同账号跨端恢复结果。

- [ ] 写失败用例：库外端点/途经点保存；同名不同坐标；仅改变途经顺序/停留导致版本内容变化；相同选择的实时交通抖动不无故新增版本。
- [ ] 顺序敏感字段保持有序；mustVisit/allowedModes 等集合字段按原语义规范化，不能把 routeStops 当集合。
- [ ] 改造保存重建以使用已确认坐标，不重新地理编码；删除多处“必须有 attractionId”的限制时补上坐标、契约、proof 与校验要求。
- [ ] 追加快照 schema 并保留旧 schema 解码；不把 geometry/steps/POI 接口响应放进 JSON 大字段绕过白名单。
- [ ] 验证其他账号不能读取、旧凭证在改点后失效、响应丢失重试不重复建版本、迁移保留旧版本。
- [ ] 在隔离测试库检查保存载荷；供应商敏感字段使用合成哨兵检测其在原始 JSON 列中也不存在。不要导出真实业务库或用户坐标作证据。
- [ ] Android 实际 codec 编码/解码、缓存仓储读取与 Web 重新拉取均逐点匹配，断网状态只展示保存坐标及允许保留的自有离线估算。

### T4 最小可操作入口与 G1 阶段验收

**修改：** Web `features/condition/ConditionCard.tsx`、`features/itinerary/Timeline.tsx`、`ItineraryPanel.tsx`、`features/map/types.ts`；建议新增 `features/condition/RouteStopEditor.tsx`。

G1 的最小编辑器可先通过已有关键词接口选择点，或输入合成/用户提供的合法 GCJ02 坐标；提供增删、上移/下移和停留编辑。G2 再完成地图长按/点选、我的位置与拖拽。避免 G1 只有隐藏 API，无法复查真实交互。

- [ ] 普通用户可从界面创建 2 个库外端点、2 个途经点（其中一个停留 15 分钟），生成、保存并重新打开。
- [ ] 地图/时间轴显示全部锚点，身份不碰撞，说明“经过”与“停留”；不把库外点标为已核验。
- [ ] Web 保存后 Android 自动化集成读取同一形状数据，快照再读仍有全部点。真实手机跨端操作在 G2 补充，不借自动化宣称真机通过。
- [ ] 使用已审计的临时后端/数据库和已有浏览器运行时验证上述流程，截图与字段断言成对保存。
- [ ] 更新 `dev/docs/route-stops-2026-11-05/REPORT.md`、`acceptance.md` 和 `dev/README.md`；回归达到原门槛并增加真正覆盖新增行为的测试。

**G1 完成标准：** T0–T4 有实际结果；新增有序 RouteStop 从编辑、生成、保存到 Android 快照可往返；历史行为未退化。明确不把 G2 的 A1 真机交互、POI、推荐或字号标为完成。

## 6. G2：自由选点与定位

**Android 入口：** `planning/PlanningFragment.kt`、`PlanningRepository.kt`、`PlanningState.kt`、`map/RouteMapHost.kt`、`AmapViewWrapper.kt`、`MapScene.kt`、`SimpleMapView.kt`、`location/LocationManager.kt`、`LocationFixGate.kt`、`PermissionHelper.kt`、`trip/TripDetailFragment.kt` 及关联布局。

**Web 入口：** G1 编辑器、`features/map/AmapMap.tsx`、`MapView.tsx`、`state/AppContext.tsx`。

- [ ] 独立实现选点状态：选择目标角色→地图/搜索/当前位置候选→确认。拖动地图只改预览，未确认不改条件。
- [ ] 搜索防抖、取消与请求身份检查；旧请求不得覆盖更新的关键词或已切换账号的结果。地图失败保留库内/文字/坐标手动途径。
- [ ] 途经点拖拽排序、删除、停留编辑；同时保留可访问的上移/下移操作。任何变更使旧计划正确失效。
- [ ] 规划地图在尚无生成结果时也可用于选点；避免依赖 `plan != null` 才初始化地图。
- [ ] 复用前台定位，按需权限；拒绝/仅粗略/永久拒绝/系统定位关闭均有可理解反馈和手动入口。
- [ ] 蓝点、精度圈、跟随默认关、回中按钮；用户手势退出跟随，程序相机更新不能误判为手势。
- [ ] 切到其他页、后台、销毁、换账号后停止或取消相应位置/异步结果；不上传轨迹，不写坐标日志。
- [ ] 真机对照地图所选位置、提交值、服务端结果和重新打开值；仅“按钮能点”不能通过 A1/A4。
- [ ] 检查地图与外层滚动冲突、返回栈、键盘和忙碌按钮；记录设备/系统/包标识/实际截图。

**完成标准：** A1、A4 的 Android/Web 跨端用户流程有证据；定位权限与生命周期测试通过；大致位置不能冒充精确选点成功。

## 7. G3：沿途 POI 聚合与展示

**新增建议：** server `modules/map/along-route-poi.ts`（采样/调度/聚合）、`poi-geometry.ts`（纯几何与排序）；Android `map/AlongRoutePoiController.kt`；Web `features/map/AlongRoutePoiLayer.tsx`。

**复用/修改：** server `map/provider.ts`、`amap.ts`、`cache.ts`、`routes.ts`、`shared/validation.ts`、资源限流；三端 API/DTO 和地图宿主。

- [ ] 用受控响应先实现采样/6 请求/3 并发/100 米过滤/同名或 30 米去重/类别配额/coverage 元数据。
- [ ] 新接口只接受有界、校验过的当前路线输入，复用认证和操作限流；不能开放任意量外部检索代理。
- [ ] 真实调用前以最小请求核对 `/v5/place/around` 参数、类型码和可选 rating/tag 字段；未返回时 UI 隐藏，不编造。请求计数和证据脱敏沿用已有办法。
- [ ] 覆盖 PARTIAL 只查真实片段、NONE 无几何、超时/限流/空结果/部分失败；取消请求后实际未结束的调用仍占并发槽。
- [ ] 路线先显示，POI 独立骨架/加载/错误/重试状态；列表前方排序、分类地图图标、低缩放聚合和详情联动。
- [ ] “导航到此处”交给现有地图导航能力；“加入行程”走用户确认和 G1 保存链路，不把整个 POI 放入状态持久层。
- [ ] 关键词搜索缓存与沿途覆盖缓存分开计数；未完成结果不能被缓存为完整结果。
- [ ] 七站合成 fixture≥8 个 POI 硬验收；真实样例单独记录实际数量及覆盖，不把 mock 截图当线上数据。

**完成标准：** A5 的算法/配额/降级硬指标通过，真实接口有诚实记录；如真实≥8要求仍待满足，acceptance.md 必须显示未完成，不能结束全量 Goal。

## 8. G4：推荐编排与行进轻提醒

**推荐实现：** server planner 新 `waypoint-recommendations.ts`，复用 candidate/order/validator；两端编辑器和原比较/采用/撤销状态机。

**提醒实现：** Android 新 `guide/AlongRouteReminderEngine.kt`（纯逻辑），`TripDetailFragment.kt` 接入，`AppPrefs.kt`/`AccountFragment.kt` 放开关；原 TriggerEngine 保持景点讲解用途。

- [ ] AUTO 候选优先使用已有库内资料与确定性理由，返回 0–3 条即可；约束不允许时返回 0 并解释，不用随机凑数。
- [ ] MIXED 的锁定锚点是硬约束；采用建议后完整重算和独立校验，必去/预算/步行不可满足则拒绝推荐并说明。
- [ ] 未接受建议只存在预览中；移除/忽略后检查条件、地图、时间轴、保存快照均无残留。
- [ ] 采用/撤销丢失响应、过期结果、换账号、用户新操作覆盖旧请求都沿用原保护。
- [ ] 纯逻辑用合成移动点与可控时钟验证≤150米、方位差<60°、有效位置门控、同点只一次、冷却≥10分钟、上限6、关闭零触发。
- [ ] 不可靠方位、倒退/已过点、路线自交、位置跳变不能误触发；退后台停止更新，返回页保留当次已提醒状态。
- [ ] 提醒使用不遮挡地图和当前操作的本地轻提示，无新增语音或后台定位；原景点讲解继续可用。

**完成标准：** A2/A3/A6 自动用例及实际 UI 场景通过，模拟移动证据与真实行进观察分别标注。

## 9. G5：字号、视觉和最终交付

**修改：** Android 新 `res/values/dimens.xml`、textAppearance/主题令牌与字号偏好控制；扫描全部布局、themes、`PlanningFragment`、`RouteLegDetailsDialog`、`TripCardAdapter`、`WarningsDialog`、`TripDetailFragment`、`SimpleMapView` 的动态字形。设置复用 `AccountFragment`/`AppPrefs`。

- [ ] 小/标准/大档映射按第 3.4 节，切换后当前页与后来进入页面都生效，重启仍保留；不修改系统 fontScale。
- [ ] 统一 4/8/12/16/24 间距、文字层级和卡片层级；loading 使用可辨识骨架并有无障碍状态提示；忙碌按钮禁用有可见进度。
- [ ] 动效≤200ms；深色值及动态颜色一起检查，避免弹窗仍硬编码浅色文字。
- [ ] 真机最小档正文≥12sp，点击区域≥48dp；最大应用字号并叠加系统放大时长中文、日期、金额、路线步骤、对话框无截断重叠。允许内容换行/滚动，不能遮住操作入口。
- [ ] Web 新编辑器/POI/模式界面检查窄屏、浏览器缩放和文字对比度，不额外构建另一套设置系统。
- [ ] 完整回归、已有本地/浏览器流程、五方式真实接口的必要复核、Android debug 包与实际签名核对；不擅自更新 applicationId、签名或版本规则。
- [ ] 包体记录实际变化，无新增 SDK；不把旧 APK 的哈希、截图或真机确认用于新构建。
- [ ] 真机验收覆盖生成→选点排序→保存→跨端读取→重启/断网→现场定位→POI→提醒→字号，标明未执行项。
- [ ] 最终整理报告、交付包、哈希、签名、README 能力表、限制与精确回退方法。仅回退本次变更，不用整目录 reset/clean。

## 10. 验收矩阵与证据规则

| 编号 | 必测输入/操作 | 通过证据 | 阶段 |
|---|---|---|---|
| A1 | 地图长按/搜索/我的位置分别设三角色，增删/拖拽 | UI/真机截图+提交坐标与选点对照、顺序断言 | G2 |
| A2 | AUTO 0–3理由，逐个移除/全部忽略 | 条件与路线 diff 无残留；无可行建议有原因 | G4 |
| A3 | MIXED 锁定 W1/W2，注入乱序方案 | 正常路线顺序一致，非法方案由独立校验明确拒绝 | G1/G4 |
| A4 | 2库外端点+库外途经+停留，保存/换端/重启/离线 | 坐标/role/顺序/停留相同，未核验文案，隔离库/快照白名单扫描 | G1/G2 |
| A5 | 七站 fixture，真实七站；断网/限流/部分失败 | fixture≥8，≤6请求/≤3并发，排序与过滤；真实数量/覆盖另记 | G3 |
| A6 | 模拟经过/停留/折返/关闭/返回页面 | 同点1次、冷却、最多6、关闭0，受控时间结果和 UI 提示 | G4 |
| A7 | 三档×关键页面；最大档×系统放大；深浅色 | 尺寸检查+真实截图，正文/触摸下限、无截断遮挡 | G5 |
| A8 | 原回归+新增有意义用例+构建 | 服务端≥273、规则≥72、Web≥120、标准≥149、JVM≥164；记录执行/失败/跳过 | 全程 |

补充必测：无景点纯锚点路线；5 个途经上限；只改顺序/坐标/停留的保存；同点必去与锚点去重；旧无字段请求；旧快照迁移；过期 proof；响应丢失重试；换账号迟到结果；PARTIAL/NONE；没有权限/没有 Key/没有网络。

测试数量是回归地板，不是质量本身。不得删除、跳过旧断言来守住数字；因新增文件造成 Web/JVM runner 未收录时，同步更新显式测试入口。Android 两组数字分开记录。

## 11. 安全且可复现的验证入口

下面是**实施阶段**使用的命令，本轮规划没有执行。先确认现有工具文件存在、Node 主版本为 22，缺失就报告依赖位置，不安装。所有环境变量只对子进程/当前命令有效，不修改机器或用户环境。

在 `D:\AAA大三上\软件工程\问途立项\dev` 使用 PowerShell 7：

```powershell
$taskNode = 'C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe'
$taskJava = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe'
$taskTemp = 'D:\AAA大三上\软件工程\.agent_tmp\askway-route-stops'
New-Item -ItemType Directory -Force -Path $taskTemp | Out-Null
$env:TEMP = $taskTemp
$env:TMP = $taskTemp
$env:NODE_DISABLE_COMPILE_CACHE = '1'
$env:ASKWAY_EVIDENCE_DIR = 'docs/route-stops-2026-11-05/baseline'
& $taskNode --version
& $taskNode scripts/verify-workspace.mjs
```

不要因为 PATH 上已有 `D:\nodejs\node.exe` 就假定它兼容当前 better-sqlite3；读取实际版本并使用已存在的 Node 22。上述 baseline 目录后续不得覆盖，阶段末使用不同的 `verification`/`final` 子目录。

```powershell
pwsh -NoProfile -File scripts/build-android-workspace.ps1 -Task ':app:testDebugUnitTest' -RerunTasks
pwsh -NoProfile -File askway-android/scripts/run-pure-jvm-tests.ps1 -ReadOnlyDependencyRoot 'D:\AAA大三上\软件工程\.agent_cache\askway-gradle\caches\modules-2\files-2.1' -JavaExecutable $taskJava -RunName route-stops-20261105
pwsh -NoProfile -File scripts/build-android-workspace.ps1 -Task ':app:assembleDebug'
```

每条命令检查退出码；失败先停在相关任务分析，不串行堆叠大量失败命令。Android 构建脚本的通用 build.log 会被后续命令更新，应在每次结束后将该次必要日志/计数摘要复制到当前阶段证据目录。独立 JVM 显式源文件列表需纳入新增纯逻辑类和测试。

按阶段需要再调用已审计的 `verify-local-workflow.mjs`、`verify-browser-workflow.mjs`、`verify-route-live.mjs`、`verify-route-browser.mjs`。先检查端口、证据参数和临时库设置，不能直接启动会读取真实业务库的服务进行造数测试；不关闭不属于本任务的进程。真实接口测试会消耗配额，记录本次实际次数，不保存原响应。

原历史报告曾记录测试误写工作区业务库，故 DB 隔离必须在 import/getDb 之前完成。备份与恢复资料不属于可清理缓存。

## 12. Goal 执行约束、进度与完成判定

### 12.1 不可突破的边界

- 所有创建/修改/删除、缓存、临时文件、构建产物只在 `D:\AAA大三上\软件工程` 内。外部 JDK、SDK、既有依赖只读。
- 不运行 npm install、浏览器下载、SDK 下载或自动更新；不写 AppData、系统 TEMP、ProgramData、注册表、全局配置、系统服务或计划任务。
- 若工具无法避免写工作区外，依用户 AGENTS.md 第 5 条先报告具体命令、路径、必要性、预计大小/时间与清理方式并请求明确许可；无法询问则不执行该操作。发现已发生外部写入立即报告，不擅自清理。
- 不运行全局清理、切换到 main 后覆盖当前成果、重建业务库、删除未跟踪文件；不动旧回滚证据和恢复备份。
- 不新增后台定位、前台服务类型、语音、偏航重算、离线地图包、社交分享或跨城市多日。不增加商用授权/包体明显增长的 SDK。
- 不擅自推送、合并、发布、改变签名/版本规则或对外发送内容；代码和文档先做到本地可核查。

### 12.2 持续推进方法

每阶段维护 `dev/docs/<topic>-YYYY-MM-DD/`，至少有 `REPORT.md`、`acceptance.md`、`progress.md` 和必要 `evidence/`，本次阶段日期按真实启动时间确定。G1 可沿用上文建议的 route-stops 目录。

progress.md 至少记录：当前 HEAD/改动文件、已完成任务及证据路径、当前失败/风险、下一项具体操作、尚需设备/密钥/授权的项目。避免把临时命令输出堆成另一份无人可用的长对话。

- 每个任务按“可失败的行为用例→确认失败→最小实现→通过→相关回归→更新证据”推进。
- 阶段成功后自动进行所选 Goal 范围内的下一阶段，不反复请求“是否继续”；如果只启动第一阶段 Goal，在 G1 完成时结束，不扩展到 G2。
- 已知设备/密钥缺口尽早列出，继续独立可完成任务；涉及真实设备的通过证据不能用 mock/旧图替代。
- 外部条件阻塞时写清已做完的部分、剩余清单、恢复入口；不能把“待真机”算全量升级完成。Goal 的运行状态遵守实际工具规则，不因一次阻塞就擅自标记 complete 或 paused。
- 全量完成要求 A1–A8及第3节澄清的增补边界都有可审查证据，或由用户明确变更了相应完成条件。预算不足、实现困难、只有构建成功，都不是完成。

官方长期任务文档强调 Goal 同时需要目标、约束与可验证完成条件，且不会扩大原有权限：[Long-running work](https://developers.openai.com/codex/long-running-work)。本指南据此组织执行边界，不自动创建 Goal、自动化或新的聊天。
