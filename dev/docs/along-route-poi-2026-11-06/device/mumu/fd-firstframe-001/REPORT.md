# FD MuMu 实际设备记录（独立操作员报告）

本报告记录已明确许可的指定 MuMu 与 FD APK，主 Goal 的最终 case 审核由 Root 完成。没有据模拟器结果宣称物理手机/GPS验收。所有旧成功、失败、partial、错过窗口和旧包原件保留。

APK SHA-256 fd955dbe08acc5e214f26837641508591025b9add3bcf4accd94daabbbc25a69，47365338 bytes；安装 run 与只读安装验证分开。实际安装 exit0，首次正常 MAIN/LAUNCHER/NEW_TASK（无 MULTIPLE_TASK/forced display）后自然内容 UI、HAS_DRAWN/surfaceShown/focus 已观察。初次 JDI 晚到，首帧先后 chronology 保持 INCOMPLETE；late gate/latch 与 SDK 存活是另一个窄结论。

|实际窗口|数据/交互|同一 JDI session 的 SDK 身份证据|限制|
|---|---|---|---|
|Seven Tour|四类12点；8次off/on；真实低zoom n4、第一/第二成员互选、列表勾选及详情/来源提示|7个主锚点Marker+6条Polyline、Host/Wrapper/AMap/MapView/scene不变；分类/成员fit/path各0|初期quickscale未聚合与glyph skip保留；看全程fit1单列正控制|
|Five-point Planning 独立新GEN|6点只有SHOPPING/FOOD；SCENIC/PARK为空的四checkbox8次off/on实测；真实n2、两成员互选/详情|5主锚点+4Polyline及五SDK对象不变，分类/成员fit/path各0|不是四类都有数据；caught TypedArray异常1保留；图层四控件在ctx自然过期后执行|

SDK只读 helper 读取 uniqueID/count/bool/实际源行 metadata，不invoke目标方法、不写VM、不heap search、不读Spot/POI id/供应商/geometry/LocationFix。主pin引用来自MapScene closure.value捕获的SDK Marker；routeMarkers=0只是装饰集合，不能代主pin。base shape是同SDK对象继承身份，不是native pointer。不同JDI连接的ID没有互比。

Four：实际取消目标选择只draftRead，没有field/confirm/gen/save；随后current draft四点→五点（三WP），插入原点后，停留17。Apply真实断点先写CREATE_NEW私有独立expected（SHA a078c23cc5339b2509e016fe551d20763376087f9b18edb59abc25bbb4d200b9），47ms及时resume；实际HTTP field1/confirm1/gen1/save1/created1。新增G1事实POI_SEARCH、application UUID、attractionId absent，供应商id没有读入expected。Root独立API/raw持久白名单五facts对比与实际Room同expected一致。原gen live双页窗口MISSED，未涂PASS；冷恢复后一次合法独立Planning GEN没有再apply/confirm/save，不修改17或造新版本。Root ledger/checkpoints保存各合法预算事件6/max3与TTL failclosed，helper没有refund/reset。

冷恢复：actual canonical device origin nc先通、精确移除52926后ConnectionRefused，Four host仍live；仅AskWay force-stop与一次正常启动产生新PID。离线生产TripList修订2/继续游览→Detail实际五个expected名称全部出现（5/5），完整Room009五G1facts/17/execution2一致。源码缓存decode→cached version select→TripSession→Detail绑定与这些实际UI组成compound证明。没有冷时完整DTO JDI五facts，17/role/coord未逐字段cold UI取值；Room inspector自身productionDecodeExecuted=false，不被当生产执行。见 cold-compound-proof.json。

最终通过原loopback52281→只读恢复服务58470、正常登录mint新JWT、历史明确V1→打开确认恢复原scope。实际设备origin/user/scope三者匹配原可信identity；Room011 executionPointerV1和原四facts匹配。010→011八条owned_snapshot完整行、exec_progress、其它四scope state均未改，原V1完整payload与latest不变；execution有意temporary2→1，不能报全程pointer未变。没有直接DB/auth注入。

导航实际walk URI已构造并按无高德app HTTPS回退；单次Guest BACK及同own-stack move-task均未恢复AskWay，失败保留；随后人类手动切回成功单列human-assisted return，不能涂成自动返回PASS。位置预览实际“定位时间无效”回调fallback，既有FINE/consent范围，无GPS注入/上传/轮询。当前0库活动、audio idle/选择提示及跟随关闭保持，只证明这些fixture操作未自动讲解，不覆盖旧库活动MANUAL全验收。

证据入口：attempts.json保留所有FD attempt路径/hash及每call UTC/exit；原run保留安全命令。room-manifest.json标明DB/WAL/SHM私有副本与result（不是run）映射。sdk-phase-summary.json按同连接/phase列complete/partial/count/ID/resume；原JSONL保留异常/unknown=null。reproduction/operator-fd955-001/manifest.json镜像helper源码/已有编译与正反自检记录，未复制private expected/凭据/DB。helper本地25+11+8、Draft17、redaction8是helper检查，不加进产品测试floor。

封存时重新只读hash核对9个冻结源码/16个保护文件/APK一致：true。当前设备PID 12180，原V1可用；SDK/JDI已正常quit。forward65072与reverse52925/52926/52281、专用ADB清理由已核精确映射单独receipt记录；本报告封存时cleanup尚待执行。工作区资料/DB/WAL/SHM/cache/profile/旧source/包全部保留，不pm clear/uninstall/重启VM/宿主tab/global5037。
