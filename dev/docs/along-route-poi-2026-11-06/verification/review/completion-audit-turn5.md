# G3 第 5 轮独立完成条件审查

**审查结论：Goal 未完成，不应标 complete。** 当前没有发现本次只读复核新增的可操作产品 P1/P2。已有的版本预算 P1、Android 发布确认 P2 与冷交接时序问题有独立源码闭环和主机行为红绿；它们仍缺修复后具体 09a83 包的设备闭环。剩余实际 SDK、设备交互、冷恢复和原执行恢复要求不能由绿计数、旧包、旧 XML 或文件捕获替代。

本报告为 GPT-6.1 Sol 独立只读审查，依据完整原 G3 plan、总指南、原始需求、第三阶段 Goal，以及当前 contract / REPORT / acceptance / progress / delivery summary / source-delta 和相关原运行记录。只读时钟在审查中返回 2026-11-06 19:04:50 UTC，不将该时刻声称为完整起止时间。本次没有设备、浏览器、构建、测试执行、供应商或业务数据库操作；没有改产品、旧 review 或旧 G2 表，只新增本报告。私人已选点事实、凭据、完整连接地址、响应和轨迹未复制到本报告。

## 原要求及完成判断

[原 Goal](../../../superpowers/plans/2026-11-06-askway-goal-stage3.md) 明确要求 T0–T7、G3-01–12、A5 原目标或人类明确接受的新标准、新回归、实际 SDK/设备证据、新包/文档和精确回退同时齐备。原 [plan:132–144](../../../superpowers/plans/2026-11-06-askway-g3-plan.md) 要求同一生成事件六次累计、账号真实三在途、版本显式在线刷新、普通读取不复活预算；[plan:330–355](../../../superpowers/plans/2026-11-06-askway-g3-plan.md) 的 T7 / G3 矩阵要求实际 SDK 分类/聚合/稳定/详情/导航加入与范围标注。

物理手机、真实 GPS、受控定位和 MuMu 必须分别标范围。原 G3 没有要求为所有纯逻辑分支新增物理 GPS 行走实测；不能反向把 G2/G5 的整套手机验收加为本 G3 新前置条件，也不能据此减少原 G3 的实际 SDK、前方排序、导航、保存和恢复行为要求。物理手机/GPS 未执行仍写未执行，旧 G2 待同步表保留。

## T0–T7 严格映射

| 任务 | 本次可核实的证据范围 | 完成条件剩余部分 |
| --- | --- | --- |
| T0 基线/契约/原件 | baseline/summary 的新 353/72/231/225/243，标准 28 fresh suites；当前 G1/G2 未提交基底、完整原件、新路径清单和共享 fixture 已建立 | 此基础范围有证据；不将旧 G2 手机项改成通过 |
| T1 几何/采样/过滤 | 当前服务与几何源码、注册测试、精确边界断言：真实片段、不桥 gap、FULL/PARTIAL/NONE、400m、8/24/6、100m/30m、稳定去重/排除/配额 | 算法范围有证据；实际 UI 展示另审 |
| T2 around 适配 | 真实 v5 最小 probe 与七站记录；固定 radius/types/page_size，business 可选字段；失败与缺字段独立降级 | 供应商能力范围有证据，不拿 G2 v3 关键词代替 |
| T3 context/预算/缓存 | server406 与预算红绿、真实 promise 三槽、passive/意图墓碑、lineage、LRU profile 和大字段白名单；当前 SHA 匹配 | 服务端范围有证据；修复后设备协议链仍待 |
| T4 Web | 新 288 主机断言；fresh 浏览器六组 97；17 个 G3 official SDK 行为组和对象/fit 观察 | G3 official SDK 分类图灰底，真实道路/可视路线未确认；不能将 17 行为组写成完整实际视觉通过 |
| T5 Android 双页 | 标准299/36 fresh suites、JVM317；两页 controller / tracker / progress / previous / lifecycle 接线；f05 部分真实 SDK 分类/单成员观察 | 09a83 未安装；两页多成员聚合互选、实际位置/正常权限分支、完整实际页面行为仍待 |
| T6 导航/加入/排除 | 五模式 URI、取消零写、候选白名单、大字段/codec；受控跨端及 f05 正常 UI V2 与真实 Room 捕获/旧版本保护/Web 七项只读事实 | 修复包实际导航/加入/冷交接、精确条件写计数、生产 decode/restore、冷启动可用与恢复 V1 仍待；不能用 fake DAO 或捕获文件关闭 |
| T7 集成/交付 | A5 合成12、真实16；新回归；09a83 实际包 SHA/身份/资源审计；82 路径精确回退清单与只读 preflight | SDK 灰底、多成员、设备位置/导航、修复包安装/运行、冷恢复/原执行恢复及最后矩阵未齐，T7 未完成 |

## G3-01–12 与 A5

| 条目 | 已有独立范围 | 本轮严格状态 |
| --- | --- | --- |
| G3-01 几何资格 | 源码/测试拒绝 estimate、NONE、noMovement、离线、非法 FULL；PARTIAL 仅合法真实片段，4096/16384 与 gap 边界 | 算法/API 范围有证据 |
| G3-02 采样 | 逻辑候选有界、每 leg 8/全24、均匀最多6，真实七站14→6 | 算法/真实计数范围有证据 |
| G3-03 六累计/三槽 | 当前 server 意图/保存 lineage / single-flight / abort/timeout 与真实 promise 释放；真实 around6/max3 | 服务端范围有证据；旧设备 backend/dex 不能证明修复后默认读取/重试全链 |
| G3-04 非阻断 | 原主路线不 await POI；POI 独立队列、不占原 operation mutex；失败、局部失败、缓存不足有 UI 提示测试 | 主机范围有证据；原现场执行/音频的本次修复包设备边界未齐 |
| G3-05 过滤/配额 | 精确100m/30m、全锚点/活动排除、细类优先、输入/完成顺序稳定、每类8/总20；真实16的布尔断言 | 自动和真实数据范围有证据 |
| G3-06 缓存/归属/revision | LRU 必要投影/coverage profile；跨账号重新排除；旧 revision/过期/淘汰/重启失败关闭，不退款 | 主机/API 范围有证据；不是设备重新启动恢复证明 |
| G3-07 七站 fixture | API/DTO/Web12；f05 Android规划 SDK 12项且聚合 marker 数较少有合理解释 | 合成数量通过；三端实际显示完整闭环仍待，不能只以规划页12项关闭所有两页行为 |
| G3-08 真实 v5/七站 | live/seven-stop-4-bike 实际7活动、50返回/16有效、6 around、max3、5成功1超时；仅合法 PARTIAL 片段 | 原真实数量/配额目标通过，coverage 仍 PARTIAL；未降低 A5 门槛 |
| G3-09 三处实际 SDK | Web controlled/official各17行为；f05规划分类4完整快照同地图/6Polyline稳定、fit/path0；单成员 main/host 回调有窄观察 | 未整体通过：G3 Web灰底；Android两页低zoom成员数≥2及成员互选、新包实际SDK复验待补 |
| G3-10 本地前方 | 本地几何投影、无位置/粗略/过期/自交/gap/反向/跳变/进度冲突分支，唯一 previous 新鲜度，0新增 query/watch | 主机分支有证据；Android实际位置 callback/正常权限与运行行为未齐；物理GPS单列未执行 |
| G3-11 导航/加入/保存 | URI/编码/五模式/取消0写/新stopId/白名单；受控四点跨端；f05 V2五锚点三途经事实与 Web 七项只读对照 | 部分通过；旧f05窄导航/回退观察不等于修复包流程；生产冷restore、返回V1和新包冷交接仍待 |
| G3-12 回归/包/文档 | 新406/72/288/299/317、97六组旧断言保留；09a83新包主机审计、source-delta/rollback有证据 | 未整体通过：新载荷许可/安装/实际设备、最终文档与矩阵闭环未完成 |

**A5 数量与算法分层：** 合成七站12≥8，有≤6/≤3/过滤/配额和 UI 字段断言；真实七站16≥8，有真实 v5 与真实几何来源，5成功1超时仍如实 PARTIAL。原真实数量门槛已经达到，不需要也没有用户批准替代标准。A5 完整用户展示/排序/详情仍与 G3-09/10 的实际范围相关，不能把“数量已通过”写成整个 Goal 通过。

真实七站的结果不是完整道路覆盖：仅两条 amap PARTIAL leg 的七个合法连续片段可查询，其他 NONE/noMovement 无外呼；coverage 明确 NO_GEOMETRY/PARTIAL_GEOMETRY/SAMPLE_LIMIT/PAGE_LIMIT/TIMEOUT。没有把缺口长度作0后编造距用户米数，未归档真实几何、供应商原响应或轨迹。

## 证据不能互相代替的边界

1. **SDK17 与灰底。** fresh 97 总数为13/19/23/8/17/17，各组实际新运行、原断言保留，pageErrors0和 source前后匹配。G2 SDK8两图有道路标签；G3 official SDK17 分类截图灰网格并有118次数据域失败。complete event、SDK构造器转发、对象稳定和行为组通过，不证明 G3 真实底图/可视路线成功，也不证明真实供应商 POI 或物理位置。
2. **单成员与多成员。** f05 的一个成员可进入实际 SDK→main→host 回调，对话和普通列表不等于低zoom聚合内两个不同成员可被有效选择并与列表互选。原要求不允许用 singlemember 窗替代两页 multi。routeMarkers=0 仅说明被观察的那一个集合；anchorPins 是独立集合，不能据此前值写锚点0。应分别核对锚点、POI聚合、实际Polyline和相机观察窗口。
3. **当前位置与安全 fallback。** 没有位置时按路线顺序是真实降级，不是“当前位置排序已实测”；静默过期、停止定位、自交/gap/跳变/反向/进度冲突不激进删除有主机断言。设备未发生位置 callback 时不能写该设备已验证位置更新零外呼。progress可能手动，只作冲突核对；previous为一个短期位置投影，不能当轨迹。不得以纯经纬直线距离冒充沿线距离。
4. **f05 与 09a83。** f05已被具体授权并安装，其旧静态backend和旧dex不含最终意图/ACK/冷交接修复。09a83主机实际构建、签名/资源/源绑定通过，仍未获新载荷安装许可、未安装/验证。相同applicationId/version/code不扩大f05许可，也不使旧设备结果覆盖新包。
5. **Room 磁盘与生产冷恢复。** actual t7-selected-room capture 是设备来源；结果明确 productionDecodeExecuted=false、productionRestoreExecuted=false。实际V2选择后的旧V1 payload/其他scope表保护有只读原记录；schema4/DB3/字段与独立期待相等仅是磁盘/JSON检查。33个合成 SQLite helper 正负例进一步证明检查器保守性，不运行 Android Gson/restore。它们不能关闭冷启动生产恢复。
6. **旧执行内容与指针。** save后、主动选择V2前的原分析证明 server已V2而Room尚无V2，execution仍V1；这符合“不自动采用”。后来正常UI选择V2后 temporary execution=2是另一状态。旧V1 payload/其他scope内容不变，不等于现在execution仍V1或已正常UI恢复V1；恢复V1尚待。
7. **跨端七项与完整 G3 链。** Web实际只读V2七项、五行十项显示事实、旧V1读前后hash和0 condition/generate/save/intent写成立，数据来自f05选择后的旧controlled backend，Canvas是示意。它不能替代修复协议/实际Android冷restore或新包导航加入。
8. **启动命令与应用可用。** adb启动exit0、PID存在、PID-only无fatal，都不是生产restore PASS。旧窗口实际系统ANR元数据1次，input-dispatch/no-focused-window已记录，主线程空闲采样不能确定根因。逐display帧和空树/界面未恢复保留失败，尚不能将它升级为已确定产品P1/P2，也不能当作恢复成功。

## 安全、缓存、JSON 与回退审查

当前源码与前次独立审查一致：context/revision/意图只在在线响应/内存；真正开始provider前同步占六次，真实promise结束才释放账号三槽。passive只bind live version；已消费/live-bound/sibling意图不因过期/淘汰/重启换回满额。保存只在原验证成功后继承可信生成lineage；无lineage/失效lineage/无绑定的legacy重复save局部降级。原proof/幂等/账号/迁移决策未改变。

cache只含规范化候选必要投影、coverage和覆盖profile，不保存raw、备注、凭据或用户位置；跨用户重新排除行程点。大JSON合成哨兵覆盖服务候选cache、Web候选/实际save请求/localStorage和Android codec；完整POI DTO未被直接序列化到OwnedSnapshot。Android意图adapter固定空对象serialize、transient字段和安全错误，UTC parser兼容API24。现有隐私审计范围明确排除runtime cache/profile、isolated SQLite和图像，不能说全工作区全介质都已扫零；原合成事实诊断误展开事件保留，不改为“本轮工具全零暴露”。

本次实际重算 delivery/source-delta 的82条当前路径：SHA/bytes缺失或不匹配0；其中直接引用39份existedBefore原件，beforeSHA不匹配0。summary所列40是全部原件库存口径，不能把它误读为82条都各有before或39/40矛盾。server6、Web6、Android最终11的 source audits 合计23条当前SHA均匹配，16 protected均匹配。

默认rollback脚本只读；从真正workspace before恢复实际G1/G2，非HEAD。它先检查分支/HEAD和Git staged digest，再验证精确叶文件/祖先reparsepoint、当前SHA、before目录边界及原件SHA；Apply仅Copy注册原件/Remove注册新增精确文件，不改index、不递归删除、不reset/clean，生成证据和被拒清目录保留。本次没有执行脚本或Apply，只读取源码并自行只读核对；先前corrected-apk-002 preflight exit0/82条记录有效，当前从Git根再次计算staged digest也匹配。一次从dev计算的路径前缀不同结果未采用，修正为脚本同一Git根后核对成立。

实际交付文件重算：09a83字节47,348,954及完整SHA均等于包记录；f05字节47,332,570及SHA亦匹配。新包归档审计验证原证书、com.askway.app、0.4.2/code7/min24/target34、四G3资源、两个ABI、20音频/2SO字节与权限不变，源与保护项绑定。这里没有重新运行签名工具，更没有设备安装。

## 尚可独立处理与恢复入口

本轮未发现必需的新产品修复可绕开设备条件推进。可以继续只读整理证据索引和维护最终文档的当前/历史快照：USER-ACCEPTANCE与permission-plan的开头仍是授权前f05文本，REPORT/acceptance/progress内有早期标准294/35或“新包未构建”历史段，最新summary/文首已经纠正。最终交付需显式标历史或调整当前入口，避免操作者拿错包/任务范围；本报告没有修改这些root-owned文档。

仍须人类回复的两个条件是：**09a83具体新载荷安装覆盖许可**，以及**手动恢复MuMu里AskWay可见标签/窗口的请求**。本轮root给出的可信状态是两者无reply。自动Goal续接没有提供任何新增人类许可；不能安装新包、自动操作host标签或扩大外写范围。旧f05许可只能用于原批准载荷/设备范围，manual窗口请求不能用elapsed time当答复。

收到实际回复后，唯一设备操作者按device/USER-ACCEPTANCE和corrected backend的workspace交接入口继续：先核对具体新APK/设备/display来源，复做冷load→一次插入、两页multi-member互选及图层稳定、位置/正常权限与导航/回退、精确合法端点取消0写/应用一次、正常UI选择后的真实Room与生产冷restore，再正常UI恢复原V1并核对内容/进度/其他scope。不得直接写DB、pm clear、提前换execution或reset预算制造结果。新backend的host-only准备、在途0和源绑定仅是准备状态，未取得许可不能据它触设备。

G3未达实际行为要求时保持未完成；本报告不代root变更Goal状态，也不把一次新阻塞自作blocked/paused。G4接手只能在独立后续Goal复用positions/coverage和现有位置质量，再实现AUTO/MIXED及轻提醒；本G3没有新增这些行为或全局字号。

## 本轮绑定

读取时关键文件SHA：原G3 plan `329e55d465bec7c613cc22fa78949fc81c88f7dcacb583f11fd7980d66cdc4d5`；Goal `a8d6fc46fc9f6697435d99eded2d37acf1e6e07b1ea6eda61076f5a39fe2d328`；contract `e78dd658b68b866fe16022d2e16103cb5caf35ef122bc73c6e86369352170168`；summary `a02de6100d4e8c8c4e086268fe25da8400a13fe463614904258318b84ed9ca61`；source-delta `e343d8d12db2aaabcc12ab9ad696f3177b71ffd454980ad2832ffcae15ecbf28`。82个当前路径和23个末稿审计路径在本轮复核开始/收尾检查均匹配。文档或源后续变化须另重算，不把本报告作无限期冻结声明。
