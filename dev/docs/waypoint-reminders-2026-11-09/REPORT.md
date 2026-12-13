# G4 最终报告

最新状态：complete / goalComplete=true。AUTO/MIXED推荐闭环、Android现场轻提醒、G4-01至14及交付验收完成。G5未开始；工具确认见[统一汇总](delivery/summary.json)。

三端支持MANUAL/AUTO/MIXED，旧缺字段保持MANUAL，未知模式拒绝。自有目录建议有界12粗筛/3试排/共同5秒；已确认点为硬锚点，理由、插入区间和试排时间增量可追溯。预览—采用—撤销—保存继续使用原proof与幂等，未接受候选不持久化。Android轻提醒复用前台位置与有效POI视图，严格前方、距离≤150米、角差<60°且运动可靠，同地点一次、每游览六条，开关和返回不补额度。

| 验证 | 最终阶段结果 |
| --- | ---: |
| 服务端 / 规则 / Web | 431 / 72 / 335，全部通过 |
| Android标准 | 414，45 fresh suites；fail/error/skip/stale=0 |
| 独立JVM | 432通过；与标准重叠，分别计数 |
| 原浏览器六组 | 13/19/23/8/17/17，共97通过 |
| 新G4浏览器 | 37/37，18来源哈希匹配 |
| APK构建输入 | 172/172匹配最终产品源码 |

已在获批MuMu Android12实际安装并核对base.apk。Android MIXED建议预览、采用城市阳台、保存修订4及撤销均有UI证据；三模式和已采用点经实际Room逐字段核对，断开API后从生产冷恢复进入现场页。最终再次捕获Room，原账号1快照/1执行指针/0进度保持；模式/采用点保存白名单通过。

[A6实际受控验收](verification/a6-controlled-final-001/result.json)在同一App进程10809、V5旅行中完成：同点首次提示后至少812314ms再接近仍不重复；反向/静止、角差超过60°、160米时零触发；可靠前方约140米/150米有提示；开关关闭收到有效前台定位仍零触发；重开/页面返回保持计数4，继续到六条，第七条被抑制。现场进度始终0/0，提示关闭和原主操作保留。每轮模拟源恢复与退出均明确确认。

A6道路与位置为受控合成夹具，使用真实已安装App、生产前台回调和可见现场UI。精确数值边界及粗略/过期/跳点/自交/gap/旧view、换版本/旅行、忙音频、导航/跟随/地图对象保持由已注册Android回归覆盖。物理GPS和instrumentation未执行。第四条提示仅有JDI可见帧与presented=true，最终截图移到地图，不宣称第四条提示截图；旧remoteUnknown会话、5米噪声探索及一次首采样提前触发的探索保留，不充作边界通过。

新APK47,544,633字节，SHA-256 `e34b0d46eeb926dfdf914653a0a83618ee74b06de0cf0f4c7b1e352604548429`。com.askway.app / 0.4.2 / code7；原签名、权限、20音频、2SO保持，较G3增加179,295字节。[新包说明](../../交付/AskWay-0.4.2-waypoint-reminders/说明.md)。

[清理确认](device/cleanup/final-cleanup-verification-001.json)：原服务/账号/偏好启动前后逐字节匹配，原权限恢复，Room保持，本次API reverse/JDWP forward及精确UI临时文件移除；专用ADB/API端口及自己的进程结束，隔离数据库quick_check=ok。初次stdin恢复超时保留，成功重试使用shell -T dd并核对字节。用户MuMu实例保留运行。

[验收矩阵](acceptance.md)／[进度](progress.md)／[只撤G4](delivery/rollback.md)／[设备许可与完成记录](device/permission-plan.md)。原件与失败证据保留，回退只读演练，未执行回退或commit/push/merge/release。G5字号与视觉接手见[指南第8节](../superpowers/plans/2026-11-09-askway-g4-plan.md#8-g4-完成后的-g5-接手)。

[独立A6最终审查](verification/a6-final-audit-001/REPORT-final.md)与[最终交付审计](verification/final-close-audit-004/result.json)为最新审查入口；初次审查误判与重试证据保留。Goal工具已确认complete。
