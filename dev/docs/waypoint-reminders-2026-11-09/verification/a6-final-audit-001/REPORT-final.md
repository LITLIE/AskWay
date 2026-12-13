# A6 独立最终证据审计

审计结果：passed=true，证据一致；范围限制见下文。

本报告仅复核现有日志、输入台账、源码、真实Android UI/截图、Room和清理证据；没有执行ADB、控制App/API、改产品或更新阶段完成状态。

四份日志共75行、30个动作结果、23个两点动作；UTC与计数倒退均0，所有两点动作进入current/visible/resumed的真实主线程帧，实际设备两点间隔2451–3026ms。PID10809由前后读数绑定。

首条提示在005提交count1；正式repeat-valid-motion使用10→20m、accuracy1m，经真实有效运动重新经过同地点，仍count1。按初始tap完成到重复tap开始的保守间隔为812.314秒，超过十分钟。

正式观察与执行后独立几何计算：

| 观察 | 移动m | 终点至目标m | 夹角° | 计数 | 呈现 |
| --- | ---: | ---: | ---: | --- | --- |
| repeat-valid-motion | 10.000 | 80.000000 | 0.000000 | 1→1 | false |
| third-tip | 10.000 | 140.000000 | 0.000000 | 2→3 | true |
| reverse-eligible | 10.000 | 140.000000 | 180.000000 | 3→3 | false |
| stationary-eligible | 0.000 | 140.000000 | 方向未知 | 3→3 | false |
| angle-eligible-outside | 10.000 | 102.954103 | 60.944550 | 3→3 | false |
| distance-eligible-outside | 10.000 | 160.000000 | 0.000000 | 3→3 | false |
| fourth-angle-inside | 10.000 | 86.021661 | 54.461436 | 3→4 | true |
| off-valid-motion-real | 10.000 | 140.000000 | 0.000000 | 4→4 | false |
| fifth-tip | 10.000 | 150.000000 | 0.000000 | 4→5 | true |
| sixth-tip | 10.000 | 140.000000 | 0.000000 | 5→6 | true |
| seventh-limit | 10.000 | 140.000000 | 0.000000 | 6→6 | false |

正式reverse/stationary/angle/distance负例均保持count3且两点无呈现；每次正式负例与上一对之间有超过15秒间隔，使旧运动锚点失效。angle外侧约60.95°零触发，内侧约54.46°提交count4；160m外侧零触发，约150m新第五点提交count5，140m第六点提交count6，第七点仍count6并显示额度用完。

008关闭设置后，经页面返回和有效430→440m输入，count4保持、无提示；设置页重开仍关闭。009重新开启及返回后初始count仍4，证明开关/返回没有补额度。

模式编辑器观察手动/自动建议/混合三个启用选项，AUTO与MIXED分别被选择，随后取消编辑；这些操作不替代已有保存/换端/Room证据。

单元覆盖单列：标准414测试中包含提醒Engine16、Motion17、Lifecycle8、Session6、Preference3，共50测试，全部failure/error/skip/stale为0，与独立JVM重叠。本审计未重跑测试。精确150m/60°/严格前方等号、过期/粗略/跳点/自交/gap/旧view/忙音频/隐藏页等保持回归层范围。

007/008/009均有sourceBound的restore成功、sourceAvailable=false及stopped。状态恢复001失败记录保留；002成功，并在重新启动后验证原prefs字节仍一致。最终Room原账号保留、三模式与V4选定事实一致；专用端口/自有进程与隔离DB收尾由已绑定清理结果支持。

范围与限制：

- Input ledger was reconstructed after execution from operator tool history. It is not a predeclared expected-result record; this audit independently derives geometry afterward.
- Session005 exact pair coordinates are unrecovered; its observed80m prompt/count1 are verified without inventing input parameters.
- Observer JSONL has no PID/journey/absolute elapsed or coordinates. Same PID is bracketed by10809 snapshots; journey identity comes from the explicit ledger and stable route UI, not from JSONL alone.
- Result-row timeUtc is initialized before execution, not a completion timestamp. Duration claims use real tap-run completion bounds; pair intervals are actual device elapsed values.
- First five-meter probes and all other exploratory/confounded rows are excluded from successful boundary cases. Reverse-motion ordinal9 committed the second place on its first fix; it still consumed real quota and is retained.
- Fourth positive case has JDI count4/presentedtrue at the current visible frame. Its subsequent UI/screenshot moved to the map or idle text; no fourth prompt screenshot is claimed.
- Fifth UI rounds distance to150m. Independently derived synthetic great-circle distance is near150m; exact150 and60-degree equality semantics are supported by unit tests, not by screenshot rounding.
- Live scene has no library activities (progress0/0) and audioBusyfalse. Busy-audio, old navigation/follow behaviors and complex geometry failures are regression-layer coverage, not live physical movement evidence.
- Once per journey is stronger than the same-place ten-minute cooldown. Different places have no global ten-minute delay; sequential new-place commits under ten minutes are consistent with source semantics.
- physicalGps=false and instrumentationExecuted=false. Real installed Android App/SDK UI consumed explicitly synthetic POIs and positions; no physical GPS or real supplier POI sample is claimed.
- 005 JSONL has no local restore/stopped terminal. Final current-source cleanup is independently confirmed in007/008/009 and final state/process cleanup records.
- Failed cleanup attempt001 remains failed; successful attempt002 and after-launch byte equality are separate evidence. No audit command controlled ADB, app, backend or modified product/final status.


全部275个相关文件的SHA256与字节数见result.json.evidenceBindings；报告不输出原prefs、认证或密钥。

初次审计的宽泛setValue检查把JDI连接参数的hostname/port/timeout赋值误判为Android写入。复核第331行后已确认它们仅修改宿主连接参数，不写远程quota/seen；初次result.json和REPORT.md保留，最终审计以result-final.json及REPORT-final.md为准。
