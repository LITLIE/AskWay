# G5 当前009实际综合验收操作准备

2026-11-12；本文件及 integrated-001 工具均为 **PREPARED / NOT RUN**。准备者未操作设备、未启动JDI、未写App状态/Room或提醒时间/计数。根智能体串行执行真实步骤，避免与 live-state 或窗口采集共享65093连接。

## 当前绑定与工具

候选009：`e47556ed9e8198131fd39f833a0e3089311c95f40e22ac7fa6fd77a188e5c3ca`，47,946,022字节，191构建输入。fresh主机回归 `verification/continuation-final-001/host-summary.json` 已通过431/72/Web342/标准440（52fresh）/JVM461，原414标准测试名称全部保留，新增26含最新日期4；重叠Android两套分计。

已有纯Node ADB协议：工作区 `.agent_tmp/askway-g5/device/session.mjs`，只连既有65091、目标127.0.0.1:7555，不启动原生ADB/profile。当前服务 `.agent_tmp/askway-g5/device/backend-live-005/device-backend.mjs` / 65092；当前过程身份应读取current-backend.json并重新检查，不能使用旧exec句柄。原始账号/Room/偏好备份在 `device/before-004/`。

新工具目录：`D:/AAA大三上/软件工程/.agent_tmp/askway-g5/device/integrated-001/`：

- `launch-foreground.mjs --authorized-attach <fresh-label>`：校验active-payload和实际已安装009 SHA、单App PID，登记现有65093→该PID，然后启动新主机JDI探针。stdin只收 `install` / `pair N1 N2` / `pair2 N1 E1 N2 E2` / `restore` / `quit`。不会自动点UI；根应等待armed后以正常UI触发事件。
- `G4ForegroundProbe.java`：从已留存G5 simulation-001复制，仅绑定新目录/009、关闭lambda和被动实际elapsed输出。当前fresh编译产物javap确认 `setupReminderUi$lambda$79` 调用 `AlongRouteReminderAdapter.dismiss()`；82是详情，旧75不能用。固定 install/restore 调用 `G4ForegroundSimulation` 原debug接口，emit-pair构造 `LocationFix(DDFJLjava/lang/String;)V` 的实际签名沿用已验证源；不调用引擎clear/改count/seen/时间/DAO。旧77安全自检+新elapsed投影共78通过，未attach。源码差异在foreground-source-diff.json。
- `capture-stopped-room.mjs --capture-stopped <fresh-label>`：**仅在根通过正常已批准方式停止App后**执行；helper自己不stop/start。校验实际已安装009 SHA，pid必须为空，完整db/wal/shm连读两遍且3次pid为空，字节/presence全部相同；prefs再双读并2次pid为空。只有稳定结果才落盘。主DB必需，wal/shm可以真实不存在；不能伪造空文件。输出到integrated-001/captures/<label>/，prefs为private文件，只打印元数据。边界8项RED→GREEN涵盖运行中/重启/变更/缺失/越限/读失败。

旧G4 launch、device-files和Room checker有65081/65082/65083、旧包/旧目录/固定版本假设，**不可直接启动**。Room checker的只读副本/白名单比对方法可移植，但不能用原生ADB代替本轮纯Node协议。

## 执行顺序与独立预期

1. 冻结009源/资源，读取实际App PID/API32/显示ID、font_scale/ui_mode、偏好SHA、后台counts并记录期望变更。完成其他JDI会话dispose后再使用65093；开始时检查现有forward身份，不跨用户接管。各子步骤新label，截图与主线程View绑定同PID/同显示/同包SHA。
2. A1通过App正常点选：文本搜索、地图自由点、前台位置；按ORIGIN/WAYPOINT/DESTINATION排序并长按移动。独立记录用户点顺序、source、未核验、坐标/停留的合成事实白名单；保存前只读期待值不从App内部state倒推。满5途经、纯锚点、停留17分钟等边界至少各留一组。拒绝权限/断网只用已批准方式并恢复，不能直接往Room造数据。
3. A2/A3用正常模式选择和生产生成：MANUAL、AUTO无建议/有建议、MIXED锁定；逐项预览→采用→撤销→忽略。记录ignored仍忽略、用户锚点保序、五交通方式/未知费用/步骤事实。字体切换使用正常设置UI或已审查的现有tier动作；前后只读state/helper/HTTP ledger对照，没有生成/刷新/外呼增加。backend stdin `catalog-light`只修改独立测试库自有目录停留为5，便于有建议，不修改原业务DB；记录其fixture元数据。
4. A4保存通过正常UI到生产HTTP，再正常Web/Android读取。对独立用户事实逐字段比较，而非只看数量或App自身hash相等。TripRepository、TripSession和TripCacheRepository必须通过正常页面触发，不调用DAO造验收数据。正常退出/停止App后用新capture抓稳定真实Room；冷启动并关闭网络后从实际缓存恢复，记录执行指针、所有用户事实/停留/顺序、旧owner scope和进度保留。恢复网络后读取生产版本，过期proof/幂等/账号旧回调等主机边界有fresh回归，实际交错触发的范围另外记。
5. A5七站：对当前backend stdin发 `fixture-seven`（其生产new/confirm/generate/proof/save准备并写seven-ready.json），用App正常刷新列表/打开该版，不直接替换snapshot。此命令使用既有 `dev/fixtures/along-route-pois.json` 的同七站受控候选，期望有效点≥8（该fixture预期12），记录实际列表过滤/分类配额、≥8点详情和真实SDK图层。API `/__g5_counts` 与counts.json分列本context≤6、同owner真实max≤3，同字体切换前后request/context不增长。七站历史真实16点保留；本轮受控新包不能称新增供应商外呼实证。
6. A6：先用backend stdin `fixture-reminder`（只替换本隔离服务候选，并写reminder-fixture.json），通过正常App规划/保存/打开新游览的两端点：北向0和1200米，7候选在100/220/340/460/580/700/820米。backend的搜索返回0/600/1200米供正常选点。该路径避免旧 `reminder` 命令对journeys.total==2的固定假设；`fixture-reminder`本身不产生主路线，不能把它当App已完成规划。
7. A6具体期望如下。以同journeyId/同App PID贯穿；root另存输入meter偏移预期ledger，日志不输出绝对坐标/Token。提醒槽文字、关闭/详情须实际完整可见，frame current/visible/enabled为true、audioBusy=false；不能把不可见/过期frame零触发作为去重或关闭通过。

| 正常条件与受控输入 | 期望 |
| --- | --- |
| 安装debug source（队列install后正常点定位，源注册由原requestMapLocation触发）；pair 0 20 | first tip，count1、presented=true；根正常点关闭 |
| 同点≥10分钟后 pair 10 20 | 两点真实设备elapsed间隔2–15秒，count仍1、presented=false |
| pair 70 80、190 200、310 320 | 依次新第二/三/四点，各count+1 |
| 在count4通过设置UI关闭提醒，返回同游览；有效新点pair 430 440 | enabled=false、有效位置送达，count4/presented=false；再开启保留4 |
| 开启后pair 430 440、550 560 | 第五/六提示，count5/6；各正常关闭，三档切换交错保留预算 |
| pair 670 680 | 第七有效新点被额度挡住，count6/presented=false |
| 字号设置/返回/隐藏页再回同游览 | count仍6，已提示同点仍不重复，source restore/new install不能退款 |

**十分钟与context过期必须分开处理：** 默认AlongRouteContext TTL=600000ms。第一次提示后等待≥600000真实设备elapsed，期间不得调系统时钟或引擎时间。到时用正常UI“刷新在线路线/内容”更新同一执行版的有效context，再确认same journeyId、engine count和已提示集合保持、frame current/visible为true，再执行重复pair。日志新增 `firstDeviceElapsedMillis` / `secondDeviceElapsedMillis` 可直接对照首次提示和重复输入；若过期而无有效context则该项未测，不能称去重。

8. 改字号前后：关闭前台probe时先 `restore`，以action_result true/sourceAvailable=false且stopped.remoteOutcomeUnknown=false证明，再 `quit`；保持App进程/游览，使用设置/现有tier动作并正常返回，重新安装受控source只重置motion不重置journey engine。不得同时让两个JDI消费者接65093。播放器忙音频必须通过实际有音频的自有地点路线正常播放，纯锚点activities0不能冒充“播放中”；忙状态与大字号/轻提醒共存另留真实截图/只读audio state。
9. A8/收口：实际网络恢复、关闭受控source、精确恢复原font_scale/ui_mode/提醒开关/账号/服务/偏好/Room。源和设备恢复分开；不得pm clear/uninstall。最后新包SHA与上述最终真实矩阵一致，完整文档/注册清单/只读恢复预检通过，再由根标Goal完成。

## 真实Room副本核查方法

新capture的原db/wal/shm保持不可变；SQLite只打开另一份工作区副本，`readonly:true,fileMustExist:true`并`query_only=ON`，quick_check须ok。复制源hash前后不变。检查 `owned_snapshots(scopeKey,versionId,payload)`、`trip_state(scopeKey,executionVersionId,latestVersionId)`、`exec_progress`，所有scope以hash输出，payload只输出schema/字段数/规范化事实hash/匹配布尔。

schema4顶部白名单为 `schema/versionId/versionNo/status/userId/createdAt/fetchedAtMillis/spots/origin/destination/timeZone/warnings/localEstimate/contentWarnings/journeyId/journeyTitle/routeStops/waypointMode/stayEvents/selectionLegs`；字体枚举、沿线POI集合/geometry/context/receipt/proposal/undo/reminder/轨迹不进入业务payload。若wal/shm不存在则按真实存在集合复制，不能要求运行中三件套才叫真实Room。SQLite副本分析本身不证明App冷恢复；必须有正常冷启动/离线页面恢复证据。

保留物理GPS、物理触屏、API34+非线性和instrumentation未执行限制。本轮MuMu与受控合成道路/位置范围来自用户直接批准，全部通过也不称物理真机或供应商实地轨迹。
