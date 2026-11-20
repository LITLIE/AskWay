# G2 自由选点与前台定位执行报告

**工程实现、回归、新debug包、真实浏览器及MuMu生产Room/跨端恢复已交付；续接补齐真实AMap Web SDK的8组验证，G2 Goal仍待真机验收。** 用户未连接真实手机，明确授权使用可用虚拟机并自行做物理手机验收。Android实际SDK取点/现场定位、设备权限/手势及手机全断网等剩余项见 [逐项矩阵](acceptance.md) 和 [用户验收入口](device/USER-ACCEPTANCE.md)。真实Web SDK与合成浏览器定位分别标注，不扩为真实硬件手机通过。

## 基线与改动

延续未提交的实际G1，分支 `feat/mobile-ui-0.4.1`，HEAD仍为 `fa29d3f6969dee739b122a0e6f45a87a3f1dc061`。T0保存819份原件（28,919,601字节）、路径/哈希清单、staged/unstaged patch及原G1 APK。69个G1归档源码哈希匹配，0缺失/不匹配；阶段末又逐哈希检查全部保存原件。恢复资料在工作区 `.agent_tmp/askway-g2/before/`，没有切main、reset/clean或从旧HEAD另开工作树。初次快照git diff输出参数失败exit1已保留；基线摘要最初写入null字段也保留为 `baseline/source-audit-initial-null.json`，已从完整manifest修正并重新核验原件，见 [source-audit](baseline/source-audit.json)。2026-11-05归档只用于对照，本轮基线测试有独立新命令。

两端新增稳定stopId的局部编辑会话，候选/位置更新不改条件，确认候选才填草稿，显式应用整组routeStops沿用G1条件更新、失效、重试和保存链路。已有routeStops的起终点编辑统一进入整组编辑器。替换保留身份/角色/停留/备注，增删/拖拽或上下移动仅作用途经点，端点固定，中间最多5个；手工/库内兜底保留，MANUAL保持唯一可用编排模式。新增控件使用现有视觉风格和48dp触摸区，未实施全局字号。

`POST /api/map/poi` 兼容total/items，增加客户端类型、ONLINE/LOCAL/DEGRADED及原因码，继续原认证/限流/缓存/并发控制。300ms防抖、中文composition保护、取消与scope/prefId/editSession/targetStopId/requestSeq共同门控；区分正常空结果、网络/解析失败、未配置、限流和库内回退。真实库内身份严格匹配；供应商ID不成为stopId/attractionId。选中结果只投影用户事实，原字段/原响应/连续位置/地图几何不进入条件、Room或日志。共享合成fixture为 [point-selection-location.json](../../fixtures/point-selection-location.json)，两端生产状态测试都消费。

地图实例与路线/草稿/候选/位置图层分别更新；Android长按、Web选点点击/触屏长按适配既有SDK，示意图不提供像素地理取点。系统/浏览器WGS84在入口只转一次，GCJ02输入保持原值。粗略新鲜位置可显示蓝点/米制精度圈，精确选点仍需30秒/50米且Android精确权限；自动讲解原LocationFixGate继续独立保护。只在用户请求且页面可见前台订阅既有3秒流，隐藏/后台/注销/销毁停订阅并废弃迟到结果。跟随默认关，回中一次，手势/看全程/选点退出，程序相机更新不误退出。

## 新执行验证

| 验证层 | T0新基线 | 最后结果 | 最后证据 |
|---|---:|---:|---|
| 服务端 | 337 | 353/353，0失败/取消/跳过 | [续接复测](verification/resume-node-1/verification.json)；新增搜索16项 |
| 规则 | 72 | 72/72，0失败/跳过 | 同上 |
| Web | 166 | 231/231，0失败/跳过 | 同上；原166全部保留 |
| Android标准 | 173 | 225，28 suites，0失败/错误/跳过/stale | [续接命令及XML](verification/resume-standard-1/run.json)；31任务全部新执行 |
| 独立JVM | 188 | 243，0失败 | [续接计时/数量](verification/resume-jvm-1/run.json)及同目录tests.log |
| 原G1真实Chromium | 13组 | 13组通过，exit0 | [最后结果](browser/g1-final/result.json)及run.json |
| 旧浏览器流程 | 19组 | 19组通过，exit0，0pageerror | [最后结果](browser/legacy-final/current/result.json)及上级run.json |
| G2真实Chromium | 新增 | 23/23，0失败/跳过/pageerror，exit0 | [R1最终](browser/g2-final-r1-attempt4/result.json)；[浏览器报告](browser/g2-report.md) |
| 真实AMap Web SDK补充 | 续接新增 | 8/8，0失败/pageerror，exit0；位置合成、触屏事件受控 | [真实SDK结果](browser/real-sdk/result.json)、[独立报告](browser/real-sdk/REPORT.md) |
| MuMu Android V2→Web V3 | 新增 | Web段6/6，exit0 | [同账号跨端报告](device/web-cross-end/REPORT.md) |

Android两组有重合，分别计数。JVM中的Context路由替身测试只验证测试隔离，不代表真实Room/SQLite。Android标准31/31任务新执行，XML全新；两组消费本阶段实际UI保存后fresh GET的 `browser/g2-final/cross-end.json`（SHA-256 `a660ccae9f7659a20026d3b59c81f4621bdc5f8d912787e4b35c368b87817729`），经生产codec/仓储恢复。实际V3设备对照另用 `device/web-cross-end/run2/web-v3-for-android.json`，不混入自动化数量。

Node最后14项检查exit0，总计30.437秒；Android标准78.155秒、JVM27.265秒；最后G1浏览器包装命令10.000秒、旧流程8.910秒；G2实际探针51.469秒，Web跨端探针4.374秒。每次命令/参数/起止时间/退出码/数量保存在run.json、timing.json、Android日志/XML及 [命令索引](delivery/commands.json)。汇总器初次误写Node检查数15而失败exit1，已按原始14项记录修正，没有重跑或改造通过结果。失败、stale XML及被后续包替代的中间结果均保留，不计为最终通过。新增Node测试和JVM源码/测试已注册到实际runner；Gradle按测试发现规则执行新标准测试。

上述计时属于中断前的最后执行，原记录完整保留。2026-11-06续接后再次执行14项统一检查（28.750秒）、Android标准225项（177.734秒、31任务新执行、stale0）和独立JVM243项（44.965秒），全部exit0，测试数量不变；没有重新实施功能。另重新核验819份原件、69份G1归档、16个受保护源码、分支/HEAD/暂存状态以及APK，全部匹配，见 [续接完整性](verification/resume-integrity-1/result.json)、[APK复核](delivery/resume-apk-1/result.json)。汇总器选择本次复测结果，保留早先全部命令与失败记录。

真实AMap Web SDK追加探针使用现有配置加载官方JS SDK 2.0，观察器只转发原构造器/方法，未替换SDK。实际鼠标点击及SDK投影对起点/途经点/终点确认，保留stopId、角色、停留、备注及其他点；600ms触屏长按采用受控PointerEvent，不能称为物理触摸验收。原生Chromium定位使用共享合成位置：粗略300米可显示真实Marker/Circle而精确设点禁用，精确20米只转换一次；有效样本间同一覆盖物身份另用明确标注的回调注入验证。回中一次、跟随默认关，程序setCenter保留跟随，真实鼠标平移/滚轮退出跟随。实际UI通过一次应用/确认/生成建立local自有估算路线，10个真实Polyline对象、地图实例和fit次数在候选/位置/草稿更新时保持稳定；候选/确认/取消全部零条件写入，取消后watch清零。第6次完整探针首次8/8通过，第7次等待截图完成后复验仍8/8、命令24.627秒、pageerror0，前5次准备/同步失败及第6次成功均保留。两张最终截图都收到SDK complete事件并目视核对真实底图/覆盖物。网络诊断只记域名与次数，不导出URL、原响应、坐标日志或路线几何；部分非关键瓦片NETWORK_ERROR保留，不代表所有道路瓦片请求均通过。静态源、逐次记录与限制见独立报告；不将这8组并入原受控23组或现场GPS计数。

实际供应商关键词另执行3次：野狸岛、海滨泳场、珠海渔女，均ONLINE/20结果、类型化字符串与有限坐标检查通过；只保留次数、状态/存在性，未导出原响应/供应商ID/坐标，见 [真实搜索](verification/live-keyword-search.json)。真实请求证明后端关键词集成，不能代替真实客户端地图/定位验收。

## 实际生产 Room、覆盖安装与跨端

设备为用户已运行并授权的MuMu，ADB `127.0.0.1:7555`，Android12，x86_64/ARM64转译。开始时AskWay未安装，因此先安装保存的G1 APK建立可核查旧缓存，再覆盖本阶段新包；没有pm clear或卸载。所有账号和数据库专用于测试，原业务库未被测试import/getDb使用。测试后端是真实生产API/SQLite及Web；G2前缀关键词供应商I/O受控、路线使用local自有估算，没有模拟物理GPS。

| 步骤 | 实际结果与证据 |
|---|---|
| V1/G1缓存建立 | V1由共享fixture的隔离API造数，**仅为旧缓存保留设置，未称为Android创建**。实际G1 UI读取后落生产Room；[G1磁盘检查](device/emulator/g1-room-before-cover/result.json)四锚点、2途经、15分钟、schema4/DB v3、所有字段相等。 |
| 新包覆盖与旧缓存恢复 | 新G2中间包覆盖G1，账号/服务器绑定保持；[会话检查](device/emulator/g2-session-after-cover/session-safe.json)真实me200且归属一致。强停、移除专用reverse、重启后打开V1，实际Room再次一致。最终R3再覆盖，安装exit0；[已安装包SHA](device/emulator/g2-r3-installed-hash/command.log)与最终交付一致。 |
| Android UI保存V2 | R3实际搜索选中G2_Search_Waypoint，确认到草稿、应用整组、确认/生成/保存，保留原stopId及15分钟；其他点保持基线合成事实，**不将其MAP_PICK标签当作实际SDK取点**。独立预期来自fixture和显示的受控来源，fresh API读取逐字段相等；[选择事实](device/emulator/android-v2/selected-facts.json)、[本次界面](device/emulator/g2-r3-saved-ui/ui-safe.json)。 |
| Web读取V2并保存V3 | 真实UI同账号登录/历史fresh读取，四点全部字段与Android独立预期相等。UI重排中间点、stay16→一次PATCH→确认/生成/保存V3；fresh GET验证V3、旧V1/V2不变；[6组结果](device/web-cross-end/run2/result.json)。 |
| Android读取V3/实际Room | 通过历史安排选择打开V3，保留V1执行进度；现场页显示四点新顺序及16分钟。强停后拷贝实际生产DB/WAL/shm，在工作区SQLite恢复检查，[离线前](device/emulator/g2-r3-room-v3-before-offline/result.json)所有字段相等，缺失/误差/禁止字段0，实际快照2份（缓存V1、V3）。 |
| 强停/后端不可达/重启 | 移除仅tcp61538的ADB reverse，应用提示网络失败但可继续本机，打开V3现场页；[实际截图](device/emulator/g2-v3-offline-screen/screen.png)、[UI记录](device/emulator/g2-v3-offline-tour-ui/ui-safe.json)。再次强停并检查 [实际Room](device/emulator/g2-r3-room-v3-after-offline/result.json)，四锚点、2途经、16分钟、全部字段一致，禁止字段0。 |

Room检查读取的是应用实际 `askway_progress.db` + WAL + shm；没有fake DAO或替代数据库冒充生产磁盘。既有androidTest依赖在工作区和只读外部缓存均不齐，未安装/下载，因此 `RouteStopRoomRecoveryTest` 源码保留但未编译/执行；用上述实际应用仓储和磁盘证据验证可用层。手机彻底断Wi-Fi/移动网络、异账号实际缓存切换、真实SDK位置/权限/手势仍待执行。MuMu拖拽尝试只造成滚动，未算通过；Android上下移动和局部取消有本次UI记录，真实拖拽留待手机。

MuMu有多个独立display，默认ADB input0曾命中其他界面；已改为逐次前台检查并绑定AskWay/系统许可display，截图绑定精确64位physical display ID，当前台非测试范围时拦截输入。没有操作无关游戏或改系统位置。此前对“虚拟机切到游戏”的判断已向用户纠正。

## 修复、评审与交付

实现和复审中修复了：前台展示过滤不得丢失原自动讲解失败/无效样本；静默30秒到期主动清蓝点/圈/跟随并打断讲解观察；定位恢复只恢复定位拥有的提示；真实双击/拖动/缩放/旋转退出跟随；搜索切来源取消残留防抖；API24–26真实Room测试Context两个打开重载隔离；Android评分误用Double?导致空字符串搜索整包解码失败，改为String?并补真实Gson三个回归。Web另修原始重复时间戳、被弹窗遮挡底图的重复watch/相机、失败重读假报成功；服务端规范化供应商可选字符串并区分畸形POI数组。

每项有定向红→绿记录，原回归保留。最终 [Android独立复审](verification/review/android-final-r3-review.md) 和 [Web/服务端独立复审](verification/review/web-server-final-r2-review.md) 均规范/质量PASS、残留P1/P2为0；审查与设备验证分别记证。

最终 [新debug APK](../../交付/AskWay-0.4.2-free-points-location/说明.md)：SHA-256 **`1fec7b439ca896911175d178491cf1dd2abb9e136e45a50c1f797bd7ec614c16`**，**47,366,269字节**，`com.askway.app`、**0.4.2 / 7**、minSdk24/targetSdk34，ARM64与armeabi-v7a，20份MP3。实际签名certificate SHA-256 `57cbc3ce1650a8a3f99f7e3c3f70c7d97e05bdb744d62bf6fbf19874305cbcd1` 与原签名一致，[检查exit0](delivery/apk-final/result.json)。交付副本与构建输出/设备已安装SHA相等。没有更改签名/包名/版本规则、proof/幂等/迁移/账号归属，没有新增SDK/后台定位/前台服务类型，没有commit/push/merge/release。

所有临时库、profile、日志、构建/证据留在工作区；ADB认证目录仅按用户明确受限授权访问，结束时既有adbkey/adbkey.pub大小/2024-07-08修改时间未变化，不自行删除。专用API/Vite和本次ADB服务已停止，见device/service-stop及emulator/g2-end-adb-server。评审子任务曾将本地客户端地图凭据误打印到工具对话，已即时向用户报告；最终复制审计不输出值，检查新/改文件和评审资料零密钥复制，见verification/credential-copy-audit.json。

自动审批拒绝了本阶段 `.agent_tmp/askway-g2/browser-g2` 的可选清理，仅返回 `blocked by policy`；目录约143.67MiB保留，没有换工具/逐项删除重试。旧 `.agent_tmp/askway-route-stops` 清理拒绝也保持。新browser-g2-r1、device-web及所有G1/G2恢复原件/隔离库保留；不将恢复资料当垃圾清理。

## 精确回退与后续入口

[回退说明](delivery/rollback/README.md) 使用完整T0 before-image与最终G2精确路径清单。默认只读预检；`-Apply`才恢复原件并删除本阶段新增精确文件。预检遇后续编辑/暂存变化停止，保留最初未跟踪材料和Git index，无递归清理；原G1 APK亦有本地恢复副本。本轮未执行Apply。

先完成 [用户验收清单](device/USER-ACCEPTANCE.md) 的真实手机/真实SDK缺口，再更新矩阵与summary；不得降低口径标Goal完成。G3按 [总指南](../superpowers/plans/2026-11-05-askway-next-upgrade.md) 另开沿途POI工作：复用Android `RouteStopEditState`、`MapViewHelper`、`ForegroundLocationController`，Web `RouteStopEditSession`、`AmapMap`、`ForegroundLocationSession`及带状态的POI接口。继续沿用只投影用户事实的边界，不能把POI聚合结果、轨迹或几何送进保存层。本轮不扩展AUTO/MIXED、沿途POI、轻提醒或全局三档字号。
