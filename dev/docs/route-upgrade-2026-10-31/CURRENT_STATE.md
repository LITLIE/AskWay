# 路线升级当前状态（用户确认真机通过）

用户批准以当前代码为基线推进；A3采用NONE全段无实线、PARTIAL仅真实有效片段实线且缺口虚线的口径。2026-11-03用户确认Redmi Note 10 Pro / Android15 / 应用0.4.2真机核验通过并授权Git提交；A7设备记录见android/A7-device-verification.md。此前无设备属于2026-11-01的历史状态。

实现已覆盖五种交通方式、几何连续分段与缺口、质量、真实候选、原步骤与动作映射、三端DTO、条件多选、地图质量守护、步骤联动、3秒/3并发/单次补拉、原比较采用撤销、内存缓存/安全日志/HTTP no-store。旧BUS估算日票仍20元/人，TAXI只取taxi_cost按车，DRIVE油停车费未知。没有加入SDK或改签名/版本身份/迁移逻辑。

真实七站接口复测见 live/route-live-2026-10-31T20-08-06-203Z-d73ba2ff.json：五种方式均7活动8腿（2零移动），用时2495/1708/2389/1794/1725ms；移动段WALK/BIKE/DRIVE/TAXI均6个PARTIAL且amap100%，BUS5个PARTIAL与1个估算NONE，amap83.33%。不宣称全部完整或公交完全可用。原接口指令比较WALK14、BIKE18、DRIVE9条逐条相等。最大两份方案JSON估计229044字节，未改768KiB签名限额。真实几何始终仅内存，没有坐标串、Key、原指令或receipt落盘。

实际Chromium加载高德SDK；A2 UI三段WALK6/BIKE5/DRIVE4条从同次WS→解析→API→DOM完全相等，原运行时间保留。A3人工fixture为NONE0实6虚、PARTIAL2实6虚、非法FULL0实6虚，截图是实际SDK页面，明确fixture非高德原路线。最终 browser-live/result.json 运行时间为2026-10-31T21:03:25.447Z至21:03:36.557Z，passed=true、exitCode=0；本次只复测DRIVE人工方案/撤销与A4，A2/A3沿用各自已通过的原运行，不声称本次重新查过这些路径。旧失败attempt仍按原事实保留。

真实浏览器曾发现HTTP重算路由未转发三种路线字段，已修routeSelection/routeSelections/routeRefresh，并新增穿过Bearer认证/HTTP路由的红绿回归（singular/batch/refresh均验证）。真实方案选择现已能保持方案2、时间与校验同步、userSelected保护、11条原步骤逐项一致。

人工采用后其它段自动补拉曾覆盖人工undoToken，现已通过Web/Android既有状态内的manualIntentFence修复：有人工调整/撤销意图时继续查询与同身份几何展示，变化时间/报价/候选仅供人工比较，不自动覆盖其撤销。首次生成无人工调整时仍可自动补拉采用，显式重新生成或新旅行清围栏；server票据格式及状态机未改。最终真实DRIVE流程的routeSelectionEqual、secondsEqual、adoptedSelected、userSelectedProtected、selectionPreservedAfterRepair、scheduleFieldsEqual、validationEqual、timesVisible、11条原步骤相等及stepsClosed全部为true；restored=true、restoredRoute=true，人工撤销恢复本次真实preview.before，不使用较早入口plan或必须恢复第一候选的旧假设。

A4已取得独立受控故障的真实GUI证据：仅在临时后端WS fetch注入网络失败，经真实Provider/API送达实际高德SDK页面。6个移动段均NONE，API和补查各6个NETWORK_ERROR；SDK加载并渲染，0实线/6虚线、路线待查询与网络连接失败文案存在，fallbackCanvas=false。注入12次受控失败，额外真实WS HTTP请求0次。此证据不表示操作系统断网、实际高德停机或真实Key失效已经发生或验收。

服务端queryDepart保存公交查询出发参考时刻；前段调整改变后续公交时刻时独立validator给TRANSIT_QUERY_TIME_CHANGED，避免把前次班次当新时刻已确认。补拉引用同次查询候选family，避免混合旧/新两个推荐；singlepath仍[]。重算命中候选已去除replacement.alternatives，实际断言每个alternatives项不再携带整组候选。生成当前选择标为软件推荐，保留所有原时距源数据。

最终统一验证见final-verification/verification.json（2026-10-31T21:11:30.310Z）：10项检查exit0，服务端273/273、规则72/72，Web50状态+35UI+8地图+27路线=120/120，typecheck/build通过。Android最新标准149/149（15 suites、0失败/错误/跳过）、独立JVM164/164，见android/日志与JSON；两组有重合不可相加。最新APK0.4.2/code7/minSdk24，47,295,486 bytes，SHA-256 9F78EF67C2ACDF3D6D18ADA19014A71F7541789A3127186AE61DA6CE86FB1025，见android/android-apk.json。旧146/161/037473证据保留为history，不用于宣称覆盖最新人工撤销修复。原221/109/124基线门槛均满足。

本轮测试隔离事故已披露并处理：planner新导入LocalMapProvider提前加载DB配置，一组测试误用工作区data/askway.db，新增5个精确标记J-1..5账号、3个合成A/B/C景点及其关联测试行，0保存版本。已拆成纯estimate.ts避免配置依赖；测试在getDb前强制resolveDbPath()==临时路径。仅删除可证明本轮测试标记，非测试行计数不变；可恢复备份与核查在工作区 .agent_tmp/route-audit/，未写工作区外。最终报告必须保留此事实，勿删备份。

源文件回滚证据现已完成：rollback/manifest.json包含88份本轮源变更，completeTaskSourceRollbackVerified=true；正确来源为80份成功patch链、1份初始clean HEAD约束、3份完整修改前读取、1份包含4次成功Update和2次明确SetContent literal写入的混合6事件链、3份本轮成功Add来源。rollback/patch-verification.json的88份逐文件核验及四阶段正逆应用均通过，其他阶段哈希不变；生产仅进行reverse check，没有应用回滚。基线保留任务开始时原0.4.2未提交内容，源码按LF/UTF-8规范化，不宣称原始字节或换行完全相同。此前错误地把45行runpure前缀当完整脚本并声称88份完整的结论已撤回，错误前缀与准备事故证据保留；当前88来自全新混合链、正向重放及正逆核验。

独立回滚编译见rollback-builds/：服务端旧源码副本编译exit0，Web旧源码副本typecheck/build exit0；Android旧核心源码副本用完整原run-pure-jvm-tests.ps1实际编译并运行124/124，exit0，候选8994 bytes/121行、SHA-256 28695F589A9AB3C18F40046B63A71697CE26BBAB3F18EF81C28ECA44E9B34531。此前派生harness和错误前缀反证保留为历史。当前APP生产149/164与APK9F78未变。证据覆盖独立源码回滚和上述编译范围；完整AGP/SDK UI及每个回滚阶段状态的全部功能回归未执行，依赖和建议4→3→2→1回滚顺序见manifest。不能用整目录git reset/clean或旧HEAD替代这套本轮源回滚证据；数据/签名/幂等/迁移语义保持。

2026-11-03用户补充确认A7真机流程通过，型号Redmi Note 10 Pro、Android15、应用0.4.2、测试日期2026-11-03。真机操作由用户完成，工程师未启动adb或重演设备操作；此证据与自动回归分开记录。步骤hover时对应片段加粗与Timeline步骤联动属于R4；Canvas地图反向hover不是原要求，不列缺项。

所有构建使用scripts/verify-workspace.mjs、build-all.mjs、build-android-workspace.ps1、run-pure-jvm-tests.ps1；不安装依赖、不使用工作区外TMP/缓存、不自动启动adb。用户已清除原自动goal，并在本轮授权提交Git；提交前回归结果另记pre-commit-2026-11-03/。
