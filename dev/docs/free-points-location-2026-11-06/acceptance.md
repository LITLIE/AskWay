# G2 验收矩阵

工程/自动化及指定MuMu范围已有新执行证据，真实手机仍待用户验收，**G2-01至12未全部关闭，Goal未标完成**。口径以 [G2实施指南](../superpowers/plans/2026-11-06-askway-g2-plan.md#6-最小验收矩阵) 为准；[用户清单](device/USER-ACCEPTANCE.md) 给出实际设备恢复入口。

| 编号 | 场景 | 本次已执行 | 尚未关闭的设备层 |
|---|---|---|---|
| G2-01 | 无生成结果也能设点 | [浏览器23组](browser/g2-final-r1-attempt4/result.json)首组；[MuMu生成前编辑器](device/emulator/g2-map-before-plan-ui/ui-safe.json) | 物理手机实际地图/搜索入口 |
| G2-02 | 三入口×三角色与单次转换 | 共享fixture、受控9组合；Android标准/JVM与MuMu搜索；[真实Web SDK8组](browser/real-sdk/result.json)含三个角色鼠标取点/单次转换，触屏长按投影明确受控 | Android实际SDK长按、系统定位及全部角色；物理触屏操作 |
| G2-03 | 候选/取消/一次应用/失效 | 状态/API计数、真实浏览器、MuMu确认/应用/保存V2；失败留稿/重读503回归通过 | 自动化/指定模拟环境通过 |
| G2-04 | 0/1/5途经、排序、增删、停留 | 生产状态、Web实际拖拽/上下/0–5 UI、MuMu上下移动/停留保留 | Android实际拖拽/触摸滚动/键盘；MuMu拖拽尝试滚动未算通过 |
| G2-05 | 异步乱序与跨scope | 300ms/IME/取消/请求seq、位置/权限/应用迟到、重复/倒序timestamp；实际浏览器回放通过 | Android真实IME及设备生命周期迟到观察 |
| G2-06 | 权限/粗略/拒绝/定位关闭 | 展示/精确/讲解独立门控、状态、原生Chromium许可及合成位置分支通过 | Android正常系统权限/永久拒绝/粗略/关闭实际设备矩阵 |
| G2-07 | 前台切页/后台/返回 | 生产控制器代次/静默到期，浏览器隐藏/切页/弹窗最大watch1；MuMu切页/重启真实UI | Android真实定位订阅计数、锁屏/后台/旋转/注销 |
| G2-08 | 回中/跟随/手势 | 双端状态/受控浏览器；真实Web SDK Marker/Circle/回中/跟随、实际鼠标平移/滚轮退出，程序动作不误退出；位置明确合成 | Android两页真实SDK蓝点/圈、跟随、物理手势/现场定位 |
| G2-09 | 图层稳定与故障兜底 | 原Web15/受控浏览器；真实Web SDK10个Polyline与地图身份/fit次数在位置、候选、草稿更新时不变；手工降级回归保留 | Android实际SDK及真实道路底图故障环境；未声称全部瓦片请求通过 |
| G2-10 | Android→Web→Android | [真实MuMu V2→Web V3](device/web-cross-end/REPORT.md)6/6及[Android V3读取](device/emulator/g2-v3-tour-ui/ui-safe.json)，逐字段/旧V1V2保留 | 物理手机从三个入口创建/实际拖拽的完整流程 |
| G2-11 | Room/强停/后端不可达/覆盖 | G1旧缓存→新包同签名覆盖；V3实际生产DB/WAL/shm，[重启前](device/emulator/g2-r3-room-v3-before-offline/result.json)/[后](device/emulator/g2-r3-room-v3-after-offline/result.json)四点2途经16分钟、缺失/误差/禁止字段0 | 手机全断Wi-Fi/移动网络、异账号实际切换；androidTest依赖缺失未编译/执行，未冒充 |
| G2-12 | 旧路线/音频/回归/新包 | 新基线337/72/166/173/188→353/72/231/225/243；G1浏览器13、旧19、新23；原签名/包名/版本、实际新包SHA与20音频通过 | 地图按钮不启讲解与实际手机声音/现场旧流程复核 |

所有数字分别计数，Android标准与JVM有重合；JVM隔离Context测试不证明磁盘I/O，实际Room证据单列。原浏览器13/19/23组明确控制SDK、供应商I/O和位置；续接新增真实AMap Web SDK8组，官方SDK/真实鼠标与合成原生定位/受控触屏分别标注，不能扩为物理GPS。MuMu只是虚拟设备；移除专用ADB reverse证明后端不可达，没有操作全局网络。

最终证据入口：[统一汇总](delivery/summary.json)、[命令索引](delivery/commands.json)、[Android实现及红绿日志](verification/android-implementation/report.md)、[独立Android复审](verification/review/android-final-r3-review.md)、[Web/服务端复审](verification/review/web-server-final-r2-review.md)、[APK](delivery/apk-final/result.json)。失败尝试全部保留，最终仅引用exit0且新XML的执行。
