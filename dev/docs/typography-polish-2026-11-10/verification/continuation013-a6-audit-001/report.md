# 本轮A6当前012局部证据独立审计

本次仅核对已归档004会话、backend-resume-009所读快照及相关正常UI记录，并写入本独占审计目录。13项事实/来源/边界检查通过，审计失败0；这不表示产品A6通过。`fullA6Accepted=false`、`fullT5Accepted=false`、`fullIntegratedAccepted=false`。审计者没有操作设备/JDI、运行产品测试、修改源代码或主文档。

004的producer、会话和事件都绑定候选012 SHA `3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`。当前探针源/class/原source origin分别匹配producer的42d0e99e…、584af173…、c80b70b6…SHA。backend009的5份生产来源和14份保留原件当前SHA均匹配其binding；其旧A6范围明确只是历史first pair，新App冷启动会新建进程内提醒预算，不能把旧预算计数接到本会话。

| 本次归档事实 | 限定结论 |
| --- | --- |
| emit-pair current/visible/enabled/sourceBound均true，主线程且resumed；实际device elapsed2575945→2578666，差2721ms；两个回调均送达，firstCount0/firstPresentedfalse→最终count1/presentedtrue | 当前受控首对触发了一条提醒；没有验证六条配额或十分钟门槛 |
| LARGE→SMALL，提醒BODY/View5243/display2，实际90→78px，资源78/PX且匹配；epoch2→2 | 已观察这个当前可见提醒文字的局部字号更新 |
| SMALL后count1、starts1/stops0/submitted2、sourceAvailabletrue与pair之后保持 | 这个局部切字号没有改变已记录计数/来源计数；不扩展为全部强状态保持 |
| 后续tier:STANDARD为action_failed，visiblefalse，reason=current_wholly_visible_frame_required，未产生tierAfter | 工具拒绝当前非完整可见视图上的动作，STANDARD切换未验。不能据此推断产品数据丢失 |
| restore成功、sourceAvailablefalse、sourceRestoreConfirmedtrue；quit记录stopped，remoteOutcomeUnknownfalse | 004受控来源已恢复并退出 |
| wrapper退出1、child退出0、session passedfalse；原0字节foreground-session.lock仍保留 | 原失败/守卫证据保留，不把整次wrapper改成PASS，也不删除原锁 |
| 之后正常UI记录“沿途轻提醒”开关checkedfalse | 已观察关闭后的UI值；004没有再投递受控回调来证明关闭抑制 |

UI-safe的slot-ready及small-slot-check是各自时点的正常UI快照；提醒占位文字与禁用按钮不等同于emit-pair时的独立提醒内容证据。本审计未目视新图片，也不把后续占位界面解释成产品提醒数据丢失。

HTTP审计使用保存的实际ledger字节，精确闭区间为 **[2026-11-13T00:09:31.707Z, 2026-11-13T00:15:34.614Z]**，即已结束004 wrapper的startedAt到endedAt。所读ledger共11行，区间内 **0行**。最近区间前行是00:06:43.629的POST /api/map/along-route-poi，首个区间后行是00:17:49.042的GET /api/journeys；均不纳入该闭区间。

所读incoming-http快照SHA为 `8dd4291e5fc6a89ee0081f16ed2f7e34d9c80ea0b4055dd47171578332a76365`，counts快照SHA为 `02f72aed82bb462b154b0665bda7eff2a2eccd92b59b07c6867431533a422033`。counts所读总值为route1/around4/context1/maxAround3/external0，不能当整个提醒预算或后续会话冻结结果。backend009仍可继续记录新请求；这里只保证本审计保存的所读字节，完整readStartedAt/readEndedAt及SHA见snapshot-manifest.json。

只读源码核对还确认action_result的timeUtc在调用动作前创建，resumeMillis在动作结束后加入。所以没有使用某条action_result的timeUtc冒充完整动作的结束时间；正式HTTP结论使用整个已结束wrapper的闭区间。后续005或其他补证同样必须等待自己的session结束，再按实际归档ledger行和自己的精确闭区间核对。

剩余工作保持：

- 当前完整可见提醒上的STANDARD及返回LARGE实际切换/文字与状态复验。
- 同一点重复、六条整次配额、真实elapsed十分钟门槛、关闭抑制和返回后的预算，不能由本次两个回调推出。
- 播放音频与提醒共存、POI/转向/规划preview等强状态，以及完整G5-04/06。
- 当前受控来源虽已恢复，原账号/G4 Room/字号/主题/端口/自有进程最终恢复及整轮A1–A8仍是T7/整体验收工作。
- 005后续证据单列追加，只审计新的已结束会话，不累加为全面PASS。

具体事件、守卫拒绝、13检查、来源SHA、正常UI节点、HTTP区间行和剩余范围见result.json；原始所读004/backend文件保留在snapshots/。本审计不宣称后端日志永久冻结或产品A6全面完成。
