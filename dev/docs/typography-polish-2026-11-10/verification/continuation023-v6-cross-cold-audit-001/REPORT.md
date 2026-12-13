# V6 正常跨端与缓存冷启动独立审计

审计时间：2026-11-14 00:50 香港时间附近（原始运行/采集时点以 UTC JSON 为准）。本审计结果为 **36 项、0 失败**。审计者没有执行设备、ADB/JDI、HTTP、浏览器、后端、产品测试或原库写入；只读取既有证据，并在本目录创建来源快照、独立 SQLite 分析副本和审计记录。

接受范围为：实际生产 Web 正常登录读取 V5，显式把城市阳台停留 17 改为 18，确认条件、生成、正常保存新 V6并重新读取；Android 正常选择 V6，冷启动后正常进入行程列表和现场；实际停止态 Room 全部用户行在冷启动前后保留。**本 V6 尚未断网测试，fullA4/fullA1–A4/fullIntegrated 均为 false。**

| 项目 | 独立核对结果 |
| --- | --- |
| 验收 APK | candidate012；47,946,022 字节；SHA256 3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d；归档 SHA、Web运行与两次实际设备采集绑定一致 |
| Web 原始业务步骤 | 原11项全部通过；实际1 login、1 condition field、1 confirm、1 generate、1 save、22 GET，28条已记录请求均200；pageErrors=0 |
| Web 资源与生命周期 | 15个产品源 before/after及当前SHA一致；run/core生产者SHA与实际run.json一致；自有Browser与Vite均正常关闭；没有新建后端或打开DB |
| 保存结果 | 正常响应 SAVED/versionNo6/created=true；V6新ID与V5不同，没有把幂等返回V5当作新保存 |
| 用户事实 | 相同 journeyId，3个LIBRARY点，GCJ02、未核验false；原起点香炉湾沙滩→城市阳台→珠海大剧院（日月贝）同stopId/顺序/坐标；唯一显式修改为17→18 |
| 版本与活动 | V5与V6各9个活动；V5原activityId列表等于正常Android创建后的独立原件 |
| 实际冷启动 | App3544→正常force-stop后空→正常launcher及行程入口→App5466→本轮正常force-stop后空；不是仅重开Fragment |
| 实际Room全行 | 前后16份owned_snapshots、9份trip_state、1条exec_progress，完整列与payload逐行深等；每次磁盘DB/WAL/SHM均两遍稳定、5次进程缺席守卫，SQLite独立副本quick_check=ok、user_version=3 |
| Room所有者 | prefs中的稳定userId与实际Web所有者相同；scope=SHA256(normalized origin+NUL+userId)，同3c45b95a…352db8f，两版本同journey |
| 进度隔离 | V5 played=1的旧活动进度保留；V6进度行数0；当前executionVersionId指向V6 |
| 本地偏好 | 两次prefs均738字节、SHA256 8c807c511776701011dfd5f4152fa3f9ae2ec510fddbbd16ca99c042ee8d611f；text_scale=LARGE只在prefs；owned payload没有text_scale/font_scale/POI/context/online geometry字段 |

实际主DB字节相同，而WAL/SHM字节在冷启动后不同，故上述结论以完整解码行对照为依据。没有把文件大小或WAL原始字节不变当作通过条件。复制过程逐SHA核对了所有原文件；SQL仅打开本目录 analysis-copies/before、after。再次验证前会核对分析副本DB/WAL与各自原采集SHA，SQLite可维护自己的分析SHM，所有设备/原capture文件始终只读。

9张真实原PNG已直接目视，具体逐图说明见 [visual-review.json](visual-review.json)。Web V5城市阳台17、V6城市阳台18和正常编辑18均可见，正常保存图显示“已保存为 V6”。Web保存提示覆盖较大页面片段，此审计不把它当全界面遮挡通过。Android冷行程列表完整显示“正在游览·修订6”、三个锚点顺序、城市阳台用户停留18分钟和566分钟离线参考。Android冷现场图显示0/9和播放器/提醒，但部分滚动控件位于可见范围边缘。

**可见范围限制保留：** Android pre-cold summary-read显示18分钟，但时间及后续尾段被播放器所在viewport边缘裁剪；cold-summary-visible图尚未显示城市阳台18的尾部。UI-tree记录完整文字不等于全部可见。Web LIBRARY三条DOM均没有显示未核验hint，API verified=false与Android/Room false另外独立核对；不把没有hint推断成已核验。未进行任何实际Android px/hitRect/ellipsis或Canvas Paint测量。该浏览器为生产Canvas fallback，外部SDK/key禁用，不能称Web高德SDK通过。

来源清单 [sources.json](sources.json)有99条：77份完整快照、3条私密只读引用、5份可变主文档观察；类别有重叠。94条要求原件保持不变。凭据与两份prefs不扩散副本，私密内容不进入报告或stdout。五主文档仅冻结当时内容作观察，后续文档同步允许改变当前文件，不让预期更新导致证据误报；其旧观察SHA仍可复核。没有对产品套件重新计数。

首轮记录保留在 [first-record-failed-001/result.json](first-record-failed-001/result.json)与原审计源码。首轮36项有3项UI文本空读，因为实际safe节点字段为id而审计器误用resourceId。修正只改变审计字段读取，实际App/UI原件不改。最终再次运行只读验证退出0；旧失败没有覆写或计入产品失败/通过数量。

重跑入口（只读取原源、来源快照及独立分析副本；SQLite写入范围仍限本目录的SHM）：

~~~powershell
& 'C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe' '问途立项/dev/docs/typography-polish-2026-11-10/verification/continuation023-v6-cross-cold-audit-001/verify.mjs' --verify
~~~

现行报告、进度、验收、summary与dev README仍保留2026-11-13 11:20 bridge008/backend009、正常新建链路“进行中”及非0跨端待验文字。精确冻结观察和建议更新事实见 [docs-stale-observation.json](docs-stale-observation.json)，审计者没有修改五主文档。新独立结果应增加为限定已证范围，保留原七站stay0断网13/0历史，并继续保留完整A5/三模式/满5途经/完整窗口/真实IME等未完成项。

物理GPS/触屏、API34+非线性、instrumentation与真实IME均NOT RUN。原G4账号/Room/系统配置/权限/端口及自身进程最终恢复仍属于T7。此次不是整个A1–A8、T5/T6/T7或整轮升级完成声明。

