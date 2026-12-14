> **2026-12-14 官网统一管理**：品牌官网 3.3.0 位于 [askway-site/](askway-site/README.md)，与业务 Web 规划端 `askway-web/` 独立构建。提交 `askway-site/` 到 `main` 后，GitHub Actions 自动发布至 [litlie.zh.kg](https://litlie.zh.kg)。应用 0.5.0 的近期改进和验证见 [发布加固记录](docs/release-hardening-2026-12-10/verification.md)。

> **2026-11-30 产品体验改造 0.5.0**：发现、社区与管理、跨端路线采用、Windows客户端和图标A已实现。当前交付及逐项验收范围见 [本轮报告](docs/product-experience-2026-11-29/REPORT.md) 与 [交付说明](交付/AskWay-0.5.0-product-experience/README.md)。以下G5文字保留原时点，不代表0.5.0当前状态。

> **Git接续入口（2026-11-20）**：[HANDOFF.md](../HANDOFF.md)。当前G1–G5已收口，验收包为019，状态与范围以接续说明为准。以下“关闭前的历史记录”内版本和未完成表述仅对应原时点。

> **G5已完成（2026-11-20）**：用户三批人工补验均回复“没问题”，并明确要求“直接标记G5完成即可”。按此验收范围关闭，当前验收包为019。未执行定量与设备项目保留真实状态；详见[完成记录](docs/typography-polish-2026-11-10/G5完成记录-2026-11-20.md)。

## 以下为关闭前的历史记录

> 当前本轮人工验收版本为016，用户复验已通过。[验收版APK](交付/AskWay-0.4.2-typography-polish/AskWay-0.4.2-accepted-debug.apk) · [验收汇总与范围](docs/typography-polish-2026-11-10/验收汇总-2026-11-16.md)。严格G5矩阵及未执行项目仍按报告分列。

# 问途 AskWay 0.4.2

2026-11-16：本轮人工功能检查与两项缺陷复验已完成。当前验收版与候选016字节相同；旧开发检查点在下文保留，各自只对应原候选和原时点。

2026-11-14 065有限矩阵续接（文档时点2026-11-14T03:42:56.336Z）：当前013仍为47,809,922字节/192输入，SHA `883e24d539a4c94d286385d3ca6eb955544a76c3eab8345ae8aeb91df3c1c10b`，实际安装范围沿用获准MuMu Android12/API32。[续接检查点066](../../.agent_tmp/askway-g5/resume-checkpoint-066.json)记录当前PID29573/display7/fontScale1.0/night yes/LARGE/online consent true、prefs738原SHA、无JDWP forward；这是记录时点，不声称进程永久存活。本次仅更新六份文档，没有产品测试、设备、系统设置、HTTP或进程操作；Goal仍active，完整T5/T6/T7与整轮未完成。

[059暗色font1 Canvas独立审计](docs/typography-polish-2026-11-10/verification/continuation059-canvas013-dark-audit-001/report.md)已封存：707份源/75,175,123字节、程序40/0，另记4个PNG核心像素和4张原图。013同连接L→S→STANDARD→L、四Paint45/39/42/45px、完整984×660 host、normal quit/清理成立；四图数字0–6七板分开，装饰名完整显示或整体省略，无旧51长名/底板过绘。核心white/brand比4.58243:1仅属实际不透明核心，不充抗锯齿边缘、透明SDK hit或完整A7。旧051/012视觉FAIL不改判；原056首次root记录器binding.inputs后置TypeError仍wholeWrapper=false/exit1，helper已成功不能补写整caller PASS，后续独立恢复true/738原XML另记。

| 当前013地图范围 | 已有执行结果 | 独立审计边界 |
| --- | --- | --- |
| 深色、系统1.0 | Canvas L/S/标准/L已normal quit；SDK仅已有LARGE单帧观察 | Canvas仅059有限40/0+4图已关闭；SDK深色1.0完整三档仍待 |
| 浅色、系统1.0 | [SDK L/S/标准/L](../../.agent_tmp/askway-g5/device/assigned-glyph-current013-008-preparation/sessions/glyph-sdk013-light-font1-001/run.json)与[Canvas L/S/标准/L](../../.agent_tmp/askway-g5/device/assigned-glyph-current013-008-preparation/sessions/glyph-canvas013-light-font1-001/run.json)均normal quit/exit0 | 064多config独立审计进行中，执行PASS不等于独立全通过 |
| 浅色、系统2.0 | [SDK single LARGE](../../.agent_tmp/askway-g5/device/assigned-glyph-current013-008-preparation/sessions/glyph-sdk013-light-font2-001/run.json)与[Canvas single LARGE](../../.agent_tmp/askway-g5/device/assigned-glyph-current013-008-preparation/sessions/glyph-canvas013-light-font2-001/run.json)均normal quit/exit0 | 只本配置single LARGE；064仍进行中 |
| 深色、系统2.0 | [SDK single LARGE](../../.agent_tmp/askway-g5/device/assigned-glyph-current013-008-preparation/sessions/glyph-sdk013-dark-font2-001/run.json)与[Canvas single LARGE](../../.agent_tmp/askway-g5/device/assigned-glyph-current013-008-preparation/sessions/glyph-canvas013-dark-font2-001/run.json)均normal quit/exit0 | 只本配置single LARGE；064仍进行中 |

060/061/062三个独立ROOT各setup和originalTrueRestore的wrapper/driver均PASS、完整core与原738字节XML恢复。[064系统精确还原](docs/typography-polish-2026-11-10/device/continuation064-map-matrix-original-system-restore-001/result.json)确认font1/night yes/LARGE/consent true及原prefs SHA `8c807c511776701011dfd5f4152fa3f9ae2ec510fddbbd16ca99c042ee8d611f`、无JDWP；不等于原账号/G4 Room/全部设置权限端口进程最终恢复。064独立报告当前仍pending，本段不为未生成文件造链接，也不接受未核验的形状、POI类别/成员、透明点击或全G5。

[063受控定位准备](../../.agent_tmp/askway-g5/device/planning-location-current013-063-preparation/README.md)已封存为HOST_READY_DIAGNOSTIC_ONLY，canInstall=false、coreCaptureComplete=false、metadataCaptured=false，不能直接替换Planning source或宣称MyLocation三角色通过。下一个具体入口为[只读verify](../../.agent_tmp/askway-g5/device/planning-location-current013-063-preparation/verify-prepared.mjs)，root完整review后可使用[run-metadata.mjs](../../.agent_tmp/askway-g5/device/planning-location-current013-063-preparation/run-metadata.mjs)的固定`--authorized-planning-diagnostic 883e24d539a4c94d286385d3ca6eb955544a76c3eab8345ae8aeb91df3c1c10b <fresh-label>`；只有实际完整元数据/core/Room-budget与新的reviewed lease齐备后，才另行讨论I/O slot替换，本轮没有install/emit/restore授权入口。

原PK13身份/192输入、[055标准455/53fresh与476JVM/41focus/22媒体同字节](docs/typography-polish-2026-11-10/verification/continuation055-map-build-audit-001/result.json)范围保留；server431/rules72/Web342/browser97/G4独立37与既有布局35沿用，不为地图显示或文档改变重跑。当前完整SDK深色1.0三档、013已填充POI/cluster/选择/详情/透明命中、1.3复杂表面、完整窗口尾段/48dp/256字与输入-播放-比较强状态、完整A1九格及AUTO/MIXED/应用保存/自由点非零停留跨端冷离线/A6、T7原账号G4 Room设置端口进程和只读回退仍未完成。

source-delta目前仍是2026-11-14T01:16:03.068Z/128登记的旧检查点；当前登记130/53原件已发生变化。本次不修改source-delta，文档稳定后需刷新到新的current checkpoint，不把它当不可变Final或整轮收口证明。以下全部原文/旧时点保留，旧“当前/未执行/FAIL/PASS”只对应其原包与原范围。


2026-11-14 058当前文档同步（2026-11-14T02:36:40.102Z）：**当前候选013**为47,809,922字节/192输入，SHA `883e24d539a4c94d286385d3ca6eb955544a76c3eab8345ae8aeb91df3c1c10b`，已在获准MuMu Android12/API32实际覆盖安装。[安装记录](docs/typography-polish-2026-11-10/device/candidate-013-map-visual-install-001/result.json)核对设备SHA与归档一致，Room主库/WAL/SHM完整字节及738字节偏好保持，[pre13完整备份](../../.agent_tmp/askway-g5/device/pre-candidate-013)保留；这不等于原账号/G4状态最终恢复。当前记录display7，Goal active、fullUpgrade=false，完整T5/T6/T7及整轮仍未完成。

[051 Canvas限定审计](docs/typography-polish-2026-11-10/verification/continuation051-canvas-paint-audit-001/report.md)为50条程序语义/0失败、4张原图；同连接四个实际Paint在L→S→STANDARD→L为BODY45/39/42/45px。旧012/API32/font1/深色四图的长站名与数字板严重叠压明确FAIL，不能通过完整A7/G5-06。049[受控前置](docs/typography-polish-2026-11-10/device/continuation049-canvas-setup-001/result.json)与[精确恢复](docs/typography-polish-2026-11-10/device/continuation049-canvas-original-restore-001/result.json)true→false→true，恢复XML738字节与原SHA `8c807c511776701011dfd5f4152fa3f9ae2ec510fddbbd16ca99c042ee8d611f`逐字相同；前置设置不是普通隐私UI，也不是全原G4恢复。

052仅9文件最小地图显示修复：旧191构建输入中4变/187保持，加1个MapLabelLayout主源成为192；2个真正新路径登记为原不存在，当前130登记/53真实pre-G5原件保持。[055独立主机审计](docs/typography-polish-2026-11-10/verification/continuation055-map-build-audit-001/report.md)分列RED40/6、focused41/0、JVM476、93源码检查、fresh标准455/53（fail/error/skip/stale0，旧440全部名称保留）；[22媒体/Native实际解压比较](docs/typography-polish-2026-11-10/verification/continuation055-map-build-audit-001/apk-assets.json)的20音频+2SO完整字节/SHA均相同。Node431/rules72/Web342与browser97+G4独立37/G5布局35继续沿用未受影响的来源绑定，不宣称本次文档同步重跑。

[057搜索三角色限定审计](docs/typography-polish-2026-11-10/verification/continuation057-search-roles-audit-001/README.md)只绑定012：正常preview→local confirm→选中新名称/未核验行→取消→完整记录GET事实保持，ORIGIN/WAYPOINT/DESTINATION三例通过；没有应用/保存，也未独立读取私有确认坐标来源，不能扩大为013完整A1。旧050输入前可见性失败、053列表未暴露的确认行失败与[正常恢复](docs/typography-polish-2026-11-10/device/continuation053-search-normal-recovery-001/result.json)及[后续取消恢复](docs/typography-polish-2026-11-10/device/continuation054-search-cancel-recovery-001/result.json)保留原范围。

当前013 [056 SDK原图](docs/typography-polish-2026-11-10/device/continuation056-sdk-full-dark-large-001/screen.png)及[native full guard](docs/typography-polish-2026-11-10/device/continuation056-sdk-native-full-guard-001/result.json)已取得：font1/深色/LARGE、328×220dp、top351px，数字板仅此单样本视觉分开。008/056新13采集器仍按准备/进行中范围记录；013 Canvas、系统2.0与浅色、SDK实际触摸和完整强状态尚未验收，不能据此关闭13完整T5/T6/A7。

[48源码恢复检查点](docs/typography-polish-2026-11-10/verification/continuation048-source-rollback-checkpoint-001/result.json)是128登记/127文件的旧时点；现在130且源码和文档已变，source-delta仍为2026-11-14T01:16:03.068Z旧检查点，本同步不改它，最终必须再刷新/只读预检，不能称不可变最终清单。原账号/G4 Room、字号主题权限及端口/自有进程的T7最终恢复未做。[六文档完整修改前备份](../../.agent_tmp/askway-g5/continuation058-docs-before-001/manifest.json)和SHA保留。以下同步前原文均作为历史时点，不代表013当前完整验收。

2026-11-14续接至030实际审计与048 Canvas设置尝试（文档同步时点2026-11-14T01:03:25.256Z）：候选012仍为47,946,022字节/191构建输入，SHA `3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`。本次只同步已有证据，未修改产品源码、资源或APK，未执行新产品测试、设备、浏览器或进程动作；Goal active、fullUpgrade=false，完整T5/T6/T7仍未完成。

[030 pinch与聚合字形独立审计](docs/typography-polish-2026-11-10/verification/continuation030-pinch-cluster-audit-001/REPORT.md)已归档通过，9546项离线证据断言、562份源快照/75,295,387字节、24个原PNG。真实双指14事件、1181ms、正常UP，zoom14.008436→13.092145；同pinch连接保持V7/owner/路线/七站/六Polyline及预算。其后独立glyph连接内3个真实CLUSTER各4成员，12个公共item.id直接UTF-8 SHA与实际成员精确联结，L→S→L的BODY45/39/45px及聚合“4”原PNG/解码像素恢复；不跨两条JDI连接比较对象ID。两个封闭采样区间HTTP/sample starts均0，累计66次/11contexts、各≤6、owner并发≤3、external0。蓝station仍明显叠压，fontScale1.0/深色范围成立；Canvas、系统2.0浅深、GPU上传或Bitmap内Paint textSize均未接受。旧027触摸前守卫失败、026单点与旧004/005范围原样保留，不重跑已完成pinch/cluster。

033–038已取得限定表面：[seven-12详情](docs/typography-polish-2026-11-10/device/continuation033-poi-last-detail-observe-001/result.json)可读“未定位，按路线起点顺序显示”及导航/加入/关闭；[034目标草稿窗口真实View](docs/typography-polish-2026-11-10/device/continuation034-poi-join-native-002/run.json)和[038插入位置真实View](docs/typography-polish-2026-11-10/device/continuation038-poi-result-native-001/run.json)绑定012/API32/LARGE/fontScale1.0/深色。这里只接受已显示详情、加入目标、插入与确认表面，不关闭完整分类循环/全尾段/正常动作或全A5。[034 full-five捕获](docs/typography-polish-2026-11-10/device/continuation034-poi-full-five-result-001/result.json)最终显示旧三LIBRARY/一途经规划页，[038 limit捕获](docs/typography-polish-2026-11-10/device/continuation038-poi-limit-observe-001/result.json)实际为确认加入草稿弹窗；passed只表示采集成功，交叉核查补齐[038正常确认后的Snackbar](docs/typography-polish-2026-11-10/device/continuation038-poi-confirm-add-001/result.json)：同原七站/5已确认途经点场景显示“无法加入途经点，请核对上限、重复地点与当前状态”，接受正常确认后通用拒绝及仍5的限定事实；不唯一归因为上限，也不记专门“最多5”错误通过。034旧一途经场景继续不算满5，目录名不代替实际结果。

041–043已完成一格真实候选边界：[正常SDK长按](docs/typography-polish-2026-11-10/device/continuation041-map-longpress-001/result.json)产生起点MAP_PICK/未核验候选，[确认候选](docs/typography-polish-2026-11-10/device/continuation043-candidate-confirm-001/result.json)仅进入编辑草稿，[受保护HTTP边界](docs/typography-polish-2026-11-10/device/continuation043-candidate-boundary-http-001/result.json)核对服务端草稿及保存V7仍为原七站，随后[取消编辑](docs/typography-polish-2026-11-10/device/continuation043-editor-cancel-001/result.json)。尚未apply/save，不充自由设点九格/排序/正式保存链；早期041 reach失败保留。

[048受控Canvas前置设置尝试](docs/typography-polish-2026-11-10/device/continuation048-canvas-setup-001/result.json)实际exit1，046控制器仍遇UNKNOWN_COMPLETE_LIST_TYPE，在setter前拒绝，mutationAttempted=false、unknown=false。真实prefs前后均738字节，SHA `8c807c511776701011dfd5f4152fa3f9ae2ec510fddbbd16ca99c042ee8d611f`一致，自有65093 forward已清理；未发生需要回改的偏好写入，也未取得完整core或正常用户同意流程/Canvas测量。046主机准备不等于实际设置成功，root继续只读诊断未知类型，Canvas保持NOT RUN；旧036/040诊断及全部失败原件保留。

[048只读完整类型扫描](docs/typography-polish-2026-11-10/device/continuation048-canvas-inventory-001/result.json)已实际exit0、scanComplete=true，未调用应用方法、未修改偏好或导出部分core；定位executing.onlineJourney.validation为Gson LinkedTreeMap、progress为Kotlin EmptyMap，同时保留ListBuilder节点。[Gson Node字段元数据](docs/typography-polish-2026-11-10/device/continuation048-gson-node-metadata-001/result.json)只读采集成功，自有forward已清理。049正按确切实际类型准备支持，不计setter成功或Canvas通过。

最终剩余为Canvas与系统字体浅深/站点遮挡、完整额外窗口与滚动尾段/强输入播放选择状态、自由设点剩余格及AUTO/MIXED完整链、A5完整分类/失败恢复/动作、自由点非零停留跨端与冷离线，以及T7最终清单/只读恢复/原账号-G4 Room-设置-端口进程恢复。既有回归431/72/342/440（52fresh）/JVM461、browser97/G4独立37/G5布局35及V5/V6库内Web11/冷36/断网38、提醒014/015/017/67项限定审计分列沿用。

当前source-delta.json仍是2026-11-11T03:13:24.452Z/118登记的旧清单，未由本次刷新；较晚128登记/53完整原件来源审计不等于该最终清单已匹配当前文档。真正pre-G5原件、旧证据、封存helper与最终清单本次只读。以下旧段落保留原文，旧“进行中/NOT RUN/当前”只对应各自时点。


2026-11-14十二POI字形独立审计收口（文档时点2026-11-13T19:11:14.280Z）：[审计报告](docs/typography-polish-2026-11-10/verification/continuation026-poi-glyph-audit-001/report.md)和只读verify均退出0；150份真实来源及完整SHA副本、14份分析产物、旧005的246个只读引用核对。三样本各7个station序号0–6和12个单点POI，同连接19个Marker/Options、地图和六Polyline保持；57个icon引用、33个PNG原字节/CRC/尺寸/解码像素通过。公共item.id直接UTF-8 SHA与12成员/类别精确联结。BODY45/39/45px、TITLE60/51/60px；站点数字和四类符号payload小档改变、回大档恢复，同档每类3点共用PNG。

地图全框仍有明显站点/POI叠压，所以不接受全部19标记可读、GPU赋值成功或Bitmap内Paint实测。这里是单点图层字号/成员证据，聚合数字、Canvas、完整类别循环/详情/触摸/系统字体浅深与完整A5/A7仍未关闭。旧004失败锁、误名twelve实际9和触摸前守卫失败均保持原范围。此前028记录的“独立审计进行中”是当时时点，以上为最新收口；产品/资源/APK未变，无产品重测，Goal active、T5–T7和整轮未完成。

2026-11-14新增限定验收（香港日期；文档时点2026-11-13T19:02:49.070Z）：[忙音频与活提醒换档独立审计67/0](docs/typography-polish-2026-11-10/verification/continuation022-busy-tier-audit-001/result.json)已封存并只读复验67项/0失败，接受020正常Play忙音频0→0与正常Stop后0→1、021活提醒39/42/45px。020完整会话仍失败；最后关闭没有投递tap，原失败保留，scene/audio实例在这组未输出，完整A6不关闭。[七站实际负例独立审计37/0](docs/typography-polish-2026-11-10/verification/continuation024-seven-negative-audit-001/result.json)37项/0失败接受同V7七站/六实际采样：19个不同raw真正返回，七应用负例均排除，采样圆外第八例未返回，最终四类各3共12；公开geometryRevision是上下文绑定引用，不能直接等于手算道路digest。

[完整十二POI字号会话](../../.agent_tmp/askway-g5/device/assigned-glyph-current012-005-preparation/sessions/glyph-seven026-all12-001/run.json)正常六命令、三样本及quit退出0；[实际全部四分类复选](docs/typography-polish-2026-11-10/device/continuation026-all-categories-001/result.json)已实际复勾公园，四类均选中。L→S→L三次真实SDK各12个POI成员，BODY资源45/39/45px、fontScale1.0/深色/display5；Map全框984×660px分别top566/308/566、相机zoom14.008436保持。原图明显存在站点和POI叠压，全框不等于无遮挡，nativeRendererVerified与Bitmap内Paint实测保持false，独立成员/位图审计进行中；聚合数字、Canvas、系统字体浅深和完整A7仍缺。此前004的9成员首Large样本只窄接受，后Small地图裁剪导致完整会话失败；identity17名含twelve的末样本实际仍为9，“显示全部已取得地点”不是复勾分类，不能记9→12同连接通过。[受控HTTP/采样冻结](docs/typography-polish-2026-11-10/device/continuation026-sdk-http-window-001/result.json)累计60次来自10个上下文，分别≤6、owner在途≤3、external0；不作整段永久零HTTP。

[手势采集绑定失败原记录](../../.agent_tmp/askway-g5/device/map-pinch-current012-027-preparation/sessions/pinch-seven027-001/run.json)在触摸投递前守卫拒绝；将供应商fixture gen3等同客户端查询计数是采集绑定错误，且旧查询已过期。旧记录/失败锁保留，新028主机修正与006聚合类别采集准备不算实际手势或数字通过。Goal保持active，完整T5/T6/T7、A1–A8和G5-01–14未全满足；物理GPS/触屏/API34+非线性/instrumentation/真实IME继续按批准范围NOT RUN，最终源码清单登记和原状态恢复留T7。以下旧时点内容保留原文。

面向珠海片区单日游，Android 在「问途｜行程｜我的」中完成需求对话、条件核对、生成、调整、保存和现场游览；Web 保留电脑规划入口。当前版本面向商业产品体验与小范围真机试用。

## 交付入口

> 📦 **APK 不在 Git 仓库中**。安装包是构建产物，每次重建都会产生几十兆的二进制差异，
> 会让仓库迅速膨胀且无法有效 diff，因此 `.gitignore` 已排除 `*.apk`。
> G4已完成的debug交付在本机 dev/交付/AskWay-0.4.2-waypoint-reminders/，e34b0d46实物SHA、实际Android推荐闭环/Room/冷恢复及受控移动A6均已核验。G5当前验收候选013在 dev/交付/AskWay-0.4.2-typography-polish/，实际MuMu载荷SHA为883e24d5…3c1c10b，完整G5与整轮验收尚未完成。原G3/G2/G1和历史交付保留。
> 请使用对应包说明中的完整SHA-256核对当前载荷，历史各包SHA表保留。签名私钥不入库。

- [组员共创指南](组员共创指南.md) ← **第一次接触本项目请先看这份**
- [G4当前报告](docs/waypoint-reminders-2026-11-09/REPORT.md)／[验收](docs/waypoint-reminders-2026-11-09/acceptance.md)／[统一证据](docs/waypoint-reminders-2026-11-09/delivery/summary.json)／[新包及SHA](交付/AskWay-0.4.2-waypoint-reminders/说明.md)／[设备许可范围](docs/waypoint-reminders-2026-11-09/device/permission-plan.md)／[仅撤G4](docs/waypoint-reminders-2026-11-09/delivery/rollback.md)：三模式推荐闭环与Android前台轻提醒已实现，431/72/Web335/标准414（45 fresh suites）/JVM432、原浏览器97及新G4 37通过；实际Android三模式UI/Room/冷恢复与同次受控移动A6已完成，原账号恢复和本次端口已清理；G4 complete。G5当前进度见下一项。
- 历史012阶段（仅原记录时点）：[G5进行中报告](docs/typography-polish-2026-11-10/REPORT.md)／[综合验收](docs/typography-polish-2026-11-10/acceptance.md)：记录时点当前修订7七站A5_IN_PROGRESS。[生产API准备V7](docs/typography-polish-2026-11-10/device/continuation024-seven-api-prepare-001/result.json)已保存原七USER_TEXT/GCJ02/未核验/stay0事实、满5途经、0活动/6路段并保留旧V5/V6；这不是A1自由设点UI验收。正常[V6→V7选择](docs/typography-polish-2026-11-10/device/continuation024-seven-select-observe-001/result.json)与[打开安排](docs/typography-polish-2026-11-10/device/continuation024-seven-execution-confirm-001/result.json)已执行，[POI顶部12/覆盖不完整/额度用完](docs/typography-polish-2026-11-10/device/continuation024-seven-poi-top-001/result.json)及[20raw受控响应冻结](docs/typography-polish-2026-11-10/device/continuation024-seven-negative-http-001/result.json)已记录，负例/sample/公共字段→SDK成员/分类/详情/字形独立验收仍待。backend01142708/65092当前7份（startup5与V6时6分列），bridge01341152/65091记录保留。既有V5/17→V6/18跨端36/0和真断网38/0仍限定三LIBRARY，完整自由点/AUTO-MIXED/POI-Canvas/窗口触摸/受控长输入/T7原状态恢复未关闭；012与431/72/342/440/461、browser97+37+布局35保持，Goal active/fullUpgrade=false。

<details>
<summary>V6阶段23文档同步原文（当前版本与进程数量仅对当时有效）</summary>

- 历史012阶段（仅原记录时点）：[G5进行中报告](docs/typography-polish-2026-11-10/REPORT.md)／[综合验收](docs/typography-polish-2026-11-10/acceptance.md)／[候选包](交付/AskWay-0.4.2-typography-polish/说明.md)／[仅撤G5](docs/typography-polish-2026-11-10/delivery/rollback.md)：当前012为47,946,022字节/191输入、实际MuMu同SHA；431/72/342/标准440（52fresh）/JVM461和browser97+37、G5布局35分列。[017UI保存76/0](docs/typography-polish-2026-11-10/verification/continuation017-ui-save-audit-001/result.json)、[A6身份62/0](docs/typography-polish-2026-11-10/verification/continuation017-a6-identity-audit-001/result.json)、[station字形110/0](docs/typography-polish-2026-11-10/verification/continuation021-assigned-glyph-audit-001/result.json)分别限定；[真实Web17→18/V6保存11/0](docs/typography-polish-2026-11-10/browser/cross-ui-v5-v6-root-cross-001/result.json)、[跨端/普通冷36/0](docs/typography-polish-2026-11-10/verification/continuation023-v6-cross-cold-audit-001/result.json)、[真断网冷38/0](docs/typography-polish-2026-11-10/verification/continuation023-v6-offline-audit-001/result.json)已补三LIBRARY锚点非零停留链，16快照/9指针/1进度及prefs738保持，原V5 played1与V6进度0隔离。020有效忙音频正反成立但外层false，021活提醒BODY39/42/45正常恢复退出，022normalClose无tap失败；新日志不证明全播放器/scene实例保持。记录时点bridge01341152/65091、backend01142708/65092（ready5是启动基线，正常V6保存后6份），旧012桥正常quit，网络0/1/1/font1/API65092还原。[剩余实际范围](docs/typography-polish-2026-11-10/verification/continuation023-required-gap-review-001/REPORT.md)包含自由点九格/AUTO-MIXED/七站负例与SDK成员/POI-cluster-Canvas/全窗口触摸与受控长输入/T7原状态恢复；Goal active、fullUpgrade=false。GPS/物理触屏/API34+/instrumentation/真实IME均NOT RUN，当前没有产品重测/重建/重装。

</details>

<details>
<summary>截至2026-11-13 11:20的历史G5记录（原文保留，PID与缺证口径仅对当时有效）</summary>

- 历史012阶段（仅原记录时点）：[G5进行中报告](docs/typography-polish-2026-11-10/REPORT.md)／[综合验收](docs/typography-polish-2026-11-10/acceptance.md)／[本轮浏览器证据](docs/typography-polish-2026-11-10/browser/regression-disclosures-001/acceptance.json)／[候选包](交付/AskWay-0.4.2-typography-polish/说明.md)／[仅撤G5](docs/typography-polish-2026-11-10/delivery/rollback.md)：当前候选012为47,946,022字节/191输入，完整SHA见包说明，实际获准MuMu安装SHA及偏好字节保持。012本轮server431/rules72/Web342/标准440（52fresh、fail/error/skip/stale0）已归档；最新JVM461于19:33:10实际执行合成夹具、未配置Web导出，旧带两份Web导出的461单列。本轮主页面机器审计基线42/42、View2304/0、像素508/0/collection0；压力21/21、View1152/0、像素185/0/collection0，同012 SHA分记。主页面目视union214/0核对63唯一可见原帧身份（77条记录重叠14）；八族窗口机器基线48/4254/282、压力16/1396/70均0失败/collection0，窗口目视union64/828/0已完成捕获可见范围，原NOT REVIEWED局部限制保留。有限四站core35/0仍非完整G5-04/06。七站实际列表/SDK12POI与正常详情已证，24around/4ctx各≤6/max3（两次明确到期refreshintent），全A5独立过滤/事实对照待验。获准整机断网冷启动/Room事实13/0已完成七站stay0限定对照，网络0/1/1/font2/API精确恢复；非0停留/跨端完整A4与原Account/G4恢复仍待。旧bridge007/backend007活的记载仅属历史，最新runtime见下方续接段；额外弹窗和完整reach/SDK触摸/强状态仍缺。原browser97、G4独立37与[G5布局35](docs/typography-polish-2026-11-10/browser/resume-web-layout-001/result.json)/[当前配对对比焦点146/0](docs/typography-polish-2026-11-10/browser/resume-web-contrast-paired-002/result.json)/[特殊窗口132/0](docs/typography-polish-2026-11-10/browser/resume-web-special-001/result.json)、手动44/输入66/来源主机17各分列。当前146的9源与特殊132的13源SHA匹配，真实原生200%为1366/DPR1→683/DPR2；旧对比焦点102的CSS/PlanComparison/Timeline三源已变，仅保留历史且不与146相加，fullKeyboard/T5仍false。整轮A1–A8实际App/Room/冷离线/POI/提醒及T7恢复交付仍未完成，Goal active。

2026-11-13 11:20 G5续接限定进展：[014提醒审计40/0](docs/typography-polish-2026-11-10/verification/continuation014-a6-audit-001/result.json)已证受控首条/48分钟去重/关闭正反/六条与第七点抑制；[015返回预算40/0](docs/typography-polish-2026-11-10/verification/continuation015-budget-audit-001/result.json)已证正常返回count6/seen/session保持和重开后三档局部状态、006正常quit/exit0，109完整来源SHA保持。独立owner/journey和实际忙音频共存仍未接受，fullA6/G504/06/T5/integrated仍false。[013七站A5审计23/0](docs/typography-polish-2026-11-10/verification/continuation013-a5-independent-audit-001/result.json)确认12合法点可见名称/分类/顺序与SDK局部，完整负例过滤/公共字段关联/尾段仍待。root当前已核实bridge008 PID1660/65091、backend009 PID26876/65092、App012 PID3544/API32/display2；按原授权以[系统fontScale1.0/night yes](docs/typography-polish-2026-11-10/device/continuation017-font-one-001/result.json)继续正常新建旅行UI链路。完整A1–A8/T5–T7和原账号/G4 Room/系统/端口进程恢复仍未完成，Goal active/fullUpgrade=false；此前轮次范围与计数保留。

</details>

- [G3执行报告](docs/along-route-poi-2026-11-06/REPORT.md)／[契约](docs/along-route-poi-2026-11-06/contract.md)／[验收](docs/along-route-poi-2026-11-06/acceptance.md)：原G3验收与Goal最终标记已完成。406/72/Web288/标准317（37 fresh suites）/JVM335分计，原浏览器各scope及official桌面390、真实A5七站16/6/3；FD Tour四类12和Planning六点空类处理/两不同成员/对象稳定，一次加入五facts/17经raw/API/真实Room及生产cold，原scopeV1正常恢复。物理GPS/library MANUAL未扩验，人工导航返回和caught SDK异常保留窄范围。[最终独立审核](docs/along-route-poi-2026-11-06/verification/final-g3-delivery-audit-001/audit-report.md)。最终归档Goal完成状态以G3 delivery/summary.json为准。
- [G2自由选点与前台定位报告](docs/free-points-location-2026-11-06/REPORT.md)／[契约](docs/free-points-location-2026-11-06/contract.md)／[G2-01至12验收](docs/free-points-location-2026-11-06/acceptance.md)／[进度](docs/free-points-location-2026-11-06/progress.md)／[统一证据](docs/free-points-location-2026-11-06/delivery/summary.json)
- [G3当前debug包与SHA-256（fd955已安装、原范围验收完成；Goal最终归档完成）](交付/AskWay-0.4.2-along-route-poi/首次帧候选包说明.md)／[历史09a83说明](交付/AskWay-0.4.2-along-route-poi/版本意图修复包说明.md)／[仅撤G3精确回退](docs/along-route-poi-2026-11-06/delivery/rollback/README.md)
- [G2新debug包及SHA-256](交付/AskWay-0.4.2-free-points-location/说明.md)／[真实手机待验收清单](docs/free-points-location-2026-11-06/device/USER-ACCEPTANCE.md)／[只撤销G2、保留G1的回退](docs/free-points-location-2026-11-06/delivery/rollback/README.md)
- [RouteStop / MANUAL第一阶段报告](docs/route-stops-2026-11-05/REPORT.md)／[契约](docs/route-stops-2026-11-05/contract.md)／[T0–T4验收](docs/route-stops-2026-11-05/acceptance.md)／[本次统一证据](docs/route-stops-2026-11-05/evidence/summary.json)
- [本轮路线升级验收报告](docs/route-upgrade-2026-10-31/REPORT.md)／[需求逐项核验](docs/route-upgrade-2026-10-31/requirement-audit.md)
- [四阶段源码回滚包](docs/route-upgrade-2026-10-31/rollback/README.md)
- [路线升级调试包说明](交付/AskWay-0.4.2-route-upgrade/说明.md)
- 安装包：`交付/AskWay-0.4.2-route-upgrade/AskWay-0.4.2-route-upgrade-debug.apk`；原release包是历史产物，本轮没有新建release版本。
- [安装包版本与SHA-256](交付/AskWay-0.4.2-route-upgrade/artifacts.json)／[实际签名核验](交付/AskWay-0.4.2-route-upgrade/debug-signature.json)／[真机验收记录](docs/route-upgrade-2026-10-31/android/A7-device-verification.md)
- [0.4.2前期地图修复报告（历史）](docs/amap-visualization-2026-10-30/交付与验证报告.md)／[独立评审](docs/amap-visualization-2026-10-30/最终代码审查.md)
- [0.4.1 手机界面改造报告（历史）](docs/mobile-ui-2026-10-29/交付与验证报告.md)／[界面独立复核](docs/superpowers/plans/2026-10-29-mobile-ui-work/task-1-re-review.md)
- [0.4.0 手机规划交付报告（历史）](docs/commercial-2026-10-16/交付与验证报告.md)／[登录切页修复记录](docs/commercial-2026-10-16/final-code-review.md)
- [0.3.1 目标验收与修正报告（历史）](11_目标验收与0.3.1修正报告_2026-10-10.md)
- [0.3.0 改进与验证报告（深度验收基线）](10_0.3.0改进交付与验证报告_2026-10-09.md)
- [0.2.0 交付报告（升级基线）](08_改进交付与验证报告_2026-10-08.md)
- [原审计报告（历史基线）](07_项目深度评估与修复报告_2026-10-08.md)
- [场景核验与创新清单](docs/场景核验与创新清单_2026-10-08.md)

## 仓库结构

仓库首页说明见上一级 [README.md](../README.md)。Git根为本目录上一级（本机 `D:\AAA大三上\软件工程\问途立项`），工程在 `dev`，工作区根为 `D:\AAA大三上\软件工程`。除 `dev/` 外还包含：
立项报告与 PPT（`01`~`06`）、核查证据（`资料依据/`）、PPT 生成脚本（`make_ppt.py` / `make_ppt.mjs` / `check_gate.py`）。

`.gitignore` 排除：依赖（`node_modules/`）、构建产物（`dist/` `build/` `.gradle/`）、
三端本地凭据（`.env` / `.env.local` / `local.properties` / `keystore.properties`）、
业务数据库（`*.db`）、安装包（`*.apk`）与 Python 虚拟环境（`.venv/`）。
凭据只提交 `.example` 模板——**新增配置项时请同步更新对应模板**。

## 当前能力

- G4在升级后三端支持MANUAL/AUTO/MIXED；自有目录建议显示理由、试排时间增量和相邻锚点区间，逐项预览/采用/撤销/忽略，保存只保留最终用户点与模式。Android现场页复用已有前台位置进行可靠前方轻提醒，同点一次、整次六条，“我的”开关仅持久化布尔值。G4主机验证、新APK、实际Android UI/Room/冷恢复及同次受控移动验收已完成；物理GPS/instrumentation未执行。G5全局字号与视觉改造正在验收，当前候选未作为最终升级交付。

- G3沿途POI已接入server/Android规划与现场/Web：真实几何有界around、四分类/聚合/列表/详情、本地排序、显式导航与G2加入保存；独立层不改变主路线/进度/讲解。当前原验收证据齐备，Goal最终归档已完成。


- 2026-11-05 G1已接通三端RouteStop和默认MANUAL：起点→0–5个有序途经点→终点，相邻锚点区间内安排库内活动及多条交通段；只经过不自动游览/收费，用户停留计时，纯锚点路线可保存。独立校验全程顺序、连续性、时间、预算、步行和日终。
- G2两端「设置路线点」支持地图、关键词搜索、我的位置以及手工/库内入口，可替换、增删、拖拽或上下排序，保留稳定stopId、停留与备注。已有routeStops的端点也进入整组编辑。候选确认只填局部草稿，应用才一次提交；取消不改条件，失败留稿，旧proof在改点后失效。库外仍未核验，供应商原字段不落条件/Room。
- G2地图可在生成前使用；Android规划页/现场页和Web规划页加入前台当前位置、独立蓝点/精度圈及回中/跟随。允许新鲜粗略位置预览，精确设点保持30秒/50米并要求Android精确权限；自动讲解原门控不放宽。地图/路线/候选/位置分别更新，跟随默认关，用户手势退出，隐藏/后台/注销停订阅。
- G2归档记录：2026-11-06新执行回归为353服务端／72规则／231 Web／225 Android标准／243独立JVM，全通过，续接再次复测同样通过；两组Android分别计数，standard stale XML=0。原G1浏览器13组、旧流程19组、G2受控SDK23组保留，新增真实AMap Web SDK8组验证取点/图层/相机，位置与触屏输入仍明确合成/受控。MuMu保存V2→Web保存V3→Android读取、生产Room磁盘和后端不可达恢复有证据。Android实际SDK/物理手机现场定位、全断网及设备权限矩阵仍待用户验收，G2 Goal尚未全量完成。
- 0.4.2支持WALK/BIKE/BUS/DRIVE/TAXI。FULL几何为实线，PARTIAL仅真实有效片段为实线且缺口虚线，NONE显示“路线待查询”；离线快照不保存几何。段详情包含步骤与转向图标，可比较采用真实候选并撤销，时间和校验同步；每段单次补拉预算3秒、并发最多3。用户已完成2026-11-03真机核验。
- 0.4.1 海蓝与暖白手机界面：规划阶段提示、分组条件、原生日期时间选择器、路线时间轴与次级景点编辑；一般提示可展开，阻断问题直接显示。行程突出日期和修订，现场页增加真实完成进度和讲解预览，保留固定播放器与手动兜底。
- 手机内完整规划：对话与条件草稿按账号持久恢复，路线支持调整比较、采用/撤销、交通变化复核和结果不确定时重试。
- 行程按一次旅行组织卡片，修订记录保留在卡片内；新建旅行使用新草稿，不覆盖已保存行程。旧版本归入历史行程组。
- 我的页集中账号、服务地址、离线资料和帮助；切换主入口保留进程内未保存方案，重启后恢复条件与消息并重新生成路线。
- 起点—全部活动—终点的完整路线，含末段、开放前等待、当日结束限制、允许交通方式、预算和步行校验。
- 已知闭馆、禁宠或超限明确拒绝；未知事实可先估算，逐项提示。`ESTIMATED` 可以选定保存，`CONFIRMED` 表示用户选定安排，并不表示所有现场事实已核验。
- 自然语言支持取消、清空必去／不去要求，未识别的地点持续待澄清；地点名称或事实描述不应误改人数、预算等约束。局部移出或替换保留其他景点顺序，先比较再采用，并可撤销上次调整。
- 高德步行、骑行、公共交通数据贯通规划与校验；可用的分步指引、公交线路、上下车站、票价、接驳步行和查询时间传递到客户端。未知费用保留待核实；未取得公交接驳距离时显示已知步行小计，不能将未知部分当作零。
- 保存用户选择与独立的自有离线参考；高德路线详情不落库。在线确认的选择不因离线估算较慢而被直接拒绝；无可用离线估算时明确显示仅保存选择、交通待查询。
- 保存绑定当前条件和已核对方案；交通重查发生变化时先比较、确认后保存。保存保留包括末段在内的交通方式，重复提交保持幂等；响应丢失时显示结果待确认并提供重试入口。
- Web 生成后以地图和时间轴为主，条件／对话可展开；地图与景点联动，重新生成或修改会显示未保存，保存后提供手机交接说明。历史页专注查看版本。
- Android 按服务器和账号隔离；同账号续期失败保留本机入口，版本列表可切回旧版，各版到达／完成进度独立且可撤销。在线交通参考不改变执行版本。
- 手机突出当前站、讲解正文与固定播放器；内容请求部分失败保留对应已下载资料，同版本刷新同步地图及导航点。位置更新保留用户地图视野，正文变更后避免播放不匹配的旧预置音频。

Web、服务端与Android需要一起更新。旧页面不带当前方案凭证的调整或保存请求会被拒绝，刷新并重新生成后再操作。0.4.1整理Android界面，0.4.2接入五种交通方式、分段几何、候选与步骤；G1追加RouteStop和保存恢复，G2追加选点/前台定位，身份/版本规则保持。2026-11-03用户确认对应历史路线流程，不覆盖本轮G2设备验收。核心地点的公开参考位置不代表现场入口、开放时间或收费已核验。

## 本机启动

在本目录使用 PowerShell 7。两个终端分别执行：

```powershell
./scripts/start-local.ps1 server
./scripts/start-local.ps1 web
```

电脑规划页默认 `http://localhost:5173`，后端健康检查 `http://localhost:3000/api/health`。安卓连接电脑当前局域网 IPv4 的 3000 端口，具体流程见安装指南。

`start-local.ps1` 只使用已安装的 Node 22，不下载依赖；如路径不同，用 `-NodePath` 指定已有可执行文件。后端首次启动会执行增量迁移，保留账号与旧行程。正式试用前仍建议备份业务数据库。

跨端保存可在Android或Web「设置路线点」选择库内/手工/地图/搜索/合格的我的位置，确认候选、应用整组、确认条件、生成、保存，再在同账号另一端读取。库外点始终未核验，重新打开保持保存坐标，不重新地理编码。只填写旧起终点文字的兼容请求仍走原解析语义；未解析文字是草稿，不能猜坐标或补零。地图/定位不可用时仍可手工选点。

G2归档debug构建在 `askway-android/app/build/outputs/apk/debug/app-debug.apk`，本机交付副本见上方G2入口；[新APK身份/签名/SHA-256](docs/free-points-location-2026-11-06/delivery/apk-final/result.json)。实际SHA-256为 `1fec7b439ca896911175d178491cf1dd2abb9e136e45a50c1f797bd7ec614c16`，47,366,269字节。历史交付目录和release包未覆盖，不把旧真机记录当作新APK设备验收。

## 构建与回归

在本目录执行。需要 Node.js 22（版本见 `.nvmrc`），并且 `node` 在 `PATH` 上。

```powershell
node scripts/verify-workspace.mjs
node scripts/build-all.mjs server web
./scripts/build-android-workspace.ps1
./scripts/build-android-workspace.ps1 -Task ':app:assembleRelease'
./scripts/build-android-workspace.ps1 -Task ':app:testDebugUnitTest'
./scripts/build-android-workspace.ps1 -Task ':app:testDebugUnitTest' -RerunTasks
$env:ASKWAY_EVIDENCE_DIR = 'docs/amap-visualization-2026-10-30'
node scripts/package-delivery.mjs
```

`package-delivery.mjs` 仅读取已构建APK，校验嵌入版本、签名、ARM64库及20份音频后，复制到交付目录并生成 `artifacts.json` 与 `SHA256SUMS.txt`；不会编译或下载工具。

`-RerunTasks` 是可选验证参数，禁用本次构建缓存复用并重新执行任务，用于取得实际单测执行证据；省略时保持正常增量构建。

关闭占用3000和5173端口的开发服务后，可执行本地流程检查：

```powershell
node scripts/verify-local-workflow.mjs
node scripts/verify-browser-workflow.mjs
node scripts/verify-amap-live.mjs
```

`verify-local-workflow.mjs` 通过上述启动脚本临时启动两端，用独立SQLite库走注册、条件确认、生成、保存与读取，结束后关闭自身进程并清理临时库。只访问本机HTTP，地图使用local估算。

`verify-browser-workflow.mjs` 使用已安装的 Playwright 和 Chromium，浏览器配置、缓存和临时库全部放在工作区；可通过 `ASKWAY_PLAYWRIGHT_MODULE`、`ASKWAY_CHROMIUM_EXECUTABLE` 指定已有运行时。它不下载浏览器，不访问原业务库，并阻止外网请求。`verify-amap-live.mjs` 则使用后端已有密钥做三次真实地图接口检查，仅记录字段存在性等诊断，不保存原始响应。两类检查均不能代替手机现场验收。

`build-all.mjs` 不再自动安装依赖。未指定目标时构建三端；可用 `--skip-android`，或用 `android --release` 构建发布包。Android 调用 PowerShell 7，可用 `ASKWAY_PWSH` 指定已有解释器。

Android 工具链保持 JDK21、Gradle8.5、AGP8.3.2、compile/target SDK34、minSdk24。`android.overridePathCheck=true` 适配中文路径。构建脚本仅读既有工具，首次将约712MB现有依赖复制到工作区缓存，使用 `--offline`，不会下载或写原缓存；输出、Android用户目录、JVM临时目录均在工作区。

Windows中文路径的Gradle8.5测试参数文件存在编码差异，本机启动探针已确认：测试任务用GBK写参数，与Java启动器的原生编码一致；普通构建保持UTF-8。该调整仅限子进程，不修改系统设置。

原型层验证入口仍保留：

```powershell
./askway-android/scripts/run-pure-jvm-tests.ps1 -RunName manual
python -B askway-android/scripts/test-local-migration.py
python -B askway-android/scripts/check-layout-structure.py
```

独立JVM脚本包含真实 `AudioPlayer` 的初始化／超时／取消测试，Android平台调用使用测试专用替身；这部分额外测试不在标准Gradle测试集中，也不会被打包到APK。两组测试有重合，数量分别记录而不相加充当独立覆盖。

## 配置与签名

| 用途 | 位置 | 字段 |
|---|---|---|
| 后端地图与模型 | `askway-server/.env` | `AMAP_WEB_KEY`、`LLM_API_KEY` 等 |
| Web 地图 | `askway-web/.env.local` | `VITE_AMAP_JS_KEY`、`VITE_AMAP_SECURITY_CODE` |
| Android 地图 | `askway-android/local.properties` | `amap.key.debug`、`amap.key.release` |
| Android release 签名 | `askway-android/keystore/keystore.properties` | `storePassword`、`keyAlias`、`keyPassword` |

客户端地图Key已移出build.gradle并保留在忽略提交的本地配置中；签名口令不再有源码默认值。生产后端要求独立且至少32字节的JWT密钥。当前HTTP与局域网入口用于本地试用，对外部署需配置HTTPS。

debug与release沿用各自原签名。二者签名不同，不互相覆盖。交付目录只包含APK、校验信息和指南，不应把整个开发目录连同.env、私钥、数据库和缓存直接打包。

## 数据与版本兼容

- 服务端 SQLite 与 Android Room 均使用追加迁移；保留旧账号、行程及进度。Room v3 为进度追加完成状态，既有无归属记录继续隔离，不猜测所属账号。
- 新版本使用真正的UTC时间戳，按Asia/Shanghai显示；旧版本没有新标记时保留原墙钟语义。
- 景点种子补齐缺失记录；六处核心地点通过带来源的公开参考资料修正，迁移仅匹配精确的旧种子身份、坐标和未核验状态，不覆盖人工维护内容或旧行程快照。未知费用不能当作免费；真实开放、入口、接驳、携宠和讲解来源仍需现场核查。
- 在线结果与自有离线参考分开显示；刷新不会静默改变已选执行版本。导航及未来班次请在出发前实时查询。

## 验证记录

2026-11-06 G2结果见[G2报告](docs/free-points-location-2026-11-06/REPORT.md)及[统一汇总](docs/free-points-location-2026-11-06/delivery/summary.json)：服务端353、规则72、Web231、Android标准225（28 suites / stale0）、独立JVM243全部通过。真实Chromium保留G1的13组和旧19组，新增G2的23组；实际同账号MuMu Android V2→Web V3读写另计6组，Android读取/实际Room/强停后端不可达恢复另记设备证据。实际Room磁盘检查schema4/DB v3，四锚点/2途经/16分钟、坐标误差与字段缺失均0。新包与原签名一致、20音频、ARM64；真实手机/现场定位仍待验收。新增测试加入Node/Gradle/JVM runner，原回归保留，Android两组不相加。

对话续接结果见[续接复测记录](docs/free-points-location-2026-11-06/verification/continuation.md)：14统一检查、225标准Android/28 suites/stale0及243 JVM重新执行全部exit0，819原件/69G1归档/16受保护源码及APK再次匹配。[真实AMap Web SDK8组](docs/free-points-location-2026-11-06/browser/real-sdk/REPORT.md)验证三个角色鼠标取点、Marker/Circle、回中/跟随/真实鼠标手势和原路线Polyline身份稳定；浏览器位置与触屏长按明确合成/受控，独立于原23组及物理手机验收。

G2复现先在工作区设置TEMP/TMP及唯一的ASKWAY_EVIDENCE_DIR，再运行 `scripts/verify-workspace.mjs`、`scripts/verify-route-stops-browser.mjs`、`scripts/verify-browser-workflow.mjs`、`scripts/verify-free-points-browser.mjs`。旧浏览器脚本用 `ASKWAY_BROWSER_TMP_ROOT` 指向新的G2临时目录，不触碰已被拒绝清理的旧目录。最终Android标准/JVM使用本阶段 `browser/g2-final/cross-end.json` 的安全UI导出，真实V3磁盘对照使用 `device/web-cross-end/run2/web-v3-for-android.json`。APK核验使用 `scripts/verify-free-points-apk.mjs`。命令、计时、退出码及失败重试保存在各证据目录，不以旧XML或2026-11-05归档代替新执行。

2026-11-05 G1归档结果见[第一阶段报告](docs/route-stops-2026-11-05/REPORT.md)：服务端337、规则72、Web166（原120+新46）、Android标准173、独立JVM188全部通过，0失败/跳过；两组Android有重合，分别计数。Node统一11项、debug APK及签名/包名/版本核验均exit0。实际Chromium完成4库外锚点/15分钟停留的生成、保存、重新打开，再比较采用移除全部库内游览并保存纯锚点V2；两组Android实际消费该V2导出走生产codec/仓储恢复。HTTP/DAO为I/O替身；当时未做真机/真实Room磁盘，不沿用旧设备确认作为新功能通过。

复现使用已有离线运行时，在工作区设置TEMP/TMP和证据目录后运行 `scripts/verify-workspace.mjs`、`scripts/verify-route-stops-browser.mjs`；设置 `ASKWAY_ROUTE_STOPS_EXPORT` 为浏览器生成的 `cross-end.json` 后分别运行标准Gradle单测和 `askway-android/scripts/run-pure-jvm-tests.ps1`。构建后 `scripts/verify-route-stops-apk.mjs` 仅读debug APK进行身份/签名/资源检查，不发布或复制交付。实际命令/计时见报告；`scripts/finalize-route-stops-evidence.mjs` 从结果文件生成统一汇总。

0.3.1 的构建、浏览器操作与真实接口检查见[历史目标验收报告](11_目标验收与0.3.1修正报告_2026-10-10.md)，详细证据在 `docs/upgrade-2026-10-09/deep-audit-2026-10-10/`。

本轮实际命令、测试数量和证据见[路线升级报告](docs/route-upgrade-2026-10-31/REPORT.md)：273项服务端、120项Web、149项Android标准单测、164项独立JVM、72项规则回归；两套Android测试有重合，分别记录。提交前复测见报告的pre-commit-2026-11-03目录；真实高德五方式生成、实际SDK渲染及用户真机确认分别记录。0.4.0验证见[历史报告](docs/commercial-2026-10-16/交付与验证报告.md)。

用户此次真机确认覆盖“生成—看路线—切方案—进段详情—返回”。音频、键盘、大字体、覆盖安装及强停恢复没有在此次A7确认中提供额外结果，保留既有验收范围；门票、开放时间、入口和携宠等事实仍需现场核实。
