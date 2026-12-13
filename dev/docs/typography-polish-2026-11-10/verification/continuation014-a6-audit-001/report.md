# 当前012：004/001与005/003 A6实际证据独立审计

本审计完成40项来源、事实和边界检查，失败0。`passed=true`表示所列限定证据与归档一致；`fullA6Accepted=false`、`fullT5Accepted=false`、`fullG504Accepted=false`、`fullG506Accepted=false`、`fullIntegratedAccepted=false`。没有把wrapper退出0当作完整业务验收。审计者没有操作设备/服务、执行产品测试、修改主文档或Goal。全部写入仅发生在本新目录。

004首条、005的关闭分段和最新003都绑定候选012 SHA `3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`。三份session的记录PID均3544。005/002只有ready/quit/stopped，未安装来源、没有位置投递，不作为“关闭有效位置”证据；实际关闭投递发生在005/003的00:47:25 UTC。004/001的wrapper失败与原锁保留；005/003的成功恢复结尾单列，不覆盖历史。

两份原聊天完整终端回显由根任务通过read_thread取得，原JSON保存在snapshots/authority/。004来源turn为`01a1d236-b203-71b0-95e9-a754e2965210`、item为`exec-179ec8ee-21bf-4c43-b4eb-0c3636dd4794`；003来源turn为`01a1d259-f62e-7ec2-bc65-d7b98f13be5c`、item为`exec-4845b7a5-6da5-4034-85a2-e0cde07340e9`，同一来源chat `01a1d21b-55b2-7d02-bcb2-670225a9cfe5`。ANSI控制符被移除；80列终端换行会产生重复字符，因此本审计没有拼接碎JSON。每条实际JSONL的唯一timeUtc、顺序和完整独立命令行分别绑定，004的6条与003的20条命令全部与armed/outcome顺序吻合。详见004-command-input-binding.json及command-input-binding.json。

| 限定项目 | 实际记录与结论 |
| --- | --- |
| 首条提醒 | 004实际`pair 0 20`，主线程/resumed/current/visible/enabled/sourceBound均true。设备elapsed2575945→2578666、间隔2721ms；count0→1、presented=true。保留原wrapper退出1，不改为PASS。 |
| ≥十分钟同点不重复 | 005实际再次`pair 0 20`，两回调在有效可见帧送达，enabled=true。首个fix5459440减004首次第二fix2578666为**2,880,774ms（48分0.774秒）**，大于600000ms；count1→1、presented=false。正常context刷新记录保留，不把过期frame拒绝当去重。该限定同点结果有两份真实输入来源，非目录名称推断。 |
| 关闭有效位置零新增 | 003关闭状态实际`pair 120 140`，current/visible/sourceBound=true、enabled=false，elapsed4640043→4642483、两个回调送达，count1→1、presented=false。UI-safe显示“沿途轻提醒已关闭”，两按钮disabled。稍后开启时相同`pair 120 140`在有效帧count1→2、presented=true，且实际UI显示公园2，提供同输入正向对照。中间正常恢复来源/返回设置/重新打开与刷新均保留。 |
| 三档实际BODY资源 | 005公园2上的SMALL→STANDARD→LARGE实际78→84→90px，resource同值/PX、matched=true。两次切档导出的count2、epoch2、View5278/display2、sourceAvailable/sourceBound、starts1/stops0/submitted4均保持。004使用View5243，**跨004/005同View=false**；不能称原跨会话View始终相同，也不扩展为全部业务强状态。 |
| 正常关闭公园3后同点抑制 | 003`pair 240 260`实际count2→3、presented=true，原PNG/UI-safe显示公园3。正常tap关闭于01:15:55.107结束；后续UI为普通接近地点占位文字、两提示按钮disabled。紧接着相同`pair 240 260`在current/visible/enabled/sourceBound=true的帧送达，count3→3、presented=false。 |
| 六条及第七点 | 后续真实输入360/380、480/500、600/620分别产生count4、5、6，对应公园4、5、6 UI-safe；各自正常关闭后的相同输入零新增。重复600/620保持count6。**第七点720/740**有效帧投递后count6→6、presented=false；原UI显示“本次游览的6条轻提醒已用完，仍可查看沿途列表”，两按钮disabled。受控fixture七点为100/220/340/460/580/700/820米，与每对第二fix的80米前方关系一致；不声称物理GPS或供应商新返回。 |
| 来源恢复及forward清理 | 004和003均有正常restore result=true/sourceAvailable=false/remoteOutcomeUnknown=false，最终stopped/UNKNOWN=false。各session记录自己的65093 forward --remove退出0、error=null、cleanupDiagnostic=null。005原锁不存在；004原失败锁保持。只接受已记录的本会话清理，不把它当最终API reverse/原账号/G4 Room恢复。 |

003日志实际SHA为`b1d4fdd81984fad1d0e9e0e3ac9b5d96a5d51185b73bba1d0ecceabf27268aef`，与session的logSha完全一致。三份producer的源/主class SHA与所读实际文件吻合。backend009的originals14份、preserved14份、productionSources5份当前字节/SHA全部匹配；凭证原件只做字节摘要核对，未复制或输出其内容。

切档前后保存的HTTP快照为01:03:27.825与01:03:55.443 UTC，rows与counts完全相同：incoming33、route5/around16/context4/max3/external0。本次读取的有限ledger在这个闭区间内0行。003整个已结束wrapper闭区间为**[00:42:35.552, 01:18:57.789] UTC**，所读ledger有21行：GET trips4/attractions4/guides4/journeys2、POST refresh-intent4/map-along-route-poi3。不能称整个003会话零HTTP；刷新意图与正常读取不归切档重建预算。action_result的timeUtc在调用前创建，resumeMillis在结束后加入，本审计没有把timeUtc冒充动作结束时间。后端仍可继续写ledger，归档只保证本次所读字节，完整时间/SHA见snapshot-manifest.json。

独立直接目视5张原PNG：公园2SMALL/LARGE、公园3LARGE、公园3正常关闭后、六条额度提示。提醒正文和相关关闭/详情均完整可读；LARGE两按钮正常换成两行。公园2LARGE的下方主导航存在被播放器部分遮挡的未完整显示范围，本审计仅接受提醒面板，不扩写为全部滚动/导航/fullT5。图像没有合成、重绘、缩放或接触设备。其余公园4–6仅本次核对实际UI-safe，未冒称全部新增目视覆盖。详见visual-review.json。

两次守卫拒绝完整保留：004 STANDARD在visible=false时被current_wholly_visible_frame_required拒绝；003的第一次240/260在current=false时被同一守卫拒绝。它们均UNKNOWN=false，没有放宽守卫或退款预算。003之后正常context刷新、实际可见摆位后240/260成功，历史拒绝仍存在归档。

未接受范围明确保留：

- 本组session没有独立导出journey/owner身份。相同记录PID、受控fixture、连续count及来源绑定不能替代完整强状态字段；相关fullG5-04/06仍false。
- 本004/005闭会话审计没有接受“离开页面后重开不补预算”。根任务后续continuation014的真实state采样需按它自己的结束session与前后identity独立审计。
- 全部位置动作audioBusy=false，没有播放中音频共存实测，audioCoexistenceAccepted=false。
- 完整A1–A8/T5/T6、原账号/G4 Room/字号主题/权限/自有API reverse和进程最终恢复仍未完成。
- 物理GPS、物理触屏、API34+非线性平台、instrumentation、真实IME保持原NOT RUN限制。

本目录保存95份完整来源快照以及主文档3份只读摘要；audit.mjs只使用Node内置文件/摘要库。它是一次性归档入口，不应覆盖重跑。verify.mjs可重复只读验证归档摘要与结果字段，验证结果另见artifact-verification.json。
