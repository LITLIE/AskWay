# 候选012：004完整站点位图会话独立审计

本次完成110项限定来源/实际记录/像素/状态检查，失败0。Root实际004会话的三个样本、LARGE→SMALL→LARGE与正常quit均成立；审计者只读取既有文件并目视原图，全部新增文件仅在本目录，没有执行设备、ADB/JDI、HTTP、数据库或产品测试。审计通过不等于完整A7、T5、G5-04/06或整轮通过。

来源共294条，其中74份完整快照与220条只读文件引用，存在重叠；不能当作294个独立产品文件或测试。见sources.json及snapshots。实际交付APK47,946,022字节/SHA `3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`，191构建输入当前字节匹配。004 producer/session中的28输入/类/SDK绑定当前保持，实际安装摘要、API32、App PID3544由Root原采集调用记录支持。本审计没有重新安装或查询当前设备。

| 样本 | 实际配置/资源px | 整框与SDK状态 | 位图 |
| --- | --- | --- | --- |
| v5-large-before-004-001 | LARGE，fontScale1.0，API32，夜间uiMode33，BODY45/TITLE60 | display2，Map328×220dp全框，top387px | 编号0–11的12张真实SDK赋值Bitmap，均144×144px |
| v5-small-after-004-001 | SMALL，同配置，BODY39/TITLE51 | 同host/MapView/SDK/Scene，Map328×220dp全框，top290px | 12张Bitmap字节与LARGE不同，白色数字字形缩小；框仍144×144px |
| v5-large-after-004-001 | LARGE，同配置，BODY45/TITLE60 | 同SDK对象、相机、站点/Polyline；top恢复387px | 全12张PNG按编号恢复到第一LARGE完全相同字节，但descriptor/Bitmap对象已更新 |

整个会话为6条命令、6条成功ACK、3个可用样本、正常quit、exit0、session available/completed=true与failed=false；自身65093 forward移除exit0。没有用旧失败样本或单个available文件充完整会话。

同一JDI连接中host123、online5541、AMap5542、MapView5545、Scene5543保持；12个station Marker/MarkerOptions及其keyHash逐项保持，11条Polyline ID、camera target hash、zoom12.983012、tilt0/bearing0、ownerScopeKey与epoch4保持。Map在屏幕上的top随正常文字重排变动，不能把top必须相同作为保留状态的规则。此采集器没有导出完整条件/选择/进度/提醒/音频状态，也没有证明所有业务数据或HTTP预算强状态。

每一站点实际Marker.getOptions().getIcon、Marker.getIcons()[0]和当档缓存为同一descriptor对象；getBitmap返回真实未回收Bitmap，descriptor与Bitmap尺寸相同，实际PNG字节/sha全部吻合。36张位图均解码检查原RGB/RGBA像素，没有重新绘制或缩放。当前map_glyph_min为48dp，density3对应144px，三个字号都由最小框支配；因此本组证明位图文字内容更新，**没有证明框尺寸随本次字体变大**。

PNG中不透明白色字形包围框在SMALL时缩小，LARGE恢复。该测量是栅格字形边界，不是临时Paint.textSize：Bitmap不保留Paint，`bitmapTextSizeMeasured=false`仍必须保留。BODY45/39/45来自实际Android资源调用，不能独自当作Bitmap内部Paint测量。实际不透明white与brand `#087EAB`像素存在，其基本文字色对比度为4.58243:1，超过4.5；这不覆盖所有抗锯齿边缘、半透明叠加、底图、全界面或原生GPU纹理。

直接目视三张新原App1080×1920截图及编号0、10的六张原位图：当前可见的9/5/10/3/8等字形清晰，小档字形更小，大档恢复；播放器的播放/停止入口可见。地图中存在站点标记叠压，顶部11在地图边缘被裁切，不能据此称所有12个编号或每个地图触摸目标均可达。大档截图的顶部回中与下方图例也不是完整可见范围。截图不是合成图或旧包重用，但这组原图目视仍不是完整系统压力/浅深/触摸/SDK全层验收。

## POI关联仍缺

三份glyph.json全部只有12个station icons，**没有poi-number、poi-graphic或memberIdHashes**。SMALL原截图明确显示“沿途查询已过期，可明确刷新在线路线后再查询”。因此本组不能建立POI→SDK marker关联，不能证明聚合数字或POI选择/类别切换缓存更新。

已只读核对backend011公共结果最后gen2受控响应：冻结快照中最后gen2响应（HTTP序号48，时间2026-11-13T14:44:16.592Z，context SHA `2e1cc679eaec60113cddd406b9fdbbb9c67e16cc63695d589f76ab46d3ae1d33`）的2个PARK点，分别为g5-busy-1/2，均只含一条leg11 positions；必要名称/typecode/coord与当批合成候选一致，unknown rating/summary未补值。当前fixture文件SHA为d67f9ada…，明确选择gen2；受保护原件4fff4123…仍保持，两个文件本来不同，不能写“fixture来源未变”。fixture文件里的proposedOnly/未执行标志未被本审计改写；实际加载/受控使用依据选择与响应日志分列。

注意：冻结的最新gen2响应HTTP序号48/14:44:16.592Z晚于本glyph区间，不得追溯当成此会话SDK输入。区间前最近gen2响应为HTTP序号43/2026-11-13T13:53:46.475Z，同为2点/每点一条leg11 position；它的POI查询在截图时已过期。两份响应都没有本会话的SDK成员hash，均不作关联通过。

Java源确认memberIdHashes使用实际opaque ID的UTF-8 SHA256，旧state结构fingerprint不是该算法。本审计可计算当前两个公共opaque ID的SHA，但没有实际POI成员hash可以匹配，关联项明确false；不能用两份空集合或station keyHash替代。

## HTTP与未接受范围

所读ledger在实际闭区间 `[2026-11-13T14:31:51.441393300Z, 2026-11-13T14:32:23.370443900Z]` 记录0行，覆盖三次样本和中间两次字体切换。ledger/counters按本次读到字节封存，源服务仍可继续写，不声称日志永久冻结或全部操作零HTTP。当前累计route/around/context/max等数值只按快照记录；旧生成、读取和明确刷新不归字体调用，也不与本闭区间混称。

原001的STATION_NUMBER_REQUIRED、002的中断/VMDisconnected与003的FULL_SHOWN_HOST_REQUIRED失败会话和锁均保留为失败，未关闭为正常完整会话。003实际裁剪后Root重新摆位的证据与本次004完整采样分列。39项工具主机守卫是工具验证，不能加入产品回归数量。

`nativeRendererVerified=false`、Bitmap内Paint未测、Canvas未执行、cluster/POI关联未接受、TouchDelegate与兄弟遮挡未测都保持。完整A7/G5-04/G5-06/T5/综合链路/整轮仍false；物理GPS、物理触屏、API34+非线性、instrumentation和真实IME保持NOT RUN。本审计不改主文档、源代码、旧证据或Goal。
