# f05 MuMu 独立设备验收记录（部分完成）

本记录只覆盖已获人类许可的 `MuMuPlayerGlobal-12.0-1` / `127.0.0.1:7555`，ADB 专用端口 65071，Android 12 模拟器。`SM-S9110` 是模拟器配置的机型标识，不是真机。本阶段实际安装包一直为 47,332,570 字节、SHA-256 `f05fe3a8a18f216e7d8c35cc06808eee654af2b99db60edc0c8af6ef08624ec6`；结束只读复核仍一致。没有安装之后构建的新包，没有重启 MuMu、改全局设置或注入 GPS。

本阶段后端为旧接口静态加载的隔离受控 worker，场景标识 `budgetfix-before`。实际认证、条件确认、生成、保存、API、服务端 SQLite 和 Android Room 均运行；道路及沿途候选由受控 fixture 提供，外部 vendor 不调用。本记录不替代修复后的预算协议验收、真实高德 POI 数据验收或物理手机定位验收。旧 worker、旧 f05 的已通过 SDK 场景和明确缺项分别保留。

## 实际 SDK 与界面证据

| 场景 | 实际结果与边界 | 原始证据 |
| --- | --- | --- |
| Tour 四类开关 | SCENIC/PARK/SHOPPING/FOOD 各自实际关闭再开启，候选及 SDK marker 为 12→9→12；同一 JDWP 会话 Host14/Wrapper15/AMap19/MapView20/Scene21 不变，6 条 Polyline IDs44–49 不变；开关与初次详情窗口 fitPoints/path 均 0 | `.agent_tmp/askway-g3/device/jdi-observer-001/t7-tour-objects-001.jsonl`，各 `t7-tour-*` 命令、UI 和截图 |
| fit 正控制 | 用户显式“查看完整路线”产生真实 fitPoints hit1，单独 phase，未混入开关 0 窗口 | 同日志 `tour-explicit-overview-positive` |
| 地图标记回调 | 最新截图中 PARK 彩色填充侧部点击实际命中 marker callback；main 线程、entry/group 非空、group size1；Host forwarding 同 main，argument size1；真实成员弹窗及详情打开 | `sdk-click-probe-001/t7-controlled7-sdk-click-002.jsonl`、`t7-controlled7-park-side-001*`、`t7-controlled7-map-member-detail*` |
| 回调异常观察 | TypedArray `UnsupportedOperationException` 被 LayoutInflater `parseInclude` 捕获，真实 UI 随后打开。没有据此推断后台线程错误。wrapper 局部元数据不可得的 callback bool 仍为 null | 上述实际 SDK log |
| 低缩放多成员 | **未完成**。实际 group size1 是单成员点击证明，不能替代 group size≥2 且第一、第二成员均可选择的要求。65px 深色 PARK glyph 的像素误识别已排除，不造聚合点击 | 保留所有早期误点/未打开/像素 `[]`/单成员证据 |
| 正常导航 fallback | 实际选择步行导航；未安装高德 App，系统发起 HTTPS `uri.amap.com/navigation`；只记录 scheme、host、允许的 query key 名称与 walk，不保存参数值。未操作 Chromium 内部，正常 launch 回 AskWay | `t7-tour-navigation-uri-meta-001/run.json`、navigation picker/return UI |
| 定位预览 | 实际显示“定位时间无效”，正常关闭预览；follow 关闭、音频需选择景点，0 库活动；没有额外 along-route 查询。范围为受控无有效位置 fallback | 对应 `t7-tour-*` UI/SDK log；不声称真实 GPS 跟随通过 |

SDK ID 只在同一会话比较，不跨不同连接比较 ID 数字。JDI 只读字段及计数，禁止 invokeMethod、toString、System.identityHashCode、对象赋值和 heap 搜索。未知值保持 null。首次 partial/元数据缺失以及 JVM/Dex index 解析错误的旧日志、旧类、旧源码均保存，不把旧未 resolved 的 0 hit 当软件缺陷。

## 实际选点、应用、保存、Room 和跨端

受控新账号最初有独立 Web 已选择的四锚点、两途经点，包含一个 POI_SEARCH 最小事实且停留17分钟。Tour 实际“加入路线草稿”目标弹窗显示当前草稿/新旅行；负按钮取消的实际 UI 保留。**初版 ledger 的 conditionPatch 只覆盖 PATCH `/api/condition`，真实 Android 更新走 POST `/api/dialog/field`。因此其 0 不能证明条件更新网络次数为0，取消及一次应用的正确 field 端点网络计数仍待修复后独立重验。** 覆盖缺口、旧计数和旧脚本均不改写。

首次冷账号 Tour→当前草稿后未进入插入位置弹窗的真实失败保留。账号草稿加载后，经正常条件界面重新渲染预热，第二次 Tour 选点→当前草稿实际进入插入位置弹窗；选择在起点之后，输入停留17分钟并确认加入。内部 pending 状态未读，不能补为 false。Root 的冷链源码审核与后续修复属于另一记录，不替代此 f05 首次失败。

在真实 G2 UI 的“应用路线点”入口，DraftCapture 于实际 source57/Dex index0 捕获 state.stops 的最小 G1 facts；**expected 写入私有 CREATE_NEW 文件后才 resume**，实际51ms、capture_complete/private_expected_created/expected_written_before_resume 全 true。名单为5锚点/3WP，新旧显式 selected POI 均停留17分钟，不是沿途集合或服务端反推 expected。私有事实不输出 stdout/log，独立期待 SHA-256 `5e2d2a7c6f83f8ccbe788569caa0d470a679ee57f3bc2044ecec70323584a691`。

| 阶段 | 真实结果 | 证据 |
| --- | --- | --- |
| 应用前独立期待 | 5锚点/3WP，实际 UI apply 前写入，仅选定 G1 whitelist | `draft-capture-001/t7-controlled7-apply-001.status.jsonl` 和 `*.expected.private.json` |
| 一次应用 | 正常点击“应用路线点”，确认1/生成1；路线66分钟/2400米、5用户锚点/3WP、0库活动。field 更新计数有上述覆盖缺口 | `t7-controlled7-actual-apply-once-001/run.json`、`t7-controlled7-apply-result-ui-001` |
| 一次保存 | 正常保存修订2；正确覆盖的 save attempts/http/code0 各1，confirm/gen 各1不增加 | `t7-controlled7-save-once-001`、`t7-controlled7-save-result-ui-001`、`operator-t7-001/controlled7-ledger-beforefix-001/counts.json` |
| 保存后未选择2 | 真实服务端V2最小facts与独立expected一致；设备只有当前scope V1，V2未缓存/latestPointer未指2；execution仍V1。这是独立中间状态，**非 Room PASS** | `operator-t7-001/after-save-before-view2-analysis-001/result.json`、`t7-controlled7-after-save-before-view-room-001` |
| 正常明确选择2 | “保存安排2→查看并游览→打开这份安排”；真实 Tour 显示5锚点及新旧17分钟。随后强停并读取实际Room副本 | `t7-controlled7-select-v2-*`、`t7-controlled7-v2-tour-ui-001`、`t7-controlled7-v2-selected-room-001` |
| V2 Room事实/指针 | scope+owner+version/execution 过滤，schema4/DBuser_version3；5锚点/3WP所有选定name/coord/role/source/stopId/stay/note一致；forbidden/unknown/type错误均0；readonly/query_only/源DB-WAL-SHM hash未变 | `device/room-checks/t7-controlled7-v2-selected-schema-execution-002/result.json`；001参数格式拒绝失败保留 |
| 旧数据保护 | 原V1 payload完整 hash不变；其它scope owned_snapshots3、trip_state2、exec_progress0所有行内容不变。比对在分析克隆，原副本均未改写 | `operator-t7-001/v2-selection-room-protection-001/result.json` |
| Web实际UI | 独立 Web agent 用真实登录及 V2 DOM5行/3WP与相同apply前expected比对；原V1 UI baseline hash不变，7 checks通过；仅auth登录POST1/GET14，无条件/生成/保存/refreshIntent写 | `browser/device-v2-cross-end-001/attempt-002`；以该报告自身 privacy review 为准，不复制诊断展开的私有事实 |

**执行指针变化是有意选择 V1→V2。旧 V1 已保存内容不变不等于全程执行指针不变。当前暂留 execution=2；计划正常界面恢复 V1 尚未完成。** 未进行直接 DB 写、pm clear、自动指针修改或伪 DAO 恢复。

## 冷启动、离线恢复的失败与当前边界

强停后移除精确 `tcp:52281` reverse，默认正常启动出现空白和 fresh UI 三次无树；恢复同一 reverse 后，以既有 `--display 0 -f 0x18000000` 在线启动曾恢复可用 UI。后续 V2 已选且缓存后，在线同参数冷启动也出现重复空白。因此没有将其判为离线数据丢失或生产 decode 缺陷。

只读 exact-main JDI 采样39ms resume，实际栈为 MessageQueue.nativePollOnce→Looper.loop，主线程当时空闲。PID-only app log 没有 fatal/ANR，**这个日志范围不覆盖 system ANR**。旧 focused display12 正常 back 输入实际耗25.07秒。后续精确 MainActivity-owned display 原帧12出现系统“问途AskWay没有响应”弹窗；system events 只提取 AskWay 安全元数据，真实 am_anr1，inputDispatchTimeout=true、noFocusedWindowMention=true，原消息不落盘。

| 证据 | 含义 |
| --- | --- |
| `startup-probe-001/online-cold-blank-001.json` | exact main 当时 idle，未读 locals/args/对象数据 |
| `t7-controlled7-startup-back-001/run.json` | 旧 display12 输入耗25.07秒，exit0不能代表 UI 正常 |
| `operator-t7-001/app-display-frames-001/display-12.png` | 实际系统 ANR弹窗；11/13空白、14黑帧同批保留 |
| `operator-t7-001/v2-cold-anr-metadata-001/result.json` | actual system input-dispatch/no-focus ANR安全分类 |
| `t7-controlled7-v2-cold-clear-task-launch-001` / `ui-001` | 仅AskWay NEW_TASK|CLEAR_TASK可逆任务栈对照，启动exit0，随后UI不可读；未删除Room/prefs |
| `ui-window-focus-001` | 精确批准VM窗口只读PrintWindow展示宿主旧页面；一次SetForegroundWindow返回false。未点击宿主tab、改全局display或重启VM |

仅关闭过 AskWay 进程以收敛；未关闭其它 App。**生产强停后冷恢复、离线 UI decode、正常恢复V1、低zoom group≥2两成员仍 pending。Room副本验证不能替代这些真实UI动作。** 将等待已授权窗口恢复或用户明确的新包许可后重验；不降低验收门槛。

## 保存的操作入口与保护

当前旧受控链为 relay52281→worker59980；worker static imports 的构建前 hashes在 `operator-t7-001/controlled7-before-budgetfix-dist-hashes-001.json`。Root旧seven worker60209已退出；唯一设备操作者精确移除60209 reverse，`t7-old-seven-reverse-remove-001/run.json` exit0；未触碰当前52281链或ADB65071服务。

所有新的 helper、编译类、临时目录、日志、Room原件副本和分析克隆均在工作区 D盘。外部已有 JDK/Node/ADB只读；Java关闭UsePerfData，临时目录明确WS；Node关闭compile cache并指定WS TEMP/TMP。29份 source mirror hashes全部一致、23份 Node syntax checks exit0。`manifest.json`保存244次 t7 操作的时间/退出码/原记录hash，包含所有失败；不是244个通过项。reproduction不复制账号密码、expected facts、Room payload或token。

本记录未修改产品、主REPORT、acceptance、progress、主README、旧G2表，也未commit/push/merge/reset/clean。主报告应同时保留 f05旧预算P1、冷handoff首次失败、ledger field覆盖缺口和本次系统ANR。完整T7尚未达到。
