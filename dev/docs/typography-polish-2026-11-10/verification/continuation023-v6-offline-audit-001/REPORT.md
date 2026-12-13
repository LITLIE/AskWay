# V6 实际断网冷恢复独立审计

本审计接受 **38 项、0 失败** 的限定范围：已由正常Android/Web流程产生的修订6，在获准MuMu真正飞机模式开启/Wi-Fi关闭且测试API reverse移除后，从桌面冷启动，继续读取本机行程及18分钟停留事实；随后网络、fontScale及API精确还原，实际Room全部用户行保持。审计者及其独立目视子代理没有执行设备、ADB/JDI、HTTP、浏览器、产品测试、后端或原数据库操作，只在本新审计目录创建来源快照、SQLite分析副本和报告。已封存的正常跨端36/0目录没有修改。

| 核对内容 | 结果与证据边界 |
| --- | --- |
| 许可与设备 | 直接人类授权offline003绑定candidate012及MuMuPlayerGlobal-12.0-1/Android12 API32；授权001明确A4模拟器替代及物理/API限制。bridge013实际ownership为127.0.0.1:7555/API32/release12/installedSHA相同，无native adb binary/profile初始化 |
| APK | 47,946,022字节；SHA256 3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d，归档与两次实际停止态采集/本次root run一致 |
| 断网前 | App已停止，airplane/wifi/mobile=0/1/1、font1.0；稳定Room备份明确指向online-cold后的capture；API65092 reverse实际移除且列表空 |
| 真实离线 | 原MuMu窗口图显示飞机“已开启”、Wi-Fi“已关闭”；正常冷App与Trips明确“网络读取失败，可继续本机已保存的行程” |
| 本机恢复 | 原图可见正在游览修订6、9景点、约566分钟、三锚点顺序及用户停留18；继续游览入口，现场0/9及播放器/提醒可见 |
| 完整摘要 | 起点香炉湾沙滩→城市阳台→珠海大剧院（日月贝）；未核验用户锚点，城市阳台用户18+额外18（08:02），末段约13分钟、58项待核实；已知费用0.0且另有待核实费用，未称免费 |
| 离线地图策略 | 原图明确“离线无路线几何，仅显示已保存站点”“离线不显示沿途地点”；缓存底图及已保存站点编号仍可见，不称底图消失或SDK全成员为空 |
| 网络还原 | direct adbd实际读回0/1/1、font1.0，connectedValidated=1，App6375；GUI只作为Wi-Fi开启/连接补证 |
| API与进程 | 在网络读取后实际恢复reverse65092，列表为对应tcp65092；正常force-stop仅com.askway.app，6375→空，之后两遍稳定采集 |
| 全部Room行 | 两个独立副本quick_check=ok、user_version3；前后16份owned_snapshots、9份trip_state和1条exec_progress逐完整列与payload相同 |
| V5/V6隔离 | 同ownerScope3c45b95a…352db8f与同journey；schema4、同3 LIBRARY/GCJ02/未核验stopId顺序坐标、各9活动；V5停留17/played1与V6停留18/进度0保留，current execution仍V6 |
| 本地偏好 | 两次738字节、SHA256 8c807c511776701011dfd5f4152fa3f9ae2ec510fddbbd16ca99c042ee8d611f；LARGE独立保留，owned payload无字体/provider POI/context/online geometry字段 |

主DB原SHA相同，WAL/SHM原SHA不同，所以完整Room保留结论来自真实SQL全行比较，未凭大小或WAL字节推断。SQL只打开本目录analysis-copies/before和after；每次验证前独立副本DB/WAL须仍等于各自原捕获SHA。SQLite只可能维护本目录副本SHM，全部设备/原capture/后端DB只读，原库不被SQL打开。

[来源清单](sources.json)登记36份来源，含31份完整快照、2份私密只读引用，类别有重叠，所有原件读前读后SHA保持。prefs内容不复制扩散或输出。原正常跨端36/0报告、结果、验证器和目视记录独立联结，原报告的“当时未断网”仍正确保留。这次新结果增加实际断网覆盖，不回写历史结论。root native run中的independentRoomComparisonPending=true是审计前原始状态，本38/0已完成独立比较。

[visual-review.json](visual-review.json)记录全部8张原JPEG的独立直接目视。父审计者另外直接看了飞机状态、完整摘要、离线地图策略三张。该次完整摘要补齐了先前36/0冷摘要城市阳台18尾部未可见的局部缺证，原36/0图仍按其当时裁剪范围保留。

图证仍有边界：continue图的修订6badge已滚出，应与前Trips图联结；现场图鼠标遮住少量已完成计数字形，到达按钮底部在播放器viewport边缘裁切；地图上部裁切。LIBRARY枚举未在JPEG显示，使用API/Room另证。JPEG为真实MuMu窗口图，其显示缩放不是Android原生px/ellipsis/hitRect测量；不会把无在线POI文案当SDK集合穷尽证明。GUI恢复图不证明mobile/font/validated/API精确值，使用对应实际读取记录补证。

root已有初次transport export误导入失败，发生在设备操作/输出目录之前；首次post-offline label超过40，发生在捕获之前。两项保留在root原run-summary/restore记录，未把失败计作通过，也没有重试旧标签覆盖证据。

重跑入口（仅只读原证据和独立SQL分析副本）：

~~~powershell
$env:NODE_DISABLE_COMPILE_CACHE = '1'
& 'C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe' '问途立项/dev/docs/typography-polish-2026-11-10/verification/continuation023-v6-offline-audit-001/verify.mjs' --verify
~~~

**fullA4/fullA1A8/fullIntegrated仍false。** 此真实新跨端离线链使用三个LIBRARY锚点与MANUAL一个途经点，没有代替自由选点三入口/三role、AUTO/MIXED、满5或其他综合验收。物理GPS/触屏、API34+非线性、instrumentation与真实IME仍NOT RUN。T7原G4账号/Room/系统配置/权限/端口及自身进程最终恢复仍待完成。主文档未由本审计修改，源码未变也没有重跑产品全量回归。

